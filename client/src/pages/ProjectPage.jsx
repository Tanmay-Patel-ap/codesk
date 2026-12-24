import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import { LANGS, langOf } from '../../../shared/langs.js';
import { applyOp } from '../../../shared/ops.js';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useProject } from '../useProject.js';
import ProjectHeader from '../components/ProjectHeader.jsx';
import ExplorerSidebar from '../components/ExplorerSidebar.jsx';
import EditorTabs from '../components/EditorTabs.jsx';
import HtmlPreview from '../components/HtmlPreview.jsx';
import RunPanel from '../components/RunPanel.jsx';
import ShareModal from '../components/ShareModal.jsx';
import CommentsPanel from '../components/CommentsPanel.jsx';
import HistoryPanel from '../components/HistoryPanel.jsx';

const LOCAL_KEY = 'codesk_workspace_v03';
const GUEST_NAME_KEY = 'codesk_guest_name';

function loadLocalFiles() {
  try {
    const saved = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null');
    if (Array.isArray(saved)) return saved;
  } catch {}
  return [];
}

function isRunnable(path) {
  if (!path) return false;
  const cfg = LANGS[path.split('.').pop()?.toLowerCase()];
  return Boolean(cfg?.codapi || cfg?.wandbox || cfg?.judge0);
}

