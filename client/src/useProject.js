import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { applyOp } from '../../shared/ops.js';
import { SERVER_URL } from './api.js';

/**
 * Real-time room state & sync hook.
 * Re-joins automatically on reconnect and isolates per-file edits, comments, and revisions.
 */
export function useProject({ projectId, shareId, guestName, enabled = true }) {
  const [files, setFiles] = useState([]);
  const [projectIdState, setProjectIdState] = useState(projectId || '');
  const [role, setRole] = useState(null);
  const [title, setTitle] = useState('');
  const [projectShareId, setProjectShareId] = useState(shareId || '');
  const [linkAccess, setLinkAccess] = useState('private');
  const [collaborators, setCollaborators] = useState([]);
  const [comments, setComments] = useState([]);
  const [revisions, setRevisions] = useState([]);
  const [users, setUsers] = useState([]);
  const [status, setStatus] = useState(enabled ? 'connecting' : 'idle');
  const [notice, setNotice] = useState('');
  const socketRef = useRef(null);
  const timersRef = useRef({});

  useEffect(() => {
    if (!enabled) return;

    setStatus('connecting');
    setNotice('');
    const s = io(SERVER_URL || undefined, {
      auth: { token: localStorage.getItem('token') || '' },
    });
    socketRef.current = s;

    // Runs on initial connect AND every automatic reconnect
    s.on('connect', () => {
      s.emit('join', { projectId, shareId, name: guestName }, (res = {}) => {
        if (res.error) {
          setStatus(res.error);
          return;
        }
        setProjectIdState(res.projectId || projectId || '');
        setFiles(res.files || []);
        setRole(res.role);
        setTitle(res.title || 'Untitled');
        setProjectShareId(res.shareId || shareId || '');
        setLinkAccess(res.linkAccess || 'private');
        setCollaborators(res.collaborators || []);
        setComments(res.comments || []);
        setRevisions(res.revisions || []);
        setStatus('ready');
      });
    });

    s.on('disconnect', () => {
      Object.values(timersRef.current).forEach(clearTimeout);
      timersRef.current = {};
      setStatus((prev) => (prev === 'ready' ? 'reconnecting' : prev));
    });

    s.on('op', (op) => setFiles((prev) => applyOp(prev, op)));
    s.on('presence', setUsers);
    s.on('comments-update', setComments);
    s.on('revisions-update', setRevisions);
    s.on('collaborators-update', setCollaborators);
    s.on('role-update', (nextRole) => setRole(nextRole));
    s.on('error-msg', (payload) => {
      if (payload?.message) setNotice(payload.message);
    });

    return () => {
      Object.values(timersRef.current).forEach(clearTimeout);
      timersRef.current = {};
      s.disconnect();
    };
  }, [projectId, shareId, guestName, enabled]);

  const emitAck = (event, payload) =>
    new Promise((resolve, reject) => {
      if (!socketRef.current) return reject(new Error('Not connected'));
      socketRef.current.emit(event, payload, (res = {}) => {
        if (res.error) reject(new Error(res.error));
        else resolve(res);
      });
    });

  const send = (op) => {
    if (role === 'view' || !socketRef.current) return;
    setFiles((prev) => applyOp(prev, op)); // update local UI immediately

    if (op.type !== 'write') {
      // Cancel any pending debounced write on affected paths so it cannot resurrect renamed/deleted files
      const target = op.type === 'rename' ? op.from : op.path;
      for (const pendingPath of Object.keys(timersRef.current)) {
        if (pendingPath === target || pendingPath.startsWith(`${target}/`)) {
          clearTimeout(timersRef.current[pendingPath]);
          delete timersRef.current[pendingPath];
        }
      }
      socketRef.current.emit('op', op);
      return;
    }

    // Debounce typing writes (300ms) for this individual file path only
    clearTimeout(timersRef.current[op.path]);
    timersRef.current[op.path] = setTimeout(() => {
      socketRef.current?.emit('op', op);
    }, 300);
  };

  const focusFile = (path) => {
    socketRef.current?.emit('focus-file', { path });
  };

  return {
    projectId: projectIdState,
    files,
    role,
    title,
    setTitle,
    shareId: projectShareId,
    linkAccess,
    setLinkAccess,
    collaborators,
    setCollaborators,
    comments,
    revisions,
    users,
    status,
    notice,
    clearNotice: () => setNotice(''),
    send,
    focusFile,
    addComment: (payload) => emitAck('comment:add', payload),
    setCommentStatus: (commentId, nextStatus) =>
      emitAck('comment:status', { commentId, status: nextStatus }),
    deleteComment: (commentId) => emitAck('comment:delete', { commentId }),
    restoreRevision: (revisionId) => emitAck('revision:restore', { revisionId }),
  };
}
