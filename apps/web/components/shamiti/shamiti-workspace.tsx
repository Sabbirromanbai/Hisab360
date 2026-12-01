"use client"

import {
  useRef,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
} from "react"
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeDollarSign,
  Banknote,
  BookOpenText,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Download,
  FileSpreadsheet,
  History,
  Landmark,
  LoaderCircle,
  Plus,
  Search,
  ShieldCheck,
  Upload,
  UsersRound,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import CurrentDate from "@/components/current-date"
import DashboardGreeting from "@/components/dashboard-greeting"
import LanguageSwitcher from "@/components/language-switcher"
import { useLanguage } from "@/components/language-provider"
import { useToast } from "@/components/toast-provider"
import PrimaryNavigation from "@/components/primary-navigation"
import ThemeToggle from "@/components/theme-toggle"
import {
  monthMessageKeys,
  type TranslationKey,
} from "@/lib/i18n/messages"
import {
  translateShamitiError,
  translateWorkbookDiscrepancy,
} from "@/lib/i18n/shamiti-messages"
import { applyEntry, calculateSummary, getWorkbookDiscrepancies } from "@/lib/shamiti/calculations"
import {
  parseShamitiBackup,
  restoreShamitiBackup,
  serializeRawStorageSnapshot,
  serializeShamitiBackup,
  SHAMITI_BACKUP_MAX_BYTES,
} from "@/lib/shamiti/backup"
import {
  formatMoney,
  formatMoneyInput,
  parseMoneyInput,
  sumMoney,
} from "@/lib/shamiti/money"
import {
  loadShamitiData,
  saveShamitiData,
  SHAMITI_STORAGE_KEY,
} from "@/lib/shamiti/storage"
import {
  MONTHS,
  type EntryCommand,
  type EntryKind,
  type EntryMode,
  type ShamitiData,
  type ShareRecord,
} from "@/lib/shamiti/types"

type EntryDraft = {
  kind: EntryKind
  memberId: string | null
  monthIndex: number | null
  mode: EntryMode
  amount: string
}

type PendingRestore = {
  fileName: string
  serialized: string
}

type Notice =
  | { type: "entry"; entryKind: EntryKind }
  | { type: "backup" }
  | { type: "restore" }
  | { type: "excel" }

const kindLabelKeys: Record<EntryKind, TranslationKey> = {
  installment: "shamiti.kind.installment",
  acc: "shamiti.kind.acc",
  fine: "shamiti.kind.fine",
  "bank-deposit": "shamiti.kind.bankDeposit",
  "cash-deposit": "shamiti.kind.cashDeposit",
  "cheque-withdrawal": "shamiti.kind.chequeWithdrawal",
}

function getMonthLabel(monthIndex: number, t: (key: TranslationKey) => string) {
  const key = monthMessageKeys[monthIndex]
  return t(key ?? "common.month.january")
}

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

const kindIcons: Record<EntryKind, LucideIcon> = {
  installment: ArrowDownLeft,
  acc: BadgeDollarSign,
  fine: CircleDollarSign,
  "bank-deposit": Landmark,
  "cash-deposit": Banknote,
  "cheque-withdrawal": ArrowUpRight,
}

const colors = {
  page: "bg-[#f1f5fb] text-[#172338] dark:bg-[#0b1321] dark:text-[#edf3ff]",
  panel:
    "min-w-0 rounded-[24px] border border-[#e1e8f2] bg-white shadow-[0_12px_30px_-24px_rgba(27,45,75,0.5)] dark:border-[#28364d] dark:bg-[#141f32]",
  heading: "text-[15px] font-semibold tracking-[-0.02em] text-[#1b2a40] dark:text-[#f1f5ff]",
  muted: "text-xs leading-5 text-[#718098] dark:text-[#a7b3c8]",
  input:
    "h-12 w-full rounded-xl border border-[#dce4ef] bg-white px-3 text-sm text-[#203049] outline-none transition-colors placeholder:text-[#94a1b5] focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/20 dark:border-[#33425b] dark:bg-[#101a2b] dark:text-white dark:placeholder:text-[#8492a8] dark:focus-visible:border-emerald-400",
}

const summaryStyles = {
  emerald: {
    card: "border-emerald-200/80 bg-emerald-50/80 dark:border-emerald-400/20 dark:bg-[#112a2c]",
    icon: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
    note: "text-emerald-800/70 dark:text-emerald-100/65",
  },
  amber: {
    card: "border-amber-200/80 bg-amber-50/80 dark:border-amber-400/20 dark:bg-[#2b241a]",
    icon: "bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300",
    note: "text-amber-900/65 dark:text-amber-100/65",
  },
  violet: {
    card: "border-violet-200/80 bg-violet-50/80 dark:border-violet-400/20 dark:bg-[#211d36]",
    icon: "bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300",
    note: "text-violet-900/65 dark:text-violet-100/65",
  },
  blue: {
    card: "border-sky-200/80 bg-sky-50/80 dark:border-sky-400/20 dark:bg-[#172942]",
    icon: "bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300",
    note: "text-sky-900/65 dark:text-sky-100/65",
  },
}

const memberAccents = [
  "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200",
  "bg-violet-100 text-violet-800 dark:bg-violet-400/15 dark:text-violet-200",
  "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200",
  "bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-200",
]

function Brand() {
  const { t } = useLanguage()

  return (
    <div className="flex items-center gap-3">
      <div className="flex size-10 items-center justify-center rounded-[15px] bg-emerald-600 text-white shadow-sm shadow-emerald-900/15">
        <Wallet aria-hidden="true" className="size-5" strokeWidth={2} />
      </div>
      <div>
        <p className="text-[16px] leading-5 font-bold tracking-[-0.04em] text-[#172338] dark:text-white">
          HISAB<span className="text-emerald-600 dark:text-emerald-300">360</span>
        </p>
        <p className="mt-0.5 text-[9px] font-semibold tracking-[0.15em] text-[#8290a4] uppercase dark:text-[#92a0b6]">
          {t("shamiti.brand")}
        </p>
      </div>
    </div>
  )
}

function Sidebar() {
  const { t } = useLanguage()

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-[#e0e7f1] bg-[#f7f9fd] px-5 py-7 dark:border-[#28364d] dark:bg-[#101a2b] lg:flex">
      <Brand />
      <p className="mb-3 mt-10 px-3 text-[10px] font-semibold tracking-[0.14em] text-[#8b98ac] uppercase dark:text-[#8593aa]">
        {t("common.workspace")}
      </p>
      <PrimaryNavigation active="Shamiti" />
      <div className="mt-auto rounded-2xl border border-emerald-200/70 bg-emerald-50/70 p-4 dark:border-emerald-400/15 dark:bg-emerald-400/[0.06]">
        <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200">
          <ShieldCheck aria-hidden="true" className="size-4" />
          <span className="text-xs font-semibold">{t("shamiti.safeRecords")}</span>
        </div>
        <p className="mt-2 text-[11px] leading-5 text-[#667890] dark:text-[#a7b3c8]">
          {t("shamiti.sourceProtection")}
        </p>
      </div>
    </aside>
  )
}

