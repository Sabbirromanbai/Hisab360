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
  emit()
}

export function pushToast(
  variant: ToastVariant,
  title: string,
  options: ToastOptions = {},
): string {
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
  emit()
  return id
}
