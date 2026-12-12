"use client"

import * as React from "react"

export type LoadOutcome<T> = { data: T; failed: false } | { data: null; failed: true }

/** Runs loads so that only the latest one reports: an earlier load that settles after a newer one is dropped. */
export function createLatestLoad<T>(report: (outcome: LoadOutcome<T>) => void) {
  let current = 0
  return {
    run: async (load: () => Promise<T>): Promise<void> => {
      const run = ++current
      try {
        const data = await load()
        if (run === current) report({ data, failed: false })
      } catch {
        if (run === current) report({ data: null, failed: true })
      }
    },
    cancel: (): void => {
      current++
    },
  }
}

export interface Loaded<T> {
  /** The last data loaded; kept while a reload runs and after a failed one. */
  data: T | null
  failed: boolean
  reload: () => void
}

/** Loads once on mount and again on `reload`; `load` must be stable (module-level or memoised). */
export function useLoaded<T>(load: () => Promise<T>): Loaded<T> {
  const [data, setData] = React.useState<T | null>(null)
  const [failed, setFailed] = React.useState(false)
  const loader = React.useMemo(
    () =>
      createLatestLoad<T>((outcome) => {
        if (!outcome.failed) setData(() => outcome.data)
        setFailed(outcome.failed)
      }),
    [],
  )
  const reload = React.useCallback(() => {
    void loader.run(load)
  }, [loader, load])
  React.useEffect(() => {
    reload()
    return loader.cancel
  }, [reload, loader])
  return { data, failed, reload }
}
