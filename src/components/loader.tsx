import * as React from "react"
import { APP_SPLASH_CLASS, APP_SPLASH_FLOAT, APP_SPLASH_STYLE, alignSplashFloat } from "../lib/app-splash"
import { cn } from "../lib/utils"
import { SplashHoldContext, useSplashHold, type SplashHoldFn } from "../hooks/use-splash-hold"
import { Spinner } from "./spinner"

/** Holds the app splash for as long as it is mounted, e.g. as a Suspense fallback. */
function SplashHold() {
  useSplashHold(true)
  return null
}

type AppSplashIcon = React.ComponentType<{ "aria-hidden"?: "true" }>

interface AppSplashProps {
  icon: AppSplashIcon
  /** Announced to screen readers while the app loads. */
  label: string
  visible?: boolean
}

/** The floating app icon of `appSplashPlugin`, drawn by React over an opaque backdrop; fades out when `visible` turns false. */
function AppSplash({ icon: Icon, label, visible = true }: AppSplashProps) {
  const ref = React.useRef<HTMLDivElement>(null)
  const [faded, setFaded] = React.useState(false)
  React.useLayoutEffect(() => {
    alignSplashFloat(ref.current, APP_SPLASH_FLOAT)
  }, [])
  if (!visible && faded) return null
  return (
    <div
      ref={ref}
      data-slot="app-splash"
      data-backdrop=""
      data-leaving={visible ? undefined : ""}
      className={APP_SPLASH_CLASS}
      role="status"
      aria-label={label}
      aria-hidden={visible ? undefined : true}
      onTransitionEnd={(event) => {
        if (!visible && event.target === event.currentTarget) setFaded(true)
      }}
    >
      <style href="maxhealth-app-splash" precedence="default">{APP_SPLASH_STYLE}</style>
      <Icon aria-hidden="true" />
    </div>
  )
}

interface AppSplashGateProps extends Omit<AppSplashProps, "visible"> {
  children: React.ReactNode
  /** The root holds prerendered markup to hydrate: holds the served page makes keep the splash down; later ones put it up. */
  prerendered?: boolean
}

/**
 * Renders the app under its splash until no view holds it any more ({@link useSplashHold}, {@link SplashHold},
 * a mounted {@link PageLoader}). Takes over from the `index.html` splash without a jump, and lifts once.
 */
function AppSplashGate({ children, prerendered = false, ...splash }: AppSplashGateProps) {
  const holds = React.useRef(new Set<symbol>())
  const hydrating = React.useRef(prerendered)
  const [covered, setCovered] = React.useState(!prerendered)
  const [done, setDone] = React.useState(false)
  const settle = React.useCallback(() => {
    queueMicrotask(() => {
      if (holds.current.size === 0) setDone(true)
    })
  }, [])
  const hold = React.useCallback<SplashHoldFn>(() => {
    const id = Symbol("splash-hold")
    holds.current.add(id)
    if (!hydrating.current) setCovered(true)
    return () => {
      holds.current.delete(id)
      settle()
    }
  }, [settle])
  React.useLayoutEffect(() => {
    queueMicrotask(() => {
      hydrating.current = false
    })
    settle()
  }, [settle])
  return (
    <SplashHoldContext.Provider value={done ? null : hold}>
      {children}
      {covered && <AppSplash {...splash} visible={!done} />}
    </SplashHoldContext.Provider>
  )
}

interface LoaderOverlayProps extends React.ComponentProps<"div"> {
  loading?: boolean
  size?: "sm" | "md" | "lg"
  blur?: "none" | "sm" | "md"
}

const blurClasses = {
  none: "",
  sm: "backdrop-blur-[2px]",
  md: "backdrop-blur-sm",
}

function LoaderOverlay({
  loading = false,
  size = "md",
  blur = "sm",
  children,
  className,
  ...props
}: LoaderOverlayProps) {
  return (
    <div className={cn("relative", className)} {...props}>
      {loading && (
        <div
          className={cn(
            "absolute inset-0 bg-background/30 z-10 flex items-center justify-center",
            blurClasses[blur]
          )}
        >
          <Spinner size={size} />
        </div>
      )}
      {children}
    </div>
  )
}

interface PageLoaderProps extends React.ComponentProps<"div"> {
  size?: "sm" | "md" | "lg"
  /** Announced to screen readers while the page loads. */
  label?: string
}

/** A page's loading state, centred in the space it is given; while an {@link AppSplashGate} is up it keeps the splash there instead. */
function PageLoader({ size = "lg", label = "Loading", className, ...props }: PageLoaderProps) {
  useSplashHold(true)
  return (
    <div
      data-slot="page-loader"
      role="status"
      aria-label={label}
      className={cn("flex w-full min-h-48 flex-1 items-center justify-center", className)}
      {...props}
    >
      <Spinner size={size} />
    </div>
  )
}

export { AppSplash, AppSplashGate, LoaderOverlay, PageLoader, SplashHold, type AppSplashIcon, type AppSplashProps, type AppSplashGateProps }
