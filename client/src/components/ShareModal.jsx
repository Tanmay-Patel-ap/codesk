import { useState } from 'react';
import { api } from '../api.js';

const ACCESS_OPTIONS = [
  { value: 'private', label: 'Private (invited collaborators only)' },
  { value: 'view', label: 'Anyone with link can view' },
  { value: 'edit', label: 'Anyone with link can edit' },
];

export default function ShareModal({
  projectId,
  shareId,
  linkAccess,
  role,
  collaborators,
  onLinkUpdated,
  onCollaboratorsUpdated,
  onClose,
}) {
  const [access, setAccess] = useState(linkAccess || 'private');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('edit');
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const isOwner = role === 'owner';
  const shareUrl = `${window.location.origin}/s/${shareId}`;

  const handleAccessChange = async (nextAccess) => {
    setAccess(nextAccess);
    setSaving(true);
    setError('');
    try {
      await api(`/projects/${projectId}`, {
        method: 'PATCH',
        body: { linkAccess: nextAccess },
      });
      onLinkUpdated(nextAccess);
    } catch (err) {
      setError(err.message);
      setAccess(linkAccess);
    } finally {
      setSaving(false);
    }
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const next = await api(`/projects/${projectId}/collaborators`, {
        method: 'POST',
        body: { email: inviteEmail.trim(), role: inviteRole },
      });
      onCollaboratorsUpdated(next);
      setInviteEmail('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (userId) => {
    setSaving(true);
    setError('');
    try {
      const next = await api(`/projects/${projectId}/collaborators/${userId}`, {
        method: 'DELETE',
      });
      onCollaboratorsUpdated(next);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Could not copy automatically—select the link above.');
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Share & Permissions</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-0.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            ✕
          </button>
        </div>

        <label className="mb-1.5 block text-xs text-zinc-400">Share Link</label>
        <div className="mb-4 flex gap-2">
          <input
            readOnly
            value={shareUrl}
            onClick={(e) => e.target.select()}
            className="flex-1 rounded border border-zinc-800 bg-zinc-950 px-3 py-1.5 font-mono text-xs text-zinc-300"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
          >
            {copied ? 'Copied!' : 'Copy'}
          </button>
        </div>

        {isOwner && (
          <>
            <label className="mb-1.5 block text-xs text-zinc-400">Link Access Mode</label>
            <select
              value={access}
              disabled={saving}
              onChange={(e) => handleAccessChange(e.target.value)}
              className="mb-4 w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
            >
              {ACCESS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </>
        )}

        <form onSubmit={handleInvite} className="mb-4 border-t border-zinc-800 pt-4">
          <label className="mb-1.5 block text-xs text-zinc-400">
            Grant Access by Email (Canva-style async access)
          </label>
          <div className="flex gap-2">
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="teammate@example.com"
              className="min-w-0 flex-1 rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className="rounded border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-100"
            >
              {isOwner && <option value="admin">admin</option>}
              <option value="edit">edit</option>
              <option value="view">view</option>
            </select>
            <button
              type="submit"
              disabled={saving}
              className="rounded bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
            >
              Add
            </button>
          </div>
        </form>

        {collaborators.length > 0 && (
          <div className="max-h-40 space-y-1.5 overflow-y-auto">
            {collaborators.map((c) => {
              const canRemove = isOwner || c.role !== 'admin';
              return (
                <div
                  key={c.userId}
                  className="flex items-center justify-between rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-zinc-200">{c.name}</span>{' '}
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                      {c.role}
                    </span>
                    <div className="truncate text-[11px] text-zinc-500">{c.email}</div>
                  </div>
                  {canRemove && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleRemove(c.userId)}
                      className="ml-2 text-rose-400 hover:text-rose-300"
                    >
                      Remove
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {error && <p className="mt-3 text-xs text-rose-400">{error}</p>}
      </div>
    </div>
  );
}
