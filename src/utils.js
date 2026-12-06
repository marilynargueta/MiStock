
export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const money = new Intl.NumberFormat('es-SV', { style: 'currency', currency: 'USD' });
export const fmtMoney = (n) => money.format(Number(n) || 0);

export function fmtDate(v) {
  const d = typeof v?.toDate === 'function' ? v.toDate() : new Date(v);
  return isNaN(d) ? '' : d.toLocaleString('es-SV');
}


export async function compressImage(file, { maxSize = 900, maxChars = 180_000 } = {}) {
  if (!file.type.startsWith('image/')) throw new Error(`"${file.name}" no es una imagen.`);
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error(`No se pudo leer "${file.name}".`));
      i.src = url;
    });
    let size = maxSize;
    let quality = 0.8;
    for (let tries = 0; tries < 8; tries++) {
      const scale = Math.min(1, size / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length <= maxChars) return data;
      quality = Math.max(0.5, quality - 0.1);
      size = Math.round(size * 0.82);
    }
    throw new Error(`La imagen "${file.name}" es demasiado grande.`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function youtubeId(url) {
  if (!url) return null;
  const m = String(url).match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/);
  return m ? m[1] : null;
}
