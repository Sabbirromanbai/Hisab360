/**
 * Cloud-sync conflict rule (pure, unit-tested):
 *
 * Each module keeps a local "last modified" timestamp (epoch ms, recorded
 * on every local save) and the server keeps `updatedAt` on its stored
 * document. When both sides have data, the NEWEST copy wins:
 *  - local newer  -> push local to the server
 *  - server newer -> pull the server copy down (a pre-sync backup of the
 *                    local copy is kept first, see engine.ts)
 *  - equal        -> already in sync, do nothing
 * If only one side has data, that side wins: local-only data is pushed
 * (this is also the LocalStorage -> cloud migration on first sign-in) and
 * server-only data is pulled.
 */
export type SyncDecision = "push" | "pull" | "none"

export type SyncDecisionInput = {
  hasLocalData: boolean
  hasServerData: boolean
  /** Epoch ms of the last local save; 0 when never saved locally. */
  localUpdatedAt: number
  /** Epoch ms parsed from the server document's updatedAt; null if none. */
  serverUpdatedAt: number | null
}

export function decideSync(input: SyncDecisionInput): SyncDecision {
  if (!input.hasLocalData && !input.hasServerData) {
    return "none"
  }
  if (input.hasLocalData && !input.hasServerData) {
    return "push"
  }
  if (!input.hasLocalData && input.hasServerData) {
    return "pull"
  }
  const serverUpdatedAt = input.serverUpdatedAt ?? 0
  if (input.localUpdatedAt > serverUpdatedAt) {
    return "push"
  }
  if (serverUpdatedAt > input.localUpdatedAt) {
    return "pull"
  }
  return "none"
}
