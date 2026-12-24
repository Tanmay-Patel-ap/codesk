import mongoose from 'mongoose';
import Project from '../models/Project.js';
import { isDbReady } from '../db.js';
import { applyOp, validPath } from '../../shared/ops.js';

export const MAX_FILES = 50;
export const MAX_FILE_SIZE = 100_000;
export const MAX_REVISIONS = 30;
export const MAX_COMMENTS = 100;
const COALESCE_WINDOW_MS = 15_000;

const ROLE_RANK = { view: 1, edit: 2, admin: 3, owner: 4 };

/**
 * Encapsulates active collaborative project rooms, 4-tier RBAC,
 * per-file dirty tracking, revision history, and MongoDB autosave.
 */
export class RoomManager {
  constructor() {
    this.rooms = new Map(); // projectId -> { files, dirtyFiles, treeDirty, revisions, revDirty }
  }

  roleFor(project, userId, viaShare) {
    if (userId && project.owner.equals(userId)) return 'owner';

    let collabRole = null;
    if (userId && Array.isArray(project.collaborators)) {
      const entry = project.collaborators.find((c) => c.userId.equals(userId));
      if (entry) collabRole = entry.role;
    }

    const linkRole = viaShare && project.linkAccess !== 'private' ? project.linkAccess : null;
    if (!collabRole) return linkRole;
    if (!linkRole) return collabRole;
    return ROLE_RANK[collabRole] >= ROLE_RANK[linkRole] ? collabRole : linkRole;
  }

  validOp(op) {
    if (!['write', 'rename', 'delete'].includes(op?.type)) return false;
    const paths = [op.path, op.from, op.to].filter((p) => p !== undefined);
    if (!paths.length || !paths.every(validPath)) return false;
    if (op.content !== undefined) {
      if (typeof op.content !== 'string' || op.content.length > MAX_FILE_SIZE) return false;
    }
    return true;
  }

  canRestoreRevision(actorRole, targetAuthorRole) {
    if (actorRole === 'owner') return true;
    if (actorRole === 'admin') return targetAuthorRole === 'edit';
    return false;
  }

  openRoom(project) {
    const id = String(project._id);
    if (!this.rooms.has(id)) {
      this.rooms.set(id, {
        files: (project.files || []).map((f) => ({ path: f.path, content: f.content })),
        dirtyFiles: new Set(),
        treeDirty: false,
        revisions: (project.revisions || []).map((r) => ({
          _id: String(r._id),
          path: r.path,
          previousContent: r.previousContent ?? '',
          newContent: r.newContent ?? '',
          authorId: r.authorId ? String(r.authorId) : null,
          authorName: r.authorName,
          authorRole: r.authorRole,
          createdAt: r.createdAt,
        })),
        revDirty: false,
      });
    }
    const room = this.rooms.get(id);
    return { id, files: room.files, revisions: room.revisions };
  }

  recordRevision(room, { path, previousContent, newContent, actor }) {
    if (!actor || actor.role === 'view' || previousContent === newContent) return false;

    const latest = room.revisions[0];
    const now = Date.now();
    const sameAuthor =
      latest &&
      latest.path === path &&
      latest.authorName === actor.name &&
      latest.authorRole === actor.role &&
      now - new Date(latest.createdAt).getTime() < COALESCE_WINDOW_MS;

    if (sameAuthor) {
      latest.newContent = newContent;
      latest.createdAt = new Date(now);
    } else {
      room.revisions.unshift({
        _id: String(new mongoose.Types.ObjectId()),
        path,
        previousContent,
        newContent,
        authorId: actor.userId ? String(actor.userId) : null,
        authorName: actor.name || 'Editor',
        authorRole: actor.role,
        createdAt: new Date(now),
      });
      if (room.revisions.length > MAX_REVISIONS) {
        room.revisions.length = MAX_REVISIONS;
      }
    }
    room.revDirty = true;
    return true;
  }

