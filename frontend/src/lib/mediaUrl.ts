export function getApiBaseUrl(): string {
  return (
    import.meta.env.VITE_API_URL ||
    (typeof window !== 'undefined' && window.location.port === '5173' ? 'http://localhost:5001' : '')
  );
}

export function buildAuthenticatedFileUrl(filePath?: string | null, token?: string | null): string | null {
  if (!filePath) return null;
  const base = getApiBaseUrl();
  const activeToken = token || (typeof window !== 'undefined' ? localStorage.getItem('token') : '') || '';
  const query = activeToken ? `?token=${encodeURIComponent(activeToken)}` : '';
  return `${base}${filePath}${query}`;
}

export function buildPublicCarPhotoUrl(filePath?: string | null, publicToken?: string | null): string | null {
  if (!filePath || !publicToken) return null;
  const base = getApiBaseUrl();
  return `${base}${filePath}?publicToken=${encodeURIComponent(publicToken)}`;
}
