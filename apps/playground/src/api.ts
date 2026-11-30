export type LogEntry = { at: string; method: string; path: string; status: number; body: string }

const listeners = new Set<(e: LogEntry) => void>()
export const onLog = (fn: (e: LogEntry) => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
  }
}

export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, credentials: "same-origin", headers: {} }
  if (body !== undefined) {
    init.body = typeof body === "string" ? body : JSON.stringify(body)
    ;(init.headers as Record<string, string>)["Content-Type"] = "application/json"
  }
  const res = await fetch(path, init)
  const text = await res.text()
  listeners.forEach((l) => l({ at: new Date().toLocaleTimeString(), method, path, status: res.status, body: text.slice(0, 600) }))
  const data = text ? JSON.parse(text) : null
  if (!res.ok) throw new ApiError(res.status, data?.code ?? "error", data?.error ?? res.statusText)
  return data as T
}

type JSONOptions = { publicKey: unknown }
type PKC = {
  parseCreationOptionsFromJSON(o: unknown): PublicKeyCredentialCreationOptions
  parseRequestOptionsFromJSON(o: unknown): PublicKeyCredentialRequestOptions
}

export async function createPasskey(options: JSONOptions): Promise<string> {
  const publicKey = (PublicKeyCredential as unknown as PKC).parseCreationOptionsFromJSON(options.publicKey)
  const cred = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential
  return JSON.stringify(cred.toJSON())
}

export async function getPasskey(options: JSONOptions): Promise<string> {
  const publicKey = (PublicKeyCredential as unknown as PKC).parseRequestOptionsFromJSON(options.publicKey)
  const cred = (await navigator.credentials.get({ publicKey })) as PublicKeyCredential
  return JSON.stringify(cred.toJSON())
}
