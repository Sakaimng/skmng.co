type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/**
 * Web Storage that never throws. Safari with "Block All Cookies" (and some
 * embedded webviews) throws SecurityError on any storage access, which would
 * otherwise take down the whole client app. Falls back to in-memory values.
 */
function createSafeStorage(pick: () => Storage): StorageLike {
  const memory = new Map<string, string>();
  const backing = (): Storage | null => {
    try {
      return pick();
    } catch {
      return null;
    }
  };

  return {
    getItem(key) {
      try {
        const value = backing()?.getItem(key);
        if (value != null) return value;
      } catch {
        /* fall through to memory */
      }
      return memory.get(key) ?? null;
    },
    setItem(key, value) {
      memory.set(key, value);
      try {
        backing()?.setItem(key, value);
      } catch {
        /* quota / blocked — memory copy keeps this tab consistent */
      }
    },
    removeItem(key) {
      memory.delete(key);
      try {
        backing()?.removeItem(key);
      } catch {
        /* ignore */
      }
    },
  };
}

export const safeSessionStorage = createSafeStorage(() => window.sessionStorage);
export const safeLocalStorage = createSafeStorage(() => window.localStorage);
