"use client"

import * as React from "react"
import { useUiText } from "../../lib/ui-text"
import type { TFn } from "../../lib/interpolate"
import { cn } from "../../lib/utils"
import { Button } from "../button"
import { Input } from "../input"
import { PROMO_CODE_MAX_LENGTH } from "./price"

export interface PromoCodeFieldProps {
  /** The code the order carries now; the field then shows it with a way to remove it. */
  applied?: string | null
  /** Check a typed code; the product looks it up and reports back through `applied` or `error`. */
  onApply: (code: string) => void
  onRemove: () => void
  /** Why the last code was refused, in the product's words. */
  error?: string | null
  /** A code is being checked: every control waits. */
  busy?: boolean
  t?: TFn
  className?: string
}

/** A promo code entry for an order step: type and apply a code, see the applied one, remove it. */
export function PromoCodeField({ applied, onApply, onRemove, error, busy = false, t: appT, className }: PromoCodeFieldProps) {
  const t = useUiText(appT)
  const [draft, setDraft] = React.useState("")
  const id = React.useId()
  const typed = draft.trim()

  const apply = () => {
    if (typed && !busy) onApply(typed)
  }

  return (
    <div className={cn("w-full space-y-2", className)}>
      {applied ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium">{t("Promo code")}</span>
          <span className="border border-foreground/20 px-3 py-1 font-mono text-sm">{applied}</span>
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onRemove}>{t("Remove")}</Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={id} className="text-xs font-medium">{t("Promo code")}</label>
          <Input
            id={id}
            value={draft}
            onChange={(event) => { setDraft(event.target.value) }}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return
              event.preventDefault()
              apply()
            }}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={PROMO_CODE_MAX_LENGTH}
            disabled={busy}
            aria-invalid={error ? true : undefined}
            className="max-w-56 flex-1"
          />
          <Button type="button" variant="outline" size="sm" disabled={busy || !typed} onClick={apply}>
            {busy ? t("Checking...") : t("Apply")}
          </Button>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
