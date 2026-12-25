import Link from "next/link";

import { Logo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";

/** A real 404: says what happened, keeps the brand, and offers the next step. */
export default async function NotFound() {
  const t = await getT();
  const user = await getSessionUser().catch(() => null);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-4 py-16 text-center">
      <Logo className="text-2xl" />
      {/* the code, with the logo's dot looking around inside the zero */}
      <p className="display flex items-center gap-2 text-[8rem] leading-none" aria-label={t("notFound.code")}>
        <span aria-hidden="true">4</span>
        <span aria-hidden="true" className="border-foreground grid h-[5.6rem] w-[5.6rem] place-items-center rounded-full border-[1.15rem]">
          <span className="lost bg-brand size-6 rounded-full" />
        </span>
        <span aria-hidden="true">4</span>
      </p>
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-semibold tracking-tight">{t("notFound.title")}</h1>
        <p className="text-muted-foreground text-sm">{t("notFound.body")}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild>
          <Link href="/">{t("notFound.home")}</Link>
        </Button>
        {user && (
          <Button asChild variant="outline">
            <Link href="/app">{t("notFound.app")}</Link>
          </Button>
        )}
      </div>
    </main>
  );
}
