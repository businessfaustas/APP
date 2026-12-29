import type { Metadata } from "next";

import { WaitlistAdmin } from "@/components/admin/waitlist-admin";
import { PageHeader } from "@/components/page-header";
import { prisma } from "@/lib/db/prisma";
import { waitlistOn } from "@/lib/waitlist";

export const metadata: Metadata = { title: "Waitlist" };

export default async function WaitlistAdminPage() {
  const [on, total, entries] = await Promise.all([
    waitlistOn(),
    prisma.waitlistEntry.count(),
    prisma.waitlistEntry.findMany({ orderBy: { createdAt: "desc" }, take: 200 }),
  ]);
  return (
    <div className="space-y-5">
      <PageHeader title="Waitlist" description="Who wants to know when the site opens" />
      <WaitlistAdmin
        on={on}
        total={total}
        rows={entries.map((e) => ({ id: e.id, email: e.email, locale: e.locale, joined: e.createdAt.toISOString().slice(0, 10) }))}
      />
    </div>
  );
}
