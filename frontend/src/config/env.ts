export const clientEnv = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  appName:
    import.meta.env.VITE_APP_NAME || 'Agaro Goat Farm Management System',
} as const;

export function resolveMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('data:')
  ) {
    return url;
  }
  if (clientEnv.apiBaseUrl.startsWith('http')) {
    try {
      const origin = new URL(clientEnv.apiBaseUrl).origin;
      return `${origin}${url.startsWith('/') ? url : `/${url}`}`;
    } catch {
      return url;
    }
  }
  return url;
}
