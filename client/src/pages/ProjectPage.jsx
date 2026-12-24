import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import { LANGS, langOf } from '../../../shared/langs.js';
import { applyOp, validPath } from '../../../shared/ops.js';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useProject } from '../useProject.js';
import { buildTree, sortNodes } from '../utils/fileTree.js';
import FileTree from '../components/FileTree.jsx';
import EditorTabs from '../components/EditorTabs.jsx';
import HtmlPreview from '../components/HtmlPreview.jsx';
import ContextMenu from '../components/ContextMenu.jsx';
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

const isRunnable = (path) => {
  if (!path) return false;
  const ext = path.split('.').pop()?.toLowerCase();
  const cfg = LANGS[ext];
  return Boolean(cfg?.codapi || cfg?.wandbox || cfg?.judge0);
};

const parentDirOf = (path) => {
  const idx = path.lastIndexOf('/');
  return idx === -1 ? '' : path.slice(0, idx);
};

export default function ProjectPage({ mode = 'cloud' }) {
  const { id, shareId } = useParams();
  const { user, loading: authLoading } = useAuth();
  const isCloud = mode === 'cloud';

  const [guestName, setGuestName] = useState(() => sessionStorage.getItem(GUEST_NAME_KEY) || '');
  const [guestInput, setGuestInput] = useState('');

  const needsGuestName = isCloud && Boolean(shareId) && !authLoading && !user && !guestName;
  const canJoinCloud = isCloud && !authLoading && !needsGuestName;

  const cloud = useProject({
    projectId: id,
    shareId,
    guestName,
    enabled: canJoinCloud,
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

  const [selectedDir, setSelectedDir] = useState('');
  const [dragPath, setDragPath] = useState(null);
  const [dropTargetPath, setDropTargetPath] = useState(null);
  const [previewPath, setPreviewPath] = useState(null);
  const [rightTab, setRightTab] = useState('run'); // 'run' | 'comments' | 'history'
  const [contextMenu, setContextMenu] = useState(null);
  const [showShare, setShowShare] = useState(false);
  const [stdin, setStdin] = useState('');
  const [output, setOutput] = useState({ stdout: '', stderr: '', status: '', time: null });
  const [running, setRunning] = useState(false);
  const [serverStatus, setServerStatus] = useState('checking...');

  const isViewer = isCloud && cloud.role === 'view';
  const isUsingViewerSandbox = isViewer && viewerTestMode;
  const isReadOnly = isViewer && !viewerTestMode;
  const canManageAccess = isCloud && (cloud.role === 'owner' || cloud.role === 'admin');
  const isOwner = isCloud && cloud.role === 'owner';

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
    if (isCloud && cloud.title) {
      setTitleDraft(cloud.title);
    }
  }, [isCloud, cloud.title]);

  useEffect(() => {
    if (!isViewer && viewerTestMode) {
      setViewerTestMode(false);
    }
  }, [isViewer, viewerTestMode]);

  // Open the first real file once the room finishes syncing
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

  // Tell server which file this user is focused on for per-file presence indicators
  useEffect(() => {
    if (isCloud && cloud.status === 'ready') {
      cloud.focusFile(activePath);
    }
  }, [isCloud, cloud.status, activePath]);

  const tabs = openTabs.filter((p) => files.some((f) => f.path === p));
  const activeFile = files.find((f) => f.path === activePath) ?? null;
  const activeLang = activeFile ? langOf(activeFile.path) : null;
  const activePreview = previewPath && files.some((f) => f.path === previewPath) ? previewPath : null;
  const currentSelectedDir =
    selectedDir && files.some((f) => f.path === selectedDir || f.path.startsWith(`${selectedDir}/`))
      ? selectedDir
      : '';

  // Map active collaborators per file path for Explorer badges
  const editorsByFile = {};
  if (isCloud) {
    for (const u of cloud.users) {
      if (!u.activeFile) continue;
      editorsByFile[u.activeFile] ??= [];
      editorsByFile[u.activeFile].push(`${u.name} (${u.role})`);
    }
  }

  const toggleViewerTestMode = () => {
    if (!isViewer) return;
    if (!viewerTestMode) {
      setViewerTestFiles(cloud.files.map((f) => ({ ...f })));
      setViewerTestMode(true);
    } else {
      setViewerTestMode(false);
      setViewerTestFiles([]);
    }
  };

  const dispatchOp = (op) => {
    if (isReadOnly) return;
    if (isUsingViewerSandbox) {
      setViewerTestFiles((prev) => applyOp(prev, op));
    } else if (isCloud) {
      cloud.send(op);
    } else {
      setLocalFiles((prev) => applyOp(prev, op));
    }
  };

  const openFile = (path) => {
    setOpenTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
    setActivePath(path);
    setSelectedDir(parentDirOf(path));
  };

  const closeTab = (path) => {
    const remaining = tabs.filter((t) => t !== path);
    setOpenTabs(remaining);
    if (activePath === path) {
      setActivePath(remaining[remaining.length - 1] ?? null);
    }
  };

  const askJoinedPath = (promptText, baseDir = '', initial = '') => {
    const raw = prompt(promptText, initial)?.trim();
    if (!raw) return null;
    const clean = raw.replace(/^\/+/, '');
    const full = baseDir ? `${baseDir}/${clean}` : clean;
    if (!validPath(full)) {
      alert('Invalid path. Avoid leading "/", "..", "\\", or empty segments.');
      return null;
    }
    return full;
  };

  const handleNewFile = (baseDir = currentSelectedDir) => {
    if (isReadOnly) return;
    const label = baseDir ? `New file inside "${baseDir}/"` : 'New file path (e.g. src/app.py)';
    const path = askJoinedPath(label, baseDir);
    if (!path) return;
    if (files.some((f) => f.path === path)) {
      alert('A file with that path already exists.');
      return;
    }
    dispatchOp({ type: 'write', path, content: '' });
    openFile(path);
  };

  const handleNewFolder = (baseDir = currentSelectedDir) => {
    if (isReadOnly) return;
    const label = baseDir ? `New folder inside "${baseDir}/"` : 'New folder path (e.g. src/utils)';
    const folder = askJoinedPath(label, baseDir);
    if (!folder) return;
    if (files.some((f) => f.path === folder || f.path.startsWith(`${folder}/`))) {
      alert('A folder or file with that path already exists.');
      return;
    }
    dispatchOp({ type: 'write', path: `${folder}/.keep`, content: '' });
    setSelectedDir(folder);
  };

  const moveOrRenamePath = (from, to) => {
    if (isReadOnly || !to || to === from || !validPath(to)) return;
    if (to === from || to.startsWith(`${from}/`)) return;
    if (files.some((f) => f.path === to || f.path.startsWith(`${to}/`))) {
      alert(`"${to}" already exists.`);
      return;
    }
    const remap = (p) => (p === from || p.startsWith(from + '/') ? to + p.slice(from.length) : p);
    dispatchOp({ type: 'rename', from, to });
    setOpenTabs((prev) => prev.map(remap));
    if (activePath) setActivePath(remap(activePath));
    if (previewPath) setPreviewPath(remap(previewPath));
    if (selectedDir) setSelectedDir(remap(selectedDir));
  };

  const handleRename = (from) => {
    const to = askJoinedPath('Rename / move to path', '', from);
    moveOrRenamePath(from, to);
  };

  const handleDelete = (path) => {
    if (isReadOnly || !confirm(`Delete "${path}"?`)) return;
    const isUnder = (p) => p === path || p.startsWith(path + '/');
    dispatchOp({ type: 'delete', path });
    const remaining = tabs.filter((t) => !isUnder(t));
    setOpenTabs(remaining);
    if (activePath && isUnder(activePath)) {
      setActivePath(remaining[remaining.length - 1] ?? null);
    }
    if (previewPath && isUnder(previewPath)) {
      setPreviewPath(null);
    }
    if (selectedDir && isUnder(selectedDir)) {
      setSelectedDir('');
    }
  };

  const handleDragStartNode = (e, node) => {
    if (isReadOnly) return;
    setDragPath(node.path);
    e.dataTransfer.setData('text/plain', node.path);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDropOnTarget = (e, targetDir) => {
    if (isReadOnly) return;
    const source = dragPath || e.dataTransfer.getData('text/plain');
    setDragPath(null);
    setDropTargetPath(null);
    if (!source || parentDirOf(source) === targetDir) return;
    const name = source.split('/').pop();
    moveOrRenamePath(source, targetDir ? `${targetDir}/${name}` : name);
  };

  const handleTitleSave = async () => {
    const next = titleDraft.trim();
    if (!canManageAccess || !id || !next || next === cloud.title) {
      setTitleDraft(cloud.title);
      return;
    }
    try {
      await api(`/projects/${id}`, { method: 'PATCH', body: { title: next } });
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
      const res = await api('/run', {
        method: 'POST',
        body: { ext, code: activeFile.content, stdin },
      });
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

  const openTreeMenu = (e, node) => {
    if (isReadOnly) {
      e.preventDefault();
      return;
    }
    setContextMenu({ x: e.clientX, y: e.clientY, node });
  };

  const openRootMenu = (e) => {
    e.preventDefault();
    if (isReadOnly) return;
    setSelectedDir('');
    setContextMenu({ x: e.clientX, y: e.clientY, node: null });
  };

  const getMenuItems = () => {
    if (!contextMenu || isReadOnly) return [];
    const { node } = contextMenu;
    if (!node) {
      return [
        { label: 'New File...', onClick: () => handleNewFile('') },
        { label: 'New Folder...', onClick: () => handleNewFolder('') },
      ];
    }
    if (node.isFile) {
      return [
        { label: 'Open', onClick: () => openFile(node.path) },
        { divider: true },
        { label: 'Rename', onClick: () => handleRename(node.path) },
        { label: 'Delete', danger: true, onClick: () => handleDelete(node.path) },
      ];
    }
    return [
      { label: 'New File...', onClick: () => handleNewFile(node.path) },
      { label: 'New Folder...', onClick: () => handleNewFolder(node.path) },
      { divider: true },
      { label: 'Rename', onClick: () => handleRename(node.path) },
      { label: 'Delete', danger: true, onClick: () => handleDelete(node.path) },
    ];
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
          <Link
            to={user ? '/dashboard' : '/login'}
            className="rounded bg-zinc-800 px-3 py-1.5 text-xs hover:bg-zinc-700"
          >
            ← Back to {user ? 'Dashboard' : 'Login'}
          </Link>
        )}
      </div>
    );
  }

  const treeNodes = sortNodes(buildTree(files).children);
  const openCommentsCount = cloud.comments.filter((c) => c.status === 'open').length;

  return (
    <div className="flex h-screen flex-col bg-zinc-950 text-zinc-100">
      <header className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-4 py-2">
        <div className="flex items-center gap-3">
          <Link
            to={user ? '/dashboard' : '/login'}
            className="text-xs text-zinc-400 hover:text-white"
          >
            ← {user ? 'Dashboard' : 'Sign In'}
          </Link>
          <span className="text-zinc-700">|</span>

          {canManageAccess && id ? (
            <input
              aria-label="Project title"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={handleTitleSave}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              maxLength={100}
              className="w-40 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-semibold text-white hover:border-zinc-700 focus:border-zinc-600 focus:bg-zinc-950 focus:outline-none"
            />
          ) : (
            <span className="text-sm font-semibold tracking-tight text-white">
              {isCloud ? cloud.title || 'Shared Project' : 'Local Scratchpad'}
            </span>
          )}

          {activeLang && (
            <span className="rounded border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300">
              {activeLang.name}
            </span>
          )}

          {activeFile && isRunnable(activeFile.path) && (
            <button
              type="button"
              onClick={handleRun}
              disabled={running}
              className="rounded bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {running ? 'Running...' : 'Run'}
            </button>
          )}

          {activeFile?.path.endsWith('.html') && (
            <button
              type="button"
              onClick={() => {
                setRightTab('run');
                setPreviewPath((prev) => (prev === activeFile.path ? null : activeFile.path));
              }}
              className="rounded bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-500"
            >
              {activePreview === activeFile.path ? 'Hide Preview' : 'Preview HTML'}
            </button>
          )}

          {isViewer && (
            <button
              type="button"
              onClick={toggleViewerTestMode}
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
          {isCloud && (
            <>
              <span className="rounded bg-zinc-800 px-2 py-0.5 text-zinc-300">
                {cloud.role}
              </span>
              <span
                title={cloud.users.map((u) => `${u.name} [${u.role}]`).join(', ')}
                className="max-w-52 truncate text-emerald-400"
              >
                ● {cloud.users.length} online
                {cloud.users.length ? `: ${cloud.users.map((u) => u.name).join(', ')}` : ''}
              </span>
              {canManageAccess && id && (
                <button
                  type="button"
                  onClick={() => setShowShare(true)}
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

      {isUsingViewerSandbox && (
        <div className="flex items-center justify-between border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs text-amber-300">
          <span>
            Local Test Mode: your edits run here for testing only and are not saved to the project.
          </span>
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
        <aside className="flex w-full shrink-0 flex-col border-b border-zinc-800 bg-zinc-900 md:w-56 md:border-r md:border-b-0">
          <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-2">
            <span
              title={currentSelectedDir ? `Target: ${currentSelectedDir}/` : 'Target: root'}
              className="truncate text-xs font-semibold tracking-wider text-zinc-400 uppercase"
            >
              {currentSelectedDir ? `📁 ${currentSelectedDir.split('/').pop()}` : 'Explorer'}
            </span>
            {!isReadOnly && (
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => handleNewFile()}
                  title={currentSelectedDir ? `New file in ${currentSelectedDir}/` : 'New file at root'}
                  className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-200 hover:bg-zinc-700"
                >
                  + File
                </button>
                <button
                  type="button"
                  onClick={() => handleNewFolder()}
                  title={currentSelectedDir ? `New folder in ${currentSelectedDir}/` : 'New folder at root'}
                  className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-200 hover:bg-zinc-700"
                >
                  + Dir
                </button>
              </div>
            )}
          </div>

          <div
            onClick={() => setSelectedDir('')}
            onContextMenu={openRootMenu}
            onDragOver={(e) => {
              if (isReadOnly) return;
              e.preventDefault();
              setDropTargetPath('__root__');
            }}
            onDragLeave={() => setDropTargetPath((p) => (p === '__root__' ? null : p))}
            onDrop={(e) => {
              e.preventDefault();
              handleDropOnTarget(e, '');
            }}
            className={`min-h-0 flex-1 overflow-y-auto p-2 ${
              dropTargetPath === '__root__' ? 'ring-1 ring-emerald-500/60 ring-inset' : ''
            }`}
          >
            {treeNodes.length ? (
              treeNodes.map((node) => (
                <FileTree
                  key={node.path}
                  node={node}
                  activePath={activePath}
                  selectedDir={currentSelectedDir}
                  menuTargetPath={contextMenu?.node?.path ?? null}
                  dropTargetPath={dropTargetPath}
                  editorsByFile={editorsByFile}
                  onOpen={openFile}
                  onSelectFolder={(dir) => setSelectedDir(dir)}
                  onContextMenu={openTreeMenu}
                  onDragStartNode={handleDragStartNode}
                  onDragOverFolder={(dir) => !isReadOnly && setDropTargetPath(dir)}
                  onDragLeaveFolder={(dir) => setDropTargetPath((p) => (p === dir ? null : p))}
                  onDropOnFolder={handleDropOnTarget}
                />
              ))
            ) : (
              <p className="px-2 py-1 text-xs text-zinc-500">
                {isReadOnly ? 'Empty project.' : 'No files yet. Click + File or + Dir (or right-click).'}
              </p>
            )}
          </div>
        </aside>

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <EditorTabs
            tabs={tabs}
            activePath={activePath}
            onSelect={setActivePath}
            onClose={closeTab}
          />
          <div className="min-h-0 flex-1">
            {activeFile ? (
              <Editor
                path={activeFile.path}
                language={activeLang.monaco}
                value={activeFile.content}
                theme="vs-dark"
                options={{
                  readOnly: isReadOnly,
                  minimap: { enabled: false },
                  fontSize: 14,
                  automaticLayout: true,
                }}
                onChange={(value) => {
                  const next = value ?? '';
                  if (next === activeFile.content) return; // guard against echoing remote updates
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
                  rightTab === 'run'
                    ? 'border-b-2 border-emerald-500 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {activePreview ? 'Preview' : 'Run / Output'}
              </button>
              <button
                type="button"
                onClick={() => setRightTab('comments')}
                className={`flex-1 py-2 font-medium ${
                  rightTab === 'comments'
                    ? 'border-b-2 border-emerald-500 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Comments{openCommentsCount ? ` (${openCommentsCount})` : ''}
              </button>
              <button
                type="button"
                onClick={() => setRightTab('history')}
                className={`flex-1 py-2 font-medium ${
                  rightTab === 'history'
                    ? 'border-b-2 border-emerald-500 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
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
              onJumpToFile={(p) => {
                if (files.some((f) => f.path === p)) openFile(p);
              }}
            />
          ) : isCloud && rightTab === 'history' ? (
            <HistoryPanel
              revisions={cloud.revisions}
              role={cloud.role}
              onRestore={cloud.restoreRevision}
              onJumpToFile={(p) => {
                if (files.some((f) => f.path === p)) openFile(p);
              }}
            />
          ) : activePreview ? (
            <HtmlPreview
              files={files}
              htmlPath={activePreview}
              onClose={() => setPreviewPath(null)}
            />
          ) : (
            <>
              <div className="flex flex-col border-b border-zinc-800 p-3">
                <label htmlFor="stdin-input" className="mb-1.5 text-xs font-medium text-zinc-400">
                  Standard Input (stdin)
                </label>
                <textarea
                  id="stdin-input"
                  rows={4}
                  value={stdin}
                  onChange={(e) => setStdin(e.target.value)}
                  placeholder="Optional program input..."
                  className="w-full resize-none rounded border border-zinc-800 bg-zinc-950 p-2 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex min-h-0 flex-1 flex-col p-3">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-400">Output</span>
                  {output.status && (
                    <span className={output.stderr ? 'text-rose-400' : 'text-emerald-400'}>
                      {output.status}
                      {output.time != null ? ` · ${output.time}s` : ''}
                    </span>
                  )}
                </div>
                <pre className="min-h-0 flex-1 overflow-auto rounded border border-zinc-800 bg-zinc-950 p-2 font-mono text-xs whitespace-pre-wrap">
                  {output.stdout && <span className="text-zinc-100">{output.stdout}</span>}
                  {output.stderr && (
                    <span className="text-rose-400">
                      {output.stdout ? '\n' : ''}
                      {output.stderr}
                    </span>
                  )}
                  {!output.stdout && !output.stderr && (
                    <span className="text-zinc-600">
                      Click Run on a code file, or Preview HTML on an .html file.
                    </span>
                  )}
                </pre>
              </div>
            </>
          )}
        </aside>
      </div>

      <ContextMenu
        menu={contextMenu}
        items={getMenuItems()}
        onClose={() => setContextMenu(null)}
      />

      {showShare && canManageAccess && id && (
        <ShareModal
          projectId={id}
          shareId={cloud.shareId}
          linkAccess={cloud.linkAccess}
          role={cloud.role}
          collaborators={cloud.collaborators}
          onLinkUpdated={(next) => cloud.setLinkAccess(next)}
          onCollaboratorsUpdated={(next) => cloud.setCollaborators(next)}
          onClose={() => setShowShare(false)}
        />
      )}
    </div>
  );
}
