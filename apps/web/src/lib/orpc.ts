import { createORPCClient } from "@orpc/client"
import type { RouterClient } from "@orpc/server"
import type { AppRouter } from "@electron-template/sdk"

type AppClient = RouterClient<AppRouter>

let client: AppClient | null = null
let initialized = false

export function getORPCClient(): AppClient {
  if (!client) throw new Error("ORPC client not initialized")
  return client
}

export async function initORPC(): Promise<AppClient> {
  if (initialized && client) return client

  const { port1: p1, port2 } = new MessageChannel()

  window.postMessage("start-orpc-client", "*", [port2])

  const { RPCLink } = await import("@orpc/client/message-port")
  const link = new RPCLink({ port: p1 })
  client = createORPCClient<AppClient>(link)
  p1.start()
  initialized = true

  return client
}
