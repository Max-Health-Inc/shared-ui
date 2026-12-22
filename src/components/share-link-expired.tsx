import type { ReactNode } from "react"
import { ShieldOff } from "lucide-react"
import { useUiText } from "../lib/ui-text"
import type { TFn } from "../lib/interpolate"

export interface ShareLinkExpiredProps {
  /** What the link opened and why it stopped, e.g. "The sender set a time limit for access." */
  description: ReactNode
  t?: TFn
}

/** Says a share link has run out and what the recipient can do; retrying cannot help, so it offers no retry. */
export function ShareLinkExpired({ description, t: appT }: ShareLinkExpiredProps) {
  const t = useUiText(appT)
  return (
    <div data-slot="share-link-expired" className="flex flex-col items-center justify-center py-24 gap-6 max-w-md mx-auto text-center px-4">
      <div className="rounded-full bg-amber-100 dark:bg-amber-950/50 p-4">
        <ShieldOff className="size-10 text-amber-600 dark:text-amber-400" />
      </div>
      <div className="space-y-2">
        <h1 className="text-xl font-semibold">{t("This Link Has Expired")}</h1>
        <p className="text-muted-foreground text-sm leading-relaxed">{description}</p>
      </div>
      <div className="bg-muted/50 rounded-lg p-4 w-full space-y-2 text-sm text-muted-foreground">
        <p className="font-medium text-foreground">{t("What can you do?")}</p>
        <ul className="list-disc list-inside space-y-1 text-left">
          <li>{t("Ask the sender for a new link")}</li>
          <li>{t("Check your messages for an updated link")}</li>
        </ul>
      </div>
    </div>
  )
}
