import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage } from "@/components/marketing/legal-page";
import { legalConfig } from "@/lib/config/legal";

export const metadata: Metadata = { title: "Refund policy", alternates: { canonical: "/refunds" } };

export default function RefundsPage() {
  const legal = legalConfig();
  return (
    <LegalPage title="Refund policy" updated="December 18, 2026">
      <p>
        This page explains how refunds work for FlagBid credit packs. It repeats what the <Link href="/terms">Terms of Service</Link> say in section 5 in plain
        words; if the two ever differ, the Terms apply.
      </p>

      <h2>What you buy</h2>
      <ul>
        <li>A credit pack is a one-time payment. There is no subscription and nothing renews.</li>
        <li>Each credit pays for one complete vehicle investment analysis. Credits from a pack never expire.</li>
      </ul>

      <h2>When you can get your money back</h2>
      <ul>
        <li>
          <strong className="text-foreground">Within 14 days of buying a pack</strong>, ask us and we refund the credits you have not used, in proportion to
          what you paid for the pack. Credits already used for reports are not refundable.
        </li>
        <li>
          <strong className="text-foreground">If we cannot finish an analysis</strong> (for example the listing cannot be read and you do not add the details),
          the credit comes back to your balance automatically. You do not need to ask.
        </li>
        <li>If you are a consumer in the EU or the UK, your statutory rights are not affected by this page.</li>
      </ul>

      <h2>How to ask</h2>
      <ul>
        <li>Open Billing → Payment history and find the order. Within the 14 days it has a &ldquo;Request a refund&rdquo; link that opens an email to us.</li>
        <li>Or email {legal.supportEmail} and give the order number (it looks like FB-000123) and the email address of your account.</li>
      </ul>

      <h2>What happens next</h2>
      <ul>
        <li>
          We refund to the card or other payment method you paid with, through our payment provider, Stripe. How long it takes to show up depends on your bank.
        </li>
        <li>
          When a refund is made, the matching credits are removed from your balance. Credits you have already spent cannot be removed, which is why only unused
          credits are refunded.
        </li>
        <li>The order in Payment history then shows as partly refunded or refunded.</li>
        <li>An invoice for a refunded order stays available in Billing → Invoices and payment details.</li>
      </ul>
    </LegalPage>
  );
}
