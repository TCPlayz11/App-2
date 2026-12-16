// Turn a photo into a small JPEG data URL so it can live inside a database document.
// (No file storage service needed, so there is nothing to pay for.)

async function load(file) {
  if (window.createImageBitmap) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* fall through */ }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('That file could not be read as a picture.'));
      img.src = url;
    });
  } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
}

// square: crop to a centred square of `size` px. Otherwise fit inside size x size.
export async function photoToDataUrl(file, { size = 1000, quality = 0.74, square = false, maxChars = 450000 } = {}) {
  if (!file || !/^image\//.test(file.type || 'image/jpeg')) throw new Error('Pick a photo.');
  const img = await load(file);
  const iw = img.width; const ih = img.height;
  let sx = 0; let sy = 0; let sw = iw; let sh = ih; let ow; let oh;
  if (square) {
    const s = Math.min(iw, ih);
    sx = (iw - s) / 2; sy = (ih - s) / 2; sw = s; sh = s; ow = oh = Math.min(size, s);
  } else {
    const k = Math.min(1, size / Math.max(iw, ih));
    ow = Math.round(iw * k); oh = Math.round(ih * k);
  }
  const c = document.createElement('canvas');
  c.width = ow; c.height = oh;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, ow, oh);
  g.drawImage(img, sx, sy, sw, sh, 0, 0, ow, oh);
  if (img.close) img.close();
  let q = quality;
  let out = c.toDataURL('image/jpeg', q);
  while (out.length > maxChars && q > 0.4) { q -= 0.08; out = c.toDataURL('image/jpeg', q); }
  if (out.length > maxChars) throw new Error('That photo is too big even after shrinking. Try another one.');
  return out;
}
