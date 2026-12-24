import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Project from '../models/Project.js';
import { isDbReady } from '../db.js';
import { validPath } from '../../shared/ops.js';
import { MAX_COMMENTS, RoomManager } from './RoomManager.js';

const COMMENT_STATUSES = ['open', 'approved', 'applied', 'declined'];

async function sendPresence(io, id) {
  const sockets = await io.in(id).fetchSockets();
  io.to(id).emit(
    'presence',
    sockets.map((s) => ({
      name: s.data.name || 'Guest',
      role: s.data.role || 'view',
      activeFile: s.data.activeFile || null,
    }))
  );
}

export default function registerProjectSockets(io) {
  const manager = new RoomManager();
  const autosaveTimer = setInterval(() => manager.saveAll(), 5000);
  autosaveTimer.unref();

  // Token is optional: logged-in users/collaborators authenticate, guests join via shareId
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (token && process.env.JWT_SECRET) {
      try {
        const u = jwt.verify(token, process.env.JWT_SECRET);
        Object.assign(socket.data, { userId: u.id, authName: u.name });
      } catch {}
    }
    next();
  });

  io.on('connection', (socket) => {
    socket.on('join', async ({ projectId, shareId, name } = {}, ack = () => {}) => {
      try {
        if (!isDbReady()) {
          return ack({ error: 'Database is not connected' });
        }

        let project = null;
        const viaShare = Boolean(shareId);
        if (viaShare && typeof shareId === 'string') {
          project = await Project.findOne({ shareId });
        } else if (projectId && mongoose.isValidObjectId(projectId)) {
          project = await Project.findById(projectId);
        }

        const role = project && manager.roleFor(project, socket.data.userId, viaShare);
        if (!role) {
          return ack({ error: 'No access to this project' });
        }

        const collabEntry = socket.data.userId
          ? (project.collaborators || []).find((c) => c.userId.equals(socket.data.userId))
          : null;

        const { id, files, revisions } = manager.openRoom(project);
        if (socket.data.id && socket.data.id !== id) {
          socket.leave(socket.data.id);
        }

        const guestName = typeof name === 'string' ? name.trim().slice(0, 40) : '';
        Object.assign(socket.data, {
          id,
          role,
          viaShare,
          collabRole: collabEntry?.role || null,
          activeFile: null,
          name: socket.data.authName || guestName || 'Guest',
        });

        socket.join(id);
        ack({
          projectId: id,
          files,
          role,
          title: project.title,
          shareId: project.shareId,
          linkAccess: project.linkAccess,
          collaborators: role === 'owner' || role === 'admin' ? project.collaborators || [] : [],
          comments: project.comments || [],
          revisions,
        });
        await sendPresence(io, id);
      } catch (err) {
        ack({ error: err.message || 'Failed to join room' });
      }
    });

    socket.on('focus-file', async ({ path } = {}) => {
      const { id } = socket.data;
      if (!id) return;
      socket.data.activeFile = path && validPath(path) ? path : null;
      await sendPresence(io, id);
    });

    socket.on('op', async (op) => {
      const { id, role, userId, name } = socket.data;
      if (role === 'view') {
        socket.emit('error-msg', { message: 'View-only mode: edits are disabled' });
        return;
      }

      const { applied, revUpdated } = manager.apply(id, role, op, { userId, name });
      if (!applied) return;

      const roomSockets = await io.in(id).fetchSockets();
      if (roomSockets.length > 1) {
        socket.to(id).emit('op', op);
      }
      if (revUpdated) {
        io.to(id).emit('revisions-update', manager.rooms.get(id)?.revisions || []);
      }
    });

    socket.on('comment:add', async ({ filePath = '', line = null, text = '' } = {}, ack = () => {}) => {
      const { id, role, userId, name } = socket.data;
      if (!id || !role) return ack({ error: 'Not in a room' });

      const cleanText = typeof text === 'string' ? text.trim() : '';
      if (!cleanText || cleanText.length > 1000) {
        return ack({ error: 'Comment must be 1-1000 characters' });
      }
      const cleanPath = filePath && validPath(filePath) ? filePath : '';
      const cleanLine = Number.isInteger(line) && line > 0 ? line : null;

      try {
        const project = await Project.findById(id);
        if (!project) return ack({ error: 'Project not found' });

        project.comments.push({
          filePath: cleanPath,
          line: cleanLine,
          text: cleanText,
          authorId: userId || null,
          authorName: name || 'Guest',
          authorRole: role,
          status: 'open',
        });
        if (project.comments.length > MAX_COMMENTS) {
          project.comments = project.comments.slice(-MAX_COMMENTS);
        }
        await project.save();

        io.to(id).emit('comments-update', project.comments);
        ack({ ok: true });
      } catch (err) {
        ack({ error: err.message || 'Failed to add comment' });
      }
    });

    socket.on('comment:status', async ({ commentId, status } = {}, ack = () => {}) => {
      const { id, role } = socket.data;
      if (!id || (role !== 'owner' && role !== 'admin')) {
        return ack({ error: 'Only owners and admins can moderate comments' });
      }
      if (!COMMENT_STATUSES.includes(status) || !mongoose.isValidObjectId(commentId)) {
        return ack({ error: 'Invalid status or comment ID' });
      }

      try {
        const project = await Project.findById(id);
        const comment = project?.comments.id(commentId);
        if (!comment) return ack({ error: 'Comment not found' });
        comment.status = status;
        await project.save();

        io.to(id).emit('comments-update', project.comments);
        ack({ ok: true });
      } catch (err) {
        ack({ error: err.message || 'Failed to update comment' });
      }
    });

    socket.on('comment:delete', async ({ commentId } = {}, ack = () => {}) => {
      const { id, role, userId } = socket.data;
      if (!id || !mongoose.isValidObjectId(commentId)) {
        return ack({ error: 'Invalid comment ID' });
      }

      try {
        const project = await Project.findById(id);
        const comment = project?.comments.id(commentId);
        if (!comment) return ack({ error: 'Comment not found' });

        const isMod = role === 'owner' || role === 'admin';
        const isAuthor = userId && comment.authorId && comment.authorId.equals(userId);
        if (!isMod && !isAuthor) {
          return ack({ error: 'Only owners, admins, or the author can remove this comment' });
        }

        comment.deleteOne();
        await project.save();

        io.to(id).emit('comments-update', project.comments);
        ack({ ok: true });
      } catch (err) {
        ack({ error: err.message || 'Failed to delete comment' });
      }
    });

    socket.on('revision:restore', async ({ revisionId } = {}, ack = () => {}) => {
      const { id, role, userId, name } = socket.data;
      if (!id) return ack({ error: 'Not in a room' });

      const result = manager.restoreRevision(id, revisionId, { userId, name, role });
      if (result.error) {
        socket.emit('error-msg', { message: result.error });
        return ack({ error: result.error });
      }

      await manager.save(id);
      io.to(id).emit('op', result.op);
      io.to(id).emit('revisions-update', result.revisions);
      ack({ ok: true });
    });

    socket.on('disconnect', async () => {
      const { id } = socket.data;
      if (!id) return;
      await sendPresence(io, id);
      const remaining = (await io.in(id).fetchSockets()).length;
      await manager.closeIfEmpty(id, remaining);
    });
  });

  return manager;
}
