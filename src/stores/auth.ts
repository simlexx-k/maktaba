import { defineStore } from "pinia"
import { apiConfig } from "@/lib/api"

export type UserRole = "admin" | "teacher" | "student" | "superuser" | string

export type User = {
  id: number
  username: string
  email?: string
  role: UserRole
  full_name?: string
  school_id?: number
}

type AuthState = {
  user: User | null
  loading: boolean
  hydrated: boolean
}

const USER_KEY = "user_data"
const TOKEN_KEY = "auth_token"
const REFRESH_KEY = "refresh_token"

export const useAuthStore = defineStore("auth", {
  state: (): AuthState => ({
    user: null,
    loading: false,
    hydrated: false,
  }),
  getters: {
    isAuthenticated: (state) => !!state.user,
    role: (state) => state.user?.role || null,
  },
  actions: {
    hydrate() {
      if (this.hydrated || typeof window === "undefined") return
      try {
        const raw = localStorage.getItem(USER_KEY)
        if (raw) {
          this.user = JSON.parse(raw) as User
        }
      } catch {
        this.user = null
      } finally {
        this.hydrated = true
      }
    },
    async login(username: string, password: string) {
      this.loading = true
      try {
        const formData = new FormData()
        formData.append("username", username)
        formData.append("password", password)

        const url = `${apiConfig.API_BASE_URL.replace(/\/+$/, "")}/login`
        const res = await fetch(url, {
          method: "POST",
          body: formData,
        })

        if (!res.ok) {
          let message = "Login failed"
          try {
            const data = await res.json()
            message = data?.detail || data?.message || message
          } catch {
            // ignore parse errors
          }
          throw new Error(message)
        }

        const data = await res.json()
        const user = data?.user as User
        if (!user) {
          throw new Error("Invalid login response")
        }

        if (typeof window !== "undefined") {
          localStorage.setItem(TOKEN_KEY, data?.access_token || "")
          localStorage.setItem(REFRESH_KEY, data?.refresh_token || "")
          localStorage.setItem(USER_KEY, JSON.stringify(user))
        }

        this.user = user
        this.hydrated = true
        return true
      } finally {
        this.loading = false
      }
    },
    logout() {
      if (typeof window !== "undefined") {
        localStorage.removeItem(TOKEN_KEY)
        localStorage.removeItem(REFRESH_KEY)
        localStorage.removeItem(USER_KEY)
      }
      this.user = null
    },
  },
})
