const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001';
const API_TOKEN = process.env.NEXT_PUBLIC_API_TOKEN || 'rootpilot-enterprise-token-2026';

if (typeof window !== 'undefined' && API_TOKEN === 'rootpilot-enterprise-token-2026') {
  console.warn('SECURITY WARNING: RootPilot client is communicating using the default NEXT_PUBLIC_API_TOKEN. Configure a custom key in production.');
}

/**
 * Centralized fetch helper for communicating with the RootPilot backend API.
 * Automatically injects the authentication token and standardizes error responses.
 * 
 * @param path API endpoint path (e.g. '/api/incidents')
 * @param options standard RequestInit configuration options
 * @returns Promise resolving to the standard Response object
 * @throws Error if the HTTP call returns a non-2xx status code or connection fails
 */
export async function apiFetch(path: string, options: RequestInit = {}) {
  const url = `${BACKEND_URL}${path.startsWith('/') ? path : `/${path}`}`;
  
  const headers = new Headers(options.headers);
  // Inject SRE API access control token
  headers.set('Authorization', `Bearer ${API_TOKEN}`);
  
  // Set default JSON Content-Type if not set for mutating routes
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  try {
    const res = await fetch(url, {
      ...options,
      headers,
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || `HTTP request failed with status: ${res.status}`);
    }

    return res;
  } catch (error: any) {
    console.error(`API Fetch Error [${path}]:`, error);
    throw error;
  }
}

