import { AppShell } from "@/components/app-shell";
import { TrialNotice } from "@/components/billing/trial-notice";
import { requireUser } from "@/lib/auth/session";
import { PLANS } from "@/lib/billing/plans";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <AppShell user={{ name: user.name, email: user.email, role: user.role, plan: user.plan, creditsRemaining: user.creditsRemaining, isDemo: user.isDemo }}>
      <TrialNotice status={user.trialStatus} freeReports={PLANS.FREE.monthlyCredits} />
      {children}
    </AppShell>
  );
}
