import { describe, expect, it } from "bun:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { PlanCard } from "./plan-card"
import { formatPlanPrice, type PricingPlan } from "./price"
import { PricingGrid } from "./pricing-grid"
import { renewalTerms, type RenewalPromotion } from "./renewal-terms"
import { RenewalConsent } from "./renewal-consent"
import { PromoCodeField } from "./promo-code-field"
import { identityT } from "../../lib/interpolate"
import { readBillingReturn, withoutBillingReturn, requestRedirect, type FetchLike } from "./use-billing-redirect"
import { UI_TEXT } from "../../lib/ui-text-catalog"

const FREE: PricingPlan = { id: "free", name: "Free", monthlyCents: 0, features: ["1 study"] }
const LITE: PricingPlan = { id: "lite", name: "Lite", monthlyCents: 900, mostPopular: true, features: ["10 GB"] }
const PRO: PricingPlan = { id: "pro", name: "Pro", monthlyCents: 4900, annualCents: 49000, features: ["100 GB"] }
const TEAM: PricingPlan = { id: "business", name: "Business", monthlyCents: 4900, perSeat: true, features: ["Per seat"] }
const ENTERPRISE: PricingPlan = { id: "enterprise", name: "Enterprise", monthlyCents: 0, contact: true, features: [] }

const card = (props: Parameters<typeof PlanCard>[0]) => renderToStaticMarkup(createElement(PlanCard, props))

describe("formatPlanPrice", () => {
  it("drops the cents on a whole amount and keeps them otherwise", () => {
    expect(formatPlanPrice(900, "USD", "en-US")).toBe("$9")
    expect(formatPlanPrice(1250, "USD", "en-US")).toBe("$12.50")
  })

  it("formats in the plan's currency", () => {
    expect(formatPlanPrice(4900, "EUR", "en-US")).toBe("€49")
  })
})

describe("PlanCard", () => {
  it("shows a zero-priced plan as free, with no period", () => {
    const html = card({ plan: FREE })
    expect(html).toContain("Free")
    expect(html).not.toContain("/ month")
  })

  it("shows a paid plan's monthly price and period", () => {
    const html = card({ plan: LITE, locale: "en-US" })
    expect(html).toContain("$9")
    expect(html).toContain("/ month")
  })

  it("prices a per-seat plan per seat", () => {
    expect(card({ plan: TEAM, locale: "en-US" })).toContain("per seat / month")
  })

  it("asks a contact plan to get in touch instead of quoting a price", () => {
    const html = card({ plan: ENTERPRISE })
    expect(html).toContain("Contact us")
    expect(html).not.toContain("Free")
  })

  it("quotes the annual price when the period is a year and the plan sells one", () => {
    const html = card({ plan: PRO, interval: "year", locale: "en-US" })
    expect(html).toContain("$490")
    expect(html).toContain("/ year")
  })

  it("falls back to the monthly price when a plan has no annual one", () => {
    const html = card({ plan: LITE, interval: "year", locale: "en-US" })
    expect(html).toContain("$9")
    expect(html).toContain("/ month")
  })

  it("marks the most popular plan, and the current plan over it", () => {
    expect(card({ plan: LITE })).toContain("Most popular")
    const current = card({ plan: LITE, current: true })
    expect(current).toContain("Current plan")
    expect(current).not.toContain("Most popular")
  })

  it("lists the features and renders the action", () => {
    const html = card({ plan: PRO, action: createElement("button", null, "Upgrade") })
    expect(html).toContain("100 GB")
    expect(html).toContain("Upgrade")
  })
})

