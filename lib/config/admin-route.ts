export const ADMIN_BASE_PATH = "/lim-ctrl-v9m4x7q2";

export function isAdminPathname(pathname?: string | null): boolean {
  if (!pathname) return false;
  return pathname.startsWith(ADMIN_BASE_PATH) || pathname.startsWith("/admin");
}
