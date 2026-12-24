export default function RunPanel({ stdin, onStdinChange, output }) {
  return (
    <>
      <div className="flex flex-col border-b border-zinc-800 p-3">
        <label htmlFor="stdin-input" className="mb-1.5 text-xs font-medium text-zinc-400">
          Standard Input (stdin)
        </label>
        <textarea
          id="stdin-input"
          rows={4}
          value={stdin}
          onChange={(e) => onStdinChange(e.target.value)}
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
  );
}
