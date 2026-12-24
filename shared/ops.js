// files: [{ path, content }]. Folders are implicit; an empty folder uses a "dir/.keep" file.
const under = (p, dir) => p === dir || p.startsWith(dir + '/');

export const validPath = (p) =>
  typeof p === 'string' &&
  p.length > 0 &&
  p.length <= 200 &&
  !p.startsWith('/') &&
  !p.includes('\\') &&
  p.split('/').every((s) => s && s !== '.' && s !== '..');

/**
 * Pure state reducer shared by client, server (v0.5), and unit tests.
 * Supports write (create/update), rename (file or folder prefix), and delete.
 */
export function applyOp(files, op) {
  switch (op?.type) {
    case 'write':
      if (!validPath(op.path)) return files;
      return files.some((f) => f.path === op.path)
        ? files.map((f) => (f.path === op.path ? { ...f, content: op.content ?? '' } : f))
        : [...files, { path: op.path, content: op.content ?? '' }];

    case 'rename':
      if (!validPath(op.from) || !validPath(op.to) || op.from === op.to) return files;
      // Avoid moving a folder inside itself (e.g. "src" -> "src/sub")
      if (under(op.to, op.from)) return files;
      return files.map((f) =>
        under(f.path, op.from) ? { ...f, path: op.to + f.path.slice(op.from.length) } : f
      );

    case 'delete':
      if (!validPath(op.path)) return files;
      return files.filter((f) => !under(f.path, op.path));

    default:
      return files;
  }
}
