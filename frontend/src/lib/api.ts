const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;

  constructor(status: number, message: string, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function apiRequest<T>(
  path: string,
  options?: {
    method?: string;
    body?: unknown;
    token?: string | null;
    isFormData?: boolean;
  }
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options?.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  if (options?.body !== undefined && !options.isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method: options?.method ?? 'GET',
    headers,
    body:
      options?.body === undefined
        ? undefined
        : options.isFormData
        ? (options.body as FormData)
        : JSON.stringify(options.body),
  });

  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  let invalidJson = false;
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      invalidJson = true;
    }
  }

  if (!res.ok) {
    throw new ApiError(res.status, String(parsed.error || `Request failed (${res.status})`), parsed);
  }

  if (invalidJson) {
    throw new ApiError(res.status, 'The API returned a non-JSON response. Check that the backend route is deployed.');
  }

  return parsed as unknown as T;
}

export function getApiUrl(path: string): string {
  return `${API_BASE}${path}`;
}
