import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister"
import { QueryClient } from "@tanstack/react-query"
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./index.css"
import App from "./App"
import { HttpError } from "./lib/api"
import { ToastProvider } from "./components/ui/toast"
import { I18nProvider } from "./i18n"
import { applyTheme, readTheme, watchSystemTheme } from "./lib/theme"

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 1000 * 60 * 60 * 24 * 7,
      refetchOnWindowFocus: true,
      retry: (count, error) => !(error instanceof HttpError && error.status < 500) && count < 2,
    },
  },
})

const persister = createSyncStoragePersister({ storage: window.localStorage, key: "pulse-cache-v2", throttleTime: 500 })

applyTheme(readTheme())
watchSystemTheme()

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PersistQueryClientProvider client={queryClient} persistOptions={{ persister, maxAge: 1000 * 60 * 60 * 24 * 7, buster: __BUILD_ID__, dehydrateOptions: { shouldDehydrateQuery: (q) => q.queryKey[0] === "dashboard" && q.state.status === "success" } }}>
      <I18nProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </I18nProvider>
    </PersistQueryClientProvider>
  </StrictMode>,
)