describe("automatic renewal terms", () => {
  const buy = createElement("button", null, "Upgrade")

  it("state the price, the interval, that it renews until cancelled, and how to cancel", () => {
    expect(renewalTerms(LITE, "month", identityT, "en-US")).toBe(
      "Lite renews automatically every month at $9 until you cancel. You can cancel online at any time from your account.",
    )
    expect(renewalTerms(PRO, "year", identityT, "en-US", { cancelHow: "Cancel in Settings." })).toBe(
      "Pro renews automatically every year at $490 until you cancel. Cancel in Settings.",
    )
    expect(renewalTerms(TEAM, "month", identityT, "en-US")).toContain("at $49 per seat")
  })

  it("sit next to a paid plan's purchase control, which waits for the agreement", () => {
    const html = card({ plan: LITE, locale: "en-US", action: buy })
    expect(html).toContain("renews automatically every month at $9 until you cancel")
    expect(html).toContain("I agree to these automatic renewal terms.")
    expect(html).toMatch(/<fieldset[^>]*disabled=""[^>]*>.*Upgrade/s)
  })

  it("are left off a free plan, a contact plan, the current plan, and when a product opts out", () => {
    for (const html of [
      card({ plan: FREE, action: buy }),
      card({ plan: ENTERPRISE, action: buy }),
      card({ plan: LITE, current: true, action: buy }),
      card({ plan: LITE, renewal: false, action: buy }),
    ]) {
      expect(html).not.toContain("renews automatically")
      expect(html).not.toContain("<fieldset")
    }
  })

  it("follow the period the grid shows", () => {
    const html = renderToStaticMarkup(createElement(PricingGrid, {
      plans: [PRO],
      interval: "year",
      locale: "en-US",
      renewal: { cancelHow: "Cancel in Settings." },
      renderAction: () => buy,
    }))
    expect(html).toContain("every year at $490 until you cancel. Cancel in Settings.")
  })
})

describe("renewal terms with a promotion", () => {
  const before = (text: string, first: string, second: string) => text.indexOf(first) >= 0 && text.indexOf(first) < text.indexOf(second)
  const terms = (plan: PricingPlan, interval: "month" | "year", promotion: RenewalPromotion) =>
    renewalTerms(plan, interval, identityT, "en-US", { promotion })

  it("quote the discounted charge with the code first, then the price it renews at", () => {
    const text = terms(LITE, "month", { code: "WELCOME", cents: 0, periods: 1 })
    expect(text).toContain("WELCOME")
    expect(before(text, "$0", "$9")).toBe(true)
  })

  it("count the discounted periods when there are several", () => {
    const text = terms(PRO, "year", { code: "TWOYEARS", cents: 24500, periods: 2 })
    expect(before(text, "$245", "$490")).toBe(true)
  })

  it("renew at the discounted charge when the discount never ends", () => {
    const text = terms(LITE, "month", { code: "FOREVER", cents: 450, periods: null })
    expect(text).toContain("FOREVER")
    expect(text).toContain("$4.50")
    expect(text).not.toContain("$9")
  })

  it("name no code for a promotion that applies by itself", () => {
    const text = terms(LITE, "month", { cents: 720, periods: 3 })
    expect(before(text, "$7.20", "$9")).toBe(true)
    expect(text).not.toContain("code")
  })

  it("reach the consent next to the purchase control", () => {
    const html = renderToStaticMarkup(createElement(RenewalConsent, {
      plan: LITE,
      locale: "en-US",
      options: { promotion: { code: "WELCOME", cents: 0, periods: 1 } },
      children: createElement("button", null, "Pay"),
    }))
    expect(html).toContain("WELCOME")
    expect(html).toMatch(/<fieldset[^>]*disabled=""[^>]*>.*Pay/s)
  })
})

describe("PromoCodeField", () => {
  const field = (props: Parameters<typeof PromoCodeField>[0]) => renderToStaticMarkup(createElement(PromoCodeField, props))
  const noop = () => undefined

  it("offers an input and an Apply control that waits for a code", () => {
    const html = field({ onApply: noop, onRemove: noop })
    expect(html).toMatch(/<input[^>]*autoComplete="off"/)
    expect(html).toMatch(/<button[^>]*disabled=""/)
  })

  it("shows the applied code with a way to remove it instead of the input", () => {
    const html = field({ applied: "WELCOME", onApply: noop, onRemove: noop })
    expect(html).toContain("WELCOME")
    expect(html).not.toContain("<input")
    expect(html).toContain("<button")
    expect(html).not.toContain("disabled=\"\"")
  })

  it("announces a refusal", () => {
    expect(field({ onApply: noop, onRemove: noop, error: "refused" })).toMatch(/role="alert"[^>]*>.*refused/s)
  })

  it("holds every control while a code is being checked", () => {
    expect(field({ busy: true, onApply: noop, onRemove: noop })).toMatch(/<input[^>]*disabled=""/)
  })
})

