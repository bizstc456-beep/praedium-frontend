// Prepares a file for the AI endpoints (receipt scanning, lease review).
// Phone photos are often 4000px+ and several MB, and iPhones save HEIC,
// which the AI can't read. Redrawing any image the browser can display
// into a JPEG of at most 2000px fixes both. PDFs are sent as they are.
const MAX_SIDE = 2000;

export function isPdf(file) {
  return file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name || ''));
}

export async function prepareFileForAi(file) {
  if (!file || isPdf(file)) return file;
  if (!/^image\//.test(file.type) && !/\.(heic|heif)$/i.test(file.name || '')) return file;

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob) return file;
    const name = (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], name, { type: 'image/jpeg' });
  } catch {
    // The browser can't display it (e.g. HEIC outside Safari): send it as
    // is and let the server explain which formats work.
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const AI_TIMEOUT_MS = 120000;
export const AI_ACCEPT = 'image/*,application/pdf,.pdf,.heic,.heif';
