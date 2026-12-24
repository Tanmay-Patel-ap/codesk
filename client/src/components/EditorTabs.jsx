export default function EditorTabs({ tabs, activePath, onSelect, onClose }) {
  if (!tabs.length) return null;

  return (
    <div className="flex overflow-x-auto border-b border-zinc-800 bg-zinc-900">
      {tabs.map((path) => {
        const isActive = path === activePath;
        const label = path.split('/').pop();
        return (
          <div
            key={path}
            title={path}
            onClick={() => onSelect(path)}
            className={`flex cursor-pointer items-center gap-2 border-r border-zinc-800 px-3 py-1.5 text-xs ${
              isActive
                ? 'border-t-2 border-t-emerald-500 bg-zinc-950 font-medium text-white'
                : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200'
            }`}
          >
            <span>{label}</span>
            <button
              type="button"
              aria-label={`Close ${label}`}
              onClick={(e) => {
                e.stopPropagation();
                onClose(path);
              }}
              className="rounded px-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
