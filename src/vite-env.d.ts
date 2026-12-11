/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The Compass server's address, e.g. https://compass-api.example.com. Empty: same site as the app. */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