  apply(id, role, op, actor = null) {
    if (!id || role === 'view' || !this.validOp(op)) return { applied: false, revUpdated: false };
    const room = this.rooms.get(id);
    if (!room) return { applied: false, revUpdated: false };

    const existing = op.type === 'write' ? room.files.find((f) => f.path === op.path) : null;
    const deletedTargets =
      op.type === 'delete'
        ? room.files.filter((f) => f.path === op.path || f.path.startsWith(`${op.path}/`))
        : [];

    const next = applyOp(room.files, op);
    if (next.length > MAX_FILES) return { applied: false, revUpdated: false };

    room.files = next;
    let revUpdated = false;

    if (op.type === 'write' && existing) {
      room.dirtyFiles.add(op.path);
      revUpdated = this.recordRevision(room, {
        path: op.path,
        previousContent: existing.content,
        newContent: op.content ?? '',
        actor: actor ? { ...actor, role } : null,
      });
    } else {
      room.treeDirty = true;
      if (op.type === 'write' && op.content) {
        revUpdated = this.recordRevision(room, {
          path: op.path,
          previousContent: '',
          newContent: op.content,
          actor: actor ? { ...actor, role } : null,
        });
      } else if (op.type === 'delete') {
        for (const df of deletedTargets) {
          if (df.path.endsWith('/.keep') || !df.content) continue;
          if (
            this.recordRevision(room, {
              path: df.path,
              previousContent: df.content,
              newContent: '',
              actor: actor ? { ...actor, role } : null,
            })
          ) {
            revUpdated = true;
          }
        }
      }
    }

    return { applied: true, revUpdated };
  }

  restoreRevision(id, revisionId, actor) {
    const room = this.rooms.get(id);
    if (!room) return { error: 'Room is not active', status: 404 };

    const rev = room.revisions.find((r) => String(r._id) === String(revisionId));
    if (!rev) return { error: 'Revision not found', status: 404 };

    if (!this.canRestoreRevision(actor.role, rev.authorRole)) {
      return {
        error:
          actor.role === 'admin'
            ? 'Admins can only restore changes made by editors'
            : 'Insufficient permissions to restore revisions',
        status: 403,
      };
    }

    const op = { type: 'write', path: rev.path, content: rev.previousContent };
    const existing = room.files.find((f) => f.path === rev.path);
    const next = applyOp(room.files, op);
    if (next.length > MAX_FILES) return { error: 'File limit reached', status: 400 };

    room.files = next;
    if (existing) room.dirtyFiles.add(rev.path);
    else room.treeDirty = true;

    this.recordRevision(room, {
      path: rev.path,
      previousContent: existing ? existing.content : '',
      newContent: rev.previousContent,
      actor,
    });

    return { op, revisions: room.revisions };
  }

  async save(id) {
    if (!isDbReady()) return;
    const room = this.rooms.get(id);
    if (!room) return;

    const hasFileChanges = room.treeDirty || room.dirtyFiles.size > 0;
    if (!hasFileChanges && !room.revDirty) return;

    const revPayload = room.revDirty ? room.revisions : null;

    try {
      if (room.treeDirty) {
        const update = { files: room.files };
        if (revPayload) update.revisions = revPayload;
        room.treeDirty = false;
        room.dirtyFiles.clear();
        room.revDirty = false;
        await Project.updateOne({ _id: id }, { $set: update });
        return;
      }

      // Sync individual modified files without rewriting untouched project files
      const dirtyList = [...room.dirtyFiles];
      room.dirtyFiles.clear();
      room.revDirty = false;

      for (const path of dirtyList) {
        const file = room.files.find((f) => f.path === path);
        if (file) {
          await Project.updateOne(
            { _id: id, 'files.path': path },
            { $set: { 'files.$.content': file.content } }
          );
        }
      }
      if (revPayload) {
        await Project.updateOne({ _id: id }, { $set: { revisions: revPayload } });
      }
    } catch (err) {
      room.treeDirty = true;
      room.revDirty = true;
      console.error(`[RoomManager] Autosave failed for ${id}:`, err.message);
    }
  }

  async saveAll() {
    for (const id of this.rooms.keys()) {
      await this.save(id);
    }
  }

  async closeIfEmpty(id, activeSocketsCount) {
    if (activeSocketsCount === 0) {
      await this.save(id);
      this.rooms.delete(id);
    }
  }

  dropRoom(id) {
    this.rooms.delete(String(id));
  }

  async syncLinkAccess(io, id, linkAccess) {
    if (!io) return;
    const sockets = await io.in(String(id)).fetchSockets();
    for (const s of sockets) {
      if (!s.data.viaShare || s.data.collabRole) continue;
      if (linkAccess === 'private') {
        s.emit('error-msg', { message: 'Project sharing was set to private by the owner.' });
        s.disconnect(true);
      } else {
        s.data.role = linkAccess;
        s.emit('role-update', linkAccess);
      }
    }
  }

  async syncUserRole(io, projectId, targetUserId, nextRole) {
    if (!io) return;
    const sockets = await io.in(String(projectId)).fetchSockets();
    for (const s of sockets) {
      if (String(s.data.userId) !== String(targetUserId)) continue;
      if (!nextRole) {
        s.emit('error-msg', { message: 'Your access to this project was removed.' });
        s.disconnect(true);
      } else {
        s.data.collabRole = nextRole;
        s.data.role = nextRole;
        s.emit('role-update', nextRole);
      }
    }
  }
}
