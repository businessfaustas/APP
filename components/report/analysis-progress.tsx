"use client";

import { CheckIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import {
  BidLoader,
  CalculatorIcon,
  ClipboardListIcon,
  FileSearchIcon,
  type IconProps,
  ScanSearchIcon,
  SparklesIcon,
  TrendingUpIcon,
  WrenchIcon,
} from "@/components/icons";
import { EndedFields, ManualFields, QuickFields } from "@/components/input/manual-fields";
import { CountTo } from "@/components/motion/count-to";
import { PhotoUpload } from "@/components/input/photo-upload";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { CarVisual } from "@/components/vehicle/car-art";
import { CarLobby } from "@/components/vehicle/car-lobby";
import { auctionPhotoUrl, lotVisual } from "@/lib/analysis/visual";
import { pickCarLook } from "@/lib/vehicle/looks";
import { Progress, SegmentedControl } from "@/components/ui/misc";
import type { AnalysisView } from "@/lib/analysis/view";
import { useT } from "@/lib/i18n/client";
import { trText } from "@/lib/i18n/generated";
import { PROGRESS_STEPS } from "@/lib/pipeline/types";
import type { ManualListing } from "@/lib/pipeline/types";
import { cn } from "@/lib/utils";

const STEP_ICON: Record<(typeof PROGRESS_STEPS)[number]["key"], (p: IconProps) => React.ReactNode> = {
  "fetch-listing": FileSearchIcon,
  "decode-and-check": ClipboardListIcon,
  "vision-audit": ScanSearchIcon,
  "market-valuation": TrendingUpIcon,
  "repair-estimate": WrenchIcon,
  calculate: CalculatorIcon,
  narrate: SparklesIcon,
};

export function AnalysisProgress({ view }: { view: AnalysisView }) {
  const t = useT();
  const photoCount = view.listing?.photoUrls.length ?? 0;
  const step = view.currentStep ?? view.status;
  const name = view.listing ? [view.listing.year, view.listing.make, view.listing.model].filter(Boolean).join(" ") : "";
  const visual = lotVisual({
    listing: view.listing,
    vehicle: view.vehicle,
    damage: view.damage,
    verdict: null,
    photo: view.photos.find((p) => !p.url.startsWith("/demo-photos/"))?.url ?? (view.readOnly ? null : auctionPhotoUrl(view.listing?.photoUrls)),
  });
  const lotLook = pickCarLook(visual.body, visual.paint, visual.seed);
  return (
    <Card className="rise mx-auto max-w-4xl gap-0 overflow-hidden py-0" data-testid="analysis-progress">
      <div className="grid md:grid-cols-[1.15fr_1fr]">
        <div className="relative min-h-56">
          <CarVisual
            {...visual}
            scanning
            label={name || undefined}
            className="absolute inset-0"
            art={
              <CarLobby
                // Starts on the kind of car this lot is. Cars take turns while the scan looks; once it has found damage,
                // the show stops on that car and marks it.
                first={lotLook}
                lock={visual.zones.length > 0 ? lotLook : undefined}
                body={visual.body}
                zones={visual.zones}
                tone={visual.tone}
                scanning
                label={name || undefined}
              />
            }
          />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5">
            <div className="bg-background/80 rounded-xl border px-3 py-2 backdrop-blur">
              <div className="label">{t("report.progressAria")}</div>
              <div className="num text-2xl font-semibold tracking-tight">
                <CountTo value={view.progress} format={(n) => `${n}%`} />
              </div>
            </div>
            {visual.zones.length > 0 && (
              <div className="bg-background/80 rise flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium backdrop-blur">
                <span className="bg-stop glow-pulse size-2 rounded-full" aria-hidden="true" />
                {t("report.zonesFound", { n: visual.zones.length })}
              </div>
            )}
          </div>
        </div>
        <div className="space-y-5 p-6">
          <div>
            <h1 className="font-display text-lg font-semibold tracking-tight">{t("report.analyzing", { car: name ? ` ${name}` : "" })}</h1>
            <p className="text-muted-foreground mt-1 text-sm">{t.dyn(`gen.steps.${step}`, undefined, view.stepLabel)}</p>
          </div>
          <Progress value={view.progress} aria-label={t("report.progressAria")} />
          <ol>
            {PROGRESS_STEPS.map((s, i) => {
              const done = view.progress >= s.at && view.currentStep !== s.key;
              const active = view.currentStep === s.key || (!done && view.progress >= s.at - 15 && view.progress < s.at);
              const label = s.key === "vision-audit" && photoCount ? t("report.analyzingPhotos", { n: photoCount }) : t(`report.progressStep.${s.key}`);
              const Icon = STEP_ICON[s.key];
              return (
                <li key={s.key} className="rise relative flex items-center gap-3.5 pb-3 text-sm last:pb-0" style={{ ["--i" as string]: i }}>
                  {/* the line to the next step fills up once this one is done */}
                  {i < PROGRESS_STEPS.length - 1 && (
                    <span aria-hidden="true" className="bg-border absolute top-9 bottom-0 left-[1.0625rem] w-0.5 overflow-hidden">
                      <span className={cn("bg-foreground block h-full origin-top transition-transform duration-700", done ? "scale-y-100" : "scale-y-0")} />
                    </span>
                  )}
                  <span
                    className={cn(
                      "relative isolate grid size-9 shrink-0 place-items-center rounded-full transition-colors duration-500",
                      done
                        ? "bg-foreground text-background [--ic-ground:var(--foreground)]"
                        : active
                          ? "bg-brand text-[#111]"
                          : "bg-muted text-muted-foreground [--ic-dot:currentColor]",
                    )}
                  >
                    {active && (
                      <span aria-hidden="true" className="ping bg-brand/40 absolute inset-0 -z-10 rounded-full" style={{ ["--ping" as string]: 1.5 }} />
                    )}
                    <Icon className="size-[1.15rem]" />
                  </span>
                  <span className={cn(active ? "font-medium" : !done && "text-muted-foreground")}>{label}</span>
                  {active ? <BidLoader className="ml-auto size-5" /> : done ? <CheckIcon className="text-go ml-auto size-4" aria-hidden="true" /> : null}
                </li>
              );
            })}
          </ol>
          <p className="text-muted-foreground text-xs">{t("report.progressNote")}</p>
        </div>
      </div>
    </Card>
  );
}

function describePrefill(p: ManualListing): string {
  const car = [p.year, p.make, p.model, p.trim].filter(Boolean).join(" ");
  const place = p.city && p.state ? `${p.city}, ${p.state}` : (p.state ?? "");
  return [car || (p.vin ? `VIN ${p.vin}` : ""), p.titleRaw?.toLowerCase(), place].filter(Boolean).join(" · ");
}

export function NeedsInputForm({ view, onResumed }: { view: AnalysisView; onResumed: () => void }) {
  const router = useRouter();
  const t = useT();
  const prefill = view.inputPrefill;
  const known = Boolean(prefill && (prefill.vin || (prefill.year && prefill.make && prefill.model)));
  const [mode, setMode] = useState<"details" | "text">(known ? "details" : "text");
  const [text, setText] = useState("");
  const [manual, setManual] = useState<ManualListing>({ ...(prefill ?? {}), vin: prefill?.vin ?? view.listing?.vin ?? null });
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (mode === "text" && !text.trim()) return void toast.error(t("report.pasteFirst"));
    if (mode === "details") {
      if (!manual.vin && !(manual.year && manual.make && manual.model)) return void toast.error(t("report.needIdentity"));
      if (!manual.primaryDamage && photos.length === 0) return void toast.error(t("report.needDamage"));
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/analyses/${view.id}/resume`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        // With pasted text the form is not sent, only the "already ended" answer and the price it sold for.
        body: JSON.stringify(
          mode === "text"
            ? { text, manual: manual.auctionEnded ? { auctionEnded: true, currentBid: manual.currentBid ?? null } : null, photos }
            : { text: null, manual, photos },
        ),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? t("report.couldNotContinue"));
      onResumed();
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? trText(t, err.message) : t("report.couldNotContinue"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mx-auto max-w-2xl" data-testid="needs-input">
      <CardHeader>
        <CardTitle className="text-lg">{known ? t("report.addFewDetails") : t("report.needListing")}</CardTitle>
        <p className="text-muted-foreground text-sm">{trText(t, view.error)}</p>
        <p className="text-muted-foreground text-sm" data-testid="ended-hint">
          {t("report.endedHint")}
        </p>
        {view.readDiagnostic && (
          <p className="bg-muted text-muted-foreground rounded-md px-3 py-2 font-mono text-xs break-words" data-testid="read-diagnostic">
            <span className="font-sans font-medium">{t("report.adminWhy")}</span> {view.readDiagnostic}
          </p>
        )}
        {known && prefill && (
          <p className="bg-muted mt-2 rounded-md px-3 py-2 text-sm font-medium" data-testid="prefill-summary">
            {describePrefill(prefill)}
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-5">
        <SegmentedControl
          ariaLabel={t("report.howToAdd")}
          value={mode}
          onValueChange={setMode}
          options={[
            { value: "details", label: t("report.fillDetails") },
            { value: "text", label: t("report.pasteText") },
          ]}
        />
        {mode === "details" ? (
          known ? (
            <div className="space-y-3">
              <QuickFields value={manual} onChange={setManual} />
              <details className="rounded-lg border p-3">
                <summary className="cursor-pointer text-sm font-medium">{t("report.moreDetails")}</summary>
                <div className="pt-3">
                  <ManualFields value={manual} onChange={setManual} showEnded={false} />
                </div>
              </details>
            </div>
          ) : (
            <ManualFields value={manual} onChange={setManual} />
          )
        ) : (
          <div className="space-y-1.5">
            <p className="text-muted-foreground text-xs">{t("report.pasteHelp")}</p>
            <Textarea
              aria-label={t("report.lotText")}
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={8}
              placeholder={t("report.lotTextPlaceholder")}
            />
            <EndedFields value={manual} onChange={setManual} />
          </div>
        )}
        <p className="text-muted-foreground text-xs">{t("report.photoHint")}</p>
        <PhotoUpload value={photos} onChange={setPhotos} />
        <Button onClick={() => void submit()} disabled={busy} className="w-full sm:w-auto">
          {busy && <BidLoader />} {t("report.analyzeThisLot")}
        </Button>
      </CardContent>
    </Card>
  );
}
