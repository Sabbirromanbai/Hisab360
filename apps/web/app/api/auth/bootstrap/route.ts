import { NextResponse } from "next/server"
import { canRegister } from "@/lib/auth-rules"
import { getDb, isDatabaseConfigured } from "@/lib/db"

export const dynamic = "force-dynamic"

/**
 * Tells the login page whether this deployment still needs its single
 * owner account created ({ needsSetup: true }) or sign-up is closed.
 */
export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ needsSetup: false, configured: false })
  }
  try {
    const existingUsers = await getDb().collection("user").countDocuments()
    return NextResponse.json({
      needsSetup: canRegister(existingUsers),
      configured: true,
    })
  } catch {
    return NextResponse.json(
      { needsSetup: false, configured: true, error: "unavailable" },
      { status: 503 },
    )
  }
}
