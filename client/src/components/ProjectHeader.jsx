import { Link } from 'react-router-dom';
import { downloadProjectZip } from '../utils/zipExport.js';

export default function ProjectHeader({
  user,
  isCloud,
  title,
  titleDraft,
  onTitleDraftChange,
  onTitleSave,
  canEditTitle,
  activeFile,
  activeLang,
  canRun,
  running,
  onRun,
  isHtmlPreviewActive,
  onTogglePreview,
  isViewer,
  viewerTestMode,
  onToggleViewerTestMode,
  files,
  role,
  users,
  canManageAccess,
  onOpenShare,
  serverStatus,
}) {
  return (
    <header className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-4 py-2">
      <div className="flex items-center gap-3">
        <Link to={user ? '/dashboard' : '/login'} className="text-xs text-zinc-400 hover:text-white">
          ← {user ? 'Dashboard' : 'Sign In'}
        </Link>
        <span className="text-zinc-700">|</span>

        {canEditTitle ? (
          <input
            aria-label="Project title"
            value={titleDraft}
            onChange={(e) => onTitleDraftChange(e.target.value)}
            onBlur={onTitleSave}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            maxLength={100}
            className="w-40 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-semibold text-white hover:border-zinc-700 focus:border-zinc-600 focus:bg-zinc-950 focus:outline-none"
          />
        ) : (
          <span className="text-sm font-semibold tracking-tight text-white">
            {isCloud ? title || 'Shared Project' : 'Local Scratchpad'}
          </span>
        )}

        {activeLang && (
          <span className="rounded border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300">
            {activeLang.name}
          </span>
        )}

        {canRun && (
          <button
            type="button"
            onClick={onRun}
            disabled={running}
            className="rounded bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {running ? 'Running...' : 'Run'}
          </button>
        )}

        {activeFile?.path.endsWith('.html') && (
          <button
            type="button"
            onClick={onTogglePreview}
            className="rounded bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-500"
          >
            {isHtmlPreviewActive ? 'Hide Preview' : 'Preview HTML'}
          </button>
        )}

        {isViewer && (
          <button
            type="button"
            onClick={onToggleViewerTestMode}
            title="Edit locally to test a fix without modifying the shared project"
            className={`rounded px-2.5 py-1 text-xs font-medium ${
              viewerTestMode
                ? 'bg-amber-600 text-white hover:bg-amber-500'
                : 'border border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
            }`}
          >
            {viewerTestMode ? 'Exit Local Test' : 'Test Locally'}
          </button>
        )}
      </div>

      <div className="flex items-center gap-3 text-xs">
        <button
          type="button"
          disabled={files.length === 0}
          onClick={() => downloadProjectZip(files, isCloud ? title || 'codesk-project' : 'codesk-scratch')}
          title="Download project as .zip"
          className="rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-zinc-200 hover:bg-zinc-700 disabled:opacity-40"
        >
          Download .zip
        </button>

        {isCloud && (
          <>
            <span className="rounded bg-zinc-800 px-2 py-0.5 text-zinc-300">{role}</span>
            <span
              title={users.map((u) => `${u.name} [${u.role}]`).join(', ')}
              className="max-w-52 truncate text-emerald-400"
            >
              ● {users.length} online
              {users.length ? `: ${users.map((u) => u.name).join(', ')}` : ''}
            </span>
            {canManageAccess && (
              <button
                type="button"
                onClick={onOpenShare}
                className="rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-zinc-200 hover:bg-zinc-700"
              >
                Share
              </button>
            )}
          </>
        )}

        <span className="text-zinc-400">
          API:{' '}
          <strong className={serverStatus === 'connected' ? 'text-emerald-400' : 'text-amber-400'}>
            {serverStatus}
          </strong>
        </span>
      </div>
    </header>
  );
}
