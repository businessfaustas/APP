"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useT } from "@/lib/i18n/client";

/**
 * Shown above the app for an account without the free reports: one that signed up without a phone number (it can add one here and
 * unlock them), or one whose phone number or email address already had its free reports on another account (it is told, and
 * pointed at the packs). Renders nothing for everyone else.
 */
export function TrialNotice({ status, freeReports }: { status: "GRANTED" | "NEEDS_PHONE" | "USED"; freeReports: number }) {
  const t = useT();
  const router = useRouter();
  const id = useId();
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status === "GRANTED") return null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/account/phone", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone }) });
      if (res.ok) return router.refresh();
      setError(t(res.status === 400 ? "trial.errInvalid" : res.status === 409 ? "trial.errTaken" : "trial.errGeneric"));
    } catch {
      setError(t("trial.errGeneric"));
    }
    setBusy(false);
  }

  if (status === "USED") {
    return (
      <div
        role="status"
        data-testid="trial-used"
        className="bg-card mx-auto mb-6 flex max-w-6xl flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm"
      >
        <div className="space-y-1">
          <p className="font-medium">{t("trial.usedTitle")}</p>
          <p className="text-muted-foreground">{t("trial.usedBody")}</p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/app/billing">{t("trial.buyPacks")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={save} noValidate data-testid="trial-needs-phone" className="bg-card mx-auto mb-6 max-w-6xl space-y-3 rounded-xl border p-4 text-sm">
      <div className="space-y-1">
        <p className="font-medium">{t("trial.needsTitle")}</p>
        <p className="text-muted-foreground">{t("trial.needsBody", { n: freeReports })}</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1 space-y-1.5">
          <Label htmlFor={`${id}-phone`}>{t("trial.phoneLabel")}</Label>
          <Input
            id={`${id}-phone`}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+370 600 12345"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-err` : `${id}-hint`}
          />
        </div>
        <Button type="submit" disabled={busy || phone.trim().length < 6}>
          {busy ? t("trial.saving") : t("trial.save")}
        </Button>
      </div>
      {error ? (
        <p id={`${id}-err`} role="alert" className="text-stop text-xs">
          {error}
        </p>
      ) : (
        <p id={`${id}-hint`} className="text-muted-foreground text-xs">
          {t("trial.phoneHint")}
        </p>
      )}
    </form>
  );
}
