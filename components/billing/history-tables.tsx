import Link from "next/link";

import { Card, CardContent } from "@/components/ui/card";
import { formatMinor, isPaymentStatus, orderNumber, refundWindowOpen, type WithBalance } from "@/lib/billing/history";
import type { Translator } from "@/lib/i18n/translate";
import { cn, formatDateTime } from "@/lib/utils";

export interface LedgerLine {
  id: string;
  delta: number;
  reason: string;
  createdAt: Date;
}

export interface PaymentLine {
  id: string;
  orderNo: number;
  credits: number;
  amount: number;
  tax: number | null;
  currency: string;
  status: string;
  invoiceUrl: string | null;
  invoicePdfUrl: string | null;
  createdAt: Date;
}

const STATUS_TONE: Record<string, string> = {
  PAID: "bg-go-soft text-go",
  PENDING: "bg-caution-soft text-caution",
  FAILED: "bg-stop-soft text-stop",
  DISPUTED: "bg-stop-soft text-stop",
  PARTIALLY_REFUNDED: "bg-muted text-muted-foreground",
  REFUNDED: "bg-muted text-muted-foreground",
};

/** Every credit change with the balance it left, newest first. */
export function CreditHistory({ rows, t, intl }: { rows: WithBalance<LedgerLine>[]; t: Translator; intl: string }) {
  return (
    <Card data-testid="credit-history">
      <CardContent className="space-y-3">
        <div className="text-sm font-medium">{t("billing.historyTitle")}</div>
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("billing.historyEmpty")}</p>
        ) : (
          <>
            <div className="text-muted-foreground grid grid-cols-[1fr_4rem_6.5rem] gap-3 border-b pb-2 text-xs font-medium">
              <span>{t("billing.colType")}</span>
              <span className="text-right">{t("billing.colChange")}</span>
              <span className="text-right">{t("billing.colBalance")}</span>
            </div>
            <ul className="divide-y text-sm">
              {rows.map((l) => (
                <li key={l.id} data-testid="credit-row" className="grid grid-cols-[1fr_4rem_6.5rem] items-center gap-3 py-2">
                  <div className="min-w-0">
                    <div>{t.dyn(`billing.reason.${l.reason.replace(/:.*/, "")}`, undefined, l.reason.replace(/_/g, " ").replace(/:.*/, "").toLowerCase())}</div>
                    <div className="text-muted-foreground text-xs">{formatDateTime(l.createdAt, intl)}</div>
                  </div>
                  <div className={cn("num text-right", l.delta < 0 ? "text-stop" : l.delta > 0 ? "text-go" : "text-muted-foreground")}>
                    {l.delta > 0 ? `+${l.delta}` : l.delta}
                  </div>
                  <div className="num text-right" data-testid="credit-balance">
                    {l.balanceAfter >= 0 ? l.balanceAfter : "—"}
                  </div>
                </li>
              ))}
            </ul>
            <p className="text-muted-foreground text-xs">{t("billing.historyNote")}</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** What the customer bought: order number, amount (tax shown when known), status, invoice and, within 14 days, the way to ask for a refund. */
export function PaymentHistory({
  rows,
  t,
  intl,
  now,
  supportEmail,
  showInvoicesNote,
}: {
  rows: PaymentLine[];
  t: Translator;
  intl: string;
  now: Date;
  /** Where refund requests go; null while no real address is configured (the button is then left out). */
  supportEmail: string | null;
  showInvoicesNote: boolean;
}) {
  return (
    <Card data-testid="payment-history">
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-sm font-medium">{t("billing.paymentsTitle")}</div>
          <Link href="/refunds" className="text-muted-foreground text-xs underline">
            {t("billing.refundPolicy")}
          </Link>
        </div>
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("billing.paymentsEmpty")}</p>
        ) : (
          <>
            <ul className="divide-y text-sm">
              {rows.map((p) => {
                const no = orderNumber(p.orderNo);
                const canAskRefund = supportEmail !== null && p.status === "PAID" && refundWindowOpen(p.createdAt, now);
                return (
                  <li key={p.id} data-testid="payment-row" data-status={p.status} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 py-3">
                    <div className="min-w-[10rem] space-y-0.5">
                      <div>
                        <span className="num font-medium">{no}</span>
                        <span className="text-muted-foreground"> · {t("billing.purchaseItem", { n: p.credits })}</span>
                      </div>
                      <div className="text-muted-foreground text-xs">{formatDateTime(p.createdAt, intl)}</div>
                    </div>
                    <div className="text-right">
                      <div className="num">{p.amount > 0 ? formatMinor(p.amount, p.currency, intl) : t("billing.amountUnknown")}</div>
                      {p.tax !== null && p.tax > 0 && (
                        <div className="text-muted-foreground text-xs">{t("billing.inclTax", { amount: formatMinor(p.tax, p.currency, intl) })}</div>
                      )}
                    </div>
                    <div className="flex flex-col items-start gap-1.5 sm:items-end">
                      <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS_TONE[p.status] ?? "bg-muted text-muted-foreground")}>
                        {isPaymentStatus(p.status) ? t(`billing.paymentStatus.${p.status}`) : p.status}
                      </span>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        {p.invoiceUrl && (
                          <a className="underline" href={p.invoiceUrl} target="_blank" rel="noreferrer">
                            {t("billing.invoiceView")}
                          </a>
                        )}
                        {p.invoicePdfUrl && (
                          <a className="underline" href={p.invoicePdfUrl} target="_blank" rel="noreferrer">
                            {t("billing.invoicePdf")}
                          </a>
                        )}
                        {canAskRefund && (
                          <a
                            className="text-muted-foreground underline"
                            href={`mailto:${supportEmail}?subject=${encodeURIComponent(`Refund request ${no}`)}`}
                            data-testid="refund-request"
                          >
                            {t("billing.refundRequest")}
                          </a>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
            {showInvoicesNote && <p className="text-muted-foreground text-xs">{t("billing.paymentsNote")}</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}
