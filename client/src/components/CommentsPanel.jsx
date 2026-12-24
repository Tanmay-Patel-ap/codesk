import { useState } from 'react';

const STATUS_STYLE = {
  open: 'bg-zinc-800 text-zinc-300',
  approved: 'bg-blue-500/15 text-blue-300 border border-blue-500/30',
  applied: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30',
  declined: 'bg-rose-500/15 text-rose-300 border border-rose-500/30',
};

const ROLE_STYLE = {
  owner: 'bg-amber-500/15 text-amber-300',
  admin: 'bg-purple-500/15 text-purple-300',
  edit: 'bg-emerald-500/15 text-emerald-300',
  view: 'bg-zinc-800 text-zinc-400',
};

export default function CommentsPanel({
  comments,
  activePath,
  role,
  currentUserId,
  onAdd,
  onSetStatus,
  onDelete,
  onJumpToFile,
}) {
  const [text, setText] = useState('');
  const [line, setLine] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const canModerate = role === 'owner' || role === 'admin';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setError('');
    try {
      const parsedLine = line ? parseInt(line, 10) : null;
      await onAdd({
        filePath: activePath || '',
        line: Number.isInteger(parsedLine) && parsedLine > 0 ? parsedLine : null,
        text: text.trim(),
      });
      setText('');
      setLine('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col p-3">
      <form onSubmit={handleSubmit} className="mb-3 space-y-2 border-b border-zinc-800 pb-3">
        <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
          <span className="truncate">
            File: <strong className="text-zinc-200">{activePath || 'General'}</strong>
          </span>
          <input
            type="number"
            min={1}
            value={line}
            onChange={(e) => setLine(e.target.value)}
            placeholder="Line #"
            className="w-16 rounded border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-xs text-zinc-200 focus:border-blue-500 focus:outline-none"
          />
        </div>
        <textarea
          rows={2}
          required
          maxLength={1000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Point out an issue or leave feedback..."
          className="w-full resize-none rounded border border-zinc-800 bg-zinc-950 p-2 text-xs text-zinc-100 placeholder-zinc-600 focus:border-blue-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded bg-blue-600 py-1.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
        >
          {busy ? 'Posting...' : 'Post Comment'}
        </button>
        {error && <p className="text-xs text-rose-400">{error}</p>}
      </form>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
        {comments.length === 0 ? (
          <p className="text-xs text-zinc-500">No comments yet.</p>
        ) : (
          [...comments].reverse().map((c) => {
            const canRemove =
              canModerate || (currentUserId && c.authorId && String(c.authorId) === String(currentUserId));
            return (
              <div key={c._id} className="rounded border border-zinc-800 bg-zinc-950 p-2.5 text-xs">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-zinc-100">{c.authorName}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        ROLE_STYLE[c.authorRole] || ROLE_STYLE.view
                      }`}
                    >
                      {c.authorRole}
                    </span>
                  </div>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] ${
                      STATUS_STYLE[c.status] || STATUS_STYLE.open
                    }`}
                  >
                    {c.status}
                  </span>
                </div>

                {c.filePath && (
                  <button
                    type="button"
                    onClick={() => onJumpToFile(c.filePath)}
                    className="mb-1 block font-mono text-[11px] text-blue-400 hover:underline"
                  >
                    {c.filePath}
                    {c.line ? `:${c.line}` : ''}
                  </button>
                )}

                <p className="whitespace-pre-wrap text-zinc-300">{c.text}</p>

                {(canModerate || canRemove) && (
                  <div className="mt-2 flex flex-wrap gap-1 border-t border-zinc-800/80 pt-2">
                    {canModerate && (
                      <>
                        <button
                          type="button"
                          onClick={() => onSetStatus(c._id, 'approved')}
                          className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[11px] text-blue-300 hover:bg-blue-500/25"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => onSetStatus(c._id, 'applied')}
                          className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[11px] text-emerald-300 hover:bg-emerald-500/25"
                        >
                          Apply
                        </button>
                        <button
                          type="button"
                          onClick={() => onSetStatus(c._id, 'declined')}
                          className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] text-amber-300 hover:bg-amber-500/25"
                        >
                          Decline
                        </button>
                      </>
                    )}
                    {canRemove && (
                      <button
                        type="button"
                        onClick={() => onDelete(c._id)}
                        className="ml-auto rounded px-1.5 py-0.5 text-[11px] text-rose-400 hover:bg-rose-500/15"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
