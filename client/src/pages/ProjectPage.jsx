import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import { LANGS, langOf } from '../../../shared/langs.js';
import { applyOp, validPath } from '../../../shared/ops.js';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { buildTree, sortNodes } from '../utils/fileTree.js';
import FileTree from '../components/FileTree.jsx';
import EditorTabs from '../components/EditorTabs.jsx';
import HtmlPreview from '../components/HtmlPreview.jsx';
import ContextMenu from '../components/ContextMenu.jsx';

const LOCAL_KEY = 'codesk_workspace_v03';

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
  const { id } = useParams();
  const { user } = useAuth();
  const isCloud = mode === 'cloud';

  const [title, setTitle] = useState(isCloud ? 'Loading...' : 'Local Scratchpad');
  const [files, setFiles] = useState(() => (isCloud ? [] : loadLocalFiles()));
  const [openTabs, setOpenTabs] = useState(() =>
    isCloud ? [] : [loadLocalFiles()[0]?.path].filter(Boolean)
  );
  const [activePath, setActivePath] = useState(() =>
    isCloud ? null : (loadLocalFiles()[0]?.path ?? null)
  );
  const [loadingProject, setLoadingProject] = useState(isCloud);
  const [loadError, setLoadError] = useState('');
  const [saveState, setSaveState] = useState('');

  const [selectedDir, setSelectedDir] = useState('');
  const [dragPath, setDragPath] = useState(null);
  const [dropTargetPath, setDropTargetPath] = useState(null);
  const [previewPath, setPreviewPath] = useState(null);
  const [contextMenu, setContextMenu] = useState(null);
  const [stdin, setStdin] = useState('');
  const [output, setOutput] = useState({ stdout: '', stderr: '', status: '', time: null });
  const [running, setRunning] = useState(false);
  const [serverStatus, setServerStatus] = useState('checking...');
  const skipFirstAutosave = useRef(true);

  useEffect(() => {
    api('/status')
      .then((data) => setServerStatus(data.status === 'ok' ? 'connected' : 'error'))
      .catch(() => setServerStatus('offline'));
  }, []);

  // Load cloud project from MongoDB when visiting /project/:id
  useEffect(() => {
    if (!isCloud) return;
    let cancelled = false;
    skipFirstAutosave.current = true;
    setLoadingProject(true);
    setLoadError('');

    api(`/projects/${id}`)
      .then((project) => {
        if (cancelled) return;
        const loaded = project.files || [];
        const firstReal = loaded.find((f) => !f.path.endsWith('/.keep'))?.path ?? null;
        setTitle(project.title || 'Untitled');
        setFiles(loaded);
        setOpenTabs(firstReal ? [firstReal] : []);
        setActivePath(firstReal);
        setSaveState('Saved');
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingProject(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, isCloud]);

  // Persist local scratchpad or debounced autosave (~1200ms) for cloud projects
  useEffect(() => {
    if (!isCloud) {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(files));
      return;
    }
    if (loadingProject || loadError) return;
    if (skipFirstAutosave.current) {
      skipFirstAutosave.current = false;
      return;
    }

    setSaveState('Unsaved');
    const timer = setTimeout(async () => {
      setSaveState('Saving...');
      try {
        await api(`/projects/${id}`, { method: 'PUT', body: { title, files } });
        setSaveState('Saved');
      } catch (err) {
        setSaveState(`Save error: ${err.message}`);
      }
    }, 1200);
    return () => clearTimeout(timer);
  }, [files, title, id, isCloud, loadingProject, loadError]);

  const handleManualSave = async () => {
    if (!isCloud) return;
    setSaveState('Saving...');
    try {
      await api(`/projects/${id}`, { method: 'PUT', body: { title, files } });
      setSaveState('Saved');
    } catch (err) {
      setSaveState(`Save error: ${err.message}`);
    }
  };

  const tabs = openTabs.filter((p) => files.some((f) => f.path === p));
  const activeFile = files.find((f) => f.path === activePath) ?? null;
  const activeLang = activeFile ? langOf(activeFile.path) : null;
  const activePreview = previewPath && files.some((f) => f.path === previewPath) ? previewPath : null;
  const currentSelectedDir =
    selectedDir && files.some((f) => f.path === selectedDir || f.path.startsWith(`${selectedDir}/`))
      ? selectedDir
      : '';

  const dispatchOp = (op) => setFiles((prev) => applyOp(prev, op));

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
    if (!to || to === from || !validPath(to)) return;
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
    if (!confirm(`Delete "${path}"?`)) return;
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
    setDragPath(node.path);
    e.dataTransfer.setData('text/plain', node.path);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDropOnTarget = (e, targetDir) => {
    const source = dragPath || e.dataTransfer.getData('text/plain');
    setDragPath(null);
    setDropTargetPath(null);
    if (!source || parentDirOf(source) === targetDir) return;
    const name = source.split('/').pop();
    moveOrRenamePath(source, targetDir ? `${targetDir}/${name}` : name);
  };

  const handleRun = async () => {
    if (!activeFile) return;
    const ext = activeFile.path.split('.').pop()?.toLowerCase();
    setPreviewPath(null);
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
    setContextMenu({ x: e.clientX, y: e.clientY, node });
  };

  const openRootMenu = (e) => {
    e.preventDefault();
    setSelectedDir('');
    setContextMenu({ x: e.clientX, y: e.clientY, node: null });
  };

  const getMenuItems = () => {
    if (!contextMenu) return [];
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

  if (loadingProject) {
    return (
      <div className="flex h-screen items-center justify-center bg-zinc-950 text-sm text-zinc-400">
        Loading project...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-zinc-950 text-zinc-200">
        <p className="text-sm text-rose-400">{loadError}</p>
        <Link to="/dashboard" className="rounded bg-zinc-800 px-3 py-1.5 text-xs hover:bg-zinc-700">
          ← Back to Dashboard
        </Link>
      </div>
    );
  }

  const treeNodes = sortNodes(buildTree(files).children);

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
          {isCloud ? (
            <input
              aria-label="Project title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
              className="w-44 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-semibold text-white hover:border-zinc-700 focus:border-zinc-600 focus:bg-zinc-950 focus:outline-none"
            />
          ) : (
            <span className="text-sm font-semibold tracking-tight text-white">Local Scratchpad</span>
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
              onClick={() =>
                setPreviewPath((prev) => (prev === activeFile.path ? null : activeFile.path))
              }
              className="rounded bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-500"
            >
              {activePreview === activeFile.path ? 'Hide Preview' : 'Preview HTML'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs">
          {isCloud && (
            <>
              <span className={saveState.startsWith('Save error') ? 'text-rose-400' : 'text-zinc-400'}>
                {saveState}
              </span>
              <button
                type="button"
                onClick={handleManualSave}
                className="rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-zinc-200 hover:bg-zinc-700"
              >
                Save
              </button>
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

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="flex w-full shrink-0 flex-col border-b border-zinc-800 bg-zinc-900 md:w-56 md:border-r md:border-b-0">
          <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-2">
            <span
              title={currentSelectedDir ? `Target: ${currentSelectedDir}/` : 'Target: root'}
              className="truncate text-xs font-semibold tracking-wider text-zinc-400 uppercase"
            >
              {currentSelectedDir ? `📁 ${currentSelectedDir.split('/').pop()}` : 'Explorer'}
            </span>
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
          </div>

          <div
            onClick={() => setSelectedDir('')}
            onContextMenu={openRootMenu}
            onDragOver={(e) => {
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
                  onOpen={openFile}
                  onSelectFolder={(dir) => setSelectedDir(dir)}
                  onContextMenu={openTreeMenu}
                  onDragStartNode={handleDragStartNode}
                  onDragOverFolder={(dir) => setDropTargetPath(dir)}
                  onDragLeaveFolder={(dir) => setDropTargetPath((p) => (p === dir ? null : p))}
                  onDropOnFolder={handleDropOnTarget}
                />
              ))
            ) : (
              <p className="px-2 py-1 text-xs text-zinc-500">
                No files yet. Click + File or + Dir (or right-click).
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
                  minimap: { enabled: false },
                  fontSize: 14,
                  automaticLayout: true,
                }}
                onChange={(value) =>
                  dispatchOp({ type: 'write', path: activeFile.path, content: value ?? '' })
                }
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-zinc-500">
                Select a file from Explorer or create a new one.
              </div>
            )}
          </div>
        </main>

        <aside className="flex h-64 w-full shrink-0 flex-col border-t border-zinc-800 bg-zinc-900 md:h-auto md:w-88 md:border-t-0 md:border-l">
          {activePreview ? (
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
    </div>
  );
}
