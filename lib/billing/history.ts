/**
 * What the billing page shows about money and credits, worked out from the ledger and the payment records (pure: no I/O).
 * Nothing here changes a balance; the ledger and the webhook do that.
 */

/** A ledger row with the balance the account had right after it. */
export type WithBalance<T> = T & { balanceAfter: number };

/**
 * Adds "balance after" to the newest-first ledger rows. The newest row ends at the account's current balance; each older row ends
 * where the row after it started. This holds because every credit change writes one ledger row of the same size.
 */
export function withBalances<T extends { delta: number }>(newestFirst: readonly T[], currentBalance: number): WithBalance<T>[] {
  let after = currentBalance;
  return newestFirst.map((row) => {
    const out = { ...row, balanceAfter: after };
    after -= row.delta;
    return out;
  });
}

/** The order number printed on the customer's list: "FB-000123". */
export const orderNumber = (orderNo: number): string => `FB-${String(orderNo).padStart(6, "0")}`;

export const PAYMENT_STATUSES = ["PENDING", "PAID", "FAILED", "PARTIALLY_REFUNDED", "REFUNDED", "DISPUTED"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const isPaymentStatus = (s: string): s is PaymentStatus => (PAYMENT_STATUSES as readonly string[]).includes(s);

/** How the status of a payment follows a refund of `refunded` out of `amount` (both in the smallest unit). */
export function statusAfterRefund(amount: number, refunded: number): PaymentStatus {
  return amount > 0 && refunded < amount ? "PARTIALLY_REFUNDED" : "REFUNDED";
}

export type LowCreditLevel = "ok" | "low" | "critical" | "empty";

/** How loudly to say the balance is running out: 5 or fewer, 2 or fewer, none. */
export function lowCreditLevel(total: number): LowCreditLevel {
  if (total <= 0) return "empty";
  if (total <= 2) return "critical";
  if (total <= 5) return "low";
  return "ok";
}

/** Unused credits of a purchase can be refunded for this many days (the Terms and the pricing page say the same). */
export const REFUND_WINDOW_DAYS = 14;

export function refundWindowOpen(paidAt: Date, now: Date, days = REFUND_WINDOW_DAYS): boolean {
  return now.getTime() - paidAt.getTime() <= days * 86_400_000;
}

/** An amount in the smallest unit of its currency, as text ("€17.00"); an unknown currency code falls back to the code. */
export function formatMinor(amount: number, currency: string, locale = "en-US"): string {
  const code = currency.toUpperCase();
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency: code }).format(amount / 100);
  } catch {
    return `${(amount / 100).toFixed(2)} ${code}`;
  }
}
