-- A unique key on the ledger rows that must exist once (a purchase's credits), so two Stripe events for the same payment cannot
-- both add the credits. Existing purchases get their key from the reason they already carry; if an old duplicate exists, only the
-- earliest keeps the key, so the unique index can always be built.
ALTER TABLE "CreditLedger" ADD COLUMN "externalId" TEXT;

UPDATE "CreditLedger" AS l
SET "externalId" = l."reason"
FROM (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "reason" ORDER BY "createdAt", "id") AS rn
  FROM "CreditLedger"
  WHERE "reason" LIKE 'PURCHASE:%'
) AS ranked
WHERE l."id" = ranked."id" AND ranked.rn = 1;

CREATE UNIQUE INDEX "CreditLedger_externalId_key" ON "CreditLedger"("externalId");

-- The customer's list of purchases (order number, amount, tax, status, invoice links), written next to the credits by the webhook.
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "orderNo" SERIAL NOT NULL,
    "userId" TEXT NOT NULL,
    "stripeSessionId" TEXT NOT NULL,
    "stripeInvoiceId" TEXT,
    "item" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "tax" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'eur',
    "status" TEXT NOT NULL,
    "refunded" INTEGER NOT NULL DEFAULT 0,
    "invoiceUrl" TEXT,
    "invoicePdfUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Payment_orderNo_key" ON "Payment"("orderNo");
CREATE UNIQUE INDEX "Payment_stripeSessionId_key" ON "Payment"("stripeSessionId");
CREATE INDEX "Payment_userId_createdAt_idx" ON "Payment"("userId", "createdAt");
CREATE INDEX "Payment_stripeInvoiceId_idx" ON "Payment"("stripeInvoiceId");

ALTER TABLE "Payment" ADD CONSTRAINT "Payment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Purchases made before this table existed: one row each, from the ledger (amount and tax are not known for them).
INSERT INTO "Payment" ("id", "userId", "stripeSessionId", "item", "credits", "amount", "currency", "status", "createdAt", "updatedAt")
SELECT 'pay_' || md5(l."id"), l."userId", substring(l."reason" from 10), 'PACK_' || l."delta", l."delta", 0, 'eur', 'PAID', l."createdAt", l."createdAt"
FROM "CreditLedger" l
WHERE l."externalId" LIKE 'PURCHASE:%';
