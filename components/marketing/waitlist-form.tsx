"use client";

import { useId, useState } from "react";

import { MailCheckIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { validateEmail } from "@/lib/auth/signup";
import { useT } from "@/lib/i18n/client";
import { rich } from "@/lib/i18n/rich";
import { cn } from "@/lib/utils";

type Problem = "invalid" | "tooMany" | "failed";

/** One field and one button: the address goes on the waitlist. Sits on the dark hero and call-to-action fields. */
export function WaitlistForm({ className }: { className?: string }) {
  const t = useT();
  const uid = useId();
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [joined, setJoined] = useState<string | null>(null);

  async function join(e: React.FormEvent) {
    e.preventDefault();
    if (validateEmail(email)) return setProblem("invalid");
    setBusy(true);
    setProblem(null);
    const res = await fetch("/api/waitlist", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: email.trim(), locale: t.locale, website }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) return setJoined(email.trim());
    setProblem(res?.status === 429 ? "tooMany" : res?.status === 400 ? "invalid" : "failed");
  }

  if (joined) {
    return (
      <div
        role="status"
        data-testid="waitlist-done"
        className={cn("plate mx-auto flex w-full max-w-md items-start gap-3 rounded-3xl px-5 py-4 text-left", className)}
      >
        <MailCheckIcon className="text-brand mt-0.5 size-6 shrink-0" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="font-medium text-white">{t("waitlist.done")}</p>
          <p className="text-sm break-words text-white/80">{t("waitlist.doneBody", { email: joined })}</p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={join} noValidate data-testid="waitlist-form" className={cn("mx-auto w-full max-w-md space-y-2.5", className)}>
      <div className="screen-in flex flex-col gap-2 rounded-[1.75rem] p-2 sm:flex-row sm:rounded-full">
        <label htmlFor={`${uid}-email`} className="sr-only">
          {t("waitlist.emailLabel")}
        </label>
        <input
          id={`${uid}-email`}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setProblem(null);
          }}
          placeholder={t("waitlist.placeholder")}
          aria-invalid={problem === "invalid" || undefined}
          aria-describedby={problem ? `${uid}-problem` : undefined}
          className="focus-visible:ring-brand h-11 w-full min-w-0 rounded-full bg-transparent px-4 text-base text-white outline-none placeholder:text-white/55 focus-visible:ring-2 sm:flex-1"
        />
        <Button type="submit" className="h-11 px-6" disabled={busy}>
          {busy ? t("waitlist.sending") : t("waitlist.submit")}
        </Button>
      </div>
      <input
        type="text"
        name="website"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="sr-only"
      />
      {problem && (
        <p id={`${uid}-problem`} role="alert" className="text-center text-sm font-medium text-white">
          {t(`waitlist.${problem}`)}
        </p>
      )}
      <p className="px-2 text-center text-xs text-white/70">
        {rich(t("waitlist.consent"), {
          privacy: (
            <a className="underline" href="/privacy">
              {t("waitlist.privacyLink")}
            </a>
          ),
        })}
      </p>
    </form>
  );
}
