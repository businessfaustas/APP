"use client";

import { ArrowRightIcon, ChevronDownIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { BidLoader, SparklesIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import type { DemoLot } from "@/lib/config/demo";
import { useT } from "@/lib/i18n/client";
import { trText } from "@/lib/i18n/generated";
import { demoLotLabel, parsedLabel, parsedWarnings } from "@/lib/i18n/labels";
import { rich } from "@/lib/i18n/rich";
import { BUY_PURPOSES, MAX_CUSTOM_MARGIN_BPS, PERSONAL_MARGIN_BPS, type BuyPurpose, type SavedPurpose } from "@/lib/analysis/purpose";
import { parseInput } from "@/lib/input/parseInput";
import type { ManualListing } from "@/lib/pipeline/types";
import { cn } from "@/lib/utils";

import { ManualFields } from "./manual-fields";
import { NEW_ANALYSIS_EVENT } from "./new-analysis-event";
import { PhotoUpload } from "./photo-upload";
import { VinCard } from "./vin-card";

/** A country the report can be priced for ("US" is the American market). */
export interface MarketChoice {
  code: string;
  name: string;
}

/** Not a country: the last entry of the list, which opens the setup to add one. */
const ANOTHER = "__another";

export function AnalyzeBar({
  demoLots,
  initialInput = "",
  onAccent = false,
  markets = [],
  defaultMarket = "US",
  defaultPurpose = "RESELL",
}: {
  demoLots: DemoLot[];
  initialInput?: string;
  /** The countries the car can be sold in; with only one the choice is not shown. */
  markets?: MarketChoice[];
  /** Where the buyer sells by default (their saved settings). */
  defaultMarket?: string;
  /** Why the buyer wants the car by default (their saved choice). */
  defaultPurpose?: SavedPurpose;
  /** On the orange tile: a black input and black chips, dark text around them. */ onAccent?: boolean;
}) {
  const router = useRouter();
  const t = useT();
  const [input, setInput] = useState(initialInput);
  const [url, setUrl] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [manual, setManual] = useState<ManualListing>({});
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [market, setMarket] = useState(defaultMarket);
  const [purpose, setPurpose] = useState<BuyPurpose>(defaultPurpose);
  const [customPct, setCustomPct] = useState("10");
  const customBps = Math.round(Number(customPct.replace(",", ".")) * 100);
  const customOk = Number.isFinite(customBps) && customBps >= 0 && customBps <= MAX_CUSTOM_MARGIN_BPS;
  const box = useRef<HTMLTextAreaElement>(null);
  const parsed = useMemo(() => parseInput(input), [input]);
  const manualFilled = Object.values(manual).some((v) => v !== null && v !== undefined && v !== "");
  const canSubmit = (parsed.type !== "INVALID" || manualFilled || photos.length > 0) && (purpose !== "CUSTOM" || customOk);

  useEffect(() => {
    // "New analysis" in the top bar while this page is open: start over, ready to type.
    const startOver = () => {
      setInput("");
      setUrl("");
      setPhotos([]);
      setManual({});
      setMore(false);
      setBusy(false);
      box.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      box.current?.focus({ preventScroll: true });
    };
    // Coming back with the browser's Back button can restore this page as it was left, with the button still on "Starting…".
    const restored = (e: PageTransitionEvent) => {
      if (e.persisted) setBusy(false);
    };
    window.addEventListener(NEW_ANALYSIS_EVENT, startOver);
    window.addEventListener("pageshow", restored);
    return () => {
      window.removeEventListener(NEW_ANALYSIS_EVENT, startOver);
      window.removeEventListener("pageshow", restored);
    };
  }, []);

  async function submit(value?: string) {
    const text = value ?? input;
    setBusy(true);
    try {
      const p = parseInput(text);
      const useManual = p.type === "INVALID" && (manualFilled || photos.length > 0);
      const res = await fetch("/api/analyses", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          input: text,
          mode: useManual ? "MANUAL" : "auto",
          manual: manualFilled ? manual : null,
          photos,
          url: p.type === "TEXT" && url ? url : null,
          // the country shown in the list is the one this report is priced for, whatever the saved settings say
          ...(markets.length > 1 ? { marketCountry: market } : {}),
          // why the car is wanted decides the margin this report prices in
          purpose,
          ...(purpose === "CUSTOM" ? { marginBps: customBps } : {}),
        }),
      });
      const body = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !body.id) {
        if (res.status === 402)
          toast.error(body.error ? trText(t, body.error) : t("analyze.outOfCredits"), {
            action: { label: t("analyze.upgrade"), onClick: () => router.push("/app/billing") },
          });
        else toast.error(body.error ? trText(t, body.error) : t("analyze.couldNotStart"));
        setBusy(false);
        return;
      }
      router.push(`/app/analyses/${body.id}`);
    } catch {
      toast.error(t("analyze.network"));
      setBusy(false);
    }
  }

  return (
    <div className={cn("space-y-3", onAccent && "on-accent")}>
      <div className="space-y-2" data-testid="purpose-choice">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn("text-xs font-medium", !onAccent && "text-muted-foreground")} id="purpose-label">
            {t("purpose.question")}
          </span>
          <div role="radiogroup" aria-labelledby="purpose-label" className="flex flex-wrap gap-1.5">
            {BUY_PURPOSES.map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={purpose === p}
                data-testid={`purpose-${p}`}
                onClick={() => setPurpose(p)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs transition-colors",
                  purpose === p
                    ? onAccent
                      ? "border-transparent bg-[#0f0f0f] text-white"
                      : "bg-foreground text-background border-transparent"
                    : onAccent
                      ? "border-black/30 text-[#111] hover:border-black"
                      : "bg-background hover:border-foreground",
                )}
              >
                {t(`purpose.${p}`)}
              </button>
            ))}
          </div>
        </div>
        {purpose === "CUSTOM" ? (
          <label className="flex flex-wrap items-center gap-2 text-xs">
            <span>{t("purpose.customLabel")}</span>
            <Input
              data-testid="purpose-margin"
              inputMode="decimal"
              value={customPct}
              onChange={(e) => setCustomPct(e.target.value)}
              aria-invalid={!customOk}
              className="h-8 w-20 rounded-full px-3 text-xs md:text-xs"
            />
            <span>%</span>
            <span className={cn(!customOk && "text-stop")}>
              {customOk ? t("purpose.customHint") : t("purpose.customInvalid", { max: MAX_CUSTOM_MARGIN_BPS / 100 })}
            </span>
          </label>
        ) : (
          <p className={cn("text-xs", !onAccent && "text-muted-foreground")} data-testid="purpose-hint">
            {purpose === "PERSONAL" ? t("purpose.hintPersonal", { pct: PERSONAL_MARGIN_BPS / 100 }) : t("purpose.hintResell")}
          </p>
        )}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canSubmit) void submit();
        }}
        className={cn(
          "bg-background focus-within:ring-ring/40 focus-within:border-primary/50 rounded-[1.4rem] border p-2.5 transition-shadow focus-within:ring-[3px]",
          onAccent && "dark border-transparent bg-[#0f0f0f] text-white",
        )}
      >
        <Textarea
          ref={box}
          aria-label={t("analyze.inputLabel")}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && parsed.type !== "TEXT") {
              e.preventDefault();
              if (canSubmit) void submit();
            }
          }}
          rows={input.length > 120 ? 6 : 2}
          placeholder={t("analyze.placeholder")}
          className="min-h-14 resize-none border-0 bg-transparent px-2 text-base shadow-none focus-visible:ring-0 dark:bg-transparent"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-1">
          <div
            className={cn("flex min-w-0 items-center gap-1.5 text-xs", parsed.type === "INVALID" ? "text-muted-foreground" : "text-primary")}
            aria-live="polite"
          >
            {input.trim() ? (
              <>
                {parsed.type !== "INVALID" && <SparklesIcon className="size-3.5 shrink-0" />}
                <span className="truncate">{parsedLabel(t, parsed, input)}</span>
              </>
            ) : (
              <span className="text-muted-foreground">{t("analyze.hint")}</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {markets.length > 1 && (
              <label className="flex items-center gap-1.5 text-xs">
                <span className="text-muted-foreground">{t("analyze.sellingIn")}</span>
                <NativeSelect
                  data-testid="market-select"
                  aria-label={t("analyze.sellingInAria")}
                  value={market}
                  onChange={(e) => {
                    if (e.target.value === ANOTHER) router.push("/app/setup");
                    else setMarket(e.target.value);
                  }}
                  className="h-8 w-auto rounded-full py-0 pr-2 pl-3 text-xs md:text-xs"
                >
                  {markets.map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.name}
                    </option>
                  ))}
                  <option value={ANOTHER}>{t("analyze.anotherCountry")}</option>
                </NativeSelect>
              </label>
            )}
            <Button type="button" variant="ghost" size="sm" onClick={() => setMore((m) => !m)} aria-expanded={more}>
              {t("analyze.moreOptions")} <ChevronDownIcon className={cn("transition-transform", more && "rotate-180")} />
            </Button>
            <Button type="submit" disabled={!canSubmit || busy} size="sm" className="min-w-28">
              {busy ? <BidLoader /> : <ArrowRightIcon />}
              {busy ? t("analyze.starting") : t("analyze.analyze")}
            </Button>
          </div>
        </div>
        {parsed.warnings.length > 0 && <p className="text-caution px-2 pt-1 text-xs">{parsedWarnings(t, parsed).join(" ")}</p>}
      </form>

      {parsed.type === "VIN" && <VinCard vin={parsed.vin} />}

      {more && (
        <div className="bg-card space-y-4 rounded-xl border p-4">
          {parsed.type === "TEXT" && (
            <div className="space-y-1.5">
              <Label htmlFor="src-url">{t("analyze.listingLink")}</Label>
              <Input id="src-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.copart.com/lot/…" />
            </div>
          )}
          <PhotoUpload value={photos} onChange={setPhotos} />
          <div className="space-y-2">
            <div className="text-sm font-medium">{t("analyze.orEnter")}</div>
            <ManualFields value={manual} onChange={setManual} />
          </div>
        </div>
      )}

      {demoLots.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground text-xs">{t("analyze.tryDemo")}</span>
          {demoLots.map((lot) => (
            <DemoChip
              key={lot.id}
              onAccent={onAccent}
              lot={lot}
              disabled={busy}
              onPick={() => {
                setInput(lot.url);
                void submit(lot.url);
              }}
            />
          ))}
        </div>
      )}
      <p className="text-muted-foreground text-xs">
        {rich(t("analyze.blocked"), {
          ctrlA: (
            <>
              <kbd className="rounded border px-1">Ctrl</kbd>+<kbd className="rounded border px-1">A</kbd>
            </>
          ),
          ctrlC: (
            <>
              <kbd className="rounded border px-1">Ctrl</kbd>+<kbd className="rounded border px-1">C</kbd>
            </>
          ),
          extension: (
            <Link href="/app/settings#extension" className="underline">
              {t("analyze.extension")}
            </Link>
          ),
        })}
      </p>
    </div>
  );
}

function DemoChip({ lot, disabled, onPick, onAccent }: { lot: DemoLot; disabled: boolean; onPick: () => void; onAccent?: boolean }) {
  const t = useT();
  const { label, description } = demoLotLabel(t, lot);
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onPick}
      title={description}
      className={cn(
        "rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-50",
        onAccent ? "border-transparent bg-[#0f0f0f] text-white hover:bg-black" : "bg-background hover:border-foreground",
      )}
    >
      {label}
    </button>
  );
}
