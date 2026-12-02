import { MongoClient, type Db } from "mongodb"

export const DATABASE_NAME = "hisab360"

/**
 * Placeholder used ONLY so importing this module (and anything that depends
 * on it, such as the Better Auth setup) never throws at build/import time
 * when MONGODB_URI has not been provided yet. The MongoDB driver connects
 * lazily on the first operation, so constructing the client is safe; any
 * real operation without a configured URI fails at request time, and the
 * API routes check `isDatabaseConfigured()` first and answer 503 instead.
 */
const FALLBACK_URI = "mongodb://127.0.0.1:27017/hisab360"

type MongoCache = { client: MongoClient; db: Db }

declare global {
  var __hisab360Mongo: MongoCache | undefined
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI)
}

export function getMongo(): MongoCache {
  if (!globalThis.__hisab360Mongo) {
    const client = new MongoClient(process.env.MONGODB_URI ?? FALLBACK_URI)
    globalThis.__hisab360Mongo = { client, db: client.db(DATABASE_NAME) }
  }
  return globalThis.__hisab360Mongo
}

export function getDb(): Db {
  return getMongo().db
}
