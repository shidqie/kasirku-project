import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";
import { env } from "../config/env.js";
import { AppError } from "./errors.js";

export const UPLOADS_BUCKET = "uploads";

const ALLOWED_IMAGE_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

let cachedFiles: Files | null = null;

export function isObjectStorageConfigured(): boolean {
  return Boolean(
    env.AWS_ACCESS_KEY_ID &&
      env.AWS_SECRET_ACCESS_KEY &&
      env.AWS_ENDPOINT_URL_S3
  );
}

export function getStorageClient(): Files {
  if (!isObjectStorageConfigured()) {
    throw new AppError(
      "Object Storage belum dikonfigurasi di server.",
      503,
      "STORAGE_NOT_CONFIGURED"
    );
  }
  if (!cachedFiles) {
    cachedFiles = new Files({
      adapter: neon({ bucket: UPLOADS_BUCKET }),
    });
  }
  return cachedFiles;
}

function hasValidImageMagicBytes(buf: Buffer, ext: string): boolean {
  if (buf.length < 12) return false;
  if (ext === "jpg") {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (ext === "png") {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (ext === "webp") {
    return (
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

export function validateImageUpload(
  filename: string,
  contentType: string,
  base64: string,
  maxSizeMb = 2
): { buffer: Buffer; ext: string; mime: string } {
  const mime = contentType.toLowerCase().trim();
  const ext = ALLOWED_IMAGE_MIME[mime];
  if (!ext) {
    throw new AppError(
      "Format file tidak valid. Gunakan gambar JPG, PNG, atau WEBP.",
      400,
      "INVALID_FILE_TYPE"
    );
  }

  const lowerName = filename.toLowerCase();
  const validExt =
    ext === "jpg"
      ? lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg")
      : lowerName.endsWith(`.${ext}`);
  if (!validExt) {
    throw new AppError(
      "Ekstensi file tidak sesuai dengan format gambar.",
      400,
      "INVALID_FILE_EXTENSION"
    );
  }

  const cleanBase64 = base64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "");
  const buffer = Buffer.from(cleanBase64, "base64");
  const maxBytes = maxSizeMb * 1024 * 1024;
  if (buffer.length === 0 || buffer.length > maxBytes) {
    throw new AppError(
      `Ukuran file maksimal ${maxSizeMb} MB.`,
      400,
      "FILE_TOO_LARGE"
    );
  }

  if (!hasValidImageMagicBytes(buffer, ext)) {
    throw new AppError(
      "Isi file bukan gambar yang valid.",
      400,
      "INVALID_IMAGE_CONTENT"
    );
  }

  return { buffer, ext, mime };
}

export async function uploadObject(
  key: string,
  body: Buffer | Uint8Array | string,
  contentType = "application/octet-stream"
) {
  const files = getStorageClient();
  await files.upload(key, body, { contentType });
  const url = await files.url(key, { expiresIn: 3600 });
  return { key, url };
}

export async function getPresignedObjectUrl(key: string, expiresIn = 3600) {
  const files = getStorageClient();
  return files.url(key, { expiresIn });
}
