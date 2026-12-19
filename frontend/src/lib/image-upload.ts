export interface EncodedImagePayload {
  filename: string;
  contentType: string;
  base64: string;
}

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const TYPE_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export const MAX_IMAGE_UPLOAD_MB = 2;
export const MAX_IMAGE_UPLOAD_BYTES = MAX_IMAGE_UPLOAD_MB * 1024 * 1024;

function baseName(filename: string): string {
  const clean = filename.trim() || "gambar";
  const dot = clean.lastIndexOf(".");
  const base = dot > 0 ? clean.slice(0, dot) : clean;
  return base || "gambar";
}

function extOf(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot >= 0 ? filename.slice(dot + 1).toLowerCase() : "";
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("Gagal membaca berkas gambar."));
    reader.readAsDataURL(blob);
  });
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Gambar tidak dapat dibaca."));
    img.src = url;
  });
}

async function compressToJpeg(
  blob: Blob,
  maxBytes: number,
): Promise<{ blob: Blob; filenameExt: string }> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    let scale = Math.min(1, 1920 / Math.max(img.naturalWidth, img.naturalHeight));
    // Turunkan dimensi bertahap kalau kualitas terendah masih terlalu besar.
    for (let attempt = 0; attempt < 4; attempt++) {
      const width = Math.max(1, Math.round(img.naturalWidth * scale));
      const height = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Browser tidak mendukung kompres gambar.");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      for (const quality of [0.85, 0.75, 0.65, 0.55, 0.45]) {
        const out = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", quality),
        );
        if (out && out.size <= maxBytes) {
          return { blob: out, filenameExt: "jpg" };
        }
      }
      scale *= 0.7;
    }
    throw new Error(
      `Ukuran gambar tetap melebihi ${MAX_IMAGE_UPLOAD_MB} MB setelah dikompres. Pilih gambar lain.`,
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Validasi tipe gambar (JPG/PNG/WEBP), kompres otomatis kalau melebihi batas,
 * lalu ubah jadi payload base64 untuk endpoint upload backend.
 */
export async function encodeImageBlob(
  blob: Blob,
  filename: string,
  maxBytes = MAX_IMAGE_UPLOAD_BYTES,
): Promise<EncodedImagePayload> {
  const declaredType = (blob.type || TYPE_BY_EXT[extOf(filename)] || "").toLowerCase();
  const pickedExt = extOf(filename);
  const typeFromFilename = TYPE_BY_EXT[pickedExt];

  if (!ALLOWED_TYPES.includes(declaredType)) {
    throw new Error("Format file tidak valid. Gunakan gambar JPG, PNG, atau WEBP.");
  }
  if (typeFromFilename && typeFromFilename !== declaredType) {
    throw new Error("Ekstensi file tidak sesuai dengan format gambar.");
  }

  if (blob.size === 0) {
    throw new Error("File gambar kosong.");
  }

  const base = baseName(filename);
  if (blob.size <= maxBytes) {
    const ext = EXT_BY_TYPE[declaredType];
    return {
      filename: `${base}.${ext}`,
      contentType: declaredType,
      base64: await blobToBase64(blob),
    };
  }

  const compressed = await compressToJpeg(blob, maxBytes);
  return {
    filename: `${base}.${compressed.filenameExt}`,
    contentType: "image/jpeg",
    base64: await blobToBase64(compressed.blob),
  };
}

export async function encodeImageFile(
  file: File,
  maxBytes = MAX_IMAGE_UPLOAD_BYTES,
): Promise<EncodedImagePayload> {
  if (file.size > maxBytes && !ALLOWED_TYPES.includes(file.type.toLowerCase())) {
    if (!TYPE_BY_EXT[extOf(file.name)]) {
      throw new Error("Format file tidak valid. Gunakan gambar JPG, PNG, atau WEBP.");
    }
  }
  return encodeImageBlob(file, file.name, maxBytes);
}

/** Baca object URL (mis. dari QuickQRIS Proof) lalu encode seperti file biasa. */
export async function encodeImageFromUrl(
  url: string,
  filename: string,
  maxBytes = MAX_IMAGE_UPLOAD_BYTES,
): Promise<EncodedImagePayload> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Gagal membaca berkas bukti.");
  const blob = await res.blob();
  return encodeImageBlob(blob, filename, maxBytes);
}
