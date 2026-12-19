"use client"

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react"
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  Download,
  LoaderCircle,
  Pencil,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Wallet,
  X,
} from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import CurrentDate from "@/components/current-date"
import DashboardGreeting from "@/components/dashboard-greeting"
import LanguageSwitcher from "@/components/language-switcher"
import PrimaryNavigation from "@/components/primary-navigation"
import ThemeToggle from "@/components/theme-toggle"
import { useLanguage } from "@/components/language-provider"
import { useToast } from "@/components/toast-provider"
import {
  countLedgerDataQualityIssues,
  formatLedgerMoney,
  formatSignedLedgerMoney,
  isMissingLedgerDate,
  isValidLedgerDate,
  ledgerNetState,
  summarizeLedger,
} from "@/lib/ledger/calculations"
import { SyncStatusLine } from "@/components/sync-provider"
import {
  LEDGER_STORAGE_KEY,
  loadLedgerData,
  saveLedgerData,
} from "@/lib/ledger/storage"
import {
  LEDGER_BACKUP_MAX_BYTES,
  parseLedgerBackup,
  restoreLedgerBackup,
  serializeLedgerBackup,
  serializeLedgerRawStorageSnapshot,
} from "@/lib/ledger/backup"
import type { LedgerData, LedgerDirection, LedgerEntry } from "@/lib/ledger/types"

type Draft = {
  id: string | null
  date: string
  description: string
  category: string
  direction: LedgerDirection
  amount: string
  notes: string
}

type SortOrder = "newest" | "oldest" | "description" | "amount"

type PendingRestore = { fileName: string; serialized: string }

