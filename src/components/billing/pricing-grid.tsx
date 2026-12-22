"use client"

import * as React from "react"
import { useUiText } from "../../lib/ui-text"
import type { TFn } from "../../lib/interpolate"
import { cn } from "../../lib/utils"
import { PlanCard } from "./plan-card"
import type { BillingInterval, PricingPlan } from "./price"
import type { RenewalOptions } from "./renewal-terms"

export interface PricingGridProps {
  plans: readonly PricingPlan[]
  currentPlanId?: string | null
  renderAction?: (plan: PricingPlan, context: { current: boolean; interval: BillingInterval }) => React.ReactNode
  interval?: BillingInterval
  onIntervalChange?: (interval: BillingInterval) => void
  locale?: string
  /** Passed to every plan card; see {@link PlanCard}. */
  renewal?: RenewalOptions | false
  t?: TFn
  className?: string
}

export function PricingGrid({
  plans,
  currentPlanId,
  renderAction,
  interval = "month",
  onIntervalChange,
  locale,
  renewal,
  t: appT,
  className,
}: PricingGridProps) {
  const t = useUiText(appT)
  const sellsAnnually = plans.some((plan) => plan.annualCents != null)
  const intervals: BillingInterval[] = ["month", "year"]

  return (
    <div className={cn("space-y-6", className)}>
      {onIntervalChange && sellsAnnually && (
        <div role="group" aria-label={t("Billing period")} className="mx-auto flex w-fit rounded-md border p-1">
          {intervals.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={interval === value}
              onClick={() => { onIntervalChange(value) }}
              className={cn(
                "rounded px-3 py-1 text-sm transition-colors",
                interval === value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t(value === "month" ? "Monthly" : "Yearly")}
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-4">
        {plans.map((plan) => {
          const current = plan.id === currentPlanId
          return (
            <PlanCard
              key={plan.id}
              plan={plan}
              interval={interval}
              current={current}
              action={renderAction?.(plan, { current, interval })}
              locale={locale}
              renewal={renewal}
              t={appT}
              className="min-w-0 flex-[1_1_16rem]"
            />
          )
        })}
      </div>
    </div>
  )
}
