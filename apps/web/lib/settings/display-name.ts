export const DISPLAY_NAME_STORAGE_KEY = "hisab360:display-name"

export const DISPLAY_NAME_MAX_LENGTH = 60

type DisplayNameStorage = Pick<Storage, "getItem" | "setItem">

export function normalizeDisplayName(value: string): string {
  return value.trim().slice(0, DISPLAY_NAME_MAX_LENGTH)
}

export function loadDisplayName(storage: DisplayNameStorage): string {
  try {
    return normalizeDisplayName(storage.getItem(DISPLAY_NAME_STORAGE_KEY) ?? "")
  } catch {
    return ""
  }
}

export function saveDisplayName(
  storage: DisplayNameStorage,
  name: string,
): string {
  const normalized = normalizeDisplayName(name)
  storage.setItem(DISPLAY_NAME_STORAGE_KEY, normalized)
  return normalized
}
