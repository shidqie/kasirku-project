const BASE_URL = import.meta.env.VITE_API_URL || "/api";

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

  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  // Respons kosong (mis. 204 setelah DELETE) aman: hasilnya null.
  const json = await res.json().catch(() => null);
  return { res, json };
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
