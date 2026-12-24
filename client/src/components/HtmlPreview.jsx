import { useEffect, useState } from 'react';
import { buildPreview } from '../utils/htmlPreview.js';

export default function HtmlPreview({ files, htmlPath, onClose }) {
  const [srcDoc, setSrcDoc] = useState('');

  // Debounce srcDoc updates (~250ms) so live edits don't thrash the iframe
  useEffect(() => {
    const timer = setTimeout(() => {
      setSrcDoc(buildPreview(files, htmlPath));
    }, 250);
    return () => clearTimeout(timer);
  }, [files, htmlPath]);

  return (
    <div className="flex min-h-0 flex-1 flex-col p-3">
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className="truncate font-medium text-zinc-400">Preview: {htmlPath}</span>
        <button
          type="button"
          onClick={onClose}
          className="rounded px-1.5 py-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
        >
          Close
        </button>
      </div>
      {/* Never combine allow-same-origin with allow-scripts */}
      <iframe
        title={`Preview ${htmlPath}`}
        sandbox="allow-scripts"
        srcDoc={srcDoc}
        className="min-h-0 flex-1 rounded border border-zinc-800 bg-white"
      />
    </div>
  );
}