export default function ProjectPage({ mode = 'cloud' }) {
  const { id, shareId } = useParams();
  const { user, loading: authLoading } = useAuth();
  const isCloud = mode === 'cloud';

  const [guestName, setGuestName] = useState(() => sessionStorage.getItem(GUEST_NAME_KEY) || '');
  const [guestInput, setGuestInput] = useState('');

  const needsGuestName = isCloud && Boolean(shareId) && !authLoading && !user && !guestName;
  const cloud = useProject({
    projectId: id,
    shareId,
    guestName,
    enabled: isCloud && !authLoading && !needsGuestName,
  });

  const [localFiles, setLocalFiles] = useState(() => (isCloud ? [] : loadLocalFiles()));
  const [viewerTestMode, setViewerTestMode] = useState(false);
  const [viewerTestFiles, setViewerTestFiles] = useState([]);

  const [titleDraft, setTitleDraft] = useState('');
  const [openTabs, setOpenTabs] = useState(() =>
    isCloud ? [] : [loadLocalFiles()[0]?.path].filter(Boolean)
  );
  const [activePath, setActivePath] = useState(() =>
    isCloud ? null : (loadLocalFiles()[0]?.path ?? null)
  );
  const [previewPath, setPreviewPath] = useState(null);
  const [rightTab, setRightTab] = useState('run');
  const [showShare, setShowShare] = useState(false);
  const [stdin, setStdin] = useState('');
  const [output, setOutput] = useState({ stdout: '', stderr: '', status: '', time: null });
  const [running, setRunning] = useState(false);
  const [serverStatus, setServerStatus] = useState('checking...');

  const resolvedProjectId = id || cloud.projectId;
  const isViewer = isCloud && cloud.role === 'view';
  const isUsingViewerSandbox = isViewer && viewerTestMode;
  const isReadOnly = isViewer && !viewerTestMode;
  const canManageAccess = isCloud && (cloud.role === 'owner' || cloud.role === 'admin');
  const files = isUsingViewerSandbox ? viewerTestFiles : isCloud ? cloud.files : localFiles;

  useEffect(() => {
    api('/status')
      .then((data) => setServerStatus(data.status === 'ok' ? 'connected' : 'error'))
      .catch(() => setServerStatus('offline'));
  }, []);

  useEffect(() => {
    if (!isCloud) {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(localFiles));
    }
  }, [localFiles, isCloud]);

  useEffect(() => {
    if (isCloud && cloud.title) setTitleDraft(cloud.title);
  }, [isCloud, cloud.title]);

  useEffect(() => {
    if (!isViewer && viewerTestMode) setViewerTestMode(false);
  }, [isViewer, viewerTestMode]);

  useEffect(() => {
    if (!isCloud || cloud.status !== 'ready') return;
    setActivePath((prev) => {
      if (prev && cloud.files.some((f) => f.path === prev)) return prev;
      const firstReal = cloud.files.find((f) => !f.path.endsWith('/.keep'))?.path ?? null;
      if (firstReal) {
        setOpenTabs((tabsPrev) => (tabsPrev.includes(firstReal) ? tabsPrev : [firstReal]));
      }
      return firstReal;
    });
  }, [isCloud, cloud.status, cloud.files]);

  useEffect(() => {
    if (isCloud && cloud.status === 'ready') cloud.focusFile(activePath);
  }, [isCloud, cloud.status, activePath]);

  const tabs = openTabs.filter((p) => files.some((f) => f.path === p));
  useEffect(() => {
    if (activePath && !files.some((f) => f.path === activePath)) {
      setActivePath(tabs[tabs.length - 1] ?? null);
    }
  }, [files, activePath, tabs]);

  const activeFile = files.find((f) => f.path === activePath) ?? null;
  const activeLang = activeFile ? langOf(activeFile.path) : null;
  const activePreview = previewPath && files.some((f) => f.path === previewPath) ? previewPath : null;

  const editorsByFile = {};
  if (isCloud) {
    for (const u of cloud.users) {
      if (!u.activeFile) continue;
      editorsByFile[u.activeFile] ??= [];
      editorsByFile[u.activeFile].push(`${u.name} (${u.role})`);
    }
  }

  const dispatchOp = (op) => {
    if (isReadOnly) return;
    if (isUsingViewerSandbox) setViewerTestFiles((prev) => applyOp(prev, op));
    else if (isCloud) cloud.send(op);
    else setLocalFiles((prev) => applyOp(prev, op));
  };

  const openFile = (path) => {
    setOpenTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
    setActivePath(path);
  };

  const closeTab = (path) => {
    const remaining = tabs.filter((t) => t !== path);
    setOpenTabs(remaining);
    if (activePath === path) setActivePath(remaining[remaining.length - 1] ?? null);
  };

  const handlePathRenamed = (from, to) => {
    const remap = (p) => (p === from || p.startsWith(`${from}/`) ? `${to}${p.slice(from.length)}` : p);
    setOpenTabs((prev) => prev.map(remap));
    if (activePath) setActivePath(remap(activePath));
    if (previewPath) setPreviewPath(remap(previewPath));
  };

  const handlePathDeleted = (path) => {
    const isUnder = (p) => p === path || p.startsWith(`${path}/`);
    const remaining = tabs.filter((t) => !isUnder(t));
    setOpenTabs(remaining);
    if (activePath && isUnder(activePath)) setActivePath(remaining[remaining.length - 1] ?? null);
    if (previewPath && isUnder(previewPath)) setPreviewPath(null);
  };

  const handleTitleSave = async () => {
    const next = titleDraft.trim();
    if (!canManageAccess || !resolvedProjectId || !next || next === cloud.title) {
      setTitleDraft(cloud.title);
      return;
    }
    try {
      await api(`/projects/${resolvedProjectId}`, { method: 'PATCH', body: { title: next } });
      cloud.setTitle(next);
    } catch {
      setTitleDraft(cloud.title);
    }
  };

  const handleRun = async () => {
    if (!activeFile) return;
    const ext = activeFile.path.split('.').pop()?.toLowerCase();
    setPreviewPath(null);
    setRightTab('run');
    setRunning(true);
    setOutput({ stdout: '', stderr: '', status: 'Running...', time: null });
    try {
      const res = await api('/run', { method: 'POST', body: { ext, code: activeFile.content, stdin } });
      setOutput({
        stdout: res.stdout || '',
        stderr: res.stderr || '',
        status: res.status || 'Completed',
        time: res.time,
      });
    } catch (err) {
      setOutput({ stdout: '', stderr: err.message, status: 'Error', time: null });
    } finally {
      setRunning(false);
    }
  };

  if (isCloud && authLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-zinc-950 text-sm text-zinc-400">
        Loading session...
      </div>
    );
  }

  if (needsGuestName) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 text-zinc-100">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const clean = guestInput.trim().slice(0, 40);
            if (!clean) return;
            sessionStorage.setItem(GUEST_NAME_KEY, clean);
            setGuestName(clean);
          }}
          className="w-full max-w-sm rounded-xl border border-zinc-800 bg-zinc-900 p-6 shadow-xl"
        >
          <h1 className="text-base font-semibold text-white">Join Shared Project</h1>
          <p className="mt-1 mb-4 text-xs text-zinc-400">
            Enter your display name so collaborators can see who is online.
          </p>
          <input
            type="text"
            required
            maxLength={40}
            value={guestInput}
            onChange={(e) => setGuestInput(e.target.value)}
            placeholder="Your name (e.g. Alex)"
            className="mb-3 w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="submit"
            className="w-full rounded bg-emerald-600 py-2 text-sm font-medium text-white hover:bg-emerald-500"
          >
            Join Project
          </button>
        </form>
      </div>
    );
  }

  if (isCloud && cloud.status !== 'ready' && cloud.status !== 'reconnecting') {
    const isError = cloud.status !== 'connecting' && cloud.status !== 'idle';
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-zinc-950 text-zinc-200">
        <p className={`text-sm ${isError ? 'text-rose-400' : 'text-zinc-400'}`}>
          {cloud.status === 'connecting' ? 'Connecting to project room...' : cloud.status}
        </p>
        {isError && (
          <Link to={user ? '/dashboard' : '/login'} className="rounded bg-zinc-800 px-3 py-1.5 text-xs hover:bg-zinc-700">
            ← Back to {user ? 'Dashboard' : 'Login'}
          </Link>
        )}
      </div>
    );
  }

  const openCommentsCount = cloud.comments.filter((c) => c.status === 'open').length;

  return (
    <div className="flex h-screen flex-col bg-zinc-950 text-zinc-100">
      <ProjectHeader
        user={user}
        isCloud={isCloud}
        title={cloud.title}
        titleDraft={titleDraft}
        onTitleDraftChange={setTitleDraft}
        onTitleSave={handleTitleSave}
        canEditTitle={Boolean(canManageAccess && resolvedProjectId)}
        activeFile={activeFile}
        activeLang={activeLang}
        canRun={isRunnable(activeFile?.path)}
        running={running}
        onRun={handleRun}
        isHtmlPreviewActive={activePreview === activeFile?.path}
        onTogglePreview={() => {
          setRightTab('run');
          setPreviewPath((prev) => (prev === activeFile.path ? null : activeFile.path));
        }}
        isViewer={isViewer}
        viewerTestMode={viewerTestMode}
        onToggleViewerTestMode={() => {
          if (!isViewer) return;
          if (!viewerTestMode) {
            setViewerTestFiles(cloud.files.map((f) => ({ ...f })));
            setViewerTestMode(true);
          } else {
            setViewerTestMode(false);
            setViewerTestFiles([]);
          }
        }}
        files={files}
        role={cloud.role}
        users={cloud.users}
        canManageAccess={Boolean(canManageAccess && resolvedProjectId)}
        onOpenShare={() => setShowShare(true)}
        serverStatus={serverStatus}
      />

      {isUsingViewerSandbox && (
        <div className="flex items-center justify-between border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs text-amber-300">
          <span>Local Test Mode: your edits run here for testing only and are not saved to the project.</span>
          <button
            type="button"
            onClick={() => setViewerTestFiles(cloud.files.map((f) => ({ ...f })))}
            className="rounded border border-amber-500/40 px-2 py-0.5 hover:bg-amber-500/20"
          >
            Reset to Saved
          </button>
        </div>
      )}

      {isCloud && cloud.status === 'reconnecting' && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs text-amber-300">
          Connection lost — reconnecting to room...
        </div>
      )}

      {isCloud && cloud.notice && (
        <div className="flex items-center justify-between border-b border-rose-500/30 bg-rose-500/10 px-4 py-1.5 text-xs text-rose-300">
          <span>{cloud.notice}</span>
          <button type="button" onClick={cloud.clearNotice} className="px-1.5 hover:text-white">
            ✕
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <ExplorerSidebar
          files={files}
          activePath={activePath}
          isReadOnly={isReadOnly}
          editorsByFile={editorsByFile}
          onOpenFile={openFile}
          onOp={dispatchOp}
          onRenamed={handlePathRenamed}
          onDeleted={handlePathDeleted}
        />

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <EditorTabs tabs={tabs} activePath={activePath} onSelect={setActivePath} onClose={closeTab} />
          <div className="min-h-0 flex-1">
            {activeFile ? (
              <Editor
                path={activeFile.path}
                language={activeLang.monaco}
                value={activeFile.content}
                theme="vs-dark"
                options={{ readOnly: isReadOnly, minimap: { enabled: false }, fontSize: 14, automaticLayout: true }}
                onChange={(value) => {
                  const next = value ?? '';
                  if (next === activeFile.content) return; // avoid echoing remote updates
                  dispatchOp({ type: 'write', path: activeFile.path, content: next });
                }}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-zinc-500">
                Select a file from Explorer or create a new one.
              </div>
            )}
          </div>
        </main>

        <aside className="flex h-72 w-full shrink-0 flex-col border-t border-zinc-800 bg-zinc-900 md:h-auto md:w-88 md:border-t-0 md:border-l">
          {isCloud && (
            <div className="flex border-b border-zinc-800 text-xs">
              <button
                type="button"
                onClick={() => setRightTab('run')}
                className={`flex-1 py-2 font-medium ${
                  rightTab === 'run' ? 'border-b-2 border-emerald-500 text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {activePreview ? 'Preview' : 'Run / Output'}
              </button>
              <button
                type="button"
                onClick={() => setRightTab('comments')}
                className={`flex-1 py-2 font-medium ${
                  rightTab === 'comments' ? 'border-b-2 border-emerald-500 text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Comments{openCommentsCount ? ` (${openCommentsCount})` : ''}
              </button>
              <button
                type="button"
                onClick={() => setRightTab('history')}
                className={`flex-1 py-2 font-medium ${
                  rightTab === 'history' ? 'border-b-2 border-emerald-500 text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                History
              </button>
            </div>
          )}

          {isCloud && rightTab === 'comments' ? (
            <CommentsPanel
              comments={cloud.comments}
              activePath={activePath}
              role={cloud.role}
              currentUserId={user?.id}
              onAdd={cloud.addComment}
              onSetStatus={cloud.setCommentStatus}
              onDelete={cloud.deleteComment}
              onJumpToFile={(p) => files.some((f) => f.path === p) && openFile(p)}
            />
          ) : isCloud && rightTab === 'history' ? (
            <HistoryPanel
              revisions={cloud.revisions}
              role={cloud.role}
              onRestore={cloud.restoreRevision}
              onJumpToFile={(p) => files.some((f) => f.path === p) && openFile(p)}
            />
          ) : activePreview ? (
            <HtmlPreview files={files} htmlPath={activePreview} onClose={() => setPreviewPath(null)} />
          ) : (
            <RunPanel stdin={stdin} onStdinChange={setStdin} output={output} />
          )}
        </aside>
      </div>

      {showShare && canManageAccess && resolvedProjectId && (
        <ShareModal
          projectId={resolvedProjectId}
          shareId={cloud.shareId}
          linkAccess={cloud.linkAccess}
          role={cloud.role}
          collaborators={cloud.collaborators}
          onLinkUpdated={cloud.setLinkAccess}
          onCollaboratorsUpdated={cloud.setCollaborators}
          onClose={() => setShowShare(false)}
        />
      )}
    </div>
  );
}
