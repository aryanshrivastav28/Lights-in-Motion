export const ADMIN_BASE_PATH = "/lim-portal-8k3v";

export function isAdminPathname(pathname?: string | null): boolean {
  if (!pathname) return false;
  return pathname.startsWith(ADMIN_BASE_PATH) || pathname.startsWith("/admin");
}
