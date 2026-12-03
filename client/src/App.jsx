import { useEffect, useState } from 'react';
import Editor from '@monaco-editor/react';

const STARTER_CODE = `// Welcome to Codesk (v0.1)
#include <iostream>

int main() {
    std::cout << "Hello, Codesk!" << std::endl;
    return 0;
}
`;

export default function App() {
  const [code, setCode] = useState(STARTER_CODE);
  const [serverStatus, setServerStatus] = useState('checking...');

  // Verify the Vite /api proxy reaches the Express server on mount
  useEffect(() => {
    fetch('/api/status')
      .then((res) => res.json())
      .then((data) => setServerStatus(data.status === 'ok' ? 'connected' : 'error'))
      .catch(() => setServerStatus('offline'));
  }, []);

  return (
    <div className="flex h-screen flex-col bg-zinc-950 text-zinc-100">
      <header className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-4 py-2">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold tracking-tight text-white">Codesk</span>
          <span className="rounded bg-zinc-800 px-2 py-0.5 text-xs text-zinc-400">v0.1</span>
        </div>
        <span className="text-xs text-zinc-400">
          API:{' '}
          <strong className={serverStatus === 'connected' ? 'text-emerald-400' : 'text-amber-400'}>
            {serverStatus}
          </strong>
        </span>
      </header>

      <main className="flex-1 overflow-hidden">
        <Editor
          height="100%"
          defaultLanguage="cpp"
          value={code}
          theme="vs-dark"
          options={{
            minimap: { enabled: false },
            fontSize: 14,
            automaticLayout: true,
          }}
          onChange={(value) => setCode(value ?? '')}
        />
      </main>
    </div>
  );
}
