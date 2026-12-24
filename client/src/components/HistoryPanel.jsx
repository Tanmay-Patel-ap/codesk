import { useState } from 'react';

export default function HistoryPanel({ revisions, role, onRestore, onJumpToFile }) {
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const canRestore = (authorRole) => {
    if (role === 'owner') return true;
    if (role === 'admin') return authorRole === 'edit';
    return false;
  };

  const handleRestore = async (rev) => {
    if (!confirm(`Restore "${rev.path}" to state before ${rev.authorName}'s edit?`)) return;
    setBusyId(rev._id);
    setError('');
    try {
      await onRestore(rev._id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col p-3">
      <div className="mb-2 flex items-center justify-between text-xs text-zinc-400">
        <span>Per-File Change History</span>
        <span className="text-[11px] text-zinc-500">Last {revisions.length}</span>
      </div>

      {error && <p className="mb-2 text-xs text-rose-400">{error}</p>}

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
        {revisions.length === 0 ? (
          <p className="text-xs text-zinc-500">No saved file revisions yet.</p>
        ) : (
          revisions.map((rev) => (
            <div key={rev._id} className="rounded border border-zinc-800 bg-zinc-950 p-2.5 text-xs">
              <div className="mb-1 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onJumpToFile(rev.path)}
                  className="truncate font-mono text-[11px] text-blue-400 hover:underline"
                >
                  {rev.path}
                </button>
                {canRestore(rev.authorRole) && (
                  <button
                    type="button"
                    disabled={busyId === rev._id}
                    onClick={() => handleRestore(rev)}
                    className="shrink-0 rounded bg-amber-600/20 px-2 py-0.5 text-[11px] font-medium text-amber-300 hover:bg-amber-600/30 disabled:opacity-50"
                  >
                    {busyId === rev._id ? 'Restoring...' : 'Restore'}
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span>
                  <strong className="text-zinc-200">{rev.authorName}</strong>{' '}
                  <span className="rounded bg-zinc-800 px-1 py-0.5 text-[10px]">
                    {rev.authorRole}
                  </span>
                </span>
                <span>{new Date(rev.createdAt).toLocaleTimeString()}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
