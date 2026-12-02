import { betterAuth } from "better-auth"
import { mongodbAdapter } from "better-auth/adapters/mongodb"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { canRegister, REGISTRATION_CLOSED_MESSAGE } from "@/lib/auth-rules"
import { getDb, getMongo } from "@/lib/db"

async function countUsers(): Promise<number> {
  return getDb().collection("user").countDocuments()
}

export const auth = betterAuth({
  database: mongodbAdapter(getDb(), {
    client: getMongo().client,
    // Atlas M0 is a replica set, but sequential writes are sufficient for a
    // single-owner app and avoid transaction support requirements.
    transaction: false,
  }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  emailAndPassword: {
    enabled: true,
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-up/email") {
        return
      }
      // Single-owner rule: once the owner account exists, sign-up is closed.
      let existingUsers: number
      try {
        existingUsers = await countUsers()
      } catch {
        throw new APIError("SERVICE_UNAVAILABLE", {
          message: "Sign-up is unavailable right now. Please try again later.",
        })
      }
      if (!canRegister(existingUsers)) {
        throw new APIError("FORBIDDEN", {
          message: REGISTRATION_CLOSED_MESSAGE,
        })
      }
    }),
  },
})
