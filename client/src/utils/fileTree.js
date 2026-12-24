// Converts flat [{ path, content }] array into a nested tree for FileTree.jsx
export function buildTree(files) {
  const root = { children: {} };
  for (const { path } of files) {
    let node = root;
    path.split('/').forEach((name, i, parts) => {
      node.children[name] ??= {
        name,
        path: parts.slice(0, i + 1).join('/'),
        children: {},
        isFile: i === parts.length - 1,
      };
      node = node.children[name];
    });
  }
  return root;
}

export function sortNodes(children) {
  return Object.values(children)
    .filter((n) => n.name !== '.keep')
    .sort((a, b) => (a.isFile === b.isFile ? a.name.localeCompare(b.name) : a.isFile ? 1 : -1));
}
