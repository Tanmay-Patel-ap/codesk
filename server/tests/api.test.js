import { beforeEach, describe, expect, test, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'vitest-jwt-secret';
process.env.CLIENT_URL = 'http://localhost:5173';

const usersStore = [];
const projectsStore = [];

function wrapProjectDoc(doc) {
  return {
    ...doc,
    toObject() {
      return { ...doc };
    },
    async save() {
      doc.updatedAt = new Date();
      return this;
    },
    async deleteOne() {
      const idx = projectsStore.findIndex((p) => p._id.equals(doc._id));
      if (idx !== -1) projectsStore.splice(idx, 1);
    },
  };
}

vi.mock('../db.js', () => ({
  isDbReady: () => true,
  connectDb: async () => true,
}));

vi.mock('../models/User.js', () => ({
  default: {
    async findOne({ email }) {
      return usersStore.find((u) => u.email === email) || null;
    },
    async create({ name, email, passwordHash }) {
      const user = { _id: new mongoose.Types.ObjectId(), name, email, passwordHash };
      usersStore.push(user);
      return user;
    },
  },
}));

vi.mock('../models/Project.js', () => ({
  default: {
    find(query) {
      const rows = projectsStore.filter((p) => {
        if (query.owner) return p.owner.equals(query.owner);
        if (query['collaborators.userId']) {
          return p.collaborators.some((c) => c.userId.equals(query['collaborators.userId']));
        }
        return true;
      });
      const chain = {
        select() { return chain; },
        populate() { return chain; },
        sort() { return Promise.resolve(rows.map((r) => ({ ...r }))); },
      };
      return chain;
    },
    async create({ owner, title, files }) {
      const doc = {
        _id: new mongoose.Types.ObjectId(),
        owner: new mongoose.Types.ObjectId(owner),
        title,
        shareId: `share-${projectsStore.length + 1}`,
        linkAccess: 'private',
        collaborators: [],
        files: files || [],
        comments: [],
        revisions: [],
        updatedAt: new Date(),
      };
      projectsStore.push(doc);
      return wrapProjectDoc(doc);
    },
    async findById(id) {
      const doc = projectsStore.find((p) => String(p._id) === String(id));
      return doc ? wrapProjectDoc(doc) : null;
    },
    async updateOne() {
      return { acknowledged: true };
    },
  },
}));

const { createApp } = await import('../app.js');
const { RoomManager } = await import('../sockets/RoomManager.js');
const Project = (await import('../models/Project.js')).default;

const roomManager = new RoomManager();
const app = createApp({ roomManager });

describe('Codesk API, Auth, RBAC & Validation', () => {
  beforeEach(() => {
    usersStore.length = 0;
    projectsStore.length = 0;
    roomManager.rooms.clear();
  });

  test('GET /api/status returns ok and db: true', async () => {
    const res = await request(app).get('/api/status');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.db).toBe(true);
  });

  test('auth register/login edge cases and /api/auth/me', async () => {
    const bad = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Ada', email: 'bad-email', password: '123' });
    expect(bad.status).toBe(400);

    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Ada', email: 'ada@example.com', password: 'password123' });
    expect(reg.status).toBe(201);
    expect(reg.body.token).toBeTruthy();

    const dup = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Ada 2', email: 'ada@example.com', password: 'password123' });
    expect(dup.status).toBe(409);

    const wrongPass = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ada@example.com', password: 'wrongpassword' });
    expect(wrongPass.status).toBe(401);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ada@example.com', password: 'password123' });
    expect(login.status).toBe(200);

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.name).toBe('Ada');

    const meBad = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer bad.jwt.token');
    expect(meBad.status).toBe(200);
    expect(meBad.body.user).toBeNull();
  });

  test('4-tier RBAC, collaborator limits, invalid IDs, and RoomManager restore guards', async () => {
    const owner = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Owner', email: 'owner@example.com', password: 'password123' });
    const admin = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Admin', email: 'admin@example.com', password: 'password123' });
    const editor = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Editor', email: 'editor@example.com', password: 'password123' });
    const stranger = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Stranger', email: 'stranger@example.com', password: 'password123' });

    const invalidId = await request(app)
      .get('/api/projects/not-an-objectid')
      .set('Authorization', `Bearer ${owner.body.token}`);
    expect(invalidId.status).toBe(400);

    const badFiles = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${owner.body.token}`)
      .send({ title: 'Bad', files: [{ path: '../escape.py', content: 'x' }] });
    expect(badFiles.status).toBe(400);

    const created = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${owner.body.token}`)
      .send({ title: 'Secret App', files: [{ path: 'main.py', content: 'print(1)' }] });
    expect(created.status).toBe(201);
    const projectId = created.body._id;

    // Stranger is blocked
    const denied = await request(app)
      .get(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${stranger.body.token}`);
    expect(denied.status).toBe(403);

    // Owner invites Admin and Editor
    await request(app)
      .post(`/api/projects/${projectId}/collaborators`)
      .set('Authorization', `Bearer ${owner.body.token}`)
      .send({ email: 'admin@example.com', role: 'admin' })
      .expect(200);

    await request(app)
      .post(`/api/projects/${projectId}/collaborators`)
      .set('Authorization', `Bearer ${owner.body.token}`)
      .send({ email: 'editor@example.com', role: 'edit' })
      .expect(200);

    // Editor sees it in Shared With Me
    const edList = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${editor.body.token}`);
    expect(edList.body.shared).toHaveLength(1);
    expect(edList.body.shared[0].myRole).toBe('edit');

    // Admin cannot invite another Admin, cannot change linkAccess, cannot delete project
    await request(app)
      .post(`/api/projects/${projectId}/collaborators`)
      .set('Authorization', `Bearer ${admin.body.token}`)
      .send({ email: 'stranger@example.com', role: 'admin' })
      .expect(403);

    await request(app)
      .patch(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${admin.body.token}`)
      .send({ linkAccess: 'edit' })
      .expect(403);

    await request(app)
      .delete(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${admin.body.token}`)
      .expect(403);

    // Admin CAN rename project title
    const adminRename = await request(app)
      .patch(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${admin.body.token}`)
      .send({ title: 'Admin Renamed' });
    expect(adminRename.status).toBe(200);

    // RoomManager: view-only blocked, admin restores editor, admin blocked on owner, owner restores all
    const projDoc = await Project.findById(projectId);
    const { id } = roomManager.openRoom(projDoc);
    expect(roomManager.apply(id, 'view', { type: 'write', path: 'main.py', content: 'hack' }).applied).toBe(false);

    roomManager.apply(id, 'edit', { type: 'write', path: 'main.py', content: 'print(2)' }, {
      userId: editor.body.user.id,
      name: 'Editor',
    });
    const edRevId = roomManager.rooms.get(id).revisions[0]._id;

    roomManager.apply(id, 'owner', { type: 'write', path: 'main.py', content: 'print(3)' }, {
      userId: owner.body.user.id,
      name: 'Owner',
    });
    const owRevId = roomManager.rooms.get(id).revisions[0]._id;

    expect(
      roomManager.restoreRevision(id, owRevId, { userId: admin.body.user.id, name: 'Admin', role: 'admin' }).status
    ).toBe(403);

    const adminRestored = roomManager.restoreRevision(id, edRevId, {
      userId: admin.body.user.id,
      name: 'Admin',
      role: 'admin',
    });
    expect(adminRestored.op.content).toBe('print(1)');

    const ownerRestored = roomManager.restoreRevision(id, owRevId, {
      userId: owner.body.user.id,
      name: 'Owner',
      role: 'owner',
    });
    expect(ownerRestored.op.content).toBe('print(2)');

    // Owner deletes project
    await request(app)
      .delete(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${owner.body.token}`)
      .expect(200);
  });

  test('POST /api/run rejects unsupported language and oversized code', async () => {
    await request(app)
      .post('/api/run')
      .send({ ext: 'rb', code: 'puts 1' })
      .expect(400);

    await request(app)
      .post('/api/run')
      .send({ ext: 'py', code: 'a'.repeat(100_001) })
      .expect(400);
  });
});