function SummaryCard({
  icon: Icon,
  label,
  value,
  note,
  tone,
}: {
  icon: LucideIcon
  label: TranslationKey
  value: string
  note: TranslationKey
  tone: keyof typeof summaryStyles
}) {
  const { t } = useLanguage()
  const style = summaryStyles[tone]

  return (
    <article
      className={`min-w-0 rounded-[21px] border p-4 shadow-[0_10px_24px_-22px_rgba(28,48,78,0.5)] sm:p-5 ${style.card}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-[#56677f] dark:text-[#bdc8da]">
            {t(label)}
          </p>
          <p className="mt-2 break-words text-[19px] leading-tight font-bold tracking-[-0.045em] text-[#16243a] dark:text-white sm:text-[22px]">
            {value}
          </p>
        </div>
        <span className={`flex size-10 shrink-0 items-center justify-center rounded-[14px] ${style.icon}`}>
          <Icon aria-hidden="true" className="size-[19px]" strokeWidth={1.9} />
        </span>
      </div>
      <p className={`mt-2 text-[10px] leading-4 ${style.note}`}>{t(note)}</p>
    </article>
  )
}

function ActionCard({
  icon: Icon,
  title,
  detail,
  tone,
  disabled,
  onClick,
}: {
  icon: LucideIcon
  title: TranslationKey
  detail: TranslationKey
  tone: "emerald" | "violet" | "amber"
  disabled: boolean
  onClick: () => void
}) {
  const { t } = useLanguage()
  const styles = {
    emerald:
      "border-emerald-200 bg-emerald-50/80 text-emerald-900 hover:border-emerald-300 hover:bg-emerald-100/80 dark:border-emerald-400/20 dark:bg-[#122d2d] dark:text-emerald-100 dark:hover:bg-[#183b39]",
    violet:
      "border-violet-200 bg-violet-50/80 text-violet-900 hover:border-violet-300 hover:bg-violet-100/80 dark:border-violet-400/20 dark:bg-[#211d36] dark:text-violet-100 dark:hover:bg-[#2a2446]",
    amber:
      "border-amber-200 bg-amber-50/80 text-amber-950 hover:border-amber-300 hover:bg-amber-100/80 dark:border-amber-400/20 dark:bg-[#2b241a] dark:text-amber-100 dark:hover:bg-[#3b3020]",
  }
  const iconStyles = {
    emerald: "bg-emerald-600 text-white dark:bg-emerald-400/20 dark:text-emerald-200",
    violet: "bg-violet-600 text-white dark:bg-violet-400/20 dark:text-violet-200",
    amber: "bg-amber-500 text-white dark:bg-amber-400/20 dark:text-amber-200",
  }

  return (
    <Button
      type="button"
      variant="outline"
      disabled={disabled}
      className={`group h-auto min-h-[76px] justify-start gap-3 rounded-[20px] border p-3 text-left shadow-sm shadow-slate-900/[0.02] transition-colors sm:min-h-[88px] sm:p-4 ${styles[tone]}`}
      onClick={onClick}
    >
      <span className={`flex size-11 shrink-0 items-center justify-center rounded-2xl ${iconStyles[tone]}`}>
        <Icon aria-hidden="true" className="size-[21px]" strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold">{t(title)}</span>
        <span className="mt-1 block text-[10px] font-medium opacity-70 sm:text-[11px]">
          {t(detail)}
        </span>
      </span>
      <ArrowRight
        aria-hidden="true"
        className="size-4 shrink-0 opacity-50 transition-transform group-hover:translate-x-0.5"
      />
    </Button>
  )
}

function SectionHeading({
  icon: Icon,
  title,
  detail,
}: {
  icon: LucideIcon
  title: string
  detail?: string
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-[14px] bg-slate-100 text-slate-600 dark:bg-white/[0.06] dark:text-slate-200">
        <Icon aria-hidden="true" className="size-[18px]" strokeWidth={1.9} />
      </span>
      <div className="min-w-0">
        <h2 className={colors.heading}>{title}</h2>
        {detail ? <p className={`mt-0.5 ${colors.muted}`}>{detail}</p> : null}
      </div>
    </div>
  )
}

function getMemberTotal(record: ShareRecord): number {
  return sumMoney([
    ...record.installments,
    record.acc,
    ...record.fines,
  ])
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase()
}

function MemberCard({
  record,
  index,
  onOpen,
}: {
  record: ShareRecord
  index: number
  onOpen: () => void
}) {
  const { t } = useLanguage()

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="group flex min-h-[78px] w-full items-center gap-3 rounded-[19px] border border-[#e2e9f2] bg-white p-3 text-left shadow-[0_8px_20px_-20px_rgba(27,45,75,0.6)] transition-colors hover:border-emerald-300 hover:bg-emerald-50/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 dark:border-[#293850] dark:bg-[#141f32] dark:hover:border-emerald-400/40 dark:hover:bg-[#172a35] sm:p-4"
      >
        <span
          className={`flex size-11 shrink-0 items-center justify-center rounded-[16px] text-xs font-bold ${memberAccents[index % memberAccents.length]}`}
        >
          {getInitials(record.name)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-bold text-[#1d2c43] dark:text-white">
            {record.name}
          </span>
          <span className="mt-1 block text-[10px] font-medium text-[#75849b] dark:text-[#a8b4c8]">
            {t("shamiti.share", { serial: record.serial })}{" "}
            <span className="px-1 text-slate-300">·</span>
            {t("shamiti.record", { row: record.sourceRow })}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-[11px] font-bold tabular-nums text-[#344761] dark:text-[#e1e8f4]">
            {formatMoney(getMemberTotal(record))}
          </span>
          <span className="mt-1 block text-[9px] font-semibold tracking-wide text-emerald-700 uppercase dark:text-emerald-300">
            {t("shamiti.viewRecord")}
          </span>
        </span>
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 dark:text-slate-500"
        />
      </button>
    </li>
  )
}

function CloseButton({ onClick }: { onClick: () => void }) {
  const { t } = useLanguage()

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="size-10 rounded-full text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
      onClick={onClick}
      aria-label={t("shamiti.close")}
      autoFocus
    >
      <X aria-hidden="true" className="size-5" />
    </Button>
  )
}

function SheetBackdrop({
  children,
  onDismiss,
  labelledBy,
}: {
  children: React.ReactNode
  onDismiss: () => void
  labelledBy: string
}) {
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      onDismiss()
    }
  }

  function handleMouseDown(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) {
      onDismiss()
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-[#091222]/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-5"
      role="presentation"
      onKeyDown={handleKeyDown}
      onMouseDown={handleMouseDown}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-[28px] border border-[#dce5f0] bg-[#f8faff] p-4 pb-[max(env(safe-area-inset-bottom),16px)] shadow-2xl shadow-slate-950/25 dark:border-[#34445e] dark:bg-[#111b2c] sm:rounded-[28px] sm:p-6"
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-600 sm:hidden"
        />
        {children}
      </section>
    </div>
  )
}

function EntrySheet({
  draft,
  members,
  busy,
  error,
  onDraftChange,
  onSubmit,
  onCancel,
}: {
  draft: EntryDraft
  members: ShamitiData["records"]
  busy: boolean
  error: string | null
  onDraftChange: (draft: EntryDraft) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onCancel: () => void
}) {
  const { t } = useLanguage()
  const Icon = kindIcons[draft.kind]
  const needsMember =
    draft.kind === "installment" || draft.kind === "acc" || draft.kind === "fine"
  const needsMonth = draft.kind !== "acc"
  const titleId = "shamiti-entry-title"

  return (
    <SheetBackdrop onDismiss={onCancel} labelledBy={titleId}>
      <header className="mb-5 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-[17px] bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-200">
            <Icon aria-hidden="true" className="size-6" />
          </span>
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-bold tracking-[-0.03em] text-[#18283f] dark:text-white">
              {t(kindLabelKeys[draft.kind])}
            </h2>
            <p className={`mt-1 ${colors.muted}`}>
              {draft.mode === "replace"
                ? t("shamiti.entry.updateValue")
                : t("shamiti.entry.addAmount")}
            </p>
          </div>
        </div>
        <CloseButton onClick={onCancel} />
      </header>

      <form className="grid gap-4" onSubmit={onSubmit}>
        {needsMember ? (
          <label className="grid gap-2 text-xs font-bold text-[#455670] dark:text-[#c1ccdd]">
            {t("shamiti.entry.memberShare")}
            <select
              required
              value={draft.memberId ?? ""}
              onChange={(event) =>
                onDraftChange({
                  ...draft,
                  memberId: event.target.value || null,
                })
              }
              className={colors.input}
            >
              <option value="">{t("shamiti.entry.chooseMember")}</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name} · {t("shamiti.share", { serial: member.serial })} ·{" "}
                  {t("shamiti.record", { row: member.sourceRow })}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {needsMonth ? (
          <label className="grid gap-2 text-xs font-bold text-[#455670] dark:text-[#c1ccdd]">
            {t("common.month")}
            <select
              required
              value={draft.monthIndex === null ? "" : String(draft.monthIndex)}
              onChange={(event) =>
                onDraftChange({
                  ...draft,
                  monthIndex:
                    event.target.value === "" ? null : Number(event.target.value),
                })
              }
              className={colors.input}
            >
              <option value="">{t("shamiti.entry.chooseMonth")}</option>
              {MONTHS.map((month, monthIndex) => (
                <option key={month} value={monthIndex}>
                  {getMonthLabel(monthIndex, t)}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <label className="grid gap-2 text-xs font-bold text-[#455670] dark:text-[#c1ccdd]">
          {t(draft.mode === "add" ? "shamiti.entry.amountToAdd" : "shamiti.entry.newAmount")}
          <span className="flex h-[60px] items-center gap-2 rounded-[16px] border border-[#dce4ef] bg-white px-4 transition-colors focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 dark:border-[#33425b] dark:bg-[#101a2b] dark:focus-within:border-emerald-400">
            <span className="text-xl font-semibold text-emerald-700 dark:text-emerald-300">
              ৳
            </span>
            <input
              autoComplete="off"
              inputMode="decimal"
              required
              value={draft.amount}
              onChange={(event) =>
                onDraftChange({ ...draft, amount: event.target.value })
              }
              placeholder="0.00"
              aria-describedby={error ? "shamiti-entry-error" : undefined}
              className="h-full min-w-0 flex-1 bg-transparent text-xl font-bold tabular-nums text-[#18283f] outline-none placeholder:text-[#a3afbf] dark:text-white dark:placeholder:text-[#75849b]"
            />
            <span className="text-[10px] font-semibold text-[#8290a4] dark:text-[#9aa8be]">
              {t("shamiti.entry.currency")}
            </span>
          </span>
        </label>

        {draft.kind === "fine" ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-5 text-amber-950 dark:border-amber-400/20 dark:bg-[#2b241a] dark:text-amber-100">
            {t("shamiti.entry.finePolicy")}
          </div>
        ) : null}

        {error ? (
          <p
            id="shamiti-entry-error"
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-200"
          >
            {error}
          </p>
        ) : null}

        <div className="grid grid-cols-2 gap-3 pt-1">
          <Button
            type="button"
            variant="outline"
            className="h-12 rounded-xl border-[#dce4ef] bg-white text-sm font-semibold text-[#455670] dark:border-[#33425b] dark:bg-[#17243a] dark:text-[#d4deed]"
            disabled={busy}
            onClick={onCancel}
          >
            {t("common.cancel")}
          </Button>
          <Button
            type="submit"
            className="h-12 rounded-xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-[#06251c] dark:hover:bg-emerald-400"
            disabled={busy}
          >
            {busy ? <LoaderCircle /> : <Check />}
            {t("shamiti.entry.save")}
          </Button>
        </div>
      </form>
    </SheetBackdrop>
  )
}

function EditButton({
  label,
  onClick,
  disabled,
}: {
  label: string
  onClick: () => void
  disabled: boolean
}) {
  const { t } = useLanguage()

  return (
    <Button
      type="button"
      variant="outline"
      className="h-9 min-w-16 rounded-lg border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 dark:border-[#3a4960] dark:bg-[#17243a] dark:text-slate-200"
      disabled={disabled}
      onClick={onClick}
    >
      {t("common.edit")}
      <span className="sr-only"> {label}</span>
    </Button>
  )
}

function MonthValue({
  label,
  value,
  tone,
  onEdit,
  disabled,
}: {
  label: string
  value: number | null
  tone: "emerald" | "amber"
  onEdit: () => void
  disabled: boolean
}) {
  const toneClass =
    tone === "emerald"
      ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-400/[0.08] dark:text-emerald-100"
      : "bg-amber-50 text-amber-950 dark:bg-amber-400/[0.08] dark:text-amber-100"

  return (
    <div className={`flex min-w-0 items-center justify-between gap-2 rounded-[17px] p-3 ${toneClass}`}>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold opacity-70">{label}</p>
        <p className="mt-1 truncate text-sm font-bold tabular-nums">
          {formatMoney(value)}
        </p>
      </div>
      <EditButton
        label={label}
        onClick={onEdit}
        disabled={disabled}
      />
    </div>
  )
}

function MemberSheet({
  record,
  canEdit,
  onClose,
  onEdit,
}: {
  record: ShareRecord
  canEdit: boolean
  onClose: () => void
  onEdit: (
    kind: EntryKind,
    monthIndex: number | null,
    value: number | null,
  ) => void
}) {
  const { t } = useLanguage()
  const [selectedMonth, setSelectedMonth] = useState(0)
  const titleId = "shamiti-member-title"

  function installmentAt(monthIndex: number) {
    return record.installments[monthIndex] ?? null
  }

  function fineAt(monthIndex: number) {
    return record.fines[monthIndex] ?? null
  }

  return (
    <SheetBackdrop onDismiss={onClose} labelledBy={titleId}>
      <header className="mb-5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-bold tracking-[0.13em] text-emerald-700 uppercase dark:text-emerald-300">
            {t("shamiti.share", { serial: record.serial })}{" "}
            <span className="px-1 text-slate-300">·</span>
            {t("shamiti.record", { row: record.sourceRow })}
          </p>
          <h2
            id={titleId}
            className="mt-1 break-words text-xl font-bold tracking-[-0.035em] text-[#18283f] dark:text-white"
          >
            {record.name}
          </h2>
          {record.remarks ? (
            <p className={`mt-1 ${colors.muted}`}>
              {t("shamiti.note", { note: record.remarks })}
            </p>
          ) : null}
        </div>
        <CloseButton onClick={onClose} />
      </header>

      <div className="mb-4 grid grid-cols-2 gap-3">
        <div className="rounded-[18px] border border-violet-200/80 bg-violet-50 p-3.5 dark:border-violet-400/20 dark:bg-[#211d36]">
          <p className="text-[10px] font-bold text-violet-800 dark:text-violet-200">
            {t("common.acc")}
          </p>
          <p className="mt-1.5 text-base font-bold text-violet-950 dark:text-white">
            {formatMoney(record.acc)}
          </p>
        </div>
        <div className="rounded-[18px] border border-emerald-200/80 bg-emerald-50 p-3.5 dark:border-emerald-400/20 dark:bg-[#112a2c]">
          <p className="text-[10px] font-bold text-emerald-800 dark:text-emerald-200">
            {t("shamiti.entry.totalRecorded")}
          </p>
          <p className="mt-1.5 text-base font-bold text-emerald-950 dark:text-white">
            {formatMoney(getMemberTotal(record))}
          </p>
        </div>
      </div>

      <div className="mb-5 flex items-center justify-between gap-3 rounded-[17px] border border-[#e1e8f1] bg-white p-3 dark:border-[#2d3b53] dark:bg-[#17243a]">
        <div>
          <p className="text-xs font-bold text-[#344761] dark:text-[#e4ebf6]">
            {t("shamiti.entry.accBalance")}
          </p>
          <p className="mt-1 text-[10px] text-[#718098] dark:text-[#a7b3c8]">
            {t("shamiti.entry.accSeparate")}
          </p>
        </div>
        <EditButton
          label={t("common.acc")}
          onClick={() => onEdit("acc", null, record.acc)}
          disabled={!canEdit}
        />
      </div>

      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#1b2a40] dark:text-white">
            {t("shamiti.entry.monthHistory")}
          </h3>
          <p className="mt-0.5 text-[10px] text-[#718098] dark:text-[#a7b3c8]">
            {t("shamiti.entry.blankAndZero")}
          </p>
        </div>
        <BookOpenText
          aria-hidden="true"
          className="size-5 shrink-0 text-violet-600 dark:text-violet-300"
        />
      </div>

      <div className="mb-3 sm:hidden">
        <label className="grid gap-1.5 text-[10px] font-bold text-[#5b6b82] dark:text-[#bdc8da]">
          {t("shamiti.entry.chooseMonth")}
          <select
            value={selectedMonth}
            onChange={(event) => setSelectedMonth(Number(event.target.value))}
            className={colors.input}
          >
            {MONTHS.map((month, monthIndex) => (
              <option key={month} value={monthIndex}>
                {getMonthLabel(monthIndex, t)}
              </option>
            ))}
          </select>
        </label>
        <div className="mt-3 grid gap-2">
          <MonthValue
            label={t("common.installment")}
            value={installmentAt(selectedMonth)}
            tone="emerald"
            disabled={!canEdit}
            onEdit={() =>
              onEdit("installment", selectedMonth, installmentAt(selectedMonth))
            }
          />
          <MonthValue
            label={t("shamiti.kind.fine")}
            value={fineAt(selectedMonth)}
            tone="amber"
            disabled={!canEdit}
            onEdit={() => onEdit("fine", selectedMonth, fineAt(selectedMonth))}
          />
          <div className="flex items-center justify-between rounded-xl bg-slate-100 px-3 py-2.5 text-xs dark:bg-white/[0.06]">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              {t("shamiti.entry.monthTotal")}
            </span>
            <span className="font-bold tabular-nums text-slate-900 dark:text-white">
              {formatMoney(
                (installmentAt(selectedMonth) ?? 0) +
                  (fineAt(selectedMonth) ?? 0),
              )}
            </span>
          </div>
        </div>
      </div>

      <div className="hidden overflow-hidden rounded-[17px] border border-[#e1e8f1] bg-white sm:block dark:border-[#2d3b53] dark:bg-[#17243a]">
        <div className="grid grid-cols-[1fr_1.2fr_1.2fr_1fr] border-b border-[#e8edf4] bg-slate-50 px-3 py-2.5 text-[9px] font-bold tracking-wide text-[#718098] uppercase dark:border-[#2d3b53] dark:bg-white/[0.03] dark:text-[#9eabc0]">
          <span>{t("common.month")}</span>
          <span>{t("common.installment")}</span>
          <span>{t("common.fine")}</span>
          <span>{t("common.total")}</span>
        </div>
        <div className="max-h-[350px] overflow-y-auto">
          {MONTHS.map((month, monthIndex) => (
            <div
              key={month}
              className="grid grid-cols-[1fr_1.2fr_1.2fr_1fr] items-center border-b border-[#edf1f6] px-3 py-2 text-[11px] last:border-0 dark:border-[#2d3b53]/70"
            >
              <span className="font-semibold text-[#42536c] dark:text-[#d4deed]">
                {getMonthLabel(monthIndex, t)}
              </span>
              <span className="flex items-center justify-between gap-1 pr-1 text-emerald-800 dark:text-emerald-200">
                {formatMoney(installmentAt(monthIndex))}
                <EditButton
                  label={`${getMonthLabel(monthIndex, t)} ${t("common.installment")}`}
                  disabled={!canEdit}
                  onClick={() =>
                    onEdit(
                      "installment",
                      monthIndex,
                      installmentAt(monthIndex),
                    )
                  }
                />
              </span>
              <span className="flex items-center justify-between gap-1 pr-1 text-amber-800 dark:text-amber-200">
                {formatMoney(fineAt(monthIndex))}
                <EditButton
                  label={`${getMonthLabel(monthIndex, t)} ${t("common.fine")}`}
                  disabled={!canEdit}
                  onClick={() =>
                    onEdit("fine", monthIndex, fineAt(monthIndex))
                  }
                />
              </span>
              <span className="font-bold tabular-nums text-[#344761] dark:text-[#e4ebf6]">
                {formatMoney(
                  (installmentAt(monthIndex) ?? 0) +
                    (fineAt(monthIndex) ?? 0),
                )}
              </span>
            </div>
          ))}
        </div>
      </div>
    </SheetBackdrop>
  )
}

function EmptyState({
  title,
  detail,
}: {
  title: string
  detail: string
}) {
  return (
    <div className="rounded-[20px] border border-dashed border-[#d9e2ef] bg-white/70 px-4 py-8 text-center dark:border-[#34435b] dark:bg-white/[0.02]">
      <p className="text-sm font-bold text-[#42536c] dark:text-[#d4deed]">
        {title}
      </p>
      <p className={`mx-auto mt-1 max-w-md ${colors.muted}`}>{detail}</p>
    </div>
  )
}

function Disclosure({
  icon,
  title,
  detail,
  children,
}: {
  icon: LucideIcon
  title: string
  detail: string
  children: React.ReactNode
}) {
  const Icon = icon

  return (
    <details className={`${colors.panel} group overflow-hidden`}>
      <summary className="flex min-h-[72px] cursor-pointer list-none items-center justify-between gap-3 p-4 sm:px-5 [&::-webkit-details-marker]:hidden">
        <SectionHeading icon={Icon} title={title} detail={detail} />
        <ChevronDown
          aria-hidden="true"
          className="size-5 shrink-0 text-[#73829a] transition-transform group-open:rotate-180 dark:text-[#a7b3c8]"
        />
      </summary>
      <div className="border-t border-[#e8edf4] px-4 py-4 dark:border-[#2d3b53] sm:px-5">
        {children}
      </div>
    </details>
  )
}

function MonthlyCollections({
  data,
  summary,
}: {
  data: ShamitiData
  summary: ReturnType<typeof calculateSummary>
}) {
  const { t } = useLanguage()

  return (
    <Disclosure
      icon={CalendarDays}
      title={t("shamiti.monthly.title")}
      detail={t("shamiti.monthly.detail")}
    >
      <div className="grid grid-cols-2 gap-2.5 sm:hidden">
        {MONTHS.map((month, monthIndex) => {
          const monthly = summary.months[monthIndex]
          return (
            <article
              key={month}
              className="rounded-[16px] border border-[#e2e9f2] bg-[#f9fbfe] p-3 dark:border-[#2d3b53] dark:bg-[#17243a]"
            >
              <p className="text-[11px] font-bold text-[#354861] dark:text-[#e1e8f4]">
                {getMonthLabel(monthIndex, t)}
              </p>
              <p className="mt-2 text-xs font-bold text-emerald-800 dark:text-emerald-200">
                {formatMoney(monthly?.total ?? 0)}
              </p>
              <p className="mt-1 text-[9px] leading-4 text-[#718098] dark:text-[#a7b3c8]">
                {t("common.installment")} {formatMoney(monthly?.installments ?? 0)}
                <br />
                {t("common.fine")} {formatMoney(monthly?.fine ?? 0)}
              </p>
              <p className="mt-1.5 border-t border-[#e4eaf2] pt-1.5 text-[9px] text-[#8290a4] dark:border-[#33425b] dark:text-[#9aa8be]">
                {t("shamiti.monthly.workbookTotal")} {formatMoney(data.sourceMonthlyCollectionTotals[monthIndex] ?? null)}
              </p>
            </article>
          )
        })}
      </div>

      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full min-w-[560px] text-left text-xs">
          <thead>
            <tr className="border-b border-[#e7edf5] text-[10px] font-bold tracking-wide text-[#74839a] uppercase dark:border-[#2d3b53] dark:text-[#9eabc0]">
              <th className="px-3 py-3">{t("common.month")}</th>
              <th className="px-3 py-3">{t("common.installment")}</th>
              <th className="px-3 py-3">{t("common.fine")}</th>
              <th className="px-3 py-3">{t("shamiti.monthly.totalCollection")}</th>
              <th className="px-3 py-3">{t("shamiti.monthly.workbookTotal")}</th>
            </tr>
          </thead>
          <tbody>
            {MONTHS.map((month, monthIndex) => {
              const monthly = summary.months[monthIndex]
              return (
                <tr
                  key={month}
                  className="border-b border-[#edf1f6] last:border-0 dark:border-[#2d3b53]/70"
                >
                  <th className="px-3 py-3 font-semibold text-[#42536c] dark:text-[#d4deed]">
                    {getMonthLabel(monthIndex, t)}
                  </th>
                  <td className="px-3 py-3 text-emerald-800 dark:text-emerald-200">
                    {formatMoney(monthly?.installments ?? 0)}
                  </td>
                  <td className="px-3 py-3 text-amber-800 dark:text-amber-200">
                    {formatMoney(monthly?.fine ?? 0)}
                  </td>
                  <td className="px-3 py-3 font-bold text-[#293a53] dark:text-white">
                    {formatMoney(monthly?.total ?? 0)}
                  </td>
                  <td className="px-3 py-3 text-[#718098] dark:text-[#a7b3c8]">
                    {formatMoney(data.sourceMonthlyCollectionTotals[monthIndex] ?? null)}
                  </td>
                </tr>
              )
            })}
            <tr className="bg-slate-50 font-bold dark:bg-white/[0.04]">
              <th className="px-3 py-3 text-[#293a53] dark:text-white">
                {t("common.yearTotal")}
              </th>
              <td className="px-3 py-3 text-emerald-800 dark:text-emerald-200">
                {formatMoney(summary.totalInstallments)}
              </td>
              <td className="px-3 py-3 text-amber-800 dark:text-amber-200">
                {formatMoney(summary.totalFine)}
              </td>
              <td className="px-3 py-3 text-[#293a53] dark:text-white">
                {formatMoney(sumMoney(summary.months.map((month) => month.total)))}
              </td>
              <td className="px-3 py-3 text-[#718098] dark:text-[#a7b3c8]">
                {formatMoney(sumMoney(data.sourceMonthlyCollectionTotals))}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </Disclosure>
  )
}

function MonthlyBankMobile({
  data,
  canEdit,
  onEdit,
}: {
  data: ShamitiData
  canEdit: boolean
  onEdit: (kind: EntryKind, monthIndex: number, value: number | null) => void
}) {
  const { t } = useLanguage()

  return (
    <div className="space-y-2 sm:hidden">
      {MONTHS.map((month, monthIndex) => {
        const bank = data.bankMonths[monthIndex]
        const cash = data.cashDeposits[monthIndex] ?? null
        const cheque = data.chequeWithdrawals[monthIndex] ?? null
        return (
          <details
            key={month}
            className="rounded-[16px] border border-[#e2e9f2] bg-[#f9fbfe] dark:border-[#2d3b53] dark:bg-[#17243a]"
          >
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-3 [&::-webkit-details-marker]:hidden">
              <span className="text-xs font-bold text-[#354861] dark:text-[#e1e8f4]">
                {getMonthLabel(monthIndex, t)}
              </span>
              <span className="text-[10px] text-[#718098] dark:text-[#a7b3c8]">
                {t("common.bankDeposit")} {formatMoney(bank?.deposit ?? null)}
              </span>
              <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
            </summary>
            <div className="grid gap-2 border-t border-[#e4eaf2] p-3 dark:border-[#33425b]">
              <MobileBankValue
                label={t("common.bankDeposit")}
                value={bank?.deposit ?? null}
                disabled={!canEdit}
                onEdit={() => onEdit("bank-deposit", monthIndex, bank?.deposit ?? null)}
              />
              <MobileBankValue
                label={t("common.cashDeposit")}
                value={cash}
                disabled={!canEdit}
                onEdit={() => onEdit("cash-deposit", monthIndex, cash)}
              />
              <MobileBankValue
                label={t("common.chequeWithdrawal")}
                value={cheque}
                disabled={!canEdit}
                onEdit={() => onEdit("cheque-withdrawal", monthIndex, cheque)}
              />
              <p className="px-1 text-[10px] text-[#718098] dark:text-[#a7b3c8]">
                {t("shamiti.bank.cashComponent")} {formatMoney(bank?.cashComponent ?? null)}
                {" · "}
                {t("shamiti.bank.personalDeposit")} {formatMoney(bank?.personalDeposit ?? null)}
                {" · "}
                {t("common.balance")} {formatMoney(bank?.calculatedBalance ?? null)}
              </p>
              {bank?.remarks ? (
                <p className="px-1 text-[10px] text-[#718098] dark:text-[#a7b3c8]">
                  {t("common.remark")}: {bank.remarks}
                </p>
              ) : null}
            </div>
          </details>
        )
      })}
    </div>
  )
}

function MobileBankValue({
  label,
  value,
  disabled,
  onEdit,
}: {
  label: string
  value: number | null
  disabled: boolean
  onEdit: () => void
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-[10px] font-semibold text-[#718098] dark:text-[#a7b3c8]">
          {label}
        </p>
        <p className="mt-0.5 text-xs font-bold text-[#344761] dark:text-[#e1e8f4]">
          {formatMoney(value)}
        </p>
      </div>
      <EditButton label={label} disabled={disabled} onClick={onEdit} />
    </div>
  )
}

function BankAndCash({
  data,
  summary,
  canEdit,
  onEdit,
}: {
  data: ShamitiData
  summary: ReturnType<typeof calculateSummary>
  canEdit: boolean
  onEdit: (kind: EntryKind, monthIndex: number, value: number | null) => void
}) {
  const { t } = useLanguage()

  return (
    <Disclosure
      icon={Landmark}
      title={t("shamiti.bank.title")}
      detail={t("shamiti.bank.detail")}
    >
      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <FinanceMiniCard label={t("shamiti.bank.deposits")} value={formatMoney(summary.bankDeposits)} tone="emerald" />
        <FinanceMiniCard
          label={t("shamiti.bank.cashDeposits")}
          value={formatMoney(summary.cashDeposits)}
          note={data.cashDepositRemark}
          tone="violet"
        />
        <FinanceMiniCard
          label={t("shamiti.bank.chequeWithdrawals")}
          value={formatMoney(summary.chequeWithdrawals)}
          note={data.chequeWithdrawalRemark}
          tone="rose"
        />
        <FinanceMiniCard label={t("shamiti.bank.netBalance")} value={formatMoney(summary.netBalance)} tone="amber" />
      </div>

      <MonthlyBankMobile data={data} canEdit={canEdit} onEdit={onEdit} />

      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full min-w-[720px] text-left text-xs">
          <thead>
            <tr className="border-b border-[#e7edf5] text-[10px] font-bold tracking-wide text-[#74839a] uppercase dark:border-[#2d3b53] dark:text-[#9eabc0]">
              <th className="px-3 py-3">{t("common.month")}</th>
              <th className="px-3 py-3">{t("common.bankDeposit")}</th>
              <th className="px-3 py-3">{t("common.cashDeposit")}</th>
              <th className="px-3 py-3">{t("common.chequeWithdrawal")}</th>
              <th className="px-3 py-3">{t("shamiti.bank.balance")}</th>
            </tr>
          </thead>
          <tbody>
            {MONTHS.map((month, monthIndex) => {
              const bank = data.bankMonths[monthIndex]
              const cash = data.cashDeposits[monthIndex] ?? null
              const cheque = data.chequeWithdrawals[monthIndex] ?? null
              return (
                <tr
                  key={month}
                  className="border-b border-[#edf1f6] last:border-0 dark:border-[#2d3b53]/70"
                >
                  <th className="px-3 py-2.5 font-semibold text-[#42536c] dark:text-[#d4deed]">
                    {getMonthLabel(monthIndex, t)}
                  </th>
                  <td className="px-3 py-1.5">
                    <BankTableValue
                      label={`${getMonthLabel(monthIndex, t)} ${t("common.bankDeposit")}`}
                      value={bank?.deposit ?? null}
                      disabled={!canEdit}
                      onEdit={() => onEdit("bank-deposit", monthIndex, bank?.deposit ?? null)}
                    />
                  </td>
                  <td className="px-3 py-1.5">
                    <BankTableValue
                      label={`${getMonthLabel(monthIndex, t)} ${t("common.cashDeposit")}`}
                      value={cash}
                      disabled={!canEdit}
                      onEdit={() => onEdit("cash-deposit", monthIndex, cash)}
                    />
                  </td>
                  <td className="px-3 py-1.5">
                    <BankTableValue
                      label={`${getMonthLabel(monthIndex, t)} ${t("common.chequeWithdrawal")}`}
                      value={cheque}
                      disabled={!canEdit}
                      onEdit={() => onEdit("cheque-withdrawal", monthIndex, cheque)}
                    />
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-[#344761] dark:text-[#e1e8f4]">
                    {formatMoney(bank?.calculatedBalance ?? null)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <details className="mt-4 rounded-[16px] border border-[#e2e9f2] bg-[#f9fbfe] dark:border-[#2d3b53] dark:bg-[#17243a]">
        <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-2 px-3 text-xs font-bold text-[#42536c] dark:text-[#d4deed] [&::-webkit-details-marker]:hidden">
          {t("shamiti.bank.originalLedger")}
          <ChevronDown aria-hidden="true" className="size-4 text-slate-400" />
        </summary>
        <div className="border-t border-[#e4eaf2] p-3 dark:border-[#33425b]">
          <div className="grid gap-2 sm:hidden">
            {data.bankLedgerRows.map((row) => (
              <article
                key={row.sourceRow}
                className="rounded-xl bg-white p-3 text-xs dark:bg-[#101a2b]"
              >
                <p className="font-bold text-[#354861] dark:text-white">
                  {row.date ?? t("shamiti.bank.undated")} ·{" "}
                  {t("shamiti.bank.excelRow", { row: row.sourceRow })}
                </p>
                <p className="mt-1 text-[#718098] dark:text-[#a7b3c8]">
                  {t("common.deposit")} {formatMoney(row.deposit)} ·{" "}
                  {t("common.withdrawal")} {formatMoney(row.withdrawal)} ·{" "}
                  {t("common.balance")} {formatMoney(row.balance)}
                </p>
                {row.remarks ? (
                  <p className="mt-1 text-[#718098] dark:text-[#a7b3c8]">
                    {t("common.remark")}: {row.remarks}
                  </p>
                ) : null}
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[700px] text-left text-[11px]">
              <thead>
                <tr className="border-b border-[#e7edf5] text-[9px] font-bold tracking-wide text-[#74839a] uppercase dark:border-[#2d3b53] dark:text-[#9eabc0]">
                  <th className="px-2 py-2">{t("common.row")}</th>
                  <th className="px-2 py-2">{t("common.date")}</th>
                  <th className="px-2 py-2">{t("shamiti.bank.opening")}</th>
                  <th className="px-2 py-2">{t("common.withdrawal")}</th>
                  <th className="px-2 py-2">{t("common.balance")}</th>
                  <th className="px-2 py-2">{t("common.deposit")}</th>
                  <th className="px-2 py-2">{t("shamiti.bank.runningTotal")}</th>
                  <th className="px-2 py-2">{t("common.remarks")}</th>
                </tr>
              </thead>
              <tbody>
                {data.bankLedgerRows.map((row) => (
                  <tr
                    key={row.sourceRow}
                    className="border-b border-[#edf1f6] last:border-0 dark:border-[#2d3b53]/70"
                  >
                    <td className="px-2 py-2">{row.sourceRow}</td>
                    <td className="px-2 py-2">{row.date ?? "—"}</td>
                    <td className="px-2 py-2">{formatMoney(row.openingBalance)}</td>
                    <td className="px-2 py-2">{formatMoney(row.withdrawal)}</td>
                    <td className="px-2 py-2">{formatMoney(row.balance)}</td>
                    <td className="px-2 py-2">{formatMoney(row.deposit)}</td>
                    <td className="px-2 py-2">{formatMoney(row.runningTotal)}</td>
                    <td className="px-2 py-2">{row.remarks ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[10px] text-[#718098] dark:text-[#a7b3c8]">
            {t("shamiti.bank.templatesRetained", {
              rows: data.bankLedgerTemplateRows.join(", "),
            })}
            {data.sourceReportedBalanceBeforeCash !== null
              ? ` ${t("shamiti.bank.balanceBeforeCash", {
                  amount: formatMoney(data.sourceReportedBalanceBeforeCash),
                })}`
              : ""}
          </p>
        </div>
      </details>
    </Disclosure>
  )
}

function BankTableValue({
  label,
  value,
  disabled,
  onEdit,
}: {
  label: string
  value: number | null
  disabled: boolean
  onEdit: () => void
}) {
  return (
    <div className="flex min-w-[150px] items-center justify-between gap-2">
      <span className="whitespace-nowrap font-medium text-[#344761] dark:text-[#e1e8f4]">
        {formatMoney(value)}
      </span>
      <EditButton label={label} disabled={disabled} onClick={onEdit} />
    </div>
  )
}

function FinanceMiniCard({
  label,
  value,
  note,
  tone,
}: {
  label: string
  value: string
  note?: string | null
  tone: "emerald" | "violet" | "rose" | "amber"
}) {
  const styles = {
    emerald: "bg-emerald-50 text-emerald-900 dark:bg-emerald-400/[0.08] dark:text-emerald-100",
    violet: "bg-violet-50 text-violet-900 dark:bg-violet-400/[0.08] dark:text-violet-100",
    rose: "bg-rose-50 text-rose-900 dark:bg-rose-400/[0.08] dark:text-rose-100",
    amber: "bg-amber-50 text-amber-950 dark:bg-amber-400/[0.08] dark:text-amber-100",
  }

  return (
    <div className={`min-w-0 rounded-[16px] p-3 ${styles[tone]}`}>
      <p className="text-[10px] font-semibold opacity-70">{label}</p>
      <p className="mt-1 break-words text-sm font-bold">{value}</p>
      {note ? <p className="mt-1 truncate text-[9px] opacity-70">{note}</p> : null}
    </div>
  )
}

function TransactionHistory({ data }: { data: ShamitiData }) {
  const { locale, t } = useLanguage()
  const transactions = [...data.transactionHistory].reverse()

  return (
    <Disclosure
      icon={History}
      title={t("shamiti.history.title")}
      detail={
        transactions.length === 0
          ? t("shamiti.history.emptyCount")
          : t(
              transactions.length === 1
                ? "shamiti.history.oneEntry"
                : "shamiti.history.manyEntries",
              { count: transactions.length },
            )
      }
    >
      {transactions.length === 0 ? (
        <EmptyState
          title={t("shamiti.history.emptyTitle")}
          detail={t("shamiti.history.emptyDetail")}
        />
      ) : (
        <ul className="divide-y divide-[#e9eef5] dark:divide-[#2d3b53]">
          {transactions.map((entry) => {
            const member = data.records.find(
              (record) => record.id === entry.memberId,
            )
            const Icon = kindIcons[entry.kind]
            return (
              <li
                key={entry.id}
                className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-[14px] bg-slate-100 text-slate-600 dark:bg-white/[0.06] dark:text-slate-200">
                  <Icon aria-hidden="true" className="size-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-bold text-[#354861] dark:text-[#e1e8f4]">
                    {t(kindLabelKeys[entry.kind])} ·{" "}
                    {t(entry.mode === "add" ? "shamiti.history.added" : "shamiti.history.edited")}
                  </span>
                  <span className="mt-1 block truncate text-[10px] text-[#718098] dark:text-[#a7b3c8]">
                    {member
                      ? `${member.name} · ${t("shamiti.share", { serial: member.serial })} · ${t("shamiti.record", { row: member.sourceRow })}`
                      : t("shamiti.history.bankCashRecord")}
                    {entry.monthIndex === null
                      ? ""
                      : ` · ${getMonthLabel(entry.monthIndex, t)}`}
                  </span>
                  <span className="mt-1 block text-[9px] text-[#8b99ae] dark:text-[#8795aa]">
                    {new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-BD", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(new Date(entry.createdAt))}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-[9px] text-[#8391a6]">
                    {formatMoney(entry.previousValue)}
                  </span>
                  <span className="mt-0.5 block text-xs font-bold text-emerald-800 dark:text-emerald-200">
                    {formatMoney(entry.value)}
                  </span>
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </Disclosure>
  )
}

export default function ShamitiWorkspace({
  initialData,
}: {
  initialData: ShamitiData
}) {
  const { t } = useLanguage()
  const toast = useToast()
  const [data, setData] = useState(initialData)
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [search, setSearch] = useState("")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [memberOpen, setMemberOpen] = useState(false)
  const [showAllMembers, setShowAllMembers] = useState(false)
  const [draft, setDraft] = useState<EntryDraft | null>(null)
  const [returnToMember, setReturnToMember] = useState(false)
  const [busy, setBusy] = useState(false)
  const [transferBusy, setTransferBusy] = useState(false)
  const [transferError, setTransferError] = useState<string | null>(null)
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(null)
  const restoreInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    try {
      setData(loadShamitiData(window.localStorage, initialData))
      setLoadError(null)
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Saved Shamiti data could not be loaded.",
      )
      toast.error(t("toast.storageReadFailed"))
    } finally {
      setLoaded(true)
    }
  }, [initialData])

  const summary = useMemo(() => calculateSummary(data), [data])
  const discrepancies = useMemo(
    () => getWorkbookDiscrepancies(data, summary),
    [data, summary],
  )
  const filteredRecords = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return query
      ? data.records.filter((record) =>
          record.name.toLocaleLowerCase().includes(query),
        )
      : data.records
  }, [data.records, search])
  const selectedRecord =
    data.records.find((record) => record.id === selectedId) ?? null
  const visibleRecords =
    search.trim() || showAllMembers
      ? filteredRecords
      : filteredRecords.slice(0, 4)
  const canEdit = loaded && loadError === null
  const overlayOpen = memberOpen || draft !== null

  useEffect(() => {
    if (!overlayOpen) {
      return
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [overlayOpen])

  function startEntry(
    kind: EntryKind,
    memberId: string | null = null,
    monthIndex: number | null = null,
    mode: EntryMode = "add",
    currentValue: number | null = null,
    reopenMember = false,
  ) {
    setNotice(null)
    setSaveError(null)
    setReturnToMember(reopenMember)
    setMemberOpen(false)
    setDraft({
      kind,
      memberId,
      monthIndex,
      mode,
      amount: mode === "replace" ? formatMoneyInput(currentValue) : "",
    })
  }

  function closeEntry() {
    setDraft(null)
    if (returnToMember) {
      setMemberOpen(true)
    }
    setReturnToMember(false)
  }

  function submitEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft || !canEdit) {
      return
    }

    setBusy(true)
    setSaveError(null)
    setNotice(null)
    try {
      const command: EntryCommand = {
        id: `shamiti-${crypto.randomUUID()}`,
        kind: draft.kind,
        mode: draft.mode,
        memberId: draft.kind === "acc" || draft.memberId ? draft.memberId : null,
        monthIndex: draft.kind === "acc" ? null : draft.monthIndex,
        value: parseMoneyInput(draft.amount),
        createdAt: new Date().toISOString(),
      }
      const nextData = applyEntry(data, command)
      saveShamitiData(window.localStorage, nextData)
      setData(nextData)
      setNotice({ type: "entry", entryKind: draft.kind })
      toast.success(draft.mode === "replace" ? t("toast.updated") : t("toast.saved"))
      setDraft(null)
      if (returnToMember) {
        setMemberOpen(true)
      }
      setReturnToMember(false)
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "The entry could not be saved.",
      )
      toast.error(t("toast.saveFailed"), {
        description: error instanceof Error ? error.message : undefined,
      })
    } finally {
      setBusy(false)
    }
  }

  function openMember(record: ShareRecord) {
    setSelectedId(record.id)
    setMemberOpen(true)
  }

  function startQuickEntry(kind: EntryKind) {
    startEntry(kind)
  }

  function downloadBackup(): void {
    setTransferError(null)
    setNotice(null)
    setTransferBusy(true)

    try {
      const currentData = loadShamitiData(window.localStorage, initialData)
      const serialized = serializeShamitiBackup(currentData, initialData)
      const fileName = `hisab360-shamiti-backup-2026-${dateStamp()}.json`
      downloadFile(
        new Blob([serialized], { type: "application/json;charset=utf-8" }),
        fileName,
      )
      setNotice({ type: "backup" })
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
    if (file.size > SHAMITI_BACKUP_MAX_BYTES) {
      setTransferError("Backup files must be 5 MB or smaller.")
      toast.error(t("toast.restoreFailed"), {
        description: "Backup files must be 5 MB or smaller.",
      })
      return
    }

    setTransferBusy(true)
    try {
      const serialized = await file.text()
      parseShamitiBackup(serialized, initialData)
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
      const currentRawValue = storage.getItem(SHAMITI_STORAGE_KEY)
      const restoreTime = new Date()
      const exportedAt = restoreTime.toISOString()
      let beforeRestoreBackup: string
      let beforeRestoreFileName: string

      try {
        const currentData = loadShamitiData(storage, initialData)
        beforeRestoreBackup = serializeShamitiBackup(
          currentData,
          initialData,
          exportedAt,
        )
        beforeRestoreFileName = `hisab360-shamiti-pre-restore-backup-2026-${dateStamp(restoreTime)}.json`
      } catch {
        if (currentRawValue === null) {
          throw new Error(
            "Current Shamiti data could not be read, so restore was cancelled.",
          )
        }
        beforeRestoreBackup = serializeRawStorageSnapshot(
          currentRawValue,
          exportedAt,
        )
        beforeRestoreFileName = `hisab360-shamiti-pre-restore-raw-2026-${dateStamp(restoreTime)}.json`
      }

      downloadFile(
        new Blob([beforeRestoreBackup], {
          type: "application/json;charset=utf-8",
        }),
        beforeRestoreFileName,
      )

      const restoredData = restoreShamitiBackup(
        storage,
        pendingRestore.serialized,
        initialData,
        currentRawValue,
      )
      setData(restoredData)
      setLoadError(null)
      setPendingRestore(null)
      setNotice({ type: "restore" })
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

  async function exportExcel(): Promise<void> {
    setTransferError(null)
    setNotice(null)
    setTransferBusy(true)

    try {
      const currentData = loadShamitiData(window.localStorage, initialData)
      const { createShamitiExcelWorkbook, SHAMITI_EXCEL_MIME } =
        await import("@/lib/shamiti/excel-export")
      const workbook = createShamitiExcelWorkbook(currentData)
      const workbookBuffer = new ArrayBuffer(workbook.byteLength)
      new Uint8Array(workbookBuffer).set(workbook)
      downloadFile(
        new Blob([workbookBuffer], { type: SHAMITI_EXCEL_MIME }),
        `hisab360-shamiti-2026-${dateStamp()}.xlsx`,
      )
      setNotice({ type: "excel" })
      toast.success(t("toast.exported"))
    } catch (error) {
      setTransferError(
        error instanceof Error
          ? error.message
          : "The Excel workbook could not be exported.",
      )
      toast.error(t("toast.exportFailed"))
    } finally {
      setTransferBusy(false)
    }
  }

  const sheetRecord =
    memberOpen && selectedRecord ? (
      <MemberSheet
        key={selectedRecord.id}
        record={selectedRecord}
        canEdit={canEdit}
        onClose={() => setMemberOpen(false)}
        onEdit={(kind, monthIndex, value) =>
          startEntry(
            kind,
            selectedRecord.id,
            monthIndex,
            "replace",
            value,
            true,
          )
        }
      />
    ) : null

  return (
    <div className={`min-h-svh ${colors.page}`}>
      <Sidebar />
      <main className="min-h-svh pb-32 lg:ml-64 lg:pb-12">
        <div className="mx-auto w-full max-w-[1320px] px-4 pb-8 pt-4 sm:px-7 sm:pt-6 lg:px-10 lg:pt-8">
          <header className="mb-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 lg:hidden">
              <Brand />
            </div>
            <div className="hidden lg:block">
              <p className="text-[10px] font-bold tracking-[0.14em] text-[#8492a7] uppercase dark:text-[#8f9db3]">
                {t("shamiti.status.workspace")}
              </p>
              <h1 className="mt-1 text-xl font-bold tracking-[-0.035em] text-[#1b2a40] dark:text-white">
                {t("shamiti.title")}
              </h1>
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
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3 py-1.5 text-[10px] font-bold tracking-wide text-emerald-100">
                  <span className="size-1.5 rounded-full bg-emerald-300" />
                  {t("shamiti.status.shareLedger")}
                </span>
                <p className="mt-4 text-sm font-medium text-slate-300">
                  <DashboardGreeting />
                </p>
                <h2 className="mt-1 text-[24px] leading-tight font-bold tracking-[-0.04em] sm:text-[30px]">
                  {t("shamiti.title")}
                </h2>
                <p className="mt-2 max-w-xl text-xs leading-5 text-slate-300">
                  {t("shamiti.status.description")}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-3 text-[10px] font-medium text-slate-200">
                <ShieldCheck aria-hidden="true" className="size-4 text-emerald-300" />
                <span>
                  {t("shamiti.status.sourceWorkbook")}
                  <span className="mt-0.5 block text-[9px] text-slate-400">
                    {t("shamiti.status.originalValuesProtected")}
                  </span>
                </span>
              </div>
            </div>
          </section>

          {loadError ? (
            <div
              role="alert"
              className="mb-4 flex items-start gap-3 rounded-[18px] border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-400/20 dark:bg-rose-400/[0.08] dark:text-rose-100"
            >
              <AlertCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
              <div>
                <p className="font-bold">{t("shamiti.status.savedChangesFailed")}</p>
                <p className="mt-1 text-xs leading-5">
                  {translateShamitiError(loadError, t, "shamiti.errors.savedDataInvalid")}
                </p>
                <p className="mt-1 text-xs leading-5">
                  {t("shamiti.status.workbookStillViewable")}
                </p>
              </div>
            </div>
          ) : !loaded ? (
            <div
              role="status"
              className="mb-4 flex items-center gap-2 rounded-[18px] border border-[#dfe7f1] bg-white p-3 text-xs font-medium text-[#60718a] dark:border-[#293850] dark:bg-[#141f32] dark:text-[#c0cadd]"
            >
              <LoaderCircle aria-hidden="true" className="size-4" />
              {t("shamiti.status.loading")}
            </div>
          ) : null}

          {notice ? (
            <p
              role="status"
              aria-live="polite"
              className="mb-4 flex items-center gap-2 rounded-[16px] border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-semibold text-emerald-900 dark:border-emerald-400/20 dark:bg-emerald-400/[0.08] dark:text-emerald-100"
            >
              <Check aria-hidden="true" className="size-4" />
              {notice.type === "entry"
                ? t("shamiti.notice.entrySaved", {
                    kind: t(kindLabelKeys[notice.entryKind]),
                  })
                : t(
                    notice.type === "backup"
                      ? "shamiti.notice.backupDownloaded"
                      : notice.type === "restore"
                        ? "shamiti.notice.backupRestored"
                        : "shamiti.notice.excelDownloaded",
                  )}
            </p>
          ) : null}

          {discrepancies.length > 0 ? (
            <div
              role="alert"
              className="mb-4 rounded-[18px] border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950 dark:border-amber-400/20 dark:bg-[#2b241a] dark:text-amber-100"
            >
              <p className="font-bold">{t("shamiti.status.reconciliation")}</p>
              <ul className="mt-2 list-inside list-disc leading-5">
                {discrepancies.map((issue) => (
                  <li key={issue}>{translateWorkbookDiscrepancy(issue, t)}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <section aria-labelledby="shamiti-summary-heading" className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
            <h2 id="shamiti-summary-heading" className="sr-only">
              {t("dashboard.financialSummary")}
            </h2>
            <SummaryCard
              icon={Wallet}
              label="shamiti.summary.totalCollection"
              value={formatMoney(summary.grandTotal)}
              note="shamiti.summary.collectionBreakdown"
              tone="emerald"
            />
            <SummaryCard
              icon={CircleDollarSign}
              label="shamiti.summary.totalFine"
              value={formatMoney(summary.totalFine)}
              note="shamiti.summary.manualFine"
              tone="amber"
            />
            <SummaryCard
              icon={BadgeDollarSign}
              label="shamiti.kind.acc"
              value={formatMoney(summary.totalAcc)}
              note="shamiti.summary.separateShare"
              tone="violet"
            />
            <SummaryCard
              icon={UsersRound}
              label="shamiti.summary.totalRecords"
              value={String(summary.totalRecords)}
              note="shamiti.summary.recordsDistinct"
              tone="blue"
            />
          </section>

          <section className={`${colors.panel} mb-6 p-4 sm:p-5`}>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className={colors.heading}>{t("shamiti.actions.title")}</h2>
                <p className={`mt-0.5 ${colors.muted}`}>
                  {t("shamiti.actions.prompt")}
                </p>
              </div>
              <Plus aria-hidden="true" className="size-5 text-emerald-600 dark:text-emerald-300" />
            </div>
            <div className="grid gap-2.5 sm:grid-cols-3 sm:gap-3">
              <ActionCard
                icon={ArrowDownLeft}
                title="shamiti.kind.installment"
                detail="shamiti.actions.addMonthlyPayment"
                tone="emerald"
                disabled={!canEdit}
                onClick={() => startQuickEntry("installment")}
              />
              <ActionCard
                icon={BadgeDollarSign}
                title="shamiti.kind.acc"
                detail="shamiti.actions.addSeparateShare"
                tone="violet"
                disabled={!canEdit}
                onClick={() => startQuickEntry("acc")}
              />
              <ActionCard
                icon={CircleDollarSign}
                title="shamiti.kind.fine"
                detail="shamiti.actions.enterFine"
                tone="amber"
                disabled={!canEdit}
                onClick={() => startQuickEntry("fine")}
              />
            </div>
          </section>

          <section className={`${colors.panel} mb-6 p-4 sm:p-5`}>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <SectionHeading
                  icon={UsersRound}
                  title={t("shamiti.members.title")}
                  detail={t("shamiti.members.count", { count: filteredRecords.length })}
                />
              </div>
              <span className="rounded-full bg-violet-50 px-3 py-1.5 text-[10px] font-bold text-violet-800 dark:bg-violet-400/10 dark:text-violet-200">
                {t("shamiti.members.duplicates")}
              </span>
            </div>

            <label className="mb-4 flex h-12 items-center gap-2.5 rounded-[15px] border border-[#dce4ef] bg-[#f8faff] px-3.5 transition-colors focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/15 dark:border-[#33425b] dark:bg-[#101a2b] dark:focus-within:border-emerald-400">
              <Search aria-hidden="true" className="size-[18px] shrink-0 text-[#7d8ca2] dark:text-[#a6b3c9]" />
              <span className="sr-only">{t("shamiti.members.searchLabel")}</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("shamiti.members.searchPlaceholder")}
                className="h-full min-w-0 flex-1 bg-transparent text-sm font-medium text-[#263750] outline-none placeholder:text-[#91a0b4] dark:text-white dark:placeholder:text-[#8190a7]"
              />
              <span className="hidden text-[10px] font-semibold text-[#8b99ae] sm:inline">
                {t("shamiti.members.recordsCount", { count: filteredRecords.length })}
              </span>
            </label>

            {visibleRecords.length === 0 ? (
              <EmptyState
                title={t("shamiti.members.noneFound")}
                detail={t("shamiti.members.tryAnother")}
              />
            ) : (
              <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {visibleRecords.map((record, index) => (
                  <MemberCard
                    key={record.id}
                    record={record}
                    index={index}
                    onOpen={() => openMember(record)}
                  />
                ))}
              </ul>
            )}

            {!search.trim() && filteredRecords.length > 4 ? (
              <Button
                type="button"
                variant="ghost"
                className="mt-3 h-11 w-full rounded-xl text-xs font-bold text-emerald-800 hover:bg-emerald-50 dark:text-emerald-200 dark:hover:bg-emerald-400/[0.08]"
                onClick={() => setShowAllMembers((current) => !current)}
              >
                {showAllMembers
                  ? t("shamiti.members.showFewer")
                  : t("shamiti.members.viewAll", { count: filteredRecords.length })}
                <ChevronDown
                  aria-hidden="true"
                  className={`size-4 transition-transform ${showAllMembers ? "rotate-180" : ""}`}
                />
              </Button>
            ) : null}
          </section>

          <div className="grid gap-3">
            <MonthlyCollections data={data} summary={summary} />
            <BankAndCash
              data={data}
              summary={summary}
              canEdit={canEdit}
              onEdit={(kind, monthIndex, value) =>
                startEntry(kind, null, monthIndex, "replace", value)
              }
            />
            <TransactionHistory data={data} />
          </div>

          <div className="mt-3">
            <Disclosure
              icon={ShieldCheck}
              title={t("shamiti.protection.title")}
              detail={t("shamiti.protection.detail")}
            >
              <p className={colors.muted}>
                {t("shamiti.protection.description")}
              </p>
              <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!loaded || transferBusy}
                  onClick={downloadBackup}
                  className="h-12 min-w-0 justify-start gap-2 rounded-xl border-emerald-200 bg-emerald-50/70 px-3 text-xs font-bold whitespace-normal text-emerald-900 hover:bg-emerald-100 dark:border-emerald-400/20 dark:bg-emerald-400/[0.08] dark:text-emerald-100 dark:hover:bg-emerald-400/[0.14]"
                >
                  {transferBusy ? (
                    <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  ) : (
                    <Download aria-hidden="true" className="size-4" />
                  )}
                  {t("shamiti.protection.downloadBackup")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={!loaded || transferBusy}
                  onClick={() => restoreInputRef.current?.click()}
                  className="h-12 min-w-0 justify-start gap-2 rounded-xl px-3 text-xs font-bold whitespace-normal"
                >
                  <Upload aria-hidden="true" className="size-4" />
                  {t("shamiti.protection.restoreBackup")}
                </Button>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept=".json,application/json"
                  aria-label={t("shamiti.protection.chooseFile")}
                  className="sr-only"
                  onChange={handleBackupSelection}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={!canEdit || transferBusy}
                  onClick={exportExcel}
                  className="h-12 min-w-0 justify-start gap-2 rounded-xl px-3 text-xs font-bold whitespace-normal"
                >
                  <FileSpreadsheet aria-hidden="true" className="size-4" />
                  {t("shamiti.protection.exportExcel")}
                </Button>
              </div>
              {transferError ? (
                <p
                  role="alert"
                  className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-200"
                >
                  {translateShamitiError(transferError, t, "shamiti.errors.backupTransferFailed")}
                </p>
              ) : null}
            </Disclosure>
          </div>

          <footer className="mt-5">
            <details className="rounded-[17px] border border-[#dfe6f0] bg-white/65 px-4 py-3 text-[10px] dark:border-[#293850] dark:bg-[#141f32]/70">
              <summary className="flex cursor-pointer items-center justify-between gap-2 font-bold text-[#64748b] dark:text-[#afbdd1]">
                {t("shamiti.protection.sourceDetails")}
                <FileSpreadsheet aria-hidden="true" className="size-4" />
              </summary>
              <p className="mt-2 break-all leading-5 text-[#75849b] dark:text-[#9eabc0]">
                {data.sourceWorkbook}
                <br />
                {t("shamiti.protection.worksheet")}
                <br />
                SHA-256: {data.sourceSha256}
              </p>
              <p className="mt-2 flex items-center gap-1.5 text-[#75849b] dark:text-[#9eabc0]">
                <ShieldCheck aria-hidden="true" className="size-3.5 text-emerald-600 dark:text-emerald-300" />
                {t("shamiti.protection.sourceWriteProtection")}
              </p>
            </details>
          </footer>
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#dfe6f0] bg-[#f7f9fd]/95 px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-22px_rgba(15,35,67,0.6)] backdrop-blur dark:border-[#28364d] dark:bg-[#101a2b]/95 lg:hidden">
        <PrimaryNavigation active="Shamiti" mobile />
      </div>

      {sheetRecord}
      {draft ? (
        <EntrySheet
          draft={draft}
          members={data.records}
          busy={busy}
          error={
            saveError
              ? translateShamitiError(saveError, t, "shamiti.errors.entryFailed")
              : null
          }
          onDraftChange={(nextDraft) => {
            setSaveError(null)
            setDraft(nextDraft)
          }}
          onSubmit={submitEntry}
          onCancel={closeEntry}
        />
      ) : null}
      {pendingRestore ? (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#07101f]/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-5">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="shamiti-restore-title"
            aria-describedby="shamiti-restore-description"
            className="w-full max-w-md rounded-t-[26px] border border-[#dce4ef] bg-white p-5 shadow-2xl dark:border-[#33425b] dark:bg-[#141f32] sm:rounded-[26px]"
          >
            <div className="flex items-start gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200">
                <ShieldCheck aria-hidden="true" className="size-5" />
              </div>
              <div className="min-w-0">
                <h2
                  id="shamiti-restore-title"
                  className="text-base font-bold text-[#1b2a40] dark:text-white"
                >
                  {t("shamiti.restore.confirmTitle")}
                </h2>
                <p
                  id="shamiti-restore-description"
                  className="mt-1 break-all text-xs leading-5 text-[#718098] dark:text-[#a7b3c8]"
                >
                  {t("shamiti.restore.confirmDescription", {
                    fileName: pendingRestore.fileName,
                  })}
                </p>
              </div>
            </div>
            {transferError ? (
              <p
                role="alert"
                className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-200"
              >
                {translateShamitiError(transferError, t, "shamiti.errors.backupRestoreFailed")}
              </p>
            ) : null}
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <Button
                type="button"
                variant="outline"
                disabled={transferBusy}
                autoFocus
                onClick={() => {
                  setPendingRestore(null)
                  setTransferError(null)
                }}
                className="h-12 rounded-xl text-sm font-bold"
              >
                {t("common.cancel")}
              </Button>
              <Button
                type="button"
                disabled={transferBusy}
                onClick={confirmRestore}
                className="h-12 rounded-xl bg-rose-700 text-sm font-bold text-white hover:bg-rose-800"
              >
                {transferBusy ? (
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                ) : (
                  t("shamiti.restore.confirm")
                )}
              </Button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  )
}
