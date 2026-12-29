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

interface RequestOptions {
  data?: unknown;
  /** Sent in the clinic header, for routes that act in a clinic */
  clinicId?: string;
}

async function request<T>(
  method: string,
  endpoint: string,
  { data, clinicId }: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  if (clinicId) headers[CLINIC_HEADER] = clinicId;

  let res: Response;
  try {
    res = await fetch(`${API_URL}${endpoint}`, {
      method,
      headers,
      credentials: 'include',
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  } catch {
    throw new ApiError(
      0,
      method === 'GET'
        ? 'Something went wrong. Please try again.'
        : 'No answer arrived. The save may have worked.',
    );
  }

  if (!res.ok) {
    if (res.status >= 500) {
      throw new ApiError(res.status, 'Something went wrong. Please try again.');
    }
    const error = await res
      .json()
      .catch(() => ({ message: 'An error occurred' }));
    throw new ApiError(
      res.status,
      error.message || 'An error occurred',
      error.retryAfter,
    );
  }

  // 204 has no body to read; callers use T = void for those routes
  return res.status === 204 ? (undefined as T) : res.json();
}

export const fetcher = <T>(endpoint: string, clinicId?: string) =>
  request<T>('GET', endpoint, { clinicId });

export const apiPost = <T>(
  endpoint: string,
  data?: unknown,
  clinicId?: string,
) => request<T>('POST', endpoint, { data, clinicId });

export const apiPatch = <T>(
  endpoint: string,
  data?: unknown,
  clinicId?: string,
) => request<T>('PATCH', endpoint, { data, clinicId });

export const apiPut = <T>(
  endpoint: string,
  data?: unknown,
  clinicId?: string,
) => request<T>('PUT', endpoint, { data, clinicId });

export const apiDelete = (endpoint: string, clinicId?: string) =>
  request<void>('DELETE', endpoint, { clinicId });

/** SWR fetcher for clinic-scoped keys of the form `[endpoint, clinicId]` */
export function clinicFetcher<T>([endpoint, clinicId]: [string, string]) {
  return fetcher<T>(endpoint, clinicId);
}

export { API_URL };
