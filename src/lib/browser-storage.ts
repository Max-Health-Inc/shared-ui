/** This origin's localStorage, or null where it is missing or blocked (a sandboxed frame, storage turned off). */
export function browserStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage
  } catch {
    return null
  }
}

/** The stored value, or null when storage is unavailable or refuses the read. */
export function readBrowserStorage(key: string, storage: Pick<Storage, "getItem"> | null = browserStorage()): string | null {
  try {
    return storage?.getItem(key) ?? null
  } catch {
    return null
  }
}
