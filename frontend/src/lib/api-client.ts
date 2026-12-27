const BASE_URL = import.meta.env.VITE_API_URL || "/api";
const API_CACHE_NAME = "kasirku-api-cache-v1";
const NON_CACHEABLE_PREFIXES = [
  "/health",
  "/sync/",
  "/realtime/",
  "/scan-session/",
  "/auth/",
  "/owner/",
  "/backup/",
];

function isCacheableGet(path: string, method?: string): boolean {
  const m = (method ?? "GET").toUpperCase();
  if (m !== "GET") return false;
  return !NON_CACHEABLE_PREFIXES.some((prefix) => path.startsWith(prefix));
}

function cacheKeyFor(url: string): string {
  const token =
    typeof localStorage !== "undefined"
      ? localStorage.getItem("kasirku_token")
      : null;
  // Pisahkan cache per sesi pengguna agar akun berbeda tidak saling melihat data.
  const scope = token ? token.slice(-16) : "anon";
  return `${url}::${scope}`;
}

async function readCachedResponse(url: string): Promise<unknown | undefined> {
  if (typeof caches === "undefined") return undefined;
  try {
    const cache = await caches.open(API_CACHE_NAME);
    const hit = await cache.match(cacheKeyFor(url));
    if (!hit) return undefined;
    return await hit.json();
  } catch {
    return undefined;
  }
}

async function writeCachedResponse(url: string, json: unknown): Promise<void> {
  if (typeof caches === "undefined" || json === null) return;
  try {
    const cache = await caches.open(API_CACHE_NAME);
    const res = new Response(JSON.stringify(json), {
      headers: { "Content-Type": "application/json" },
    });
    await cache.put(cacheKeyFor(url), res);
  } catch {
    // Abaikan bila quota cache penuh atau tidak tersedia.
  }
}

export async function clearApiCache(): Promise<void> {
  if (typeof caches === "undefined") return;
  try {
    await caches.delete(API_CACHE_NAME);
  } catch {
    // Abaikan bila Cache API tidak tersedia.
  }
}

export class ApiError extends Error {
  status: number;
  code?: string;
  reason?: string | null;
  details?: unknown;

  constructor(
    message: string,
    status: number,
    code?: string,
    reason?: string | null,
    details?: unknown
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.reason = reason;
    this.details = details;
  }
}

async function requestJson(
  path: string,
  options: RequestInit
): Promise<{ res: Response; json: unknown }> {
  const token = localStorage.getItem("kasirku_token");
  const headers = new Headers(options.headers);
  const method = (options.method ?? "GET").toUpperCase();
  const url = `${BASE_URL}${path}`;
  const cacheable = isCacheableGet(path, method);

  // Content-Type JSON hanya dipasang kalau memang ada body.
  // DELETE/GET tanpa body tidak boleh membawa header ini, kalau tidak
  // Fastify menolak dengan 400 (FST_ERR_CTP_EMPTY_JSON_BODY).
  if (
    options.body != null &&
    !(options.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  try {
    const res = await fetch(url, { ...options, headers });
    // Respons kosong (mis. 204 setelah DELETE) aman: hasilnya null.
    const json = await res.json().catch(() => null);
    if (res.ok && cacheable && json !== null) {
      void writeCachedResponse(url, json);
    }
    return { res, json };
  } catch {
    if (cacheable) {
      const cached = await readCachedResponse(url);
      if (cached !== undefined) {
        return {
          res: new Response(JSON.stringify(cached), {
            status: 200,
            headers: { "Content-Type": "application/json", "X-Offline-Cache": "1" },
          }),
          json: cached,
        };
      }
      throw new ApiError(
        "Sedang offline dan data ini belum tersimpan di perangkat. Hubungkan ke internet sekali untuk memuat data.",
        0,
        "OFFLINE"
      );
    }
    throw new ApiError(
      "Sedang offline. Perubahan ini membutuhkan koneksi internet.",
      0,
      "OFFLINE"
    );
  }
}

function throwIfError(res: Response, json: unknown): void {
  if (!res.ok) {
    const body = json as {
      message?: string;
      code?: string;
      reason?: string | null;
      details?: unknown;
    } | null;
    throw new ApiError(
      body?.message ?? `Permintaan gagal (${res.status})`,
      res.status,
      body?.code,
      body?.reason,
      body?.details
    );
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const { res, json } = await requestJson(path, options);
  throwIfError(res, json);
  return ((json as { data?: T } | null)?.data ?? json) as T;
}

/**
 * Seperti `apiFetch`, tetapi mengembalikan envelope penuh (`{ ok, data, meta, ... }`).
 * Dipakai endpoint list yang menyertakan `meta`/`ringkasan` di luar `data`.
 */
export async function apiFetchRaw<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const { res, json } = await requestJson(path, options);
  throwIfError(res, json);
  return json as T;
}
