const API_URL = process.env.NEXT_PUBLIC_API_URL;

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public retryAfter?: number, // seconds, sent with the sign-in cooldown's 429
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Header that names the clinic a clinic-scoped request acts in */
export const CLINIC_HEADER = 'X-Clinic-Id';

export async function fetcher<T>(
  endpoint: string,
  clinicId?: string,
): Promise<T> {
  const res = await fetch(`${API_URL}${endpoint}`, {
    credentials: 'include',
    headers: clinicId ? { [CLINIC_HEADER]: clinicId } : undefined,
  });

  if (!res.ok) {
    const error = await res
      .json()
      .catch(() => ({ message: 'An error occurred' }));
    throw new ApiError(res.status, error.message || 'An error occurred');
  }

  return res.json();
}

export async function apiPost<T>(endpoint: string, data?: unknown): Promise<T> {
  const res = await fetch(`${API_URL}${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: data ? JSON.stringify(data) : undefined,
  });

  if (!res.ok) {
    const error = await res
      .json()
      .catch(() => ({ message: 'An error occurred' }));
    throw new ApiError(
      res.status,
      error.message || 'An error occurred',
      error.retryAfter,
    );
  }

  return res.json();
}

export async function apiPatch<T>(
  endpoint: string,
  data?: unknown,
): Promise<T> {
  const res = await fetch(`${API_URL}${endpoint}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: data ? JSON.stringify(data) : undefined,
  });

  if (!res.ok) {
    const error = await res
      .json()
      .catch(() => ({ message: 'An error occurred' }));
    throw new ApiError(res.status, error.message || 'An error occurred');
  }

  return res.json();
}

/** SWR fetcher for clinic-scoped keys of the form `[endpoint, clinicId]` */
export function clinicFetcher<T>([endpoint, clinicId]: [string, string]) {
  return fetcher<T>(endpoint, clinicId);
}

export { API_URL };
