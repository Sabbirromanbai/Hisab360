import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { parseSyncModule, validateModuleData } from "@/lib/data/validate"
import { getDb, isDatabaseConfigured } from "@/lib/db"

export const dynamic = "force-dynamic"

const MAX_PAYLOAD_BYTES = 5 * 1024 * 1024
const COLLECTION = "module_data"

type RouteContext = { params: Promise<{ module: string }> }

async function requireSession() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user ?? null
}

function notConfigured() {
  return NextResponse.json(
    { error: "Database is not configured." },
    { status: 503 },
  )
}

/**
 * Cloud copy of one module's data for the signed-in owner.
 * One document per user + module: { userId, module, data, updatedAt }.
 * The payload is always validated with the module's own storage
 * validators before it is stored (see lib/data/validate.ts).
 */
export async function GET(_request: Request, context: RouteContext) {
  const { module: rawModule } = await context.params
  const module = parseSyncModule(rawModule)
  if (!module) {
    return NextResponse.json({ error: "Unknown module." }, { status: 404 })
  }
  if (!isDatabaseConfigured()) return notConfigured()

  const user = await requireSession()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 })
  }

  const doc = await getDb()
    .collection(COLLECTION)
    .findOne({ userId: user.id, module })
  if (!doc) {
    return NextResponse.json({ data: null, updatedAt: null })
  }
  const updatedAt =
    doc.updatedAt instanceof Date
      ? doc.updatedAt.toISOString()
      : String(doc.updatedAt)
  return NextResponse.json({ data: doc.data ?? null, updatedAt })
}

export async function PUT(request: Request, context: RouteContext) {
  const { module: rawModule } = await context.params
  const module = parseSyncModule(rawModule)
  if (!module) {
    return NextResponse.json({ error: "Unknown module." }, { status: 404 })
  }
  if (!isDatabaseConfigured()) return notConfigured()

  const user = await requireSession()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 })
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0)
  if (contentLength > MAX_PAYLOAD_BYTES) {
    return NextResponse.json({ error: "Payload too large." }, { status: 413 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 })
  }
  if (
    typeof body !== "object" ||
    body === null ||
    !("data" in body)
  ) {
    return NextResponse.json(
      { error: "Request body must be { data }." },
      { status: 400 },
    )
  }

  const validation = validateModuleData(module, (body as { data: unknown }).data)
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 })
  }

  const updatedAt = new Date()
  await getDb()
    .collection(COLLECTION)
    .updateOne(
      { userId: user.id, module },
      { $set: { userId: user.id, module, data: validation.data, updatedAt } },
      { upsert: true },
    )
  return NextResponse.json({ updatedAt: updatedAt.toISOString() })
}