describe("PricingGrid", () => {
  const grid = (props: Parameters<typeof PricingGrid>[0]) => renderToStaticMarkup(createElement(PricingGrid, props))

  it("renders every plan with the action the caller chooses", () => {
    const html = grid({
      plans: [FREE, LITE, PRO],
      currentPlanId: "lite",
      renderAction: (plan, { current }) => createElement("span", null, current ? `on-${plan.id}` : `buy-${plan.id}`),
    })
    expect(html).toContain("buy-free")
    expect(html).toContain("on-lite")
    expect(html).toContain("buy-pro")
    expect(html).toContain("Current plan")
  })

  it("offers the period toggle only when a plan sells annually and the caller can switch", () => {
    expect(grid({ plans: [FREE, LITE], onIntervalChange: () => {} })).not.toContain("Yearly")
    expect(grid({ plans: [FREE, PRO] })).not.toContain("Yearly")
    expect(grid({ plans: [FREE, PRO], onIntervalChange: () => {} })).toContain("Yearly")
  })
})

describe("billing return flag", () => {
  const flag = { param: "subscribed", success: "ok", cancel: "cancel" }

  it("reads success and cancel, and nothing else", () => {
    expect(readBillingReturn("?subscribed=ok", flag)).toBe("success")
    expect(readBillingReturn("?section=plan&subscribed=cancel", flag)).toBe("cancel")
    expect(readBillingReturn("?subscribed=maybe", flag)).toBeNull()
    expect(readBillingReturn("", flag)).toBeNull()
  })

  it("strips the flag and keeps the rest of the URL", () => {
    expect(withoutBillingReturn("https://x.test/settings?section=plan&subscribed=ok#top", "subscribed"))
      .toBe("https://x.test/settings?section=plan#top")
    expect(withoutBillingReturn("https://x.test/settings?section=plan", "subscribed")).toBeNull()
  })
})

describe("requestRedirect", () => {
  const respond = (status: number, body: unknown): FetchLike =>
    () => Promise.resolve(new Response(JSON.stringify(body), { status }))

  it("returns the URL the server answered with", async () => {
    expect(await requestRedirect(respond(200, { url: "https://checkout.stripe.test/x" }), "/api/billing/checkout", { plan: "lite" }))
      .toEqual({ url: "https://checkout.stripe.test/x" })
  })

  it("returns the server's error, or the status when it gave none", async () => {
    expect(await requestRedirect(respond(503, { error: "billing is not configured" }), "/p", {}))
      .toEqual({ error: "billing is not configured" })
    expect(await requestRedirect(respond(500, {}), "/p", {})).toEqual({ error: "HTTP 500" })
  })

  it("turns a network failure into an error rather than throwing", async () => {
    const offline: FetchLike = () => Promise.reject(new Error("offline"))
    expect(await requestRedirect(offline, "/p", {})).toEqual({ error: "offline" })
  })

  it("posts JSON", async () => {
    let seen: RequestInit | undefined
    const capture: FetchLike = (_, init) => {
      seen = init
      return Promise.resolve(new Response(JSON.stringify({ url: "u" })))
    }
    await requestRedirect(capture, "/p", { plan: "pro", seats: 3 })
    expect(seen?.method).toBe("POST")
    expect(seen?.body).toBe(JSON.stringify({ plan: "pro", seats: 3 }))
  })
})

describe("billing strings", () => {
  it("are all in the catalogue", () => {
    const keys = [
      "Free", "Most popular", "Current plan", "Contact us", "/ month", "/ year",
      "per seat / month", "per seat / year", "Monthly", "Yearly", "Billing period",
      "Something went wrong. Please try again.", "Promo code", "Apply", "Remove", "Checking...",
      "After that: {{terms}}", "With code {{code}}, the first month costs {{price}}.",
      "With code {{code}}, the first {{count}} months cost {{price}} each.", "With code {{code}}, the first year costs {{price}}.",
      "With code {{code}}, the first {{count}} years cost {{price}} each.", "The first month costs {{price}}.",
      "The first {{count}} months cost {{price}} each.", "The first year costs {{price}}.",
      "The first {{count}} years cost {{price}} each.", "Code {{code}} applies to every payment.",
    ]
    for (const key of keys) expect(UI_TEXT[key], key).toBeDefined()
  })
})
