import { Client } from "pg";

/**
 * The suite shares one demo account, and the app limits each user to 30 analyses an hour. The
 * heavier specs clear that counter before they start so the order of the files never matters.
 * Does nothing against a deployed URL (no database to reach) or when there is no DATABASE_URL.
 */
export async function resetDemoRateLimit(): Promise<void> {
  if (process.env.E2E_REMOTE === "1" || process.env.SMOKE_ONLY === "1") return;
  if (!process.env.DATABASE_URL) {
    try {
      process.loadEnvFile(".env");
    } catch {
      // no .env: CI provides DATABASE_URL
    }
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return;
  const db = new Client({ connectionString, connectionTimeoutMillis: 3_000 });
  try {
    await db.connect();
    await db.query(`DELETE FROM "RateLimitHit" WHERE key = $1 OR key = $2`, ["analysis:demo-user", "api-token:demo-user"]);
  } catch {
    // best effort: a test that really hits the limit will say so
  } finally {
    await db.end().catch(() => undefined);
  }
}

/**
 * Puts one paid credit-pack purchase on the demo account's payment list (as the Stripe webhook would), so the billing page has an order
 * to show. Returns the checkout session id it used, or null when there is no database to reach. Safe to run again: each call adds its own.
 */
export async function seedDemoPayment(): Promise<string | null> {
  if (process.env.E2E_REMOTE === "1" || process.env.SMOKE_ONLY === "1") return null;
  if (!process.env.DATABASE_URL) {
    try {
      process.loadEnvFile(".env");
    } catch {
      // no .env: CI provides DATABASE_URL
    }
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return null;
  const sessionId = `cs_e2e_${Date.now()}`;
  const db = new Client({ connectionString, connectionTimeoutMillis: 3_000 });
  try {
    await db.connect();
    await db.query(
      `INSERT INTO "Payment" ("id","userId","stripeSessionId","item","credits","amount","tax","currency","status","invoiceUrl","invoicePdfUrl","createdAt","updatedAt")
       VALUES ($1,'demo-user',$2,'PACK_10',10,2900,503,'eur','PAID','https://invoice.example.test/i/1','https://invoice.example.test/i/1.pdf', now(), now())`,
      [`pay_${sessionId}`, sessionId],
    );
    return sessionId;
  } catch {
    return null;
  } finally {
    await db.end().catch(() => undefined);
  }
}
