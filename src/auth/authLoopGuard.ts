export const AUTH_LOOP_STORAGE_KEY = "ania_auth_reauth_last_attempt_at";
export const AUTH_LOOP_WINDOW_MS = 30_000;

const defaultStorage = (): Storage | null => {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

/**
 * Prevents infinite 401 -> /login -> OIDC -> /auth/callback -> 401 redirect loops
 * when the backend keeps rejecting freshly issued access tokens.
 *
 * Returns `true` if automatic re-authentication is allowed and records the attempt.
 * Returns `false` if an automatic re-authentication already happened within the window.
 */
export function recordAutoReauthAttempt(
  now: number = Date.now(),
  storage: Storage | null = defaultStorage(),
): boolean {
  try {
    const raw = storage?.getItem(AUTH_LOOP_STORAGE_KEY);
    if (raw) {
      const lastAttempt = Number(raw);
      if (Number.isFinite(lastAttempt) && now - lastAttempt >= 0 && now - lastAttempt <= AUTH_LOOP_WINDOW_MS) {
        return false;
      }
    }
    storage?.setItem(AUTH_LOOP_STORAGE_KEY, String(now));
    return true;
  } catch {
    return true;
  }
}

export function resetAutoReauthGuard(storage: Storage | null = defaultStorage()): void {
  try {
    storage?.removeItem(AUTH_LOOP_STORAGE_KEY);
  } catch {
    // Best-effort cleanup when sessionStorage is unavailable.
  }
}
