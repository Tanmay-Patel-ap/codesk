// Resolves local <link href="*.css"> and <script src="*.js"> relative to htmlPath
export function buildPreview(files, htmlPath) {
  if (!htmlPath) return '';
  const dir = htmlPath.slice(0, htmlPath.lastIndexOf('/') + 1);
  const html = files.find((f) => f.path === htmlPath)?.content ?? '';

  const readLocal = (ref) => {
    const clean = ref.replace(/^\.\//, '');
    return files.find((f) => f.path === dir + clean)?.content ?? '';
  };

  return html
    .replace(/<link[^>]*href=["'](?!https?:\/\/)([^"']+\.css)["'][^>]*>/gi, (_, href) => {
      const css = readLocal(href);
      return css ? `<style>${css}</style>` : '';
    })
    .replace(/<script[^>]*src=["'](?!https?:\/\/)([^"']+\.js)["'][^>]*><\/script>/gi, (_, src) => {
      const js = readLocal(src);
      return js ? `<script>${js}</script>` : '';
    });
}
