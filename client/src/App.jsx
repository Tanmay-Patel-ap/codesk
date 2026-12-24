import { useEffect, useState } from 'react';
import Editor from '@monaco-editor/react';
import { LANGS } from '../../shared/langs.js';
import { api } from './api.js';

const STARTERS = {
  cpp: `#include <iostream>

int main() {
    std::cout << "Hello, Codesk!" << std::endl;
    return 0;
}
`,
  py: `import sys

name = sys.stdin.read().strip() or "Codesk"
print(f"Hello, {name}!")
`,
  java: `class Main {
    public static void main(String[] args) {
        System.out.println("Hello, Codesk!");
    }
}
`,
  js: `console.log("Hello, Codesk!");
`,
  c: `#include <stdio.h>

int main() {
    printf("Hello, Codesk!\\n");
    return 0;
}
`,
  html: `<main class="card">
  <h1>Hello, Codesk!</h1>
  <p>Edit HTML and switch to CSS in the dropdown to style this live.</p>
</main>
`,
  css: `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: #09090b;
  color: #f4f4f5;
  font-family: system-ui, sans-serif;
}

.card {
  padding: 1.5rem 2rem;
  border: 1px solid #27272a;
  border-radius: 0.75rem;
  background: #18181b;
}

h1 {
  margin: 0 0 0.5rem;
  color: #34d399;
}
`,
};

const SELECTABLE_LANGS = Object.entries(LANGS).filter(
  ([ext, cfg]) => cfg.judge0 || ext === 'html' || ext === 'css'
);

export default function App() {
  const [lang, setLang] = useState('cpp');
  const [codeByLang, setCodeByLang] = useState(STARTERS);
  const [stdin, setStdin] = useState('');
  const [output, setOutput] = useState({ stdout: '', stderr: '', status: '', time: null });
  const [running, setRunning] = useState(false);
  const [serverStatus, setServerStatus] = useState('checking...');
  const [srcDoc, setSrcDoc] = useState('');

  const isWebPreview = lang === 'html' || lang === 'css';

  // Verify the Vite /api proxy reaches the Express server on mount
  useEffect(() => {
    api('/status')
      .then((data) => setServerStatus(data.status === 'ok' ? 'connected' : 'error'))
      .catch(() => setServerStatus('offline'));
  }, []);

  // Debounce HTML + CSS preview updates (~250ms) so typing feels smooth
  useEffect(() => {
    const timer = setTimeout(() => {
      setSrcDoc(
        `<!doctype html><html><head><meta charset="UTF-8" /><style>${codeByLang.css ?? ''}</style></head><body>${codeByLang.html ?? ''}</body></html>`
      );
    }, 250);
    return () => clearTimeout(timer);
  }, [codeByLang.html, codeByLang.css]);

  const handleRun = async () => {
    setRunning(true);
    setOutput({ stdout: '', stderr: '', status: 'Running...', time: null });
    try {
      const res = await api('/run', {
        method: 'POST',
        body: { ext: lang, code: codeByLang[lang] ?? '', stdin },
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

  return (
    <div className="flex h-screen flex-col bg-zinc-950 text-zinc-100">
      <header className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-4 py-2">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold tracking-tight text-white">Codesk</span>
          <span className="rounded bg-zinc-800 px-2 py-0.5 text-xs text-zinc-400">v0.2</span>

          <select
            aria-label="Language"
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            className="rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs text-zinc-100 focus:border-blue-500 focus:outline-none"
          >
            {SELECTABLE_LANGS.map(([ext, cfg]) => (
              <option key={ext} value={ext}>
                {cfg.name}
              </option>
            ))}
          </select>

          {!isWebPreview && (
            <button
              type="button"
              onClick={handleRun}
              disabled={running}
              className="rounded bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {running ? 'Running...' : 'Run'}
            </button>
          )}
        </div>

        <span className="text-xs text-zinc-400">
          API:{' '}
          <strong className={serverStatus === 'connected' ? 'text-emerald-400' : 'text-amber-400'}>
            {serverStatus}
          </strong>
        </span>
      </header>

      <div className="flex flex-1 flex-col overflow-hidden md:flex-row">
        <main className="min-h-0 flex-1 overflow-hidden">
          <Editor
            height="100%"
            language={LANGS[lang].monaco}
            value={codeByLang[lang] ?? ''}
            theme="vs-dark"
            options={{
              minimap: { enabled: false },
              fontSize: 14,
              automaticLayout: true,
            }}
            onChange={(value) =>
              setCodeByLang((prev) => ({ ...prev, [lang]: value ?? '' }))
            }
          />
        </main>

        <aside className="flex h-64 w-full flex-col border-t border-zinc-800 bg-zinc-900 md:h-auto md:w-96 md:border-t-0 md:border-l">
          {isWebPreview ? (
            <div className="flex min-h-0 flex-1 flex-col p-3">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-400">Live Preview (HTML + CSS)</span>
                <span className="text-zinc-500">Sandboxed</span>
              </div>
              {/* Never add allow-same-origin alongside allow-scripts */}
              <iframe
                title="HTML and CSS Preview"
                sandbox="allow-scripts"
                srcDoc={srcDoc}
                className="min-h-0 flex-1 rounded border border-zinc-800 bg-white"
              />
            </div>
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
                    <span className="text-zinc-600">Click Run to execute your code.</span>
                  )}
                </pre>
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
