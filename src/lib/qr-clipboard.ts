export async function copyQrPng(id: string) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
    throw new Error('Image copy is unavailable in this browser. Download PNG instead.');
  }
  const png = fetch(`/api/qr/${id}/download`, { cache: 'no-store', signal: AbortSignal.timeout(15000) }).then(async response => {
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/png')) throw new Error('Could not load the QR image.');
    return response.blob();
  });
  void png.catch(() => {});
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // Start during the click; promise-backed ClipboardItem preserves Safari's
    // user activation while the authenticated PNG request completes.
    await Promise.race([
      navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Clipboard timed out')), 15000); }),
    ]);
  } finally { clearTimeout(timer); }
}
