import { ScoreGauge } from "@/components/dashboard/charts";
import { BidLadder } from "@/components/report/deal-card";
import { ChecklistItems, RiskFlagsList } from "@/components/report/overview-tab";
import { VerdictBadge } from "@/components/report/verdict-badge";
import { Card } from "@/components/ui/card";
import { DEFAULT_SETTINGS } from "@/lib/calc/build";
import type { ScenarioKey } from "@/lib/calc/types";
import type { runDemoFixtureOffline } from "@/lib/demo/offline";
import { titleLabel } from "@/lib/i18n/labels";
import type { Translator } from "@/lib/i18n/translate";
import { cn, formatNumber, formatUsd } from "@/lib/utils";

type Sample = ReturnType<typeof runDemoFixtureOffline>;

const CASES: ScenarioKey[] = ["best", "expected", "worst"];

/** One scenario: what is left at the end, and the resale value split into what the car cost and what remains. The expected one is lit. */
function Scenario({ sample, t, k }: { sample: Sample; t: Translator; k: ScenarioKey }) {
  const s = sample.calc.scenarios[k];
  const profit = s.profitAtMaxBid;
  const bidAndFees = s.totalCostAtMaxBid === null ? null : s.totalCostAtMaxBid - s.repair;
  const whole = Math.max(s.resale, s.totalCostAtMaxBid ?? 0, 1);
  const share = (v: number) => `${Math.max(0, (v / whole) * 100)}%`;
  const main = k === "expected";
  const rows = [
    { label: t("report.resale"), value: s.resale, swatch: null },
    { label: t("report.repair"), value: s.repair, swatch: "bg-white/75" },
    { label: t("landing.bidFeesOther"), value: bidAndFees, swatch: "bg-white/30" },
  ];
  return (
    <div className={cn("rounded-[1.4rem] p-5 sm:p-6", main ? "screen-in lit-edge" : "plate")}>
      <h4 className="text-sm font-medium">{t(`domain.scenario.${k}`)}</h4>
      <dl className="mt-5">
        <dt className="text-muted-foreground text-xs">{t("report.profit")}</dt>
        <dd className={cn("display mt-1.5 text-[2.6rem]", profit !== null && profit < 0 && "text-stop")}>{formatUsd(profit)}</dd>
      </dl>
      <div aria-hidden="true" className="mt-5 flex h-2.5 gap-0.5 overflow-hidden rounded-full">
        <span className="grow-x bg-white/75" style={{ width: share(s.repair) }} />
        <span className="grow-x bg-white/30" style={{ width: share(bidAndFees ?? 0), ["--i" as string]: 2 }} />
        {profit !== null && profit > 0 && <span className="grow-x bg-brand flex-1" style={{ ["--i" as string]: 4 }} />}
      </div>
      <dl className="mt-5 space-y-2.5 text-sm">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-3">
            <dt className="text-muted-foreground flex items-center gap-2">
              {r.swatch && <span aria-hidden="true" className={cn("h-3 w-1.5 shrink-0 rounded-full", r.swatch)} />}
              {r.label}
            </dt>
            <dd className="num">{formatUsd(r.value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** The sample lot's report on the home page: the bid limit first, then the score, the three outcomes, and what to look at on the car. */
export function SampleReport({ sample, t }: { sample: Sample; t: Translator }) {
  const { listing, assembled, calc } = sample;
  const flags = assembled.flags.filter((f) => f.level !== "INFO").concat(assembled.flags.filter((f) => f.level === "INFO").slice(0, 2));
  return (
    <div className="grid gap-2.5 lg:grid-cols-12">
      <Card tone="ink" className="reveal relative justify-between gap-8 overflow-hidden px-6 sm:px-8 sm:py-8 lg:col-span-8">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-28 -bottom-40 size-96 rounded-full bg-[radial-gradient(closest-side,rgb(255_90_31/0.4),transparent)]"
        />
        <div className="relative flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-lg leading-snug font-medium">
              {listing.year} {listing.make === "AUDI" ? "Audi" : listing.make} {listing.model} {listing.trim}
            </h3>
            <p className="text-muted-foreground mt-1 text-sm">
              {listing.location.yardName} · {titleLabel(t, listing.titleCategory)} · {t("landing.sampleDamage")} · {formatNumber(listing.odometer)}{" "}
              {t("domain.mi")}
            </p>
          </div>
          <VerdictBadge verdict={calc.verdict} />
        </div>
        <div className="relative">
          <div className="text-muted-foreground text-sm">{t("report.maxBid")}</div>
          <div className="display mt-2 text-[4.4rem] sm:text-[6.5rem]">{formatUsd(calc.maxBid)}</div>
        </div>
        <div className="relative">
          <BidLadder calc={calc} currentBid={listing.currentBid} />
        </div>
      </Card>

      <Card tone="ink" className="reveal items-center justify-center px-6 sm:px-8 sm:py-8 lg:col-span-4">
        <ScoreGauge value={calc.dealScore} label={t("report.dealScore")} />
      </Card>

      <Card tone="ink" className="reveal gap-6 px-6 sm:px-8 sm:py-8 lg:col-span-12">
        <h3 className="text-lg font-medium">{t("landing.scenariosTitle", { amount: formatUsd(calc.maxBid) })}</h3>
        <div className="grid gap-2.5 md:grid-cols-3">
          {CASES.map((k) => (
            <Scenario key={k} sample={sample} t={t} k={k} />
          ))}
        </div>
        <p className="text-muted-foreground max-w-3xl text-xs leading-relaxed">
          {t("landing.sampleNote", { bid: formatUsd(listing.currentBid), rate: formatUsd(DEFAULT_SETTINGS.laborRate) })}
        </p>
      </Card>

      <Card tone="ink" className="reveal gap-6 px-6 sm:px-8 sm:py-8 lg:col-span-7">
        <h3 className="text-lg font-medium">{t("landing.whatWeFlagged")}</h3>
        <RiskFlagsList flags={flags} interactive={false} />
      </Card>

      <Card tone="ink" className="reveal gap-6 px-6 sm:px-8 sm:py-8 lg:col-span-5">
        <h3 className="text-lg font-medium">{t("landing.inspectFirst")}</h3>
        <ol className="marker:text-brand list-decimal space-y-4 pl-5 text-sm leading-relaxed marker:font-semibold">
          <ChecklistItems items={assembled.checklist.slice(0, 3)} />
        </ol>
      </Card>
    </div>
  );
}
