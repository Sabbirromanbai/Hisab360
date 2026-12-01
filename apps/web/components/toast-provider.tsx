"use client"

import { useEffect, useState, useSyncExternalStore } from "react"
import {
  AlertCircle,
  CheckCircle2,
  Info,
  TriangleAlert,
  X,
  type LucideIcon,
} from "lucide-react"
import {
  dismissToast,
  getToastSnapshot,
  pushToast,
  subscribeToToasts,
  type ToastOptions,
  type ToastVariant,
} from "@/lib/toast/toast-store"
import { useLanguage } from "@/components/language-provider"

const icons: Record<ToastVariant, LucideIcon> = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: TriangleAlert,
  info: Info,
}

const styles: Record<ToastVariant, string> = {
  success:
    "border-emerald-200 bg-white text-[#203049] dark:border-emerald-400/20 dark:bg-[#141f32] dark:text-[#edf3ff]",
  error:
    "border-rose-200 bg-white text-[#203049] dark:border-rose-400/20 dark:bg-[#141f32] dark:text-[#edf3ff]",
  warning:
    "border-amber-200 bg-white text-[#203049] dark:border-amber-400/20 dark:bg-[#141f32] dark:text-[#edf3ff]",
  info:
    "border-sky-200 bg-white text-[#203049] dark:border-sky-400/20 dark:bg-[#141f32] dark:text-[#edf3ff]",
}

const iconStyles: Record<ToastVariant, string> = {
  success: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
  error: "bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300",
  warning: "bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300",
  info: "bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300",
}

export function useToast(): Record<ToastVariant, (title: string, options?: ToastOptions) => string> {
  return {
    success: (title, options) => pushToast("success", title, options),
    error: (title, options) => pushToast("error", title, options),
    warning: (title, options) => pushToast("warning", title, options),
    info: (title, options) => pushToast("info", title, options),
  }
}

function ToastCard({
  item,
}: {
  item: ReturnType<typeof getToastSnapshot>[number]
}) {
  const { t } = useLanguage()
  const [exiting, setExiting] = useState(false)
  const Icon = icons[item.variant]

  useEffect(() => {
    if (item.duration <= 0) return
    const timeoutId = window.setTimeout(() => setExiting(true), item.duration)
    return () => window.clearTimeout(timeoutId)
  }, [item.duration, item.id])

  useEffect(() => {
    if (!exiting) return
    const timeoutId = window.setTimeout(() => dismissToast(item.id), 180)
    return () => window.clearTimeout(timeoutId)
  }, [exiting, item.id])

  function close() {
    setExiting(true)
  }

  return (
    <div
      role={item.variant === "error" ? "alert" : "status"}
      className={`toast-enter pointer-events-auto flex items-start gap-3 rounded-[18px] border p-3.5 shadow-[0_18px_45px_-20px_rgba(15,35,67,0.55)] ${exiting ? "toast-exit" : ""} ${styles[item.variant]}`}
    >
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-[12px] ${iconStyles[item.variant]}`}>
        <Icon aria-hidden="true" className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold leading-5">{item.title}</p>
        {item.description ? (
          <p className="mt-1 text-xs leading-5 text-[#718098] dark:text-[#a7b3c8]">{item.description}</p>
        ) : null}
      </div>
      <button
        type="button"
        aria-label={t("toast.close")}
        onClick={close}
        className="flex size-8 shrink-0 items-center justify-center rounded-full text-[#718098] transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:text-[#a7b3c8] dark:hover:bg-white/[0.06]"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  )
}

export default function ToastProvider({ children }: { children: React.ReactNode }) {
  const items = useSyncExternalStore(subscribeToToasts, getToastSnapshot, () => [])

  return (
    <>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+76px)] z-[100] flex flex-col gap-2 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[380px]"
      >
        {items.map((item) => <ToastCard key={item.id} item={item} />)}
      </div>
    </>
  )
}
