import { sortNodes } from '../utils/fileTree.js';

export default function FileTree({
  node,
  activePath,
  selectedDir,
  menuTargetPath,
  dropTargetPath,
  editorsByFile = {},
  onOpen,
  onSelectFolder,
  onContextMenu,
  onDragStartNode,
  onDragOverFolder,
  onDragLeaveFolder,
  onDropOnFolder,
}) {
  if (node.name === '.keep') return null;

  const isMenuTarget = menuTargetPath === node.path;

  if (node.isFile) {
    const isActive = activePath === node.path;
    const activeNames = editorsByFile[node.path] || [];
    return (
      <div
        draggable
        onClick={(e) => {
          e.stopPropagation();
          onOpen(node.path);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onContextMenu(e, node);
        }}
        onDragStart={(e) => {
          e.stopPropagation();
          onDragStartNode(e, node);
        }}
        className={`flex cursor-pointer items-center justify-between gap-1.5 rounded px-2 py-1 text-xs select-none ${
          isActive
            ? 'bg-zinc-800 font-medium text-white'
            : isMenuTarget
              ? 'bg-zinc-800/80 text-white ring-1 ring-blue-500/60'
              : 'text-zinc-300 hover:bg-zinc-800/60'
        }`}
      >
        <span className="truncate">{node.name}</span>
        {activeNames.length > 0 && (
          <span
            title={`Active: ${activeNames.join(', ')}`}
            className="shrink-0 rounded bg-emerald-500/15 px-1 text-[10px] text-emerald-300"
          >
            ● {activeNames.length}
          </span>
        )}
      </div>
    );
  }

  const isSelected = selectedDir === node.path;
  const isDropTarget = dropTargetPath === node.path;

  return (
    <details open className="select-none">
      <summary
        draggable
        onClick={(e) => {
          e.stopPropagation();
          onSelectFolder(node.path);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onSelectFolder(node.path);
          onContextMenu(e, node);
        }}
        onDragStart={(e) => {
          e.stopPropagation();
          onDragStartNode(e, node);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onDragOverFolder(node.path);
        }}
        onDragLeave={(e) => {
          e.stopPropagation();
          onDragLeaveFolder(node.path);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onDropOnFolder(e, node.path);
        }}
        className={`flex cursor-pointer items-center gap-1.5 rounded px-2 py-1 text-xs font-medium ${
          isDropTarget
            ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500'
            : isSelected
              ? 'bg-zinc-800 text-white ring-1 ring-blue-500/50'
              : isMenuTarget
                ? 'bg-zinc-800/80 text-white ring-1 ring-blue-500/60'
                : 'text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200'
        }`}
      >
        <span className="truncate">📁 {node.name}</span>
      </summary>
      <div className="ml-3 border-l border-zinc-800 pl-2">
        {sortNodes(node.children).map((child) => (
          <FileTree
            key={child.path}
            node={child}
            activePath={activePath}
            selectedDir={selectedDir}
            menuTargetPath={menuTargetPath}
            dropTargetPath={dropTargetPath}
            editorsByFile={editorsByFile}
            onOpen={onOpen}
            onSelectFolder={onSelectFolder}
            onContextMenu={onContextMenu}
            onDragStartNode={onDragStartNode}
            onDragOverFolder={onDragOverFolder}
            onDragLeaveFolder={onDragLeaveFolder}
            onDropOnFolder={onDropOnFolder}
          />
        ))}
      </div>
    </details>
  );
}
