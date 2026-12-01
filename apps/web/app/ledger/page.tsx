import type { Metadata } from "next"
import LedgerWorkspace from "@/components/ledger/ledger-workspace"

export const metadata: Metadata = {
  title: "Ledger | HISAB360",
  description: "Maintain simple money-in and money-out records.",
}

export default function LedgerPage() {
  return <LedgerWorkspace />
}
