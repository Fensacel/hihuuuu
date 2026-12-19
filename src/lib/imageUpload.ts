/**
 * Client-side image compression helper for TJ PULSE 3D (Tije) thread photos.
 * Resizes uploaded photos (camera/gallery) onto an offscreen canvas and encodes
 * a compact JPEG data URL (<= ~170 KB) so photos sync 100% real-time via Firestore
 * without requiring separate Storage buckets or failing on slow cellular connections.
 */

const MAX_DIMENSION = 960;
const MAX_DATA_URL_LENGTH = 260_000; // ~195 KB binary, well under Firestore's 350k rule & 1MB doc cap
const MAX_INPUT_BYTES = 15 * 1024 * 1024; // 15 MB raw phone camera photo

export interface CompressedPhotoResult {
  dataUrl: string;
  sizeKb: number;
  width: number;
  height: number;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Gagal membaca file gambar."));
    };
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Format gambar tidak dapat dimuat."));
    img.src = src;
  });
}

export async function compressImageFileForThread(
  file: File
): Promise<CompressedPhotoResult> {
  if (!file.type.startsWith("image/")) {
    throw new Error("File harus berupa gambar (JPG, PNG, atau WebP).");
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error("Ukuran foto terlalu besar (maksimal 15 MB).");
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  let targetW = img.naturalWidth || img.width;
  let targetH = img.naturalHeight || img.height;

  const scale = Math.min(1, MAX_DIMENSION / Math.max(targetW, targetH));
  targetW = Math.max(1, Math.round(targetW * scale));
  targetH = Math.max(1, Math.round(targetH * scale));

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Browser tidak mendukung pemrosesan gambar.");
  }

  let quality = 0.78;
  let output = "";

  // Iteratively compress until under MAX_DATA_URL_LENGTH
  for (let attempt = 0; attempt < 5; attempt++) {
    canvas.width = targetW;
    canvas.height = targetH;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    output = canvas.toDataURL("image/jpeg", quality);
    if (output.length <= MAX_DATA_URL_LENGTH) {
      break;
    }
    quality = Math.max(0.42, quality - 0.12);
    targetW = Math.max(320, Math.round(targetW * 0.82));
    targetH = Math.max(320, Math.round(targetH * 0.82));
  }

  if (output.length > 340_000) {
    throw new Error(
      "Foto masih terlalu besar setelah dikompresi. Coba pilih foto lain."
    );
  }

  const sizeKb = Math.max(1, Math.round((output.length * 0.75) / 1024));
  return {
    dataUrl: output,
    sizeKb,
    width: targetW,
    height: targetH,
  };
}
