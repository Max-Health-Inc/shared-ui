// Server-safe subpath `@max-health-inc/shared-ui/billing`: plan prices and renewal terms with no React or other package,
// so a Worker can word the terms Checkout shows exactly as the order step did.

export { identityT, type TFn } from "../lib/interpolate"
export { formatPlanPrice, planCharge, PROMO_CODE_MAX_LENGTH, type BillingInterval, type PricingPlan } from "../components/billing/price"
export { renewalTerms, renews, type RenewalOptions, type RenewalPromotion } from "../components/billing/renewal-terms"
