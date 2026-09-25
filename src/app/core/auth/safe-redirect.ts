/** Porta de getSafeRedirectPath (lib/session.ts): só caminhos internos. */
export function safeRedirectPath(value: string | null | undefined): string {
  if (!value) return '/';
  if (!value.startsWith('/') || value.startsWith('//')) return '/';
  if (value.startsWith('/entrar')) return '/';
  return value;
}
