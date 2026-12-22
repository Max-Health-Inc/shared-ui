import { ServerCrash, WifiOff, ShieldAlert, ShieldX, SearchX, AlertTriangle, ArrowLeft, RefreshCw, type LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "./button"
import { cn } from "../lib/utils"
import { useUiText } from "../lib/ui-text"
import type { TFn } from "../lib/interpolate"
import { serviceErrorVariant, type ServiceErrorVariant } from "../lib/service-error"

export type { ServiceErrorVariant }

export interface ServiceUnavailableProps {
  variant?: ServiceErrorVariant
  error?: unknown
  title?: string
  description?: string
  details?: string
  icon?: LucideIcon
  action?: ReactNode
  onRetry?: () => void
  onBack?: () => void
  layout?: "page" | "inline"
  t?: TFn
}

const VARIANTS: Record<ServiceErrorVariant, { icon: LucideIcon; title: string; description: string }> = {
  unavailable: {
    icon: ServerCrash,
    title: "Service Unavailable",
    description: "The service is temporarily unreachable. This usually resolves within a few minutes.",
  },
  offline: {
    icon: WifiOff,
    title: "You're Offline",
    description: "Check your network connection and try again.",
  },
  unauthorized: {
    icon: ShieldAlert,
    title: "Session Expired",
    description: "Your session has expired. Please sign in again to continue.",
  },
  forbidden: {
    icon: ShieldX,
    title: "Access Denied",
    description: "You do not have access to this information.",
  },
  notFound: {
    icon: SearchX,
    title: "Not Found",
    description: "This information could not be found.",
  },
  generic: {
    icon: AlertTriangle,
    title: "Something Went Wrong",
    description: "An unexpected error occurred. Please try again.",
  },
}

export function ServiceUnavailable({
  variant,
  error,
  title,
  description,
  details,
  icon,
  action,
  onRetry,
  onBack,
  layout = "page",
  t: appT,
}: ServiceUnavailableProps) {
  const t = useUiText(appT)
  const config = VARIANTS[variant ?? (error === undefined ? "unavailable" : serviceErrorVariant(error))]
  const Icon = icon ?? config.icon
  const shownDetails = details ?? (error instanceof Error ? error.message : undefined)

  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center gap-6 text-center",
        layout === "page" ? "min-h-dvh p-8 bg-background" : "py-24 px-4",
      )}
    >
      <Icon className="size-16 text-muted-foreground/40" aria-hidden="true" />
      <div className="w-full space-y-2">
        <h1 className="text-xl font-semibold text-foreground break-words">{title ?? t(config.title)}</h1>
        <p className="mx-auto w-full max-w-md text-sm text-muted-foreground">
          {description ?? t(config.description)}
        </p>
      </div>
      {action ?? (
        <div className="flex flex-wrap justify-center gap-3">
          {onBack && (
            <Button variant="outline" onClick={onBack}>
              <ArrowLeft className="size-4" />
              {t("Back")}
            </Button>
          )}
          <Button onClick={onRetry ?? (() => { window.location.reload() })}>
            <RefreshCw className="size-4" />
            {t("Retry")}
          </Button>
        </div>
      )}
      {shownDetails && (
        <details className="w-full max-w-sm text-xs text-muted-foreground/60">
          <summary className="cursor-pointer hover:text-muted-foreground">{t("Technical details")}</summary>
          <code className="block mt-1 p-2 bg-muted rounded text-[11px] break-all">{shownDetails}</code>
        </details>
      )}
    </div>
  )
}
