/** Minimal client for the PicAssist Laravel API. */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1').replace(/\/$/, '');

export type ApiResult<T = unknown> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fields?: Record<string, string[]> };

export async function postJson<T = unknown>(path: string, body: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, data: json.data as T, message: json.message };
    const fields: Record<string, string[]> | undefined = json.errors;
    const first = fields ? Object.values(fields)[0]?.[0] : undefined;
    return { ok: false, error: first || json.message || 'Something went wrong. Please try again.', fields };
  } catch {
    return { ok: false, error: 'We could not reach the server. Check your connection and try again.' };
  }
}
