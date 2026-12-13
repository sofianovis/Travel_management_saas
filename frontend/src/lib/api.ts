export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  const selectedBranch = typeof window !== 'undefined' ? localStorage.getItem('selectedBranchId') : null;
  
  const headers = new Headers(init?.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let finalUrl = input.toString();
  if (selectedBranch && (!init?.method || init?.method === 'GET')) {
    const separator = finalUrl.includes('?') ? '&' : '?';
    finalUrl = `${finalUrl}${separator}branchId=${selectedBranch}`;
  }

  const response = await fetch(finalUrl, {
    ...init,
    headers,
  });

  if (response.status === 401) {
    // Token expired or invalid
    if (typeof window !== 'undefined') {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
  }

  return response;
}

/**
 * The API's own explanation of a refused request (its `message`, in Arabic),
 * or `fallback` when the body has none. Use it after `!res.ok` so a 404/409
 * is shown to the user instead of looking like a silent success.
 */
export async function apiErrorMessage(res: Response, fallback = "تعذر تنفيذ العملية"): Promise<string> {
  const body = await res.json().catch(() => null);
  const message = body?.message;
  if (typeof message === "string" && message) return message;
  if (Array.isArray(message) && typeof message[0] === "string") return message[0];
  return fallback;
}
