"use client"

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react"
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  CalendarDays,
  ChartNoAxesCombined,
  Cloud,
  CreditCard,
  Download,
  LayoutDashboard,
  LoaderCircle,
  Package,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Truck,
  Upload,
  UsersRound,
  Wallet,
  X,
} from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import CurrentDate from "@/components/current-date"
import DashboardGreeting from "@/components/dashboard-greeting"
import LanguageSwitcher from "@/components/language-switcher"
import PrimaryNavigation from "@/components/primary-navigation"
import ProfileIconButton from "@/components/profile-icon-button"
import ThemeToggle from "@/components/theme-toggle"
import { tradingErrorMessages } from "@/lib/i18n/trading-messages"
import { useLanguage } from "@/components/language-provider"
import { useToast } from "@/components/toast-provider"
import { useSync } from "@/components/sync-provider"
import { isFutureTradingDate } from "@/lib/trading/dates"
import { TradingError, type TradingErrorCode } from "@/lib/trading/errors"
import {
  calculateStock,
  purchaseTotal,
  saleTotal,
  summarizeTrading,
  transactionTotal,
} from "@/lib/trading/calculations"
import {
  formatMoney,
  multiplyMoney,
  parseMoneyInput,
  parseQuantityInput,
  parseStockInput,
} from "@/lib/trading/money"
import {
  createEmptyTradingData,
  loadTradingData,
  paymentPartyKind,
  saveTradingData,
  TRADING_STORAGE_KEY,
} from "@/lib/trading/storage"
import {
  parseTradingBackup,
  restoreTradingBackup,
  serializeTradingBackup,
  serializeTradingRawStorageSnapshot,
  TRADING_BACKUP_MAX_BYTES,
} from "@/lib/trading/backup"
import type {
  MoneyMinor,
  Purchase,
  Sale,
  TradingData,
  TradingExpense,
  TradingLine,
  TradingParty,
  TradingPartyKind,
  TradingPayment,
  TradingProduct,
} from "@/lib/trading/types"

type Section =
  | "dashboard"
  | "products"
  | "purchases"
  | "sales"
  | "customers"
  | "suppliers"
  | "expenses"
  | "payments"
  | "reports"

type SortOrder = "newest" | "oldest" | "name" | "amount"

type ProductDraft = {
  name: string
  sku: string
  unit: string
  openingStock: string
  reorderLevel: string
  purchasePrice: string
  salePrice: string
}

type PartyDraft = {
  name: string
  phone: string
  email: string
  address: string
}

type LineDraft = {
  key: string
  productId: string
  quantity: string
  unitPrice: string
}

type TransactionDraft = {
  partyId: string
  date: string
  reference: string
  notes: string
  items: LineDraft[]
}

type ExpenseDraft = {
  category: string
  amount: string
  date: string
  notes: string
}

type PaymentDraft = {
  direction: "in" | "out"
  partyId: string
  method: TradingPayment["method"] | ""
  amount: string
  date: string
  reference: string
  notes: string
}

type FormState =
  | { kind: "product"; id: string | null; values: ProductDraft }
  | { kind: "customer"; id: string | null; values: PartyDraft }
  | { kind: "supplier"; id: string | null; values: PartyDraft }
  | { kind: "purchase"; id: string | null; values: TransactionDraft }
  | { kind: "sale"; id: string | null; values: TransactionDraft }
  | { kind: "expense"; id: string | null; values: ExpenseDraft }
  | { kind: "payment"; id: string | null; values: PaymentDraft }

type Confirmation =
  | { action: "delete"; kind: "purchase" | "sale" | "expense" | "payment"; id: string }
  | { action: "archive"; kind: "product" | "party"; id: string }

const sections: {
  id: Section
  label:
    | "trading.section.dashboard"
    | "trading.section.products"
    | "trading.section.purchases"
    | "trading.section.sales"
    | "trading.section.customers"
    | "trading.section.suppliers"
    | "trading.section.expenses"
    | "trading.section.payments"
    | "trading.section.reports"
  icon: typeof LayoutDashboard
}[] = [
  { id: "dashboard", label: "trading.section.dashboard", icon: LayoutDashboard },
  { id: "products", label: "trading.section.products", icon: Package },
  { id: "purchases", label: "trading.section.purchases", icon: ShoppingCart },
  { id: "sales", label: "trading.section.sales", icon: CreditCard },
  { id: "customers", label: "trading.section.customers", icon: UsersRound },
  { id: "suppliers", label: "trading.section.suppliers", icon: Truck },
  { id: "expenses", label: "trading.section.expenses", icon: ReceiptText },
  { id: "payments", label: "trading.section.payments", icon: Banknote },
  { id: "reports", label: "trading.section.reports", icon: ChartNoAxesCombined },
]
const paymentMethodLabels: Record<
  TradingPayment["method"],
  "trading.form.cash" | "trading.form.bank" | "trading.form.mobile"
> = {
  cash: "trading.form.cash",
  bank: "trading.form.bank",
  mobile: "trading.form.mobile",
}

