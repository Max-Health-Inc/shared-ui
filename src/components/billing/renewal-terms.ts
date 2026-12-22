import type { TFn } from "../../lib/interpolate"
import { formatPlanPrice, planCharge, type BillingInterval, type PricingPlan } from "./price"

/** A discount on the first periods of the order: a typed code, or an offer that applies by itself when `code` is absent. */
export interface RenewalPromotion {
  code?: string | undefined
  /** What each discounted period costs, for the whole order. */
  cents: number
  /** How many periods cost `cents`; null when every period does. */
  periods: number | null
}

/** How a subscriber cancels, in the product's words; the default names no product screen. */
export interface RenewalOptions {
  cancelHow?: string | undefined
  promotion?: RenewalPromotion | undefined
}

const RENEWAL: Record<BillingInterval, { single: string; seat: string }> = {
  month: {
    single: "{{plan}} renews automatically every month at {{price}} until you cancel.",
    seat: "{{plan}} renews automatically every month at {{price}} per seat until you cancel.",
  },
  year: {
    single: "{{plan}} renews automatically every year at {{price}} until you cancel.",
    seat: "{{plan}} renews automatically every year at {{price}} per seat until you cancel.",
  },
}

type Lead = Record<BillingInterval, { one: string; many: string }>

const CODE_LEAD: Lead = {
  month: { one: "With code {{code}}, the first month costs {{price}}.", many: "With code {{code}}, the first {{count}} months cost {{price}} each." },
  year: { one: "With code {{code}}, the first year costs {{price}}.", many: "With code {{code}}, the first {{count}} years cost {{price}} each." },
}

const OFFER_LEAD: Lead = {
  month: { one: "The first month costs {{price}}.", many: "The first {{count}} months cost {{price}} each." },
  year: { one: "The first year costs {{price}}.", many: "The first {{count}} years cost {{price}} each." },
}

const DEFAULT_CANCEL_HOW = "You can cancel online at any time from your account."

/** Whether buying this plan starts an automatic renewal: a paid plan bought, not quoted on request. */
export function renews(plan: PricingPlan): boolean {
  return !plan.contact && plan.monthlyCents > 0
}

function renewalSentence(plan: PricingPlan, period: BillingInterval, price: string, t: TFn): string {
  return t(plan.perSeat ? RENEWAL[period].seat : RENEWAL[period].single, { plan: plan.name, price })
}

function promotionalRenewal(plan: PricingPlan, period: BillingInterval, listed: string, promotion: RenewalPromotion, t: TFn, locale?: string): string {
  const price = formatPlanPrice(promotion.cents, plan.currency, locale)
  if (promotion.periods === null) {
    const renewal = renewalSentence(plan, period, price, t)
    return promotion.code ? `${t("Code {{code}} applies to every payment.", { code: promotion.code })} ${renewal}` : renewal
  }
  const leads = (promotion.code ? CODE_LEAD : OFFER_LEAD)[period]
  const lead = t(promotion.periods === 1 ? leads.one : leads.many, { code: promotion.code ?? "", count: promotion.periods, price })
  return `${lead} ${t("After that: {{terms}}", { terms: renewalSentence(plan, period, listed, t) })}`
}

/** The automatic renewal terms of a plan as one statement: price, interval, until cancelled, how to cancel, and a promotion's first periods. */
export function renewalTerms(plan: PricingPlan, interval: BillingInterval, t: TFn, locale?: string, options: RenewalOptions = {}): string {
  const { cents, period } = planCharge(plan, interval)
  const listed = formatPlanPrice(cents, plan.currency, locale)
  const renewal = options.promotion ? promotionalRenewal(plan, period, listed, options.promotion, t, locale) : renewalSentence(plan, period, listed, t)
  return `${renewal} ${options.cancelHow ?? t(DEFAULT_CANCEL_HOW)}`
}
