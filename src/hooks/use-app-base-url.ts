import { useSyncExternalStore } from "react"
import { appBasePath, appBaseUrl } from "../lib/smart-app-config"
import { noSubscription } from "../lib/utils"

/** {@link appBaseUrl}, but the bare base path while hydrating, as the server rendered it outside a browser. */
export function useAppBaseUrl(): string {
  return useSyncExternalStore(noSubscription, appBaseUrl, appBasePath)
}
