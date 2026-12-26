import type { ComponentType, ReactNode } from "react"
import { LogIn, type LucideIcon } from "lucide-react"
import { PendingButton } from "./pending-button"
import { useBranding } from "../hooks/use-branding"
import { usePendingAction, type PendingAction } from "../hooks/use-pending-action"
import { useUiText } from "../lib/ui-text"
import type { TFn } from "../lib/interpolate"
import { cn } from "../lib/utils"

export interface SignInLandingProps {
  title: string
  description: ReactNode
  /** Shown when no branding logo is set. */
  icon: LucideIcon | ComponentType<{ className?: string }>
  /** Starts sign-in; or pass `loginHref` for a server-side sign-in route. A rejection makes the button usable again. */
  onLogin?: PendingAction
  loginHref?: string
  loginDisabled?: boolean
  /** Who owns the pending state, e.g. `useSmartAuth`'s `redirecting`; omitted, the landing tracks its own click. */
  loginPending?: boolean
  /** Above the heading, e.g. an error or where the visitor came from. */
  notice?: ReactNode
  /** Beside the sign-in button, e.g. "Create an account". */
  actions?: ReactNode
  /** Below the sign-in button, e.g. an FAQ or identity provider shortcuts. */
  children?: ReactNode
  /** Behind the whole page, e.g. a `BackgroundVideo`; the landing content is lifted above it. */
  background?: ReactNode
  t?: TFn
}

/** The signed-out screen every SMART app shows: brand, what the app is, and one way in. */
export function SignInLanding({
  title,
  description,
  icon: Icon,
  onLogin,
  loginHref,
  loginDisabled = false,
  loginPending,
  notice,
  actions,
  children,
  background,
  t: appT,
}: SignInLandingProps) {
  const t = useUiText(appT)
  const brand = useBranding()
  const own = usePendingAction()
  const pending = loginPending ?? own.pending
  const start = () => {
    const started = loginPending === undefined ? own.run(onLogin) : Promise.resolve(onLogin?.())
    started.catch(reportError)
  }

  return (
    <>
      {background}
      <div data-slot="sign-in-landing" className={cn("flex flex-col items-center py-16 gap-8 px-4", background !== undefined && "relative z-10")}>
        {notice}
        <div className="w-full text-center space-y-2">
          {brand?.logoUrl ? (
            <img src={brand.logoUrl} alt={brand.name ?? ""} className="h-16 mx-auto" />
          ) : (
            <Icon className="size-16 mx-auto text-muted-foreground/30" />
          )}
          <h1 className="text-xl font-semibold break-words sm:text-2xl">{title}</h1>
          <div className="mx-auto w-full max-w-md text-muted-foreground">{description}</div>
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <PendingButton size="lg" href={loginHref} onClick={start} disabled={loginDisabled} pending={pending} pendingLabel={t("Signing in…")}>
            <LogIn className="size-4" />
            {t("SMART Login")}
          </PendingButton>
          {actions}
        </div>
        {children}
      </div>
    </>
  )
}
