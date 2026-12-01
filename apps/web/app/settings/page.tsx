import type { Metadata } from "next"
import SettingsWorkspace from "@/components/settings/settings-workspace"

export const metadata: Metadata = {
  title: "Settings | HISAB360",
  description: "Manage HISAB360 language and appearance preferences.",
}

export default function SettingsPage() {
  return <SettingsWorkspace />
}
