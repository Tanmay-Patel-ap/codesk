import { useState } from 'react';
import { validPath } from '../../../shared/ops.js';
import { buildTree, sortNodes } from '../utils/fileTree.js';
import ContextMenu from './ContextMenu.jsx';
import FileTree from './FileTree.jsx';

function parentDirOf(path) {
  const idx = path.lastIndexOf('/');
  return idx === -1 ? '' : path.slice(0, idx);
}

function askJoinedPath(promptText, baseDir = '', initial = '') {
  const raw = prompt(promptText, initial)?.trim();
  if (!raw) return null;
  const full = baseDir ? `${baseDir}/${raw.replace(/^\/+/, '')}` : raw.replace(/^\/+/, '');
  if (!validPath(full)) {
    alert('Invalid path. Avoid leading "/", "..", "\\", or empty segments.');
    return null;
  }
  return full;
}

export default function ExplorerSidebar({
  files,
  activePath,
  isReadOnly,
  editorsByFile,
  onOpenFile,
  onOp,
  onRenamed,
  onDeleted,
}) {
  const [selectedDir, setSelectedDir] = useState('');
  const [dragPath, setDragPath] = useState(null);
  const [dropTargetPath, setDropTargetPath] = useState(null);
  const [contextMenu, setContextMenu] = useState(null);

  const currentDir =
    selectedDir && files.some((f) => f.path === selectedDir || f.path.startsWith(`${selectedDir}/`))
      ? selectedDir
      : '';

  const treeNodes = sortNodes(buildTree(files).children);

  const handleNewFile = (baseDir = currentDir) => {
    if (isReadOnly) return;
    const label = baseDir ? `New file inside "${baseDir}/"` : 'New file path (e.g. src/app.py)';
    const path = askJoinedPath(label, baseDir);
    if (!path) return;
    if (files.some((f) => f.path === path)) {
      alert('A file with that path already exists.');
      return;
    }
    onOp({ type: 'write', path, content: '' });
    onOpenFile(path);
    setSelectedDir(parentDirOf(path));
  };

  const handleNewFolder = (baseDir = currentDir) => {
    if (isReadOnly) return;
    const label = baseDir ? `New folder inside "${baseDir}/"` : 'New folder path (e.g. src/utils)';
    const folder = askJoinedPath(label, baseDir);
    if (!folder) return;
    if (files.some((f) => f.path === folder || f.path.startsWith(`${folder}/`))) {
      alert('A folder or file with that path already exists.');
      return;
    }
    onOp({ type: 'write', path: `${folder}/.keep`, content: '' });
    setSelectedDir(folder);
  };

  const moveOrRenamePath = (from, to) => {
    if (isReadOnly || !to || !validPath(to)) return;
    if (to === from || to.startsWith(`${from}/`)) return;
    if (files.some((f) => f.path === to || f.path.startsWith(`${to}/`))) {
      alert(`"${to}" already exists.`);
      return;
    }
    onOp({ type: 'rename', from, to });
    onRenamed(from, to);
    if (selectedDir) {
      const next =
        selectedDir === from || selectedDir.startsWith(`${from}/`)
          ? `${to}${selectedDir.slice(from.length)}`
          : selectedDir;
      setSelectedDir(next);
    }
  };

  const handleDelete = (path) => {
    if (isReadOnly || !confirm(`Delete "${path}"?`)) return;
    onOp({ type: 'delete', path });
    onDeleted(path);
    if (selectedDir && (selectedDir === path || selectedDir.startsWith(`${path}/`))) {
      setSelectedDir('');
    }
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

  const getMenuItems = () => {
    if (!contextMenu || isReadOnly) return [];
    const { node } = contextMenu;
    if (!node) {
      return [
        { label: 'New File...', onClick: () => handleNewFile('') },
        { label: 'New Folder...', onClick: () => handleNewFolder('') },
      ];
    }
    const rename = () => {
      const to = askJoinedPath('Rename / move to path', '', node.path);
      moveOrRenamePath(node.path, to);
    };
    if (node.isFile) {
      return [
        { label: 'Open', onClick: () => { onOpenFile(node.path); setSelectedDir(parentDirOf(node.path)); } },
        { divider: true },
        { label: 'Rename', onClick: rename },
        { label: 'Delete', danger: true, onClick: () => handleDelete(node.path) },
      ];
    }
    return [
      { label: 'New File...', onClick: () => handleNewFile(node.path) },
      { label: 'New Folder...', onClick: () => handleNewFolder(node.path) },
      { divider: true },
      { label: 'Rename', onClick: rename },
      { label: 'Delete', danger: true, onClick: () => handleDelete(node.path) },
    ];
  };

  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-zinc-800 bg-zinc-900 md:w-56 md:border-r md:border-b-0">
      <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-2">
        <span
          title={currentDir ? `Target: ${currentDir}/` : 'Target: root'}
          className="truncate text-xs font-semibold tracking-wider text-zinc-400 uppercase"
        >
          {currentDir ? `📁 ${currentDir.split('/').pop()}` : 'Explorer'}
        </span>
        {!isReadOnly && (
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => handleNewFile()}
              title={currentDir ? `New file in ${currentDir}/` : 'New file at root'}
              className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-200 hover:bg-zinc-700"
            >
              + File
            </button>
            <button
              type="button"
              onClick={() => handleNewFolder()}
              title={currentDir ? `New folder in ${currentDir}/` : 'New folder at root'}
              className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-200 hover:bg-zinc-700"
            >
              + Dir
            </button>
          </div>
        )}
      </div>

      <div
        onClick={() => setSelectedDir('')}
        onContextMenu={(e) => {
          e.preventDefault();
          if (isReadOnly) return;
          setSelectedDir('');
          setContextMenu({ x: e.clientX, y: e.clientY, node: null });
        }}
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
              selectedDir={currentDir}
              menuTargetPath={contextMenu?.node?.path ?? null}
              dropTargetPath={dropTargetPath}
              editorsByFile={editorsByFile}
              onOpen={(p) => {
                onOpenFile(p);
                setSelectedDir(parentDirOf(p));
              }}
              onSelectFolder={setSelectedDir}
              onContextMenu={(e, nodeTarget) => {
                if (isReadOnly) {
                  e.preventDefault();
                  return;
                }
                setContextMenu({ x: e.clientX, y: e.clientY, node: nodeTarget });
              }}
              onDragStartNode={(e, nodeTarget) => {
                if (isReadOnly) return;
                setDragPath(nodeTarget.path);
                e.dataTransfer.setData('text/plain', nodeTarget.path);
                e.dataTransfer.effectAllowed = 'move';
              }}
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

      <ContextMenu
        menu={contextMenu}
        items={getMenuItems()}
        onClose={() => setContextMenu(null)}
      />
    </aside>
  );
}
