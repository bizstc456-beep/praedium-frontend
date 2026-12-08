import i18n from '../i18n';
import { ApiError } from './api';

// Downloads a file from the API (sent with the login token) and saves it
// under the file name the server gives.
export async function downloadFile(url, token, fallbackName = 'document.pdf') {
  let res;
  try {
    res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  } catch {
    throw new ApiError(i18n.t('errors.network'));
  }
  if (!res.ok) {
    let message = i18n.t('errors.generic');
    try { message = (await res.json()).error || message; } catch { /* not JSON */ }
    throw new ApiError(message, { status: res.status });
  }
  const blob = await res.blob();
  const match = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '');
  const name = match ? match[1] : fallbackName;
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
}
