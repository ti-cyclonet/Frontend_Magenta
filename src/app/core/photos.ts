/**
 * Fotos tomadas en el celular: se reducen antes de subirlas (la cámara da
 * 3-8 MB; así quedan en unos 200-400 kB), algo clave con mala señal.
 */
const MAX_SIDE = 1600;
const QUALITY = 0.8;
/** El mismo tope del backend. */
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

/** JPEG de máximo `maxSide` px por lado (1600 por defecto). Si el navegador no puede leerla (p. ej. HEIC), se envía tal cual. */
export async function compressPhoto(file: File, maxSide = MAX_SIDE): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}
