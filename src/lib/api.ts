const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api"
const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:8000/"
const BACKEND_API_ORIGIN = import.meta.env.VITE_BACKEND_API_ORIGIN || "http://localhost:8000"

const buildUrl = (path: string, base: string = API_BASE_URL) => {
  const trimmedBase = base.replace(/\/+$/, "")
  const trimmedPath = String(path || "").replace(/^\/+/, "")
  return `${trimmedBase}/${trimmedPath}`
}

const getToken = () => {
  if (typeof window === "undefined") return null
  return localStorage.getItem("auth_token")
}

export const apiConfig = {
  API_BASE_URL,
  API_BASE,
  BACKEND_API_ORIGIN,
}

type ApiOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
  body?: unknown
  headers?: Record<string, string>
  auth?: boolean
  base?: string
}

export async function api<T = unknown>(path: string, options: ApiOptions = {}): Promise<T> {
  const {
    method = "GET",
    body,
    headers = {},
    auth = true,
    base = API_BASE_URL,
  } = options

  const requestHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    ...headers,
  }

  if (auth) {
    const token = getToken()
    if (token) requestHeaders.Authorization = `Bearer ${token}`
  }

  const res = await fetch(buildUrl(path, base), {
    method,
    headers: requestHeaders,
    body: body ? JSON.stringify(body) : undefined,
    credentials: "include",
  })

  if (!res.ok) {
    let message = `Request failed with ${res.status}`
    try {
      const data = (await res.json()) as { detail?: string; message?: string }
      message = data?.detail || data?.message || message
    } catch {
      // ignore parse errors
    }
    throw new Error(message)
  }

  const text = await res.text()
  return text ? (JSON.parse(text) as T) : ({} as T)
}
