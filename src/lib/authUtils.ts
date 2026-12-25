/**
 * Robust UUID generator with fallback for older browsers and non-secure contexts
 * where crypto.randomUUID() might be unavailable.
 */
export function generateUUID(): string {
    if (typeof window !== "undefined" && window.crypto && window.crypto.randomUUID) {
        try {
            return window.crypto.randomUUID();
        } catch (e) {
            console.warn("[AUTH] crypto.randomUUID failed, using fallback.", e);
        }
    }

    // Fallback: Math-based UUID v4 generator
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        const r = Math.random() * 16 | 0;
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

const memoryStorage: Record<string, string> = {};

/**
 * Safe localStorage wrapper to prevent crashes in private/restricted browsers.
 * Includes a persistence check to help AuthProvider decide if it should enforce session limits.
 */
export const safeStorage = {
    isPersistent: (): boolean => {
        try {
            if (typeof window === "undefined" || !window.localStorage) return false;
            const testKey = "__gv_storage_test__";
            window.localStorage.setItem(testKey, "1");
            const result = window.localStorage.getItem(testKey) === "1";
            window.localStorage.removeItem(testKey);
            return result;
        } catch {
            return false;
        }
    },
    getItem: (key: string): string | null => {
        try {
            if (typeof window !== "undefined") {
                // Try localStorage first
                if (window.localStorage) {
                    const val = window.localStorage.getItem(key);
                    if (val) return val;
                }
                if (window.sessionStorage) {
                    const sessionVal = window.sessionStorage.getItem(key);
                    if (sessionVal) return sessionVal;
                }
                // Fallback to memory if both are blocked
                return memoryStorage[key] || null;
            }
        } catch (e) {
            console.error("[AUTH] storage.getItem failed:", e);
            return memoryStorage[key] || null;
        }
        return null;
    },
    setItem: (key: string, value: string): void => {
        try {
            if (typeof window !== "undefined") {
                if (window.localStorage) {
                    window.localStorage.setItem(key, value);
                }
                if (window.sessionStorage) {
                    window.sessionStorage.setItem(key, value);
                }
                memoryStorage[key] = value;
            }
        } catch (e) {
            console.error("[AUTH] storage.setItem failed:", e);
            memoryStorage[key] = value;
        }
    }
};

export const AUTH_COOKIE = "gv-auth-v1";

/** Mirrors the session token in a cookie for the middleware and server actions; null clears it. */
export function setAuthCookie(token: string | null) {
    const secure = window.location.protocol === "https:" ? " Secure;" : "";
    document.cookie = token
        ? `${AUTH_COOKIE}=${encodeURIComponent(token)}; path=/; max-age=31536000; SameSite=Lax;${secure}`
        : `${AUTH_COOKIE}=; path=/; max-age=0;`;
}