function localDate(): string {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

function localMonth(): string {
  return localDate().slice(0, 7)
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

type PendingRestore = { fileName: string; serialized: string }

function newLineDraft(): LineDraft {
  return { key: crypto.randomUUID(), productId: "", quantity: "1", unitPrice: "" }
}

function toInputMoney(value: MoneyMinor): string {
  const whole = Math.floor(value / 100)
  const fraction = value % 100
  return fraction === 0 ? String(whole) : `${whole}.${String(fraction).padStart(2, "0")}`
}

function hasStockMovements(data: TradingData, productId: string): boolean {
  return (
    data.purchases.some((purchase) =>
      purchase.items.some((item) => item.productId === productId),
    ) ||
    data.sales.some((sale) =>
      sale.items.some((item) => item.productId === productId),
    )
  )
}

function matchesSearch(query: string, values: readonly string[]): boolean {
  const normalized = query.trim().toLocaleLowerCase()
  return (
    normalized.length === 0 ||
    values.some((value) => value.toLocaleLowerCase().includes(normalized))
  )
}

function sortEntries<T>(
  values: readonly T[],
  order: SortOrder,
  name: (value: T) => string,
  date: (value: T) => string,
  amount: (value: T) => number,
): T[] {
  return [...values].sort((left, right) => {
    if (order === "name") return name(left).localeCompare(name(right))
    if (order === "amount") return amount(right) - amount(left)
    return order === "newest"
      ? date(right).localeCompare(date(left))
      : date(left).localeCompare(date(right))
  })
}

function InputField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  min,
  max,
  warning,
  step,
  disabled = false,
  required = true,
  inputMode,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  type?: "text" | "number" | "date" | "email" | "tel"
  placeholder?: string
  min?: string
  max?: string
  warning?: ReactNode
  step?: string
  disabled?: boolean
  required?: boolean
  inputMode?: "decimal" | "numeric" | "text"
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-xs font-medium text-[#68796e] dark:text-[#aab7ad]">
        {label}
      </span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        min={min}
        max={max}
        aria-invalid={warning ? true : undefined}
        step={step}
        disabled={disabled}
        required={required}
        inputMode={inputMode}
        className={`h-12 w-full rounded-xl border bg-white px-3 text-base text-[#203049] outline-none transition-colors placeholder:text-[#94a1b5] focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 dark:bg-[#101a2b] dark:text-white dark:placeholder:text-[#8492a8] dark:disabled:bg-white/[0.03] sm:text-sm ${warning ? "border-amber-400 dark:border-amber-300/60" : "border-[#dce4ef] dark:border-[#33425b]"}`}
      />
      {warning}
    </label>
  )
}

function SelectField({
  label,
  value,
  onChange,
  options,
  required = true,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
  required?: boolean
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-xs font-medium text-[#68796e] dark:text-[#aab7ad]">
        {label}
      </span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        className="h-12 w-full min-w-0 rounded-xl border border-[#dce4ef] bg-white px-3 text-base text-[#203049] outline-none focus-visible:border-emerald-500 sm:text-sm focus-visible:ring-2 focus-visible:ring-emerald-500/20 dark:border-[#33425b] dark:bg-[#101a2b] dark:text-white"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}

function TextAreaField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-xs font-medium text-[#68796e] dark:text-[#aab7ad]">
        {label}
      </span>
      <textarea
        rows={2}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full resize-y rounded-xl border border-[#dce4ef] bg-white px-3 py-2.5 text-sm text-[#203049] outline-none focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/20 dark:border-[#33425b] dark:bg-[#101a2b] dark:text-white"
      />
    </label>
  )
}

function MetricCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string
  value: string
  icon: typeof Wallet
  tone: "green" | "amber" | "violet" | "rose"
}) {
  const toneClass = {
    green: "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-200",
    amber: "bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-200",
    violet: "bg-violet-50 text-violet-700 dark:bg-violet-400/10 dark:text-violet-200",
    rose: "bg-rose-50 text-rose-700 dark:bg-rose-400/10 dark:text-rose-200",
  }[tone]

  return (
    <article className="min-w-0 rounded-[24px] border border-[#e1e8f2] bg-white p-4 shadow-[0_12px_30px_-24px_rgba(27,45,75,0.5)] dark:border-[#28364d] dark:bg-[#141f32] sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-[#77867c] dark:text-[#a0aca4]">
          {label}
        </p>
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${toneClass}`}>
          <Icon aria-hidden="true" className="size-[18px]" />
        </span>
      </div>
      <p className="mt-4 break-words text-2xl font-bold tabular-nums tracking-tight text-[#1b2b21] dark:text-white sm:text-3xl">
        {value}
      </p>
    </article>
  )
}

export default function TradingWorkspace() {
  const { locale, t } = useLanguage()
  const toast = useToast()
  const sync = useSync()
  // Plain words for the owner where no i18n key exists yet (keys live
  // outside this module); Bangla first when the app language is Bangla.
  const plain = (bn: string, en: string) => (locale === "bn" ? bn : en)
  const today = localDate()
  const futureDateText = plain(
    "এই তারিখ ভবিষ্যতের। আজ বা আগের তারিখ দিন — তাহলেই সেভ হবে।",
    "This date is in the future. Pick today or an earlier date to save.",
  )
  // Until the initial session check finishes (sync.ready), userEmail is
  // still null even for a signed-in owner — show "checking", never flash
  // "Not signed in" at someone who is actually signed in.
  const syncStatusText = !sync.ready
    ? t("sync.statusChecking")
    : !sync.userEmail
      ? t("sync.notSignedIn")
      : sync.syncing
        ? t("sync.syncing")
        : sync.lastSyncedAt
          ? `${t("sync.description")} ${t("sync.lastSynced", {
              time: new Date(sync.lastSyncedAt).toLocaleString(
                locale === "bn" ? "bn-BD" : "en-BD",
                { dateStyle: "medium", timeStyle: "short" },
              ),
            })}`
          : `${t("sync.description")} ${t("sync.neverSynced")}`
  const [data, setData] = useState<TradingData>(createEmptyTradingData)
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState<TradingErrorCode | null>(null)
  const [section, setSection] = useState<Section>("dashboard")
  const [form, setForm] = useState<FormState | null>(null)
  const [formError, setFormError] = useState<TradingErrorCode | null>(null)
  const [actionError, setActionError] = useState<TradingErrorCode | null>(null)
  const [notice, setNotice] = useState<"trading.notice.saved" | "trading.notice.deleted" | "trading.notice.archived" | null>(null)
  const [query, setQuery] = useState("")
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest")
  const [reportPeriod, setReportPeriod] = useState("all")
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [transferBusy, setTransferBusy] = useState(false)
  const [transferError, setTransferError] = useState<string | null>(null)
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(null)
  const restoreInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    function load() {
      try {
        setData(loadTradingData(window.localStorage))
        setLoadError(null)
      } catch (error) {
        if (error instanceof TradingError) {
          setLoadError(error.code)
        } else {
          console.error(error)
          setLoadError("storage-unavailable")
        }
        toast.error(t("toast.storageReadFailed"))
      } finally {
        setLoaded(true)
      }
    }

    function syncStorage(event: StorageEvent) {
      if (event.key === TRADING_STORAGE_KEY) {
        load()
      }
    }

    load()
    window.addEventListener("storage", syncStorage)
    return () => window.removeEventListener("storage", syncStorage)
  }, [])

  const summary = useMemo(() => summarizeTrading(data), [data])
  const reportSummary = useMemo(
    () => summarizeTrading(data, reportPeriod === "all" ? null : reportPeriod),
    [data, reportPeriod],
  )

  function persist(next: TradingData, notifySuccess = true): boolean {
    if (!loaded || loadError) return false
    try {
      saveTradingData(window.localStorage, next)
      setData(next)
      setForm(null)
      setFormError(null)
      setActionError(null)
      setLoadError(null)
      setNotice("trading.notice.saved")
      if (notifySuccess) toast.success(t("toast.saved"))
      return true
    } catch (error) {
      if (error instanceof TradingError) {
        setActionError(error.code)
      } else {
        console.error(error)
        setActionError("save-failed")
      }
      if (notifySuccess) toast.error(t("toast.storageWriteFailed"))
      return false
    }
  }

  function changeSection(next: Section) {
    setSection(next)
    setForm(null)
    setFormError(null)
    setQuery("")
    setNotice(null)
  }

  function downloadBackup(): void {
    setTransferError(null)
    setNotice(null)
    setTransferBusy(true)

    try {
      const currentData = loadTradingData(window.localStorage)
      const serialized = serializeTradingBackup(currentData)
      downloadFile(
        new Blob([serialized], { type: "application/json;charset=utf-8" }),
        `hisab360-trading-backup-${dateStamp()}.json`,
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
    if (file.size > TRADING_BACKUP_MAX_BYTES) {
      setTransferError("Backup files must be 5 MB or smaller.")
      toast.error(t("toast.restoreFailed"), {
        description: "Backup files must be 5 MB or smaller.",
      })
      return
    }

    setTransferBusy(true)
    try {
      const serialized = await file.text()
      parseTradingBackup(serialized)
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
      const currentRawValue = storage.getItem(TRADING_STORAGE_KEY)
      const restoreTime = new Date()
      const exportedAt = restoreTime.toISOString()
      let beforeRestoreBackup: string
      let beforeRestoreFileName: string

      try {
        const currentData = loadTradingData(storage)
        beforeRestoreBackup = serializeTradingBackup(currentData, exportedAt)
        beforeRestoreFileName = `hisab360-trading-pre-restore-backup-${dateStamp(restoreTime)}.json`
      } catch {
        if (currentRawValue === null) {
          throw new Error(
            "Current Trading data could not be read, so restore was cancelled.",
          )
        }
        beforeRestoreBackup = serializeTradingRawStorageSnapshot(
          currentRawValue,
          exportedAt,
        )
        beforeRestoreFileName = `hisab360-trading-pre-restore-raw-${dateStamp(restoreTime)}.json`
      }

      downloadFile(
        new Blob([beforeRestoreBackup], {
          type: "application/json;charset=utf-8",
        }),
        beforeRestoreFileName,
      )

      const restoredData = restoreTradingBackup(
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

  function startProductForm(product?: TradingProduct) {
    setForm({
      kind: "product",
      id: product?.id ?? null,
      values: product
        ? {
            name: product.name,
            sku: product.sku,
            unit: product.unit,
            openingStock: String(product.openingStock),
            reorderLevel: String(product.reorderLevel),
            purchasePrice: toInputMoney(product.purchasePrice),
            salePrice: toInputMoney(product.salePrice),
          }
        : {
            name: "",
            sku: "",
            unit: "",
            openingStock: "0",
            reorderLevel: "0",
            purchasePrice: "0",
            salePrice: "0",
          },
    })
    setFormError(null)
  }

  function startPartyForm(kind: TradingPartyKind, party?: TradingParty) {
    setForm({
      kind,
      id: party?.id ?? null,
      values: party
        ? {
            name: party.name,
            phone: party.phone,
            email: party.email,
            address: party.address,
          }
        : { name: "", phone: "", email: "", address: "" },
    })
    setFormError(null)
  }

  function startTransactionForm(
    kind: "purchase" | "sale",
    transaction?: Purchase | Sale,
  ) {
    let partyId = ""
    if (transaction && kind === "purchase" && "supplierId" in transaction) {
      partyId = transaction.supplierId
    } else if (transaction && kind === "sale" && "customerId" in transaction) {
      partyId = transaction.customerId ?? ""
    }
    setForm({
      kind,
      id: transaction?.id ?? null,
      values: transaction
        ? {
            partyId,
            date: transaction.date,
            reference: transaction.reference,
            notes: transaction.notes,
            items: transaction.items.map((item) => ({
              key: crypto.randomUUID(),
              productId: item.productId,
              quantity: String(item.quantity),
              unitPrice: toInputMoney(item.unitPrice),
            })),
          }
        : {
            partyId: "",
            date: localDate(),
            reference: "",
            notes: "",
            items: [newLineDraft()],
          },
    })
    setFormError(null)
  }

  function startExpenseForm(expense?: TradingExpense) {
    setForm({
      kind: "expense",
      id: expense?.id ?? null,
      values: expense
        ? {
            category: expense.category,
            amount: toInputMoney(expense.amount),
            date: expense.date,
            notes: expense.notes,
          }
        : { category: "", amount: "", date: localDate(), notes: "" },
    })
    setFormError(null)
  }

  function startPaymentForm(payment?: TradingPayment) {
    setForm({
      kind: "payment",
      id: payment?.id ?? null,
      values: payment
        ? {
            direction: payment.direction,
            partyId: payment.partyId ?? "",
            method: payment.method,
            amount: toInputMoney(payment.amount),
            date: payment.date,
            reference: payment.reference,
            notes: payment.notes,
          }
        : {
            direction: "in",
            partyId: "",
            method: "cash",
            amount: "",
            date: localDate(),
            reference: "",
            notes: "",
          },
    })
    setFormError(null)
  }

  function updateProductField<K extends keyof ProductDraft>(
    key: K,
    value: ProductDraft[K],
  ) {
    setForm((current) =>
      current?.kind === "product"
        ? { ...current, values: { ...current.values, [key]: value } }
        : current,
    )
  }

  function updatePartyField<K extends keyof PartyDraft>(
    key: K,
    value: PartyDraft[K],
  ) {
    setForm((current) =>
      current && (current.kind === "customer" || current.kind === "supplier")
        ? { ...current, values: { ...current.values, [key]: value } }
        : current,
    )
  }

  function updateTransactionField<K extends keyof TransactionDraft>(
    key: K,
    value: TransactionDraft[K],
  ) {
    setForm((current) =>
      current && (current.kind === "purchase" || current.kind === "sale")
        ? { ...current, values: { ...current.values, [key]: value } }
        : current,
    )
  }

  function updateExpenseField<K extends keyof ExpenseDraft>(
    key: K,
    value: ExpenseDraft[K],
  ) {
    setForm((current) =>
      current?.kind === "expense"
        ? { ...current, values: { ...current.values, [key]: value } }
        : current,
    )
  }

  function updatePaymentField<K extends keyof PaymentDraft>(
    key: K,
    value: PaymentDraft[K],
  ) {
    setForm((current) =>
      current?.kind === "payment"
        ? { ...current, values: { ...current.values, [key]: value } }
        : current,
    )
  }

  function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form || !loaded || loadError) return

    // Never save a future-dated entry: it distorts stock, totals and
    // reports. Existing future-dated records must be corrected to save.
    if (
      (form.kind === "purchase" ||
        form.kind === "sale" ||
        form.kind === "expense" ||
        form.kind === "payment") &&
      isFutureTradingDate(form.values.date, today)
    ) {
      toast.warning(futureDateText)
      return
    }

    try {
      const now = new Date().toISOString()
      if (form.kind === "product") {
        const existing = form.id
          ? data.products.find((item) => item.id === form.id)
          : undefined
        const openingStock =
          existing && hasStockMovements(data, existing.id)
            ? existing.openingStock
            : parseStockInput(form.values.openingStock)
        const product: TradingProduct = {
          id: existing?.id ?? crypto.randomUUID(),
          name: form.values.name.trim(),
          sku: form.values.sku.trim(),
          unit: form.values.unit.trim(),
          openingStock,
          reorderLevel: parseStockInput(form.values.reorderLevel),
          purchasePrice: parseMoneyInput(form.values.purchasePrice),
          salePrice: parseMoneyInput(form.values.salePrice),
          active: existing?.active ?? true,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        }
        persist({
          ...data,
          products: existing
            ? data.products.map((item) => (item.id === existing.id ? product : item))
            : [...data.products, product],
        })
        return
      }

      if (form.kind === "customer" || form.kind === "supplier") {
        const existing = form.id
          ? data.parties.find((item) => item.id === form.id)
          : undefined
        const party: TradingParty = {
          id: existing?.id ?? crypto.randomUUID(),
          kind: form.kind,
          name: form.values.name.trim(),
          phone: form.values.phone.trim(),
          email: form.values.email.trim(),
          address: form.values.address.trim(),
          active: existing?.active ?? true,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        }
        persist({
          ...data,
          parties: existing
            ? data.parties.map((item) => (item.id === existing.id ? party : item))
            : [...data.parties, party],
        })
        return
      }

      if (form.kind === "purchase" || form.kind === "sale") {
        const items: TradingLine[] = form.values.items.map((item) => ({
          productId: item.productId,
          quantity: parseQuantityInput(item.quantity),
          unitPrice: parseMoneyInput(item.unitPrice),
        }))
        transactionTotal(items)
        if (form.kind === "purchase") {
          const existing = form.id
            ? data.purchases.find((item) => item.id === form.id)
            : undefined
          const purchase: Purchase = {
            id: existing?.id ?? crypto.randomUUID(),
            supplierId: form.values.partyId,
            date: form.values.date,
            reference: form.values.reference.trim(),
            notes: form.values.notes.trim(),
            items,
            createdAt: existing?.createdAt ?? now,
          }
          persist({
            ...data,
            purchases: existing
              ? data.purchases.map((item) =>
                  item.id === existing.id ? purchase : item,
                )
              : [...data.purchases, purchase],
          })
        } else {
          const existing = form.id
            ? data.sales.find((item) => item.id === form.id)
            : undefined
          const sale: Sale = {
            id: existing?.id ?? crypto.randomUUID(),
            customerId: form.values.partyId || null,
            date: form.values.date,
            reference: form.values.reference.trim(),
            notes: form.values.notes.trim(),
            items,
            createdAt: existing?.createdAt ?? now,
          }
          persist({
            ...data,
            sales: existing
              ? data.sales.map((item) => (item.id === existing.id ? sale : item))
              : [...data.sales, sale],
          })
        }
        return
      }

      if (form.kind === "expense") {
        const existing = form.id
          ? data.expenses.find((item) => item.id === form.id)
          : undefined
        const expense: TradingExpense = {
          id: existing?.id ?? crypto.randomUUID(),
          category: form.values.category.trim(),
          amount: parseMoneyInput(form.values.amount),
          date: form.values.date,
          notes: form.values.notes.trim(),
          createdAt: existing?.createdAt ?? now,
        }
        persist({
          ...data,
          expenses: existing
            ? data.expenses.map((item) =>
                item.id === existing.id ? expense : item,
              )
            : [...data.expenses, expense],
        })
        return
      }

      const existing = form.id
        ? data.payments.find((item) => item.id === form.id)
        : undefined
      if (!form.values.method) {
        throw new TradingError("invalid-reference")
      }
      const payment: TradingPayment = {
        id: existing?.id ?? crypto.randomUUID(),
        direction: form.values.direction,
        partyId: form.values.partyId || null,
        method: form.values.method,
        amount: parseMoneyInput(form.values.amount),
        date: form.values.date,
        reference: form.values.reference.trim(),
        notes: form.values.notes.trim(),
        createdAt: existing?.createdAt ?? now,
      }
      persist({
        ...data,
        payments: existing
          ? data.payments.map((item) =>
              item.id === existing.id ? payment : item,
            )
          : [...data.payments, payment],
      })
    } catch (error) {
      if (error instanceof TradingError) {
        setFormError(error.code)
        toast.warning(t("toast.validation"), {
          description: t(tradingErrorMessages[error.code]),
        })
      } else {
        console.error(error)
        setFormError("invalid-data")
        toast.error(t("toast.saveFailed"))
      }
    }
  }

  function confirmAction() {
    if (!confirmation) return
    if (confirmation.action === "archive") {
      const now = new Date().toISOString()
      const next =
        confirmation.kind === "product"
          ? {
              ...data,
              products: data.products.map((item) =>
                item.id === confirmation.id
                  ? { ...item, active: !item.active, updatedAt: now }
                  : item,
              ),
            }
          : {
              ...data,
              parties: data.parties.map((item) =>
                item.id === confirmation.id
                  ? { ...item, active: !item.active, updatedAt: now }
                  : item,
              ),
            }
      if (persist(next, false)) {
        setNotice("trading.notice.archived")
        toast.success(t("toast.updated"))
      } else {
        toast.error(t("toast.saveFailed"))
      }
    } else {
      const { kind, id } = confirmation
      const next: TradingData =
        kind === "purchase"
          ? { ...data, purchases: data.purchases.filter((item) => item.id !== id) }
          : kind === "sale"
            ? { ...data, sales: data.sales.filter((item) => item.id !== id) }
            : kind === "expense"
              ? { ...data, expenses: data.expenses.filter((item) => item.id !== id) }
              : { ...data, payments: data.payments.filter((item) => item.id !== id) }
      if (persist(next, false)) {
        setNotice("trading.notice.deleted")
        toast.success(t("toast.deleted"))
      } else {
        toast.error(t("toast.deleteFailed"))
      }
    }
    setConfirmation(null)
  }

  function productOptionLabel(product: TradingProduct): string {
    return `${product.name} · ${calculateStock(data, product.id)} ${product.unit}`
  }

  function formatDate(date: string): string {
    const parsed = new Date(`${date}T00:00:00`)
    return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-BD", {
      dateStyle: "medium",
    }).format(parsed)
  }

  function futureBadge(date: string): ReactNode {
    if (!isFutureTradingDate(date, today)) return null
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900 dark:bg-amber-300/15 dark:text-amber-200">
        <AlertTriangle aria-hidden="true" className="size-3.5" />
        {plain("ভবিষ্যতের তারিখ — ঠিক করুন", "Future date — please fix")}
      </span>
    )
  }

  function futureRowClass(date: string): string {
    return isFutureTradingDate(date, today)
      ? "border-amber-300 bg-amber-50/60 dark:border-amber-300/30 dark:bg-amber-300/[0.05]"
      : "border-[#e1e8f2] bg-white dark:border-[#28364d] dark:bg-[#141f32]"
  }

  function dateWarning(
    date: string,
    setDate: (value: string) => void,
  ): ReactNode {
    if (!isFutureTradingDate(date, today)) return null
    return (
      <span role="alert" className="mt-1.5 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-2.5 py-2 text-xs font-medium leading-5 text-amber-900 dark:bg-amber-300/10 dark:text-amber-100">
        {futureDateText}
        <button
          type="button"
          onClick={() => setDate(today)}
          className="inline-flex min-h-11 items-center rounded-lg bg-amber-600 px-3 text-xs font-bold text-white hover:bg-amber-700"
        >
          {plain("আজকের তারিখ বসান", "Use today's date")}
        </button>
      </span>
    )
  }

  function addActionButton(
    message:
      | "trading.action.newProduct"
      | "trading.action.newPurchase"
      | "trading.action.newSale"
      | "trading.action.newExpense"
      | "trading.action.newPayment"
      | "trading.action.newCustomer"
      | "trading.action.newSupplier",
    onClick: () => void,
    variant: "default" | "outline" = "default",
  ) {
    return (
      <Button
        type="button"
        variant={variant}
        onClick={onClick}
        disabled={!loaded || Boolean(loadError)}
        className={`min-h-11 min-w-0 gap-2 whitespace-normal rounded-xl px-3 text-center leading-tight sm:px-4 ${
          variant === "default"
            ? "bg-[#176442] text-white hover:bg-[#125437] dark:bg-emerald-600 dark:hover:bg-emerald-500"
            : "border-[#dce8df] text-emerald-800 hover:bg-emerald-50 dark:border-white/10 dark:text-emerald-100 dark:hover:bg-white/[0.05]"
        }`}
      >
        <Plus aria-hidden="true" className="size-4" />
        {t(message)}
      </Button>
    )
  }

  function actionButtons(kind: "product" | "party" | "transaction" | "expense" | "payment", id: string, active?: boolean) {
    const edit = () => {
      if (kind === "product") {
        const item = data.products.find((record) => record.id === id)
        if (item) startProductForm(item)
      } else if (kind === "party") {
        const item = data.parties.find((record) => record.id === id)
        if (item) startPartyForm(item.kind, item)
      } else if (kind === "transaction") {
        const purchase = data.purchases.find((record) => record.id === id)
        const sale = data.sales.find((record) => record.id === id)
        if (purchase) startTransactionForm("purchase", purchase)
        else if (sale) startTransactionForm("sale", sale)
      } else if (kind === "expense") {
        const item = data.expenses.find((record) => record.id === id)
        if (item) startExpenseForm(item)
      } else {
        const item = data.payments.find((record) => record.id === id)
        if (item) startPaymentForm(item)
      }
      window.scrollTo({ top: 0, behavior: "smooth" })
    }

    return (
      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("trading.action.edit")}
          onClick={edit}
          className="size-11 rounded-lg text-[#63766a] dark:text-[#b3c2b7]"
        >
          <Pencil aria-hidden="true" className="size-4" />
        </Button>
        {kind === "product" || kind === "party" ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t(active ? "trading.action.archive" : "trading.action.activate")}
            disabled={!loaded || Boolean(loadError)}
            onClick={() => {
              if (active) {
                setConfirmation({ action: "archive", kind, id })
                return
              }
              const now = new Date().toISOString()
              const next =
                kind === "product"
                  ? {
                      ...data,
                      products: data.products.map((item) =>
                        item.id === id ? { ...item, active: true, updatedAt: now } : item,
                      ),
                    }
                  : {
                      ...data,
                      parties: data.parties.map((item) =>
                        item.id === id ? { ...item, active: true, updatedAt: now } : item,
                      ),
                    }
              if (persist(next)) setNotice("trading.notice.archived")
            }}
            className="size-11 rounded-lg text-[#63766a] dark:text-[#b3c2b7]"
          >
            <Archive aria-hidden="true" className="size-4" />
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t("trading.action.delete")}
            disabled={!loaded || Boolean(loadError)}
            onClick={() => {
              const recordKind =
                kind === "transaction"
                  ? data.purchases.some((item) => item.id === id)
                    ? "purchase"
                    : "sale"
                  : kind
              setConfirmation({ action: "delete", kind: recordKind, id })
            }}
            className="size-11 rounded-lg text-rose-600 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-400/10"
          >
            <Trash2 aria-hidden="true" className="size-4" />
          </Button>
        )}
      </div>
    )
  }

  function formTitle(): string {
    if (!form) return ""
    const keys = {
      product: form.id ? "trading.form.editProduct" : "trading.form.addProduct",
      customer: form.id ? "trading.form.editCustomer" : "trading.form.addCustomer",
      supplier: form.id ? "trading.form.editSupplier" : "trading.form.addSupplier",
      purchase: form.id ? "trading.form.editPurchase" : "trading.form.addPurchase",
      sale: form.id ? "trading.form.editSale" : "trading.form.addSale",
      expense: form.id ? "trading.form.editExpense" : "trading.form.addExpense",
      payment: form.id ? "trading.form.editPayment" : "trading.form.addPayment",
    } as const
    return t(keys[form.kind])
  }

  function renderForm(): ReactNode {
    if (!form) return null
    const activeProducts = data.products.filter(
      (item) =>
        item.active ||
        (form.kind === "purchase" || form.kind === "sale"
          ? form.values.items.some((line) => line.productId === item.id)
          : false),
    )
    let draftTotal: MoneyMinor | null = null
    if (form.kind === "purchase" || form.kind === "sale") {
      try {
        draftTotal = transactionTotal(
          form.values.items.map((item) => ({
            productId: item.productId,
            quantity: parseQuantityInput(item.quantity),
            unitPrice: parseMoneyInput(item.unitPrice),
          })),
        )
      } catch {
        draftTotal = null
      }
    }

    return (
      <form
        onSubmit={submitForm}
        className="mb-5 rounded-[24px] border border-[#e1e8f2] bg-white p-4 shadow-[0_12px_30px_-24px_rgba(27,45,75,0.5)] dark:border-[#28364d] dark:bg-[#141f32] sm:p-5"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-[#1d3024] dark:text-white">
            {formTitle()}
          </h3>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t("common.close")}
            onClick={() => {
              setForm(null)
              setFormError(null)
            }}
            className="size-11 rounded-full"
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        </div>

        {form.kind === "product" ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <InputField
              label={t("trading.field.name")}
              value={form.values.name}
              onChange={(value) => updateProductField("name", value)}
            />
            <InputField
              label={t("trading.field.sku")}
              value={form.values.sku}
              onChange={(value) => updateProductField("sku", value)}
              required={false}
            />
            <InputField
              label={t("trading.field.unit")}
              value={form.values.unit}
              onChange={(value) => updateProductField("unit", value)}
              placeholder="pcs"
            />
            <InputField
              label={t("trading.field.openingStock")}
              value={form.values.openingStock}
              onChange={(value) => updateProductField("openingStock", value)}
              inputMode="numeric"
              disabled={
                form.id !== null &&
                hasStockMovements(data, form.id)
              }
            />
            <InputField
              label={t("trading.field.reorderLevel")}
              value={form.values.reorderLevel}
              onChange={(value) => updateProductField("reorderLevel", value)}
              inputMode="numeric"
            />
            <InputField
              label={t("trading.field.purchasePrice")}
              value={form.values.purchasePrice}
              onChange={(value) => updateProductField("purchasePrice", value)}
              inputMode="decimal"
            />
            <InputField
              label={t("trading.field.salePrice")}
              value={form.values.salePrice}
              onChange={(value) => updateProductField("salePrice", value)}
              inputMode="decimal"
            />
            {form.id !== null && hasStockMovements(data, form.id) ? (
              <p className="self-end pb-2 text-xs text-[#8a978e] dark:text-[#9aa89f] sm:col-span-2 lg:col-span-3">
                {t("trading.status.openingStockLocked")}
              </p>
            ) : null}
          </div>
        ) : form.kind === "customer" || form.kind === "supplier" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <InputField
              label={t("trading.field.name")}
              value={form.values.name}
              onChange={(value) => updatePartyField("name", value)}
            />
            <InputField
              label={t("trading.field.phone")}
              value={form.values.phone}
              onChange={(value) => updatePartyField("phone", value)}
              type="tel"
              required={false}
            />
            <InputField
              label={t("trading.field.email")}
              value={form.values.email}
              onChange={(value) => updatePartyField("email", value)}
              type="email"
              required={false}
            />
            <InputField
              label={t("trading.field.address")}
              value={form.values.address}
              onChange={(value) => updatePartyField("address", value)}
              required={false}
            />
          </div>
        ) : form.kind === "purchase" || form.kind === "sale" ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {form.kind === "purchase" ? (
                <SelectField
                  label={t("trading.field.supplier")}
                  value={form.values.partyId}
                  onChange={(value) => updateTransactionField("partyId", value)}
                  options={[
                    { value: "", label: t("trading.form.chooseSupplier") },
                    ...data.parties
                      .filter((party) => party.kind === "supplier" && party.active)
                      .map((party) => ({ value: party.id, label: party.name })),
                  ]}
                />
              ) : (
                <SelectField
                  label={t("trading.field.customer")}
                  value={form.values.partyId}
                  onChange={(value) => updateTransactionField("partyId", value)}
                  required={false}
                  options={[
                    { value: "", label: t("trading.form.chooseCustomer") },
                    ...data.parties
                      .filter((party) => party.kind === "customer" && party.active)
                      .map((party) => ({ value: party.id, label: party.name })),
                  ]}
                />
              )}
              <InputField
                label={t("common.date")}
                value={form.values.date}
                onChange={(value) => updateTransactionField("date", value)}
                type="date"
                max={today}
                warning={dateWarning(form.values.date, (value) =>
                  updateTransactionField("date", value),
                )}
              />
              <InputField
                label={t("trading.field.reference")}
                value={form.values.reference}
                onChange={(value) => updateTransactionField("reference", value)}
                required={false}
              />
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-[#314438] dark:text-[#dfe8e1]">
                  {t("trading.field.items")}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    updateTransactionField("items", [...form.values.items, newLineDraft()])
                  }
                  className="min-h-11 rounded-lg"
                >
                  <Plus aria-hidden="true" className="size-4" />
                  {t("trading.action.addItem")}
                </Button>
              </div>
              <div className="space-y-3">
                {form.values.items.map((line, index) => (
                  <div
                    key={line.key}
                    className="grid gap-2 rounded-xl border border-[#e9eeea] bg-[#f9fbf9] p-3 dark:border-white/10 dark:bg-white/[0.025] sm:grid-cols-[minmax(0,2fr)_minmax(80px,0.8fr)_minmax(120px,1fr)_auto]"
                  >
                    <SelectField
                      label={`${t("trading.field.product")} ${index + 1}`}
                      value={line.productId}
                      onChange={(value) => {
                        const selected = data.products.find(
                          (product) => product.id === value,
                        )
                        const nextItems = form.values.items.map((item) =>
                          item.key === line.key
                            ? {
                                ...item,
                                productId: value,
                                unitPrice:
                                  item.unitPrice ||
                                  (selected
                                    ? toInputMoney(
                                        form.kind === "purchase"
                                          ? selected.purchasePrice
                                          : selected.salePrice,
                                      )
                                    : ""),
                              }
                            : item,
                        )
                        updateTransactionField("items", nextItems)
                      }}
                      options={[
                        { value: "", label: t("trading.form.chooseProduct") },
                        ...activeProducts.map((product) => ({
                          value: product.id,
                          label: productOptionLabel(product),
                        })),
                      ]}
                    />
                    <InputField
                      label={t("trading.field.quantity")}
                      value={line.quantity}
                      onChange={(value) =>
                        updateTransactionField(
                          "items",
                          form.values.items.map((item) =>
                            item.key === line.key
                              ? { ...item, quantity: value }
                              : item,
                          ),
                        )
                      }
                      inputMode="numeric"
                    />
                    <InputField
                      label={t("trading.field.unitPrice")}
                      value={line.unitPrice}
                      onChange={(value) =>
                        updateTransactionField(
                          "items",
                          form.values.items.map((item) =>
                            item.key === line.key
                              ? { ...item, unitPrice: value }
                              : item,
                          ),
                        )
                      }
                      inputMode="decimal"
                    />
                    <div className="flex items-end justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t("trading.action.removeItem")}
                        disabled={form.values.items.length <= 1}
                        onClick={() =>
                          updateTransactionField(
                            "items",
                            form.values.items.filter(
                              (item) => item.key !== line.key,
                            ),
                          )
                        }
                        className="size-11 rounded-lg text-rose-600"
                      >
                        <Trash2 aria-hidden="true" className="size-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <TextAreaField
              label={t("trading.field.notes")}
              value={form.values.notes}
              onChange={(value) => updateTransactionField("notes", value)}
            />
            <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-4 py-3 dark:bg-emerald-400/[0.08]">
              <span className="text-sm font-semibold">{t("trading.field.total")}</span>
              <span className="text-lg font-bold tabular-nums text-emerald-800 dark:text-emerald-200">
                {draftTotal === null ? "—" : formatMoney(draftTotal, locale)}
              </span>
            </div>
          </div>
        ) : form.kind === "expense" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <InputField
              label={t("trading.field.category")}
              value={form.values.category}
              onChange={(value) => updateExpenseField("category", value)}
            />
            <InputField
              label={t("common.amount")}
              value={form.values.amount}
              onChange={(value) => updateExpenseField("amount", value)}
              inputMode="decimal"
            />
            <InputField
              label={t("common.date")}
              value={form.values.date}
              onChange={(value) => updateExpenseField("date", value)}
              type="date"
              max={today}
              warning={dateWarning(form.values.date, (value) =>
                updateExpenseField("date", value),
              )}
            />
            <TextAreaField
              label={t("trading.field.notes")}
              value={form.values.notes}
              onChange={(value) => updateExpenseField("notes", value)}
            />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <SelectField
                label={t("trading.field.paymentDirection")}
                value={form.values.direction}
                onChange={(value) => {
                  updatePaymentField("direction", value === "out" ? "out" : "in")
                  updatePaymentField("partyId", "")
                }}
                options={[
                  { value: "in", label: t("trading.form.moneyIn") },
                  { value: "out", label: t("trading.form.moneyOut") },
                ]}
              />
              <SelectField
                label={t("trading.field.paymentMethod")}
                value={form.values.method}
                onChange={(value) => {
                  if (value === "cash" || value === "bank" || value === "mobile") {
                    updatePaymentField("method", value)
                  } else {
                    updatePaymentField("method", "")
                  }
                }}
                options={[
                  { value: "", label: t("trading.form.chooseMethod") },
                  { value: "cash", label: t("trading.form.cash") },
                  { value: "bank", label: t("trading.form.bank") },
                  { value: "mobile", label: t("trading.form.mobile") },
                ]}
              />
              <SelectField
                label={t(
                  form.values.direction === "in"
                    ? "trading.field.customer"
                    : "trading.field.supplier",
                )}
                value={form.values.partyId}
                onChange={(value) => updatePaymentField("partyId", value)}
                required={false}
                options={[
                  {
                    value: "",
                    label: t(
                      form.values.direction === "in"
                        ? "trading.form.chooseCustomer"
                        : "trading.form.chooseSupplier",
                    ),
                  },
                  ...data.parties
                    .filter(
                      (party) =>
                        party.kind === paymentPartyKind(form.values.direction) &&
                        party.active,
                    )
                    .map((party) => ({ value: party.id, label: party.name })),
                ]}
              />
              <InputField
                label={t("common.amount")}
                value={form.values.amount}
                onChange={(value) => updatePaymentField("amount", value)}
                inputMode="decimal"
              />
              <InputField
                label={t("common.date")}
                value={form.values.date}
                onChange={(value) => updatePaymentField("date", value)}
                type="date"
                max={today}
                warning={dateWarning(form.values.date, (value) =>
                  updatePaymentField("date", value),
                )}
              />
              <InputField
                label={t("trading.field.reference")}
                value={form.values.reference}
                onChange={(value) => updatePaymentField("reference", value)}
                required={false}
              />
            </div>
            <TextAreaField
              label={t("trading.field.notes")}
              value={form.values.notes}
              onChange={(value) => updatePaymentField("notes", value)}
            />
            <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900 dark:bg-amber-300/10 dark:text-amber-100">
              {t("trading.form.paymentAllocationNote")}
            </p>
          </div>
        )}

        {formError ? (
          <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-400/10 dark:text-rose-200">
            {t(tradingErrorMessages[formError])}
          </p>
        ) : null}
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => setForm(null)}
            className="min-h-11 rounded-xl"
          >
            {t("trading.action.cancel")}
          </Button>
          <Button
            type="submit"
            disabled={!loaded || Boolean(loadError)}
            className="min-h-11 rounded-xl bg-[#176442] px-5 text-white hover:bg-[#125437] dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            {t("trading.action.save")}
          </Button>
        </div>
      </form>
    )
  }

  function renderFilters(): ReactNode {
    return (
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#91a096]" />
          <input
            type="search"
            aria-label={t("trading.search.label")}
            placeholder={t("trading.search.placeholder")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="h-12 w-full rounded-xl border border-[#dce4ef] bg-white pl-10 pr-3 text-sm text-[#203049] outline-none placeholder:text-[#94a1b5] focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/20 dark:border-[#33425b] dark:bg-[#101a2b] dark:text-white dark:placeholder:text-[#8492a8]"
          />
        </label>
        <SelectField
          label={t("trading.search.sort")}
          value={sortOrder}
          onChange={(value) => setSortOrder(value as SortOrder)}
          options={[
            { value: "newest", label: t("trading.search.newest") },
            { value: "oldest", label: t("trading.search.oldest") },
            { value: "name", label: t("trading.search.name") },
            { value: "amount", label: t("trading.search.amount") },
          ]}
        />
      </div>
    )
  }

  function renderProducts(): ReactNode {
    const products = sortEntries(
      data.products.filter((product) =>
        matchesSearch(query, [
          product.name,
          product.sku,
          product.unit,
          product.active ? t("trading.stock.onHand") : t("trading.stock.inactive"),
        ]),
      ),
      sortOrder,
      (item) => item.name,
      (item) => item.updatedAt,
      (item) => item.salePrice,
    )
    return (
      <>
        {renderForm()}
        <p className="mb-3 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900 dark:bg-emerald-400/[0.07] dark:text-emerald-100">
          {t("trading.stock.calculationNote")}
        </p>
        {renderFilters()}
        {products.length === 0 ? (
          <EmptyState
            message={t(query ? "trading.empty.noMatches" : "trading.empty.products")}
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {products.map((product) => {
              const stock = calculateStock(data, product.id)
              const stockLabel = !product.active
                ? t("trading.stock.inactive")
                : stock === 0
                  ? t("trading.stock.out")
                  : stock <= product.reorderLevel
                    ? t("trading.stock.low")
                    : t("trading.stock.onHand")
              return (
                <article key={product.id} className="min-w-0 rounded-[24px] border border-[#e1e8f2] bg-white p-4 shadow-[0_12px_30px_-24px_rgba(27,45,75,0.5)] dark:border-[#28364d] dark:bg-[#141f32]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate font-semibold text-[#21372a] dark:text-white">{product.name}</h3>
                      <p className="mt-1 truncate text-xs text-[#85938a] dark:text-[#9aa89f]">
                        {product.unit}
                      </p>
                    </div>
                    {actionButtons("product", product.id, product.active)}
                  </div>
                  <div className="mt-4 flex items-end justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#87948b] dark:text-[#9aa89f]">{t("trading.stock.onHand")}</p>
                      <p className="mt-1 text-xl font-bold tabular-nums text-[#1c3023] dark:text-white">
                        {new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-BD").format(stock)} {product.unit}
                      </p>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                      stock <= product.reorderLevel && product.active
                        ? "bg-amber-50 text-amber-800 dark:bg-amber-300/10 dark:text-amber-200"
                        : "bg-emerald-50 text-emerald-800 dark:bg-emerald-300/10 dark:text-emerald-200"
                    }`}>{stockLabel}</span>
                  </div>
                  <div className="mt-3 flex justify-between border-t border-[#edf0ed] pt-3 text-xs dark:border-white/10">
                    <span className="text-[#829087] dark:text-[#9aa89f]">{t("trading.field.salePrice")}</span>
                    <span className="font-semibold tabular-nums">{formatMoney(product.salePrice, locale)}</span>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </>
    )
  }

  function renderParties(kind: TradingPartyKind): ReactNode {
    const parties = sortEntries(
      data.parties.filter(
        (party) =>
          party.kind === kind &&
          matchesSearch(query, [
            party.name,
            party.phone,
            party.email,
            party.address,
          ]),
      ),
      sortOrder,
      (item) => item.name,
      (item) => item.updatedAt,
      () => 0,
    )
    const emptyKey =
      kind === "customer" ? "trading.empty.customers" : "trading.empty.suppliers"
    return (
      <>
        {renderForm()}
        {renderFilters()}
        {parties.length === 0 ? (
          <EmptyState message={t(query ? "trading.empty.noMatches" : emptyKey)} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {parties.map((party) => (
              <article key={party.id} className="min-w-0 rounded-[24px] border border-[#e1e8f2] bg-white p-4 shadow-[0_12px_30px_-24px_rgba(27,45,75,0.5)] dark:border-[#28364d] dark:bg-[#141f32]">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold text-[#21372a] dark:text-white">{party.name}</h3>
                    <p className="mt-1 truncate text-xs text-[#829087] dark:text-[#9aa89f]">
                      {party.phone || party.email || party.address || "—"}
                    </p>
                  </div>
                  {actionButtons("party", party.id, party.active)}
                </div>
                {party.active ? null : (
                  <span className="mt-3 inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                    {t("trading.stock.inactive")}
                  </span>
                )}
              </article>
            ))}
          </div>
        )}
      </>
    )
  }

  function renderTransactions(kind: "purchase" | "sale"): ReactNode {
    const records: (Purchase | Sale)[] =
      kind === "purchase" ? data.purchases : data.sales
    const parties = new Map(data.parties.map((party) => [party.id, party.name]))
    const visible = sortEntries(
      records.filter((record) => {
        const partyId = "supplierId" in record ? record.supplierId : record.customerId
        const partyName = partyId ? parties.get(partyId) ?? "" : ""
        return matchesSearch(query, [
          record.reference,
          record.notes,
          partyName,
          ...record.items.flatMap((item) => {
            const product = data.products.find((entry) => entry.id === item.productId)
            return product ? [product.name, product.sku] : []
          }),
        ])
      }),
      sortOrder,
      (record) => record.reference,
      (record) => record.date,
      (record) => transactionTotal(record.items),
    )
    const emptyKey =
      kind === "purchase" ? "trading.empty.purchases" : "trading.empty.sales"

    return (
      <>
        {renderForm()}
        {renderFilters()}
        {visible.length === 0 ? (
          <EmptyState message={t(query ? "trading.empty.noMatches" : emptyKey)} />
        ) : (
          <div className="space-y-3">
            {visible.map((record) => {
              const partyId = "supplierId" in record ? record.supplierId : record.customerId
              const partyName = partyId
                ? parties.get(partyId) ?? "—"
                : t("trading.form.chooseCustomer")
              const total = transactionTotal(record.items)
              return (
                <article key={record.id} className={`rounded-[24px] border p-4 shadow-[0_12px_30px_-24px_rgba(27,45,75,0.5)] sm:p-5 ${futureRowClass(record.date)}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-[#21372a] dark:text-white">{partyName}</h3>
                        {record.reference ? (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600 dark:bg-white/10 dark:text-slate-300">
                            {record.reference}
                          </span>
                        ) : null}
                        {futureBadge(record.date)}
                      </div>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-[#849188] dark:text-[#9aa89f]">
                        <CalendarDays aria-hidden="true" className="size-3.5" />
                        {formatDate(record.date)}
                      </p>
                    </div>
                    {actionButtons("transaction", record.id)}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {record.items.map((item, index) => {
                      const product = data.products.find((entry) => entry.id === item.productId)
                      return (
                        <span key={`${item.productId}-${index}`} className="rounded-lg bg-[#f2f6f3] px-2.5 py-1.5 text-xs text-[#516257] dark:bg-white/[0.06] dark:text-[#bdc9c0]">
                          {product?.name ?? "—"} × {item.quantity}
                        </span>
                      )
                    })}
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-[#edf0ed] pt-3 dark:border-white/10">
                    <span className="text-xs text-[#849188] dark:text-[#9aa89f]">{t("trading.field.total")}</span>
                    <span className="text-lg font-bold tabular-nums text-[#1e3728] dark:text-white">{formatMoney(total, locale)}</span>
                  </div>
                  {record.notes ? (
                    <p className="mt-2 break-words text-xs text-[#78867d] dark:text-[#a0aca4]">{record.notes}</p>
                  ) : null}
                </article>
              )
            })}
          </div>
        )}
      </>
    )
  }

  function renderExpenses(): ReactNode {
    const visible = sortEntries(
      data.expenses.filter((expense) =>
        matchesSearch(query, [expense.category, expense.notes]),
      ),
      sortOrder,
      (item) => item.category,
      (item) => item.date,
      (item) => item.amount,
    )
    return (
      <>
        {renderForm()}
        {renderFilters()}
        {visible.length === 0 ? (
          <EmptyState message={t(query ? "trading.empty.noMatches" : "trading.empty.expenses")} />
        ) : (
          <div className="space-y-3">
            {visible.map((expense) => (
              <article key={expense.id} className={`flex items-center justify-between gap-3 rounded-[24px] border p-4 shadow-[0_12px_30px_-24px_rgba(27,45,75,0.5)] ${futureRowClass(expense.date)}`}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate font-semibold text-[#21372a] dark:text-white">{expense.category}</h3>
                    {futureBadge(expense.date)}
                  </div>
                  <p className="mt-1 text-xs text-[#849188] dark:text-[#9aa89f]">{formatDate(expense.date)}</p>
                  {expense.notes ? <p className="mt-1 break-words text-xs text-[#78867d] dark:text-[#a0aca4]">{expense.notes}</p> : null}
                  <p className="mt-2 text-lg font-bold tabular-nums text-rose-700 dark:text-rose-200">{formatMoney(expense.amount, locale)}</p>
                </div>
                {actionButtons("expense", expense.id)}
              </article>
            ))}
          </div>
        )}
      </>
    )
  }

  function renderPayments(): ReactNode {
    const parties = new Map(data.parties.map((party) => [party.id, party.name]))
    const visible = sortEntries(
      data.payments.filter((payment) =>
        matchesSearch(query, [
          payment.reference,
          payment.notes,
          payment.partyId ? parties.get(payment.partyId) ?? "" : "",
          payment.method,
        ]),
      ),
      sortOrder,
      (item) => item.reference,
      (item) => item.date,
      (item) => item.amount,
    )
    return (
      <>
        {renderForm()}
        {renderFilters()}
        {visible.length === 0 ? (
          <EmptyState message={t(query ? "trading.empty.noMatches" : "trading.empty.payments")} />
        ) : (
          <div className="space-y-3">
            {visible.map((payment) => (
              <article key={payment.id} className={`flex items-center justify-between gap-3 rounded-[24px] border p-4 shadow-[0_12px_30px_-24px_rgba(27,45,75,0.5)] ${futureRowClass(payment.date)}`}>
                <div className="flex min-w-0 items-start gap-3">
                  <span className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl ${
                    payment.direction === "in"
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-200"
                      : "bg-rose-50 text-rose-700 dark:bg-rose-400/10 dark:text-rose-200"
                  }`}>
                    {payment.direction === "in" ? <ArrowDownLeft aria-hidden="true" className="size-4" /> : <ArrowUpRight aria-hidden="true" className="size-4" />}
                  </span>
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold text-[#21372a] dark:text-white">
                      {payment.partyId ? parties.get(payment.partyId) : null}
                      {payment.partyId ? " · " : ""}
                      {t(payment.direction === "in" ? "trading.form.moneyIn" : "trading.form.moneyOut")}
                    </h3>
                    <div className="mt-1">{futureBadge(payment.date)}</div>
                    <p className="mt-1 text-xs text-[#849188] dark:text-[#9aa89f]">
                      {formatDate(payment.date)} · {t(paymentMethodLabels[payment.method])}
                      {payment.reference ? ` · ${payment.reference}` : ""}
                    </p>
                    {payment.notes ? <p className="mt-1 break-words text-xs text-[#78867d] dark:text-[#a0aca4]">{payment.notes}</p> : null}
                    <p className={`mt-2 text-lg font-bold tabular-nums ${
                      payment.direction === "in" ? "text-emerald-700 dark:text-emerald-200" : "text-rose-700 dark:text-rose-200"
                    }`}>{formatMoney(payment.amount, locale)}</p>
                  </div>
                </div>
                {actionButtons("payment", payment.id)}
              </article>
            ))}
          </div>
        )}
      </>
    )
  }

  function renderReports(): ReactNode {
    const products = data.products.filter((item) => item.active)
    const periodLabel =
      reportPeriod === "all"
        ? t("trading.report.allTime")
        : new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-BD", {
            month: "long",
            year: "numeric",
          }).format(new Date(`${reportPeriod}-01T00:00:00`))

    return (
      <div className="space-y-4">
        <div className="flex flex-col gap-3 rounded-[24px] border border-[#e1e8f2] bg-white p-4 shadow-[0_12px_30px_-24px_rgba(27,45,75,0.5)] dark:border-[#28364d] dark:bg-[#141f32] sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="font-semibold text-[#21372a] dark:text-white">{t("trading.report.title")}</h3>
            <p className="mt-1 text-xs text-[#87948b] dark:text-[#9aa89f]">{periodLabel}</p>
          </div>
          <SelectField
            label={t("trading.report.period")}
            value={reportPeriod}
            onChange={setReportPeriod}
            options={[
              { value: "all", label: t("trading.report.allTime") },
              { value: localMonth(), label: t("trading.report.thisMonth") },
            ]}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <MetricCard label={t("trading.stat.sales")} value={formatMoney(reportSummary.sales, locale)} icon={ArrowDownLeft} tone="green" />
          <MetricCard label={t("trading.stat.purchases")} value={formatMoney(reportSummary.purchases, locale)} icon={ShoppingCart} tone="violet" />
          <MetricCard label={t("trading.stat.expenses")} value={formatMoney(reportSummary.expenses, locale)} icon={ReceiptText} tone="rose" />
          <MetricCard label={t("trading.stat.paymentsIn")} value={formatMoney(reportSummary.paymentsIn, locale)} icon={ArrowDownLeft} tone="green" />
          <MetricCard label={t("trading.stat.paymentsOut")} value={formatMoney(reportSummary.paymentsOut, locale)} icon={ArrowUpRight} tone="amber" />
        </div>
        <section className="rounded-[24px] border border-[#e1e8f2] bg-white p-4 shadow-[0_12px_30px_-24px_rgba(27,45,75,0.5)] dark:border-[#28364d] dark:bg-[#141f32] sm:p-5">
          <h3 className="mb-3 font-semibold text-[#21372a] dark:text-white">{t("trading.report.inventory")}</h3>
          {products.length === 0 ? (
            <p className="text-sm text-[#78867d] dark:text-[#a0aca4]">{t("trading.empty.products")}</p>
          ) : (
            <ul className="divide-y divide-[#edf0ed] dark:divide-white/[0.06]">
              {products.map((product) => (
                <li key={product.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="min-w-0 truncate text-sm font-medium text-[#2c4033] dark:text-[#e3ece5]">{product.name}</span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-[#526258] dark:text-[#bdc9c0]">
                    {new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-BD").format(calculateStock(data, product.id))} {product.unit}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900 dark:border-amber-300/15 dark:bg-amber-300/[0.07] dark:text-amber-100">
          {t("trading.report.noProfit")}
        </p>
      </div>
    )
  }

  function renderDashboard(): ReactNode {
    const activity = [
      ...data.sales.map((record) => ({
        id: record.id,
        date: record.date,
        label: t("trading.section.sales"),
        detail: record.reference || t("trading.empty.sales"),
        amount: saleTotal(record),
        direction: "in" as const,
      })),
      ...data.purchases.map((record) => ({
        id: record.id,
        date: record.date,
        label: t("trading.section.purchases"),
        detail: record.reference || t("trading.empty.purchases"),
        amount: purchaseTotal(record),
        direction: "out" as const,
      })),
      ...data.expenses.map((record) => ({
        id: record.id,
        date: record.date,
        label: t("trading.section.expenses"),
        detail: record.category,
        amount: record.amount,
        direction: "out" as const,
      })),
      ...data.payments.map((record) => ({
        id: record.id,
        date: record.date,
        label: t("trading.section.payments"),
        detail: record.reference || t(record.direction === "in" ? "trading.form.moneyIn" : "trading.form.moneyOut"),
        amount: record.amount,
        direction: record.direction,
      })),
    ].sort((left, right) => right.date.localeCompare(left.date)).slice(0, 6)
    return (
      <div className="space-y-5">
        <section className="relative overflow-hidden rounded-[24px] bg-[#123e2e] p-5 text-white shadow-[0_18px_42px_-26px_rgba(13,61,42,0.7)] sm:p-7">
          <div aria-hidden="true" className="absolute -right-12 -top-20 size-60 rounded-full border border-white/[0.09]" />
          <div className="relative">
            <p className="text-xs font-medium text-emerald-100/70">{t("trading.overview")}</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl"><DashboardGreeting /></h2>
            <p className="mt-2 flex max-w-xl items-start gap-1.5 text-sm leading-6 text-emerald-50/75">
              <Cloud aria-hidden="true" className="mt-1 size-4 shrink-0" />
              <span className="min-w-0">{syncStatusText}</span>
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-white/10 bg-white/[0.07] p-3">
                <p className="text-[11px] text-white/65">{t("trading.stat.sales")}</p>
                <p className="mt-1 break-words text-lg font-bold tabular-nums">{formatMoney(summary.sales, locale)}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.07] p-3">
                <p className="text-[11px] text-white/65">{t("trading.stat.purchases")}</p>
                <p className="mt-1 break-words text-lg font-bold tabular-nums">{formatMoney(summary.purchases, locale)}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.07] p-3">
                <p className="text-[11px] text-white/65">{t("trading.stat.products")}</p>
                <p className="mt-1 break-words text-lg font-bold tabular-nums">{new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-BD").format(summary.activeProducts)}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.07] p-3">
                <p className="text-[11px] text-white/65">{t("trading.stat.lowStock")}</p>
                <p className="mt-1 break-words text-lg font-bold tabular-nums">{new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-BD").format(summary.lowStockProducts)}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-[#e7ece8] bg-white p-4 dark:border-white/10 dark:bg-[#151d18] sm:p-5">
          <div className="mb-3">
            <h3 className="font-semibold text-[#21372a] dark:text-white">{t("trading.quickActions")}</h3>
          </div>
          <div className="grid grid-cols-2 gap-2 [&>*]:min-w-0 sm:grid-cols-3 lg:grid-cols-5">
            {addActionButton("trading.action.newProduct", () => { changeSection("products"); startProductForm() })}
            {addActionButton("trading.action.newPurchase", () => { changeSection("purchases"); startTransactionForm("purchase") }, "outline")}
            {addActionButton("trading.action.newSale", () => { changeSection("sales"); startTransactionForm("sale") }, "outline")}
            {addActionButton("trading.action.newExpense", () => { changeSection("expenses"); startExpenseForm() }, "outline")}
            {addActionButton("trading.action.newPayment", () => { changeSection("payments"); startPaymentForm() }, "outline")}
          </div>
        </section>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label={t("trading.stat.expenses")} value={formatMoney(summary.expenses, locale)} icon={ReceiptText} tone="rose" />
          <MetricCard label={t("trading.stat.paymentsIn")} value={formatMoney(summary.paymentsIn, locale)} icon={ArrowDownLeft} tone="green" />
          <MetricCard label={t("trading.stat.paymentsOut")} value={formatMoney(summary.paymentsOut, locale)} icon={ArrowUpRight} tone="amber" />
          <MetricCard label={t("trading.stat.salesCount")} value={new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-BD").format(summary.salesCount)} icon={Activity} tone="violet" />
        </div>

        <section className="overflow-hidden rounded-[24px] border border-[#e1e8f2] bg-white shadow-[0_12px_30px_-24px_rgba(27,45,75,0.5)] dark:border-[#28364d] dark:bg-[#141f32]">
          <div className="flex items-center gap-2 border-b border-[#edf0ed] px-4 py-4 dark:border-white/10 sm:px-5">
            <Activity aria-hidden="true" className="size-4 text-emerald-700 dark:text-emerald-200" />
            <h3 className="font-semibold text-[#21372a] dark:text-white">{t("trading.recentActivity")}</h3>
          </div>
          {activity.length === 0 ? (
            <EmptyState message={t("trading.empty.activity")} />
          ) : (
            <ul className="divide-y divide-[#edf0ed] dark:divide-white/[0.06]">
              {activity.map((item) => (
                <li key={`${item.id}-${item.label}`} className={`flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 ${isFutureTradingDate(item.date, today) ? "bg-amber-50/70 dark:bg-amber-300/[0.06]" : ""}`}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium text-[#263a2d] dark:text-[#e5eee7]">{item.label} · {item.detail}</p>
                      {futureBadge(item.date)}
                    </div>
                    <p className="mt-1 text-xs text-[#849188] dark:text-[#9aa89f]">{formatDate(item.date)}</p>
                  </div>
                  <p className={`shrink-0 text-base font-bold tabular-nums ${
                    item.direction === "in" ? "text-emerald-700 dark:text-emerald-200" : "text-[#35453a] dark:text-[#dce6de]"
                  }`}>{formatMoney(item.amount, locale)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-[24px] border border-[#e1e8f2] bg-white p-4 shadow-[0_12px_30px_-24px_rgba(27,45,75,0.5)] dark:border-[#28364d] dark:bg-[#141f32] sm:p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck aria-hidden="true" className="size-4 text-emerald-700 dark:text-emerald-200" />
            <h3 className="font-semibold text-[#21372a] dark:text-white">{t("trading.protection.title")}</h3>
          </div>
          <p className="mt-1 text-xs text-[#7d8b81] dark:text-[#a0aca4]">{t("trading.protection.detail")}</p>
          <p className="mt-3 text-xs leading-5 text-[#7d8b81] dark:text-[#a0aca4]">
            {plain(
              "ব্যাকআপ ফাইলে সব পণ্য, ক্রেতা-সরবরাহকারী, ক্রয়, বিক্রয়, খরচ ও পেমেন্ট থাকবে। রিস্টোর করলে বর্তমান ট্রেডিং হিসাব বদলে যাবে; আগে একটি কপি ডাউনলোড হবে। সাইন ইন থাকলে হিসাব আপনার অ্যাকাউন্টে সিঙ্ক হয়।",
              "The backup file holds all products, customers/suppliers, purchases, sales, expenses and payments. Restoring replaces the current Trading records; a copy is downloaded first. When signed in, records sync to your account.",
            )}
          </p>
          <p className="mt-2 flex items-start gap-1.5 text-xs font-medium leading-5 text-emerald-800 dark:text-emerald-200">
            <Cloud aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0">{syncStatusText}</span>
          </p>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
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
              {t("trading.protection.downloadBackup")}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!loaded || transferBusy}
              onClick={() => restoreInputRef.current?.click()}
              className="h-12 min-w-0 justify-start gap-2 rounded-xl px-3 text-xs font-bold whitespace-normal"
            >
              <Upload aria-hidden="true" className="size-4" />
              {t("trading.protection.restoreBackup")}
            </Button>
            <input
              ref={restoreInputRef}
              type="file"
              accept=".json,application/json"
              aria-label={t("trading.protection.chooseFile")}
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
    )
  }

  const sectionHeaderKey = sections.find((item) => item.id === section)?.label ?? "trading.section.dashboard"
  const pageAction =
    section === "products"
      ? addActionButton("trading.action.newProduct", () => startProductForm())
      : section === "purchases"
        ? addActionButton("trading.action.newPurchase", () => startTransactionForm("purchase"))
        : section === "sales"
          ? addActionButton("trading.action.newSale", () => startTransactionForm("sale"))
          : section === "customers"
            ? addActionButton("trading.action.newCustomer", () => startPartyForm("customer"))
            : section === "suppliers"
              ? addActionButton("trading.action.newSupplier", () => startPartyForm("supplier"))
              : section === "expenses"
                ? addActionButton("trading.action.newExpense", () => startExpenseForm())
                : section === "payments"
                  ? addActionButton("trading.action.newPayment", () => startPaymentForm())
                  : null

  if (!loaded) {
    return (
      <main className="flex min-h-svh items-center justify-center bg-[#f1f5fb] px-4 text-sm text-[#718098] dark:bg-[#0b1321] dark:text-[#a7b3c8]">
        {t("trading.status.loading")}
      </main>
    )
  }

  return (
    <div className="min-h-svh overflow-x-clip bg-[#f1f5fb] text-[#172338] dark:bg-[#0b1321] dark:text-[#edf3ff] xl:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-[#e0e7f1] bg-[#f7f9fd] px-5 py-7 dark:border-[#28364d] dark:bg-[#101a2b] xl:flex">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-[14px] bg-[#155d43] text-white">
            <Wallet aria-hidden="true" className="size-5" />
          </div>
          <div>
            <p className="text-[15px] font-bold tracking-wide text-[#15251c] dark:text-white">{t("trading.brand")}</p>
            <p className="text-[10px] font-medium tracking-[0.12em] text-[#7c8b81] uppercase">{t("trading.workspace")}</p>
          </div>
        </div>
        <p className="mb-3 mt-11 px-3 text-[10px] font-semibold tracking-[0.16em] text-[#9aa59e] uppercase">{t("common.workspace")}</p>
        <PrimaryNavigation active="Trading" />
        <div className="mt-auto rounded-2xl border border-[#e8ede9] bg-[#f7faf7] p-4 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex items-center gap-2 text-[#176442] dark:text-[#8de0b0]">
            <span className="size-2 rounded-full bg-[#39a56f]" />
            <span className="text-xs font-semibold">{t("trading.brand")}</span>
          </div>
          <p className="mt-2 text-xs leading-5 text-[#7c8b81] dark:text-[#a0aca4]">{syncStatusText}</p>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="mx-auto flex min-h-[76px] max-w-[1320px] items-center justify-between gap-2 px-4 pt-4 sm:gap-4 sm:px-7 lg:px-10 lg:pt-8">
          <div className="flex min-w-0 items-center gap-3 xl:hidden">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#155d43] text-white">
              <Wallet aria-hidden="true" className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[#15251c] dark:text-white">{t("trading.brand")}</p>
              <p className="truncate text-[9px] font-medium tracking-wider text-[#7c8b81] uppercase">{t("trading.workspace")}</p>
            </div>
          </div>
          <div className="hidden items-center gap-2 text-xs font-medium text-[#7f8c83] lg:flex dark:text-[#a0aca4]">
            <CalendarDays aria-hidden="true" className="size-4" />
            <CurrentDate />
          </div>
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2.5">
            <div className="lg:hidden"><CurrentDate compact /></div>
            <ThemeToggle />
            <LanguageSwitcher />
            <ProfileIconButton />
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-[1320px] px-4 pb-28 pt-5 sm:px-7 sm:pt-7 lg:px-10 lg:py-9">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="mb-1.5 text-xs font-medium text-[#87938b] dark:text-[#9aa89f]">{t("trading.brand")}</p>
              <h1 className="text-2xl font-semibold tracking-tight text-[#1b2b21] dark:text-white sm:text-3xl">{t(sectionHeaderKey)}</h1>
              <p className="mt-1.5 text-sm text-[#7d8b81] dark:text-[#a0aca4]">{t("trading.subtitle")}</p>
            </div>
            {pageAction}
          </div>

          <nav aria-label={t("trading.workspace")}           className="mb-5 grid grid-cols-3 gap-1.5 rounded-[24px] border border-[#e1e8f2] bg-white p-2 shadow-[0_12px_30px_-24px_rgba(27,45,75,0.5)] dark:border-[#28364d] dark:bg-[#141f32] sm:grid-cols-5 xl:grid-cols-9">
            {sections.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-current={section === id ? "page" : undefined}
                onClick={() => changeSection(id)}
                className={`flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 text-[11px] font-semibold transition-colors sm:text-xs ${
                  section === id
                    ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200"
                    : "text-[#718078] hover:bg-slate-50 dark:text-[#9aa89f] dark:hover:bg-white/[0.04]"
                }`}
              >
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                <span className="truncate">{t(label)}</span>
              </button>
            ))}
          </nav>

          {loadError ? (
            <div role="alert" className="mb-5 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-300/15 dark:bg-rose-400/[0.08] dark:text-rose-100">
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <p>{t(tradingErrorMessages[loadError])}</p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    try {
                      setData(loadTradingData(window.localStorage))
                      setLoadError(null)
                    } catch (error) {
                      if (error instanceof TradingError) setLoadError(error.code)
                      else {
                        console.error(error)
                        setLoadError("storage-unavailable")
                      }
                    }
                  }}
                  className="mt-2 min-h-11 rounded-lg"
                >
                  {t("trading.action.retry")}
                </Button>
              </div>
            </div>
          ) : null}
          {actionError ? (
            <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-300/15 dark:bg-rose-400/[0.08] dark:text-rose-100">
              {t(tradingErrorMessages[actionError])}
            </p>
          ) : null}
          {notice ? (
            <div role="status" className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-300/15 dark:bg-emerald-400/[0.08] dark:text-emerald-100">
              <span className="min-w-0">
                {notice === "trading.notice.saved"
                  ? `${plain("সেভ হয়েছে।", "Saved.")} ${syncStatusText}`
                  : t(notice)}
              </span>
              <button type="button" aria-label={t("common.close")} onClick={() => setNotice(null)} className="flex size-11 shrink-0 items-center justify-center rounded-xl hover:bg-emerald-100 dark:hover:bg-white/10"><X aria-hidden="true" className="size-4" /></button>
            </div>
          ) : null}

          <section aria-label={t(sectionHeaderKey)} aria-busy={!loaded || Boolean(loadError)}>
            {section === "dashboard" ? renderDashboard() : null}
            {section === "products" ? renderProducts() : null}
            {section === "purchases" ? renderTransactions("purchase") : null}
            {section === "sales" ? renderTransactions("sale") : null}
            {section === "customers" ? renderParties("customer") : null}
            {section === "suppliers" ? renderParties("supplier") : null}
            {section === "expenses" ? renderExpenses() : null}
            {section === "payments" ? renderPayments() : null}
            {section === "reports" ? renderReports() : null}
          </section>

          {confirmation ? (
            <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-3 backdrop-blur-[2px] sm:items-center sm:p-5">
              <div role="alertdialog" aria-modal="true" aria-labelledby="trading-confirm-title" className="w-full max-w-md rounded-[24px] border border-[#dfe6f0] bg-[#f7f9fd] p-5 shadow-2xl dark:border-[#293850] dark:bg-[#101a2b]">
                <h2 id="trading-confirm-title" className="text-lg font-semibold text-[#1b2b21] dark:text-white">
                  {confirmation.action === "delete" ? t("trading.confirm.deleteTitle") : t("trading.confirm.archiveTitle")}
                </h2>
                <p className="mt-2 text-sm leading-6 text-[#78867d] dark:text-[#a0aca4]">
                  {confirmation.action === "delete" ? t("trading.confirm.deleteDescription") : t("trading.confirm.archiveDescription")}
                </p>
                {formError ? <p role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-200">{t(tradingErrorMessages[formError])}</p> : null}
                <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button type="button" variant="outline" onClick={() => setConfirmation(null)} className="min-h-11 rounded-xl">{t("common.cancel")}</Button>
                  <Button type="button" variant={confirmation.action === "delete" ? "destructive" : "default"} onClick={confirmAction} className="min-h-11 rounded-xl">
                    {confirmation.action === "delete" ? t("trading.action.delete") : t("trading.action.archive")}
                  </Button>
                </div>
              </div>
            </div>
          ) : null}

          {pendingRestore ? (
            <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-3 backdrop-blur-[2px] sm:items-center sm:p-5">
              <section role="alertdialog" aria-modal="true" aria-labelledby="trading-restore-title" aria-describedby="trading-restore-description" className="w-full max-w-md rounded-[24px] border border-[#dfe6f0] bg-white p-5 shadow-2xl dark:border-[#33425b] dark:bg-[#141f32]">
                <div className="flex items-start gap-3">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200">
                    <ShieldCheck aria-hidden="true" className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 id="trading-restore-title" className="text-base font-bold text-[#1b2a40] dark:text-white">
                      {t("trading.restore.confirmTitle")}
                    </h2>
                    <p id="trading-restore-description" className="mt-1 break-all text-xs leading-5 text-[#718098] dark:text-[#a7b3c8]">
                      {plain(
                        `${pendingRestore.fileName} রিস্টোর করলে বর্তমান ট্রেডিং হিসাব বদলে যাবে। আগে বর্তমান হিসাবের ব্যাকআপ ডাউনলোড হবে। সাইন ইন থাকলে নতুন হিসাব অ্যাকাউন্টে সিঙ্ক হবে।`,
                        `Restoring ${pendingRestore.fileName} replaces the current Trading records. A backup of the current records downloads first. When signed in, the restored records sync to your account.`,
                      )}
                    </p>
                  </div>
                </div>
                {transferError ? (
                  <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-200">
                    {transferError}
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
                      t("trading.restore.confirm")
                    )}
                  </Button>
                </div>
              </section>
            </div>
          ) : null}
        </main>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#dfe6f0] bg-[#f7f9fd]/95 px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-22px_rgba(15,35,67,0.6)] backdrop-blur dark:border-[#28364d] dark:bg-[#101a2b]/95 xl:hidden">
        <PrimaryNavigation active="Trading" mobile />
      </div>
    </div>
  )
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex min-h-32 flex-col items-center justify-center rounded-2xl border border-dashed border-[#dfe6f0] bg-white/70 px-4 text-center dark:border-[#293850] dark:bg-[#141f32]/70">
      <Package aria-hidden="true" className="mb-2 size-5 text-[#8b9b8f]" />
      <p className="max-w-sm text-sm text-[#78867d] dark:text-[#a0aca4]">{message}</p>
    </div>
  )
}
