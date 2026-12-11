/**
 * What FlagBid sells, as it must exist in Stripe (isomorphic, no I/O). Each product has a price with a fixed "lookup key", so
 * the app finds its prices in Stripe by name and needs no price ids pasted into the hosting settings. A STRIPE_PRICE_* variable,
 * if set, still wins (it lets you point a product at a different price). Amounts come from plans.ts so the two cannot drift.
 */
import { PACK_ORDER, PACKS, type PackId, type PlanId } from "./plans";

/** What can be bought: the one-time packs. (The monthly plans were retired; see RETIRED_PLAN_LOOKUP_KEYS.) */
export type CheckoutItem = PackId;
export const CHECKOUT_ITEMS = ["PACK_1", "PACK_5", "PACK_10", "PACK_30", "PACK_100"] as const satisfies readonly PackId[];

export interface CatalogEntry {
  item: CheckoutItem;
  lookupKey: string;
  /** The product name customers see on Stripe checkout and invoices. */
  name: string;
  /** Euro cents. */
  amountCents: number;
  /** One or two sentences on what the customer gets, shown on Stripe's checkout page and invoices. */
  description: string;
  /** What the customer gets, as short bullet points (Stripe shows them on the checkout page). */
  features: string[];
  /** The reports the purchase adds. */
  reports: number;
}

export const CATALOG: readonly CatalogEntry[] = PACK_ORDER.map((item) => {
  const n = PACKS[item].reports;
  const one = n === 1;
  return {
    item,
    lookupKey: `flagbid_${item.toLowerCase()}`,
    name: one ? "FlagBid: 1 car check" : `FlagBid: ${n} cars`,
    amountCents: PACKS[item].price * 100,
    reports: n,
    description: one
      ? "One payment for one car report: a full analysis of one auction lot with verdict, max bid, repair estimate and profit. The credit never expires."
      : `One payment for ${n} car reports. Each report is a full analysis of one auction lot: verdict, max bid, repair estimate and profit. The reports never expire.`,
    features: [
      one ? "1 full car report" : `${n} full car reports`,
      one ? "Credit never expires" : "Reports never expire",
      "Invoice included",
      "No subscription",
    ],
  };
});

export const entryFor = (item: CheckoutItem): CatalogEntry => CATALOG.find((c) => c.item === item)!;
export const entryForLookupKey = (key: string | null | undefined): CatalogEntry | null => CATALOG.find((c) => c.lookupKey === key) ?? null;

/**
 * The monthly plans are not sold any more, but a subscription made while they were (in a test account, say) can still send
 * Stripe events. These are the lookup keys its price had, so the webhook still knows which plan it is.
 */
export const RETIRED_PLAN_LOOKUP_KEYS: Readonly<Record<string, Exclude<PlanId, "FREE">>> = {
  flagbid_pro_monthly: "PRO",
  flagbid_business_monthly: "BUSINESS",
};

/** The Stripe events the webhook must receive (see app/api/stripe/webhook and lib/billing/stripe.ts handleStripeEvent). */
export const REQUIRED_WEBHOOK_EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "invoice.payment_failed",
  "charge.refunded",
  "charge.dispute.created",
] as const;

export const WEBHOOK_PATH = "/api/stripe/webhook";
