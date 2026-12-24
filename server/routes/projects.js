import { Router } from 'express';
import mongoose from 'mongoose';
import Project from '../models/Project.js';
import User from '../models/User.js';
import { auth, requireDb } from '../middleware/auth.js';
import { validPath } from '../../shared/ops.js';

const router = Router();
const MAX_FILES = 50;
const MAX_FILE_SIZE = 100_000;
const VALID_ACCESS = ['private', 'view', 'edit'];
const VALID_COLLAB_ROLES = ['admin', 'edit', 'view'];

router.use(requireDb, auth);

function validateFiles(files) {
  if (!Array.isArray(files) || files.length > MAX_FILES) {
    return `Projects can have at most ${MAX_FILES} files`;
  }
  for (const f of files) {
    if (!validPath(f?.path) || typeof f?.content !== 'string' || f.content.length > MAX_FILE_SIZE) {
      return 'Invalid file path or file exceeds 100 KB limit';
    }
  }
  return null;
}

function getUserRole(project, userId) {
  if (project.owner.equals(userId)) return 'owner';
  const entry = (project.collaborators || []).find((c) => c.userId.equals(userId));
  return entry ? entry.role : null;
}

async function loadProjectWithRole(req, res, allowedRoles) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400).json({ error: 'Invalid project ID' });
    return null;
  }
  const project = await Project.findById(req.params.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return null;
  }
  const role = getUserRole(project, req.user.id);
  if (!role || (allowedRoles && !allowedRoles.includes(role))) {
    res.status(403).json({ error: 'Access denied' });
    return null;
  }
  return { project, role };
}

router.get('/', async (req, res) => {
  const [owned, sharedRaw] = await Promise.all([
    Project.find({ owner: req.user.id })
      .select('title linkAccess shareId updatedAt')
      .sort({ updatedAt: -1 }),
    Project.find({ 'collaborators.userId': req.user.id })
      .select('title linkAccess shareId collaborators owner updatedAt')
      .populate('owner', 'name')
      .sort({ updatedAt: -1 }),
  ]);

  const shared = sharedRaw.map((p) => {
    const entry = p.collaborators.find((c) => c.userId.equals(req.user.id));
    return {
      _id: p._id,
      title: p.title,
      linkAccess: p.linkAccess,
      shareId: p.shareId,
      updatedAt: p.updatedAt,
      myRole: entry?.role || 'view',
      ownerName: p.owner?.name || 'Owner',
    };
  });

  res.json({ owned, shared });
});

router.post('/', async (req, res) => {
  const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const title = (rawTitle || 'Untitled').slice(0, 100);
  const files = req.body?.files ?? [];

  const fileError = validateFiles(files);
  if (fileError) return res.status(400).json({ error: fileError });

  const project = await Project.create({
    owner: req.user.id,
    title,
    files: files.map((f) => ({ path: f.path, content: f.content })),
  });
  res.status(201).json(project);
});

router.get('/:id', async (req, res) => {
  const loaded = await loadProjectWithRole(req, res, ['owner', 'admin', 'edit', 'view']);
  if (!loaded) return;
  res.json({ ...loaded.project.toObject(), myRole: loaded.role });
});

// From v0.5, live files are written by RoomManager; PATCH updates metadata (title, linkAccess)
router.patch('/:id', async (req, res) => {
  const loaded = await loadProjectWithRole(req, res, ['owner', 'admin']);
  if (!loaded) return;
  const { project, role } = loaded;

  if (req.body?.title !== undefined) {
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    if (!title || title.length > 100) {
      return res.status(400).json({ error: 'Title must be 1-100 characters' });
    }
    project.title = title;
  }

  let accessChanged = false;
  if (req.body?.linkAccess !== undefined) {
    if (role !== 'owner') {
      return res.status(403).json({ error: 'Only the project owner can change link access' });
    }
    if (!VALID_ACCESS.includes(req.body.linkAccess)) {
      return res.status(400).json({ error: 'linkAccess must be private, view, or edit' });
    }
    accessChanged = project.linkAccess !== req.body.linkAccess;
    project.linkAccess = req.body.linkAccess;
  }

  await project.save();

  if (accessChanged) {
    const io = req.app.get('io');
    const roomManager = req.app.get('roomManager');
    await roomManager?.syncLinkAccess(io, project._id, project.linkAccess);
  }

  res.json(project);
});

router.post('/:id/collaborators', async (req, res) => {
  const loaded = await loadProjectWithRole(req, res, ['owner', 'admin']);
  if (!loaded) return;
  const { project, role: actorRole } = loaded;

  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const targetRole = req.body?.role;
  if (!email || !VALID_COLLAB_ROLES.includes(targetRole)) {
    return res.status(400).json({ error: 'Valid email and role (admin, edit, view) required' });
  }
  if (actorRole === 'admin' && targetRole === 'admin') {
    return res.status(403).json({ error: 'Only the owner can assign the admin role' });
  }

  const targetUser = await User.findOne({ email });
  if (!targetUser) {
    return res.status(404).json({ error: 'No registered user found with that email' });
  }
  if (project.owner.equals(targetUser._id)) {
    return res.status(400).json({ error: 'User is already the project owner' });
  }

  const existing = project.collaborators.find((c) => c.userId.equals(targetUser._id));
  if (existing && actorRole === 'admin' && existing.role === 'admin') {
    return res.status(403).json({ error: 'Admins cannot modify another admin' });
  }

  if (existing) {
    existing.role = targetRole;
  } else {
    project.collaborators.push({
      userId: targetUser._id,
      name: targetUser.name,
      email: targetUser.email,
      role: targetRole,
    });
  }

  await project.save();

  const io = req.app.get('io');
  const roomManager = req.app.get('roomManager');
  await roomManager?.syncUserRole(io, project._id, targetUser._id, targetRole);
  io?.to(String(project._id)).emit('collaborators-update', project.collaborators);

  res.json(project.collaborators);
});

router.delete('/:id/collaborators/:userId', async (req, res) => {
  const loaded = await loadProjectWithRole(req, res, ['owner', 'admin']);
  if (!loaded) return;
  const { project, role: actorRole } = loaded;

  if (!mongoose.isValidObjectId(req.params.userId)) {
    return res.status(400).json({ error: 'Invalid user ID' });
  }

  const existing = project.collaborators.find((c) => c.userId.equals(req.params.userId));
  if (!existing) return res.status(404).json({ error: 'Collaborator not found' });
  if (actorRole === 'admin' && existing.role === 'admin') {
    return res.status(403).json({ error: 'Admins cannot remove another admin' });
  }

  project.collaborators = project.collaborators.filter((c) => !c.userId.equals(req.params.userId));
  await project.save();

  const io = req.app.get('io');
  const roomManager = req.app.get('roomManager');
  await roomManager?.syncUserRole(io, project._id, req.params.userId, null);
  io?.to(String(project._id)).emit('collaborators-update', project.collaborators);

  res.json(project.collaborators);
});

router.delete('/:id', async (req, res) => {
  const loaded = await loadProjectWithRole(req, res, ['owner']);
  if (!loaded) return;
  req.app.get('roomManager')?.dropRoom(loaded.project._id);
  await loaded.project.deleteOne();
  res.json({ ok: true });
});

export default router;
