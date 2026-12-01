import type { Metadata } from "next"
import ShamitiWorkspace from "@/components/shamiti/shamiti-workspace"
import { initialShamitiData } from "@/lib/shamiti/source-2026"

export const metadata: Metadata = {
  title: "Shamiti 2026 | HISAB360",
  description: "Manage the original Shamiti 2026 share records and collections.",
}

export default function ShamitiPage() {
  return <ShamitiWorkspace initialData={initialShamitiData} />
}
