export type ToastVariant = "success" | "error" | "warning" | "info"

export type ToastItem = {
  id: string
  variant: ToastVariant
  title: string
  description?: string
  duration: number
}

export type ToastOptions = {
  description?: string
  duration?: number
}

type Listener = () => void

let items: ToastItem[] = []
const listeners = new Set<Listener>()

// Identical toasts fired again within this window are treated as duplicates
// of the one already on screen instead of stacking a second copy.
export const TOAST_DEDUPE_WINDOW_MS = 1500
const recentPushes = new Map<string, { id: string; at: number }>()

function dedupeKey(variant: ToastVariant, title: string, description?: string): string {
  return `${variant}\n${title}\n${description ?? ""}`
}

export function getToastSnapshot(): ToastItem[] {
  return items
}

export function subscribeToToasts(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function emit() {
  listeners.forEach((listener) => listener())
}

export function dismissToast(id: string): void {
  items = items.filter((item) => item.id !== id)
  emit()
}

export function clearToasts(): void {
  items = []
  recentPushes.clear()
  emit()
}

export function pushToast(
  variant: ToastVariant,
  title: string,
  options: ToastOptions = {},
): string {
  const key = dedupeKey(variant, title, options.description)
  const now = Date.now()
  const recent = recentPushes.get(key)
  if (
    recent &&
    now - recent.at < TOAST_DEDUPE_WINDOW_MS &&
    items.some((item) => item.id === recent.id)
  ) {
    // Same toast is already visible; keep it instead of stacking a copy.
    recent.at = now
    return recent.id
  }

  const id = crypto.randomUUID()
  items = [
    ...items,
    {
      id,
      variant,
      title,
      description: options.description,
      duration: options.duration ?? 4200,
    },
  ].slice(-5)
  recentPushes.set(key, { id, at: now })
  emit()
  return id
}
