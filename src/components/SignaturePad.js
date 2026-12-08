import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

// Draw a signature with a mouse, trackpad or finger. onChange gets a PNG
// data URL (transparent background, cropped to the ink) or null when empty.
export default function SignaturePad({ onChange, height = 150, id }) {
  const { t } = useTranslation();
  const canvasRef = useRef(null);
  const drawing = useRef(false);
  const last = useRef(null);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ratio = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#14213d';
    ctx.lineWidth = 2.4;
  }, [height]);

  const point = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const start = (e) => {
    e.preventDefault();
    canvasRef.current.setPointerCapture(e.pointerId);
    drawing.current = true;
    last.current = point(e);
    const ctx = canvasRef.current.getContext('2d');
    ctx.beginPath();
    ctx.arc(last.current.x, last.current.y, 1.1, 0, Math.PI * 2);
    ctx.fillStyle = '#14213d';
    ctx.fill();
  };

  const move = (e) => {
    if (!drawing.current) return;
    e.preventDefault();
    const p = point(e);
    const ctx = canvasRef.current.getContext('2d');
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
  };

  const end = () => {
    if (!drawing.current) return;
    drawing.current = false;
    setEmpty(false);
    onChange(exportCropped(canvasRef.current));
  };

  const clear = () => {
    const canvas = canvasRef.current;
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    setEmpty(true);
    onChange(null);
  };

  return (
    <div className="pd-sigpad">
      <div className="pd-sigpad-box">
        <canvas
          id={id}
          ref={canvasRef}
          style={{ height }}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onPointerLeave={end}
          aria-label={t('signature.padLabel')}
        />
        <span className="pd-sigpad-line" aria-hidden="true" />
        {empty && <span className="pd-sigpad-hint" aria-hidden="true">{t('signature.signHere')}</span>}
      </div>
      <button type="button" className="pd-link-btn" onClick={clear} disabled={empty}>{t('signature.clear')}</button>
    </div>
  );
}

// Crop to the drawn pixels (plus a small margin) so the signature sits
// neatly on documents, and keep the file small.
function exportCropped(canvas) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width; let minY = height; let maxX = -1; let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] > 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  const pad = 6;
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad); maxY = Math.min(height - 1, maxY + pad);
  // Scale down to at most 600px wide: plenty for print, small to store.
  const scale = Math.min(1, 600 / (maxX - minX + 1));
  const out = document.createElement('canvas');
  out.width = Math.round((maxX - minX + 1) * scale);
  out.height = Math.round((maxY - minY + 1) * scale);
  out.getContext('2d').drawImage(canvas, minX, minY, maxX - minX + 1, maxY - minY + 1, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}
