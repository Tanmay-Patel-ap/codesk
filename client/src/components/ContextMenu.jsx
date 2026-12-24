import { useEffect } from 'react';

export default function ContextMenu({ menu, items, onClose }) {
  useEffect(() => {
    if (!menu) return;
    const handleKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('click', onClose);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('click', onClose);
      window.removeEventListener('keydown', handleKey);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  // Keep menu inside the viewport if right-clicked near an edge
  const left = Math.min(menu.x, window.innerWidth - 180);
  const top = Math.min(menu.y, window.innerHeight - items.length * 34 - 16);

  return (
    <div
      role="menu"
      style={{ left, top }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-50 min-w-44 rounded-md border border-zinc-700 bg-zinc-900 py-1 shadow-xl"
    >
      {items.map((item, idx) =>
        item.divider ? (
          <div key={idx} className="my-1 border-t border-zinc-800" />
        ) : (
          <button
            key={item.label}
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              item.onClick();
            }}
            className={`flex w-full items-center px-3 py-1.5 text-left text-xs ${
              item.danger
                ? 'text-rose-400 hover:bg-rose-500/15'
                : 'text-zinc-200 hover:bg-zinc-800'
            }`}
          >
            {item.label}
          </button>
        )
      )}
    </div>
  );
}
