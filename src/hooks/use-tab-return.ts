import { useEffect, useRef } from "react"

/** While `active`, runs `onReturn` when the tab is shown or focused again, at most once every `everyMs`. */
export function useTabReturn(onReturn: () => void, { active, everyMs }: { active: boolean; everyMs: number }): void {
  const onReturnRef = useRef(onReturn)
  useEffect(() => { onReturnRef.current = onReturn }, [onReturn])

  useEffect(() => {
    if (!active || typeof window === "undefined") return
    let ranAt = 0
    const run = () => {
      if (document.visibilityState !== "visible" || Date.now() - ranAt < everyMs) return
      ranAt = Date.now()
      onReturnRef.current()
    }
    document.addEventListener("visibilitychange", run)
    window.addEventListener("focus", run)
    return () => {
      document.removeEventListener("visibilitychange", run)
      window.removeEventListener("focus", run)
    }
  }, [active, everyMs])
}
