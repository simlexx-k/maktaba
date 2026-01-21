/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_BACKEND_API_ORIGIN?: string
  readonly VITE_API_BASE_URL?: string
  readonly VITE_API_BASE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
