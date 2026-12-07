import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";
import { env } from "../config/env.js";

export const UPLOADS_BUCKET = "uploads";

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
    throw new Error("Neon Object Storage belum dikonfigurasi di environment");
  }
  if (!cachedFiles) {
    cachedFiles = new Files({
      adapter: neon({ bucket: UPLOADS_BUCKET }),
    });
  }
  return cachedFiles;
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
