import JSZip from 'jszip';

export async function downloadProjectZip(files, title = 'codesk-project') {
  const zip = new JSZip();

  for (const file of files) {
    if (file.path.endsWith('/.keep')) {
      zip.folder(file.path.slice(0, -'/.keep'.length));
    } else {
      zip.file(file.path, file.content ?? '');
    }
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const safeName =
    title
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-|-$/g, '') || 'codesk-project';

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
