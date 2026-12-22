"use client"

import * as React from "react"
import { useUiText } from "../../lib/ui-text"
import type { TFn } from "../../lib/interpolate"
import { cn } from "../../lib/utils"
import type { BillingInterval, PricingPlan } from "./price"
import { renewalTerms, type RenewalOptions } from "./renewal-terms"

export interface RenewalConsentProps {
  plan: PricingPlan
  interval?: BillingInterval
  locale?: string
  options?: RenewalOptions
  /** The purchase control; it stays disabled until the terms are accepted. */
  children: React.ReactNode
  t?: TFn
  className?: string
}

/**
 * The renewal terms next to the control that buys the plan, and the member's express agreement to
 * them before it works. The control sits in a fieldset that is disabled and swallows clicks until then,
 * so a product's button or link is held either way. Changed terms (a code applied or removed) need agreeing to again.
 */
export function RenewalConsent({ plan, interval = "month", locale, options, children, t: appT, className }: RenewalConsentProps) {
  const t = useUiText(appT)
  const terms = renewalTerms(plan, interval, t, locale, options)
  const [agreedTo, setAgreedTo] = React.useState<string | null>(null)
  const agreed = agreedTo === terms
  const id = React.useId()

  return (
    <div className={cn("w-full space-y-3", className)}>
      <p data-renewal-terms className="text-xs text-muted-foreground">{terms}</p>
      <label htmlFor={id} className="flex items-start gap-2 text-xs">
        <input id={id} type="checkbox" className="mt-0.5 size-4 shrink-0" checked={agreed} onChange={(event) => { setAgreedTo(event.target.checked ? terms : null) }} />
        <span>{t("I agree to these automatic renewal terms.")}</span>
      </label>
      <fieldset
        disabled={!agreed}
        aria-disabled={!agreed}
        onClickCapture={(event) => {
          if (agreed) return
          event.preventDefault()
          event.stopPropagation()
        }}
        className="m-0 w-full min-w-0 border-0 p-0"
      >
        {children}
      </fieldset>
    </div>
  )
}
