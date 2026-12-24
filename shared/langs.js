// Maps file extensions to Monaco modes and remote runner IDs (Codapi, Wandbox, Judge0).
export const LANGS = {
  cpp:  { name: 'C++',        monaco: 'cpp',        judge0: 54, wandbox: 'gcc-13.2.0',        codapi: 'cpp' },
  py:   { name: 'Python',     monaco: 'python',     judge0: 71, wandbox: 'cpython-3.13.18',   codapi: 'python' },
  java: { name: 'Java',       monaco: 'java',       judge0: 62, wandbox: 'openjdk-jdk-21+35', codapi: 'java' },
  js:   { name: 'JavaScript', monaco: 'javascript', judge0: 63, wandbox: 'nodejs-20.17.0' },
  c:    { name: 'C',          monaco: 'c',          judge0: 50, wandbox: 'gcc-13.2.0-c',      codapi: 'gcc' },
  html: { name: 'HTML',       monaco: 'html' },
  css:  { name: 'CSS',        monaco: 'css' },
  json: { name: 'JSON',       monaco: 'json' },
  md:   { name: 'Markdown',   monaco: 'markdown' },
};

export const langOf = (path = '') =>
  LANGS[path.split('.').pop()?.toLowerCase()] ?? { name: 'Plain Text', monaco: 'plaintext' };
