import type { Metadata } from "next"
import TradingWorkspace from "@/components/trading/trading-workspace"

export const metadata: Metadata = {
  title: "JAHANGIR Trading | HISAB360",
  description: "Manage JAHANGIR products, purchases, sales, and business activity.",
}

export default function TradingPage() {
  return <TradingWorkspace />
}