function dateStamp(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function downloadFile(blob: Blob, fileName: string): void {
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = objectUrl
  link.download = fileName
  link.rel = "noopener"
  document.body.appendChild(link)

  try {
    link.click()
  } finally {
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
  }
}

const colors = {
  page: "bg-[#f1f5fb] text-[#172338] dark:bg-[#0b1321] dark:text-[#edf3ff]",
  panel:
    "min-w-0 rounded-[24px] border border-[#e1e8f2] bg-white shadow-[0_12px_30px_-24px_rgba(27,45,75,0.5)] dark:border-[#28364d] dark:bg-[#141f32]",
  input:
    "min-h-12 w-full text-base sm:text-sm rounded-xl border border-[#dce4ef] bg-white px-3 text-[#203049] outline-none transition-colors placeholder:text-[#94a1b5] focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/20 dark:border-[#33425b] dark:bg-[#101a2b] dark:text-white dark:placeholder:text-[#8492a8] dark:focus-visible:border-emerald-400",
}

function todayString() {
  const date = new Date()
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function parseAmount(value: string): number | null {
  const clean = value.trim()
  if (!/^\d+(?:\.\d{1,2})?$/.test(clean)) return null
  const [whole, decimal = ""] = clean.split(".")
  const minor = Number(whole) * 100 + Number(decimal.padEnd(2, "0"))
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null
}

function formatDate(date: string, locale: "en" | "bn", missingLabel: string) {
  if (!isValidLedgerDate(date)) return missingLabel
  const value = new Date(`${date}T00:00:00`)
  if (Number.isNaN(value.getTime())) return missingLabel
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(value)
}

/** Flag on entries whose date is missing or an import placeholder (1 Jan). */
function FixDateBadge() {
  const { t } = useLanguage()
  return (
    <span className="ml-1.5 inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 align-middle text-[11px] font-bold whitespace-nowrap text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
      <AlertTriangle aria-hidden="true" className="size-3" />
      {t("ledger.fixDate")}
    </span>
  )
}

function Brand() {
  const { t } = useLanguage()
  return (
    <div className="flex items-center gap-3">
      <div className="flex size-10 items-center justify-center rounded-[15px] bg-emerald-600 text-white shadow-sm shadow-emerald-900/15">
        <Wallet aria-hidden="true" className="size-5" />
      </div>
      <div>
        <p className="text-[16px] leading-5 font-bold tracking-[-0.04em] text-[#172338] dark:text-white">
          HISAB<span className="text-emerald-600 dark:text-emerald-300">360</span>
        </p>
        <p className="mt-0.5 text-[9px] font-semibold tracking-[0.15em] text-[#8290a4] uppercase dark:text-[#92a0b6]">
          {t("ledger.brand")}
        </p>
      </div>
    </div>
  )
}

export default function LedgerWorkspace() {
  const { t, locale } = useLanguage()
  const toast = useToast()
  const [data, setData] = useState<LedgerData>({ version: 1, entries: [] })
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [sort, setSort] = useState<SortOrder>("newest")
  const [draft, setDraft] = useState<Draft | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [transferBusy, setTransferBusy] = useState(false)
  const [transferError, setTransferError] = useState<string | null>(null)
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(null)
  const restoreInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    try {
      setData(loadLedgerData(window.localStorage))
      setLoadError(null)
    } catch {
      setLoadError(t("ledger.invalidData"))
      toast.error(t("toast.storageReadFailed"))
    } finally {
      setLoaded(true)
    }
  }, [t])

  const summary = useMemo(() => summarizeLedger(data.entries), [data.entries])
  const visibleEntries = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    const filtered = query
      ? data.entries.filter((entry) =>
          [entry.description, entry.category, entry.notes]
            .join(" ")
            .toLocaleLowerCase()
            .includes(query),
        )
      : [...data.entries]

    filtered.sort((a, b) => {
      if (sort === "oldest") return a.date.localeCompare(b.date)
      if (sort === "description") return a.description.localeCompare(b.description)
      if (sort === "amount") return b.amount - a.amount
      return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
    })
    return filtered
  }, [data.entries, search, sort])

  function openAdd(direction: LedgerDirection = "in") {
    setSaveError(null)
    setDraft({
      id: null,
      date: todayString(),
      description: "",
      category: "",
      direction,
      amount: "",
      notes: "",
    })
  }

  const dataQuality = useMemo(
    () => countLedgerDataQualityIssues(data.entries),
    [data.entries],
  )
  const knownCategories = useMemo(
    () =>
      Array.from(
        new Set(data.entries.map((e) => e.category.trim()).filter(Boolean)),
      ).slice(0, 6),
    [data.entries],
  )

  function openEdit(entry: LedgerEntry) {
    setSaveError(null)
    setDraft({
      id: entry.id,
      date: entry.date,
      description: entry.description,
      category: entry.category,
      direction: entry.direction,
      amount: (entry.amount / 100).toFixed(2),
      notes: entry.notes,
    })
  }

  function persist(next: LedgerData, notifySuccess = true) {
    try {
      saveLedgerData(window.localStorage, next)
      setData(next)
      setLoadError(null)
      if (notifySuccess) toast.success(t("toast.saved"))
      return true
    } catch {
      setSaveError(t("ledger.saveError"))
      if (notifySuccess) toast.error(t("toast.storageWriteFailed"))
      return false
    }
  }

  function saveDraft(event: FormEvent) {
    event.preventDefault()
    if (!draft) return

    const description = draft.description.trim()
    const category = draft.category.trim()
    const amount = parseAmount(draft.amount)
    if (!description) {
      setSaveError(t("ledger.invalidDescription"))
      toast.warning(t("toast.validation"), { description: t("ledger.invalidDescription") })
      return
    }
    if (!category) {
      setSaveError(t("ledger.invalidCategory"))
      toast.warning(t("toast.validation"), { description: t("ledger.invalidCategory") })
      return
    }
    if (amount === null) {
      setSaveError(t("ledger.invalidAmount"))
      toast.warning(t("toast.validation"), { description: t("ledger.invalidAmount") })
      return
    }
    // The date must be a real calendar date the owner picked. A 1 January
    // import placeholder may still be saved unchanged (never auto-changed
    // or guessed) — it just stays flagged until the owner fixes it.
    if (!isValidLedgerDate(draft.date)) {
      setSaveError(t("ledger.invalidDate"))
      toast.warning(t("toast.validation"), { description: t("ledger.invalidDate") })
      return
    }

    const now = new Date().toISOString()
    const existing = draft.id
      ? data.entries.find((entry) => entry.id === draft.id)
      : null
    const entry: LedgerEntry = {
      id: existing?.id ?? crypto.randomUUID(),
      date: draft.date,
      description,
      category,
      direction: draft.direction,
      amount,
      notes: draft.notes.trim(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }
    const entries = existing
      ? data.entries.map((item) => (item.id === existing.id ? entry : item))
      : [entry, ...data.entries]

    if (persist({ version: 1, entries }, false)) {
      setDraft(null)
      setNotice(t("ledger.recordSaved"))
      toast.success(existing ? t("toast.updated") : t("toast.saved"))
    }
  }

  function downloadBackup(): void {
    setTransferError(null)
    setNotice(null)
    setTransferBusy(true)

    try {
      const currentData = loadLedgerData(window.localStorage)
      const serialized = serializeLedgerBackup(currentData)
      downloadFile(
        new Blob([serialized], { type: "application/json;charset=utf-8" }),
        `hisab360-ledger-backup-${dateStamp()}.json`,
      )
      toast.success(t("toast.backupDownloaded"))
    } catch (error) {
      setTransferError(
        error instanceof Error ? error.message : "The backup could not be downloaded.",
      )
      toast.error(t("toast.backupDownloadFailed"))
    } finally {
      setTransferBusy(false)
    }
  }

  async function handleBackupSelection(
    event: ChangeEvent<HTMLInputElement>,
  ): Promise<void> {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ""
    if (!file) {
      return
    }

    setTransferError(null)
    setNotice(null)
    setPendingRestore(null)
    if (file.size > LEDGER_BACKUP_MAX_BYTES) {
      setTransferError("Backup files must be 5 MB or smaller.")
      toast.error(t("toast.restoreFailed"), {
        description: "Backup files must be 5 MB or smaller.",
      })
      return
    }

    setTransferBusy(true)
    try {
      const serialized = await file.text()
      parseLedgerBackup(serialized)
      setPendingRestore({ fileName: file.name, serialized })
      toast.success(t("toast.backupValidated"))
    } catch (error) {
      setTransferError(
        error instanceof Error
          ? error.message
          : "The selected backup could not be read.",
      )
      toast.error(t("toast.restoreFailed"))
    } finally {
      setTransferBusy(false)
    }
  }

  function confirmRestore(): void {
    if (!pendingRestore) {
      return
    }

    setTransferBusy(true)
    setTransferError(null)
    setNotice(null)

    try {
      const storage = window.localStorage
      const currentRawValue = storage.getItem(LEDGER_STORAGE_KEY)
      const restoreTime = new Date()
      const exportedAt = restoreTime.toISOString()
      let beforeRestoreBackup: string
      let beforeRestoreFileName: string

      try {
        const currentData = loadLedgerData(storage)
        beforeRestoreBackup = serializeLedgerBackup(currentData, exportedAt)
        beforeRestoreFileName = `hisab360-ledger-pre-restore-backup-${dateStamp(restoreTime)}.json`
      } catch {
        if (currentRawValue === null) {
          throw new Error(
            "Current Ledger data could not be read, so restore was cancelled.",
          )
        }
        beforeRestoreBackup = serializeLedgerRawStorageSnapshot(
          currentRawValue,
          exportedAt,
        )
        beforeRestoreFileName = `hisab360-ledger-pre-restore-raw-${dateStamp(restoreTime)}.json`
      }

      downloadFile(
        new Blob([beforeRestoreBackup], {
          type: "application/json;charset=utf-8",
        }),
        beforeRestoreFileName,
      )

      const restoredData = restoreLedgerBackup(
        storage,
        pendingRestore.serialized,
        currentRawValue,
      )
      setData(restoredData)
      setLoadError(null)
      setPendingRestore(null)
      toast.success(t("toast.restoreSucceeded"))
    } catch (error) {
      setTransferError(
        error instanceof Error ? error.message : "The backup could not be restored.",
      )
      toast.error(t("toast.restoreFailed"))
    } finally {
      setTransferBusy(false)
    }
  }

  function deleteEntry() {
    if (!deleteId) return
    const entries = data.entries.filter((entry) => entry.id !== deleteId)
    if (persist({ version: 1, entries }, false)) {
      setDeleteId(null)
      setNotice(t("ledger.recordDeleted"))
      toast.success(t("toast.deleted"))
    } else {
      toast.error(t("toast.deleteFailed"))
    }
  }

  const summaryCards = [
    {
      label: t("ledger.totalIn"),
      caption: null as string | null,
      value: formatLedgerMoney(summary.moneyIn, locale),
      icon: ArrowDownLeft,
      card: "border-emerald-200/80 bg-emerald-50/80 dark:border-emerald-400/20 dark:bg-[#112a2c]",
      iconClass: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
    },
    {
      label: t("ledger.totalOut"),
      caption: null as string | null,
      value: formatLedgerMoney(summary.moneyOut, locale),
      icon: ArrowUpRight,
      card: "border-rose-200/80 bg-rose-50/80 dark:border-rose-400/20 dark:bg-[#2c1a24]",
      iconClass: "bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300",
    },
    {
      label: t("ledger.net"),
      // Signed: money out > money in shows a clear minus, never a bare positive.
      value: formatSignedLedgerMoney(summary.net, locale),
      caption:
        ledgerNetState(summary.net) === "payable"
          ? t("ledger.payable")
          : ledgerNetState(summary.net) === "receivable"
            ? t("ledger.receivable")
            : t("ledger.settled"),
      icon: Wallet,
      card:
        summary.net < 0
          ? "border-rose-300/80 bg-rose-50 dark:border-rose-400/30 dark:bg-[#2c1a24]"
          : "border-violet-200/80 bg-violet-50/80 dark:border-violet-400/20 dark:bg-[#211d36]",
      iconClass: "bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300",
    },
  ]

  if (!loaded) {
    return (
      <main className={`flex min-h-svh items-center justify-center ${colors.page}`}>
        <LoaderText />
      </main>
    )
  }

  return (
    <div className={`min-h-svh ${colors.page}`}>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-[#e0e7f1] bg-[#f7f9fd] px-5 py-7 dark:border-[#28364d] dark:bg-[#101a2b] xl:flex">
        <Brand />
        <p className="mb-3 mt-10 px-3 text-[10px] font-semibold tracking-[0.14em] text-[#8b98ac] uppercase dark:text-[#8593aa]">
          {t("common.workspace")}
        </p>
        <PrimaryNavigation active="Ledger" />
        <div className="mt-auto rounded-2xl border border-emerald-200/70 bg-emerald-50/70 p-4 dark:border-emerald-400/15 dark:bg-emerald-400/[0.06]">
          <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">{t("ledger.brand")}</p>
          <p className="mt-2 text-xs leading-5 text-[#718098] dark:text-[#a7b3c8]">{t("ledger.simpleLedgerNote")}</p>
        </div>
      </aside>

      <main className="min-h-svh pb-32 xl:ml-64 xl:pb-12">
        <div className="mx-auto w-full max-w-[1320px] px-4 pb-8 pt-4 sm:px-7 sm:pt-6 lg:px-10 lg:pt-8">
          <header className="mb-6 flex items-center justify-between gap-3">
            <div className="xl:hidden"><Brand /></div>
            <div className="hidden xl:block">
              <p className="text-[10px] font-bold tracking-[0.14em] text-[#8492a7] uppercase dark:text-[#8f9db3]">{t("ledger.workspace")}</p>
              <h1 className="mt-1 text-xl font-bold tracking-[-0.035em] text-[#1b2a40] dark:text-white">{t("ledger.title")}</h1>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <div className="hidden items-center gap-2 rounded-full border border-[#e0e7f1] bg-white/80 px-3 py-2 text-[11px] font-semibold text-[#5d6e87] dark:border-[#293850] dark:bg-[#141f32] dark:text-[#b5c1d4] sm:flex">
                <CalendarDays aria-hidden="true" className="size-4" />
                <CurrentDate />
              </div>
              <ThemeToggle />
              <LanguageSwitcher />
            </div>
          </header>

          <section className="mb-5 overflow-hidden rounded-[27px] border border-[#263c5a] bg-[#14253f] p-5 text-white shadow-[0_18px_42px_-28px_rgba(15,35,67,0.75)] sm:p-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3 py-1.5 text-[10px] font-bold tracking-wide text-emerald-100">
              <span className="size-1.5 rounded-full bg-emerald-300" />
              {t("ledger.records")}
            </span>
            <p className="mt-4 text-sm font-medium text-slate-300"><DashboardGreeting /></p>
            <h2 className="mt-1 text-[24px] font-bold tracking-[-0.04em] sm:text-[30px]">{t("ledger.title")}</h2>
            <p className="mt-2 max-w-xl text-xs leading-5 text-slate-300">{t("ledger.subtitle")}</p>
          </section>

          <SyncStatusLine className="mb-4 text-[#51627a] dark:text-[#bdc8d8]" />

          {dataQuality.affectedEntries > 0 ? (
            <div role="alert" className="mb-4 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-400/30 dark:bg-amber-400/10">
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-amber-700 dark:text-amber-300" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-amber-900 dark:text-amber-100">{t("ledger.dataQualityTitle")}</p>
                <p className="mt-1 text-sm leading-6 text-amber-900/90 dark:text-amber-100/90">
                  {t("ledger.dataQualityBody", {
                    count: dataQuality.affectedEntries,
                    dates: dataQuality.missingDate,
                    categories: dataQuality.missingCategory,
                  })}
                </p>
              </div>
            </div>
          ) : null}

          {loadError ? (
            <div role="alert" className="mb-4 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-200">
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {loadError}
            </div>
          ) : null}

          {notice ? (
            <div role="status" className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200">
              {notice}
            </div>
          ) : null}

          <section aria-label={t("ledger.records")} className="mb-5 grid gap-3 sm:grid-cols-3">
            {summaryCards.map(({ label, value, caption, icon: Icon, card, iconClass }) => (
              <article key={label} className={`min-w-0 rounded-[22px] border p-5 ${card}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#51627a] dark:text-[#afbdd1]">{label}</p>
                    <p className="mt-2 break-words text-[28px] leading-tight font-bold tracking-[-0.04em] tabular-nums text-[#172338] dark:text-white">{value}</p>
                    {caption ? (
                      <p className="mt-1 text-sm font-bold text-[#51627a] dark:text-[#c4d0e2]">{caption}</p>
                    ) : null}
                  </div>
                  <div className={`flex size-10 items-center justify-center rounded-[14px] ${iconClass}`}>
                    <Icon aria-hidden="true" className="size-[18px]" />
                  </div>
                </div>
              </article>
            ))}
          </section>

          <section className={`${colors.panel} mb-5 p-4 sm:p-5`}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[15px] font-semibold text-[#1b2a40] dark:text-[#f1f5ff]">{t("ledger.records")}</h2>
                <p className="mt-1 text-xs text-[#718098] dark:text-[#a7b3c8]">{t("ledger.simpleLedgerNote")}</p>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:flex">
                <Button type="button" onClick={() => openAdd("in")} className="min-h-14 rounded-xl bg-emerald-600 px-4 text-base font-bold text-white hover:bg-emerald-700">
                  {t("ledger.receive")}
                </Button>
                <Button type="button" onClick={() => openAdd("out")} className="min-h-14 rounded-xl bg-rose-600 px-4 text-base font-bold text-white hover:bg-rose-700">
                  {t("ledger.expense")}
                </Button>
              </div>
            </div>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_170px]">
              <label className="relative block">
                <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#8492a7]" />
                <span className="sr-only">{t("ledger.search")}</span>
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t("ledger.search")}
                  className={`${colors.input} pl-10`}
                />
              </label>
              <label className="block">
                <span className="sr-only">{t("ledger.sort")}</span>
                <select
                  value={sort}
                  onChange={(event) => setSort(event.target.value as SortOrder)}
                  className={colors.input}
                >
                  <option value="newest">{t("ledger.newest")}</option>
                  <option value="oldest">{t("ledger.oldest")}</option>
                  <option value="description">{t("ledger.descriptionSort")}</option>
                  <option value="amount">{t("ledger.amountSort")}</option>
                </select>
              </label>
            </div>

            {visibleEntries.length === 0 ? (
              <div className="mt-4 flex min-h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-[#dfe6f0] text-center dark:border-[#293850]">
                <Wallet aria-hidden="true" className="size-8 text-[#9aa7ba] dark:text-[#72829a]" />
                <p className="mt-3 text-sm font-semibold text-[#51627a] dark:text-[#bdc8d8]">{t("ledger.empty")}</p>
                <p className="mt-1 text-xs text-[#8492a7] dark:text-[#92a0b6]">{t("ledger.emptyHint")}</p>
              </div>
            ) : (
              <>
                <ul className="mt-4 grid gap-2.5 lg:hidden">
                  {visibleEntries.map((entry) => (
                    <li key={entry.id} className="rounded-2xl border border-[#e1e8f2] p-4 dark:border-[#293850]">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#203049] dark:text-[#edf3ff]">{entry.description}</p>
                          <p className="mt-1 text-[11px] text-[#718098] dark:text-[#a7b3c8]">{entry.category.trim() || t("ledger.missingCategory")} · {formatDate(entry.date, locale, t("ledger.missingDate"))}{isMissingLedgerDate(entry.date) ? <FixDateBadge /> : null}</p>
                        </div>
                        <p className={`shrink-0 text-sm font-bold ${entry.direction === "in" ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"}`}>
                          {entry.direction === "in" ? "+" : "−"}{formatLedgerMoney(entry.amount, locale)}
                        </p>
                      </div>
                      <div className="mt-3 flex gap-2">
                        <Button type="button" variant="outline" onClick={() => openEdit(entry)} className="min-h-12 flex-1 rounded-xl text-sm font-semibold">
                          <Pencil aria-hidden="true" className="size-3.5" />
                          {t("common.edit")}
                        </Button>
                        <Button type="button" variant="outline" onClick={() => setDeleteId(entry.id)} className="min-h-12 min-w-12 rounded-xl px-3 text-sm text-rose-700 dark:text-rose-300">
                          <Trash2 aria-hidden="true" className="size-3.5" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 hidden overflow-x-auto lg:block">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[#e7edf4] text-[11px] text-[#718098] dark:border-[#293850] dark:text-[#a7b3c8]">
                        <th className="px-3 py-3 font-semibold">{t("common.date")}</th>
                        <th className="px-3 py-3 font-semibold">{t("ledger.description")}</th>
                        <th className="px-3 py-3 font-semibold">{t("ledger.category")}</th>
                        <th className="px-3 py-3 font-semibold">{t("ledger.direction")}</th>
                        <th className="px-3 py-3 text-right font-semibold">{t("common.amount")}</th>
                        <th className="px-3 py-3 text-right font-semibold">{t("common.edit")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleEntries.map((entry) => (
                        <tr key={entry.id} className="border-b border-[#edf1f6] text-sm dark:border-[#293850]/70">
                          <td className="px-3 py-3 text-xs whitespace-nowrap text-[#718098] dark:text-[#a7b3c8]">{formatDate(entry.date, locale, t("ledger.missingDate"))}{isMissingLedgerDate(entry.date) ? <FixDateBadge /> : null}</td>
                          <td className="max-w-[220px] px-3 py-3 font-semibold text-[#203049] dark:text-[#edf3ff]">
                            <p className="truncate">{entry.description}</p>
                          </td>
                          <td className="px-3 py-3 text-[#51627a] dark:text-[#bdc8d8]">{entry.category.trim() || t("ledger.missingCategory")}</td>
                          <td className="px-3 py-3 text-xs font-semibold">{entry.direction === "in" ? t("ledger.moneyIn") : t("ledger.moneyOut")}</td>
                          <td className={`px-3 py-3 text-right font-bold ${entry.direction === "in" ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"}`}>
                            {entry.direction === "in" ? "+" : "−"}{formatLedgerMoney(entry.amount, locale)}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex justify-end gap-1">
                              <Button type="button" variant="ghost" onClick={() => openEdit(entry)} className="size-11 rounded-xl p-0" aria-label={t("ledger.edit")}><Pencil className="size-4" /></Button>
                              <Button type="button" variant="ghost" onClick={() => setDeleteId(entry.id)} className="size-11 rounded-xl p-0 text-rose-700 dark:text-rose-300" aria-label={t("ledger.deleteTitle")}><Trash2 className="size-4" /></Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          <section className={`${colors.panel} p-4 sm:p-5`}>
            <div className="flex items-center gap-2">
              <ShieldCheck aria-hidden="true" className="size-4 text-emerald-700 dark:text-emerald-300" />
              <h2 className="text-[15px] font-semibold text-[#1b2a40] dark:text-[#f1f5ff]">{t("ledger.protection.title")}</h2>
            </div>
            <p className="mt-1 text-xs text-[#718098] dark:text-[#a7b3c8]">{t("ledger.protection.detail")}</p>
            <p className="mt-3 text-xs leading-5 text-[#718098] dark:text-[#a7b3c8]">{t("ledger.protection.description")}</p>
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              <Button
                type="button"
                variant="outline"
                disabled={!loaded || transferBusy}
                onClick={downloadBackup}
                className="min-h-12 min-w-0 justify-start gap-2 rounded-xl border-emerald-200 bg-emerald-50/70 px-3 text-sm font-bold whitespace-normal text-emerald-900 hover:bg-emerald-100 dark:border-emerald-400/20 dark:bg-emerald-400/[0.08] dark:text-emerald-100 dark:hover:bg-emerald-400/[0.14]"
              >
                {transferBusy ? (
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                ) : (
                  <Download aria-hidden="true" className="size-4" />
                )}
                {t("ledger.protection.downloadBackup")}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!loaded || transferBusy}
                onClick={() => restoreInputRef.current?.click()}
                className="min-h-12 min-w-0 justify-start gap-2 rounded-xl px-3 text-sm font-bold whitespace-normal"
              >
                <Upload aria-hidden="true" className="size-4" />
                {t("ledger.protection.restoreBackup")}
              </Button>
              <input
                ref={restoreInputRef}
                type="file"
                accept=".json,application/json"
                aria-label={t("ledger.protection.chooseFile")}
                className="sr-only"
                onChange={handleBackupSelection}
              />
            </div>
            {transferError ? (
              <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-200">
                {transferError}
              </p>
            ) : null}
          </section>
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#dfe6f0] bg-[#f7f9fd]/95 px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-22px_rgba(15,35,67,0.6)] backdrop-blur dark:border-[#28364d] dark:bg-[#101a2b]/95 xl:hidden">
        <PrimaryNavigation active="Ledger" mobile />
      </div>

      {draft ? (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#091222]/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-5" role="presentation">
          <section role="dialog" aria-modal="true" aria-label={draft.id ? t("ledger.edit") : t("ledger.add")} className="max-h-[92svh] w-full overflow-y-auto rounded-t-[26px] border border-[#dfe6f0] bg-[#f7f9fd] p-5 shadow-2xl dark:border-[#293850] dark:bg-[#101a2b] sm:max-w-[520px] sm:rounded-[24px]">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#1b2a40] dark:text-white">{draft.id ? t("ledger.edit") : t("ledger.add")}</h2>
              <button type="button" onClick={() => setDraft(null)} className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-[#dfe6f0] bg-white text-[#64748b] dark:border-[#293850] dark:bg-[#141f32] dark:text-[#b5c1d4]" aria-label={t("common.close")}><X className="size-4" /></button>
            </div>
            <form onSubmit={saveDraft} className="space-y-4">
              {/* Fewer steps: direction is already chosen by the big
                  receive/expense button; amount comes first and big. */}
              <div className="grid grid-cols-2 gap-2.5" role="group" aria-label={t("ledger.direction")}>
                <button type="button" aria-pressed={draft.direction === "in"} onClick={() => setDraft({ ...draft, direction: "in" })} className={`min-h-14 rounded-xl border-2 px-2 text-base font-bold ${draft.direction === "in" ? "border-emerald-600 bg-emerald-600 text-white" : "border-[#dce4ef] bg-white text-[#51627a] dark:border-[#33425b] dark:bg-[#101a2b] dark:text-[#bdc8d8]"}`}>{t("ledger.receive")}</button>
                <button type="button" aria-pressed={draft.direction === "out"} onClick={() => setDraft({ ...draft, direction: "out" })} className={`min-h-14 rounded-xl border-2 px-2 text-base font-bold ${draft.direction === "out" ? "border-rose-600 bg-rose-600 text-white" : "border-[#dce4ef] bg-white text-[#51627a] dark:border-[#33425b] dark:bg-[#101a2b] dark:text-[#bdc8d8]"}`}>{t("ledger.expense")}</button>
              </div>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-[#51627a] dark:text-[#c4d0e2]">{t("ledger.amountFirst")}</span>
                <input autoFocus inputMode="decimal" value={draft.amount} onChange={(event) => setDraft({ ...draft, amount: event.target.value })} className={`${colors.input} min-h-16 text-2xl font-bold tabular-nums`} required />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-[#51627a] dark:text-[#c4d0e2]">{t("ledger.description")}</span>
                <input value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} className={colors.input} required />
              </label>
              <div>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-[#51627a] dark:text-[#c4d0e2]">{t("ledger.category")}</span>
                  <input value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })} className={colors.input} required />
                </label>
                {knownCategories.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {knownCategories.map((category) => (
                      <button key={category} type="button" onClick={() => setDraft({ ...draft, category })} className="min-h-11 rounded-full border border-[#dce4ef] bg-white px-4 text-sm font-semibold text-[#51627a] dark:border-[#33425b] dark:bg-[#101a2b] dark:text-[#bdc8d8]">{category}</button>
                    ))}
                  </div>
                ) : null}
              </div>
              <div>
                {draft.id && isMissingLedgerDate(draft.date) ? (
                  <p role="alert" className="mb-2 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm font-semibold text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100">
                    <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                    <span>{t("ledger.fixDate")} — {t("ledger.fixDateHint")}</span>
                  </p>
                ) : null}
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-[#51627a] dark:text-[#c4d0e2]">{t("common.date")}</span>
                  <input type="date" value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} className={`${colors.input} ${draft.id && isMissingLedgerDate(draft.date) ? "border-amber-400 dark:border-amber-300/60" : ""}`} required />
                </label>
              </div>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-[#51627a] dark:text-[#c4d0e2]">{t("ledger.notes")}</span>
                <textarea value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} className={`${colors.input} h-20 resize-none py-3`} />
              </label>
              {saveError ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-200">{saveError}</p> : null}
              <div className="flex gap-2 pt-1">
                <Button type="button" variant="outline" onClick={() => setDraft(null)} className="min-h-12 flex-1 rounded-xl text-base font-semibold">{t("common.cancel")}</Button>
                <Button type="submit" className="min-h-14 flex-1 rounded-xl text-base font-bold">{t("common.saveEntry")}</Button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {deleteId ? (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#091222]/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-5" role="presentation">
          <section role="alertdialog" aria-modal="true" aria-labelledby="delete-ledger-title" className="w-full rounded-t-[26px] border border-[#dfe6f0] bg-[#f7f9fd] p-5 dark:border-[#293850] dark:bg-[#101a2b] sm:max-w-md sm:rounded-[24px]">
            <h2 id="delete-ledger-title" className="text-lg font-bold text-[#1b2a40] dark:text-white">{t("ledger.deleteTitle")}</h2>
            <p className="mt-2 text-sm leading-6 text-[#718098] dark:text-[#a7b3c8]">{t("ledger.deleteDescription")}</p>
            {saveError ? <p role="alert" className="mt-3 text-xs font-medium text-rose-700 dark:text-rose-300">{saveError}</p> : null}
            <div className="mt-5 flex gap-2">
              <Button type="button" variant="outline" onClick={() => setDeleteId(null)} className="min-h-12 flex-1 rounded-xl text-base font-semibold">{t("common.cancel")}</Button>
              <Button type="button" onClick={deleteEntry} className="h-12 flex-1 rounded-xl bg-rose-600 text-white hover:bg-rose-700">{t("trading.action.delete")}</Button>
            </div>
          </section>
        </div>
      ) : null}

      {pendingRestore ? (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#091222]/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-5" role="presentation">
          <section role="alertdialog" aria-modal="true" aria-labelledby="ledger-restore-title" aria-describedby="ledger-restore-description" className="w-full rounded-t-[26px] border border-[#dfe6f0] bg-[#f7f9fd] p-5 dark:border-[#293850] dark:bg-[#101a2b] sm:max-w-md sm:rounded-[24px]">
            <div className="flex items-start gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200">
                <ShieldCheck aria-hidden="true" className="size-5" />
              </div>
              <div className="min-w-0">
                <h2 id="ledger-restore-title" className="text-lg font-bold text-[#1b2a40] dark:text-white">{t("ledger.restore.confirmTitle")}</h2>
                <p id="ledger-restore-description" className="mt-2 break-all text-sm leading-6 text-[#718098] dark:text-[#a7b3c8]">
                  {t("ledger.restore.confirmDescription", { fileName: pendingRestore.fileName })}
                </p>
              </div>
            </div>
            {transferError ? <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-200">{transferError}</p> : null}
            <div className="mt-5 flex gap-2">
              <Button type="button" variant="outline" disabled={transferBusy} autoFocus onClick={() => { setPendingRestore(null); setTransferError(null) }} className="min-h-12 flex-1 rounded-xl text-base font-semibold">{t("common.cancel")}</Button>
              <Button type="button" disabled={transferBusy} onClick={confirmRestore} className="h-12 flex-1 rounded-xl bg-rose-600 text-white hover:bg-rose-700">
                {transferBusy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : t("ledger.restore.confirm")}
              </Button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  )
}

function LoaderText() {
  const { t } = useLanguage()
  return (
    <span role="status" className="flex items-center gap-3 text-base font-semibold text-[#51627a] dark:text-[#bdc8d8]">
      <LoaderCircle aria-hidden="true" className="size-6 animate-spin" />
      {t("dashboard.loading")}
    </span>
  )
}
