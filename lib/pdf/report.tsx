import "server-only";

import { Circle, Document, Image, Page, Path, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";

import { LOGO_ASPECT, LOGO_DOT, LOGO_LETTERS, LOGO_VIEWBOX } from "@/components/brand-art";
import type { AnalysisView } from "@/lib/analysis/view";
import { visibleFlags, type Assumptions } from "@/lib/calc/build";
import { confidenceBand } from "@/lib/calc/confidence";
import type { RationalPrice, ScenariosAtBid } from "@/lib/calc/insights";
import { linePrice } from "@/lib/calc/repair";
import type { SelfCheckResult } from "@/lib/calc/selfCheck";
import type { CalculationResult } from "@/lib/calc/types";

import { resaleBasisText, type ResaleBasis } from "./basis";

// ── Text the built-in Helvetica can draw ─────────────────────────────────────
// Helvetica only covers WinAnsi (Western European). Anything else a listing or a report carries (typographic dashes, Lithuanian
// letters, arrows) is turned into its plain ASCII form instead of printing as a box.
const PLAIN: Record<string, string> = {
  "\u2212": "-", // minus
  "\u2013": "-",
  "\u2014": "-",
  "\u2018": "'",
  "\u2019": "'",
  "\u201c": '"',
  "\u201d": '"',
  "\u2026": "...",
  "\u00d7": "x",
  "\u2248": "~",
  "\u2192": "->",
  "\u2022": "-",
  "\u00b7": "|",
  "\u2265": ">=",
  "\u2264": "<=",
  "\u00a0": " ",
  // letters that have no accent to strip
  "\u0141": "L",
  "\u0142": "l",
  "\u0110": "D",
  "\u0111": "d",
  "\u0131": "i",
};

export function pdfText(input: string | null | undefined): string {
  if (!input) return "";
  let out = "";
  for (const ch of input) {
    const mapped = PLAIN[ch];
    if (mapped !== undefined) out += mapped;
    else if (ch.charCodeAt(0) <= 0xff) out += ch;
    else
      out += ch
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .replace(/[^\u0000-\u00ff]/g, "");
  }
  return out;
}

function usd(n: number | null | undefined): string {
  if (n === null || n === undefined) return "-";
  const s = Math.abs(Math.round(n))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${n < 0 ? "-" : ""}$${s}`;
}

function pct(bps: number | null | undefined): string {
  return bps === null || bps === undefined ? "-" : `${(bps / 100).toFixed(1)}%`;
}

function day(iso: string | Date | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }) : null;
}

// ── The look: black, white and signal orange, the same as the app ────────────
const c = {
  ink: "#111111",
  white: "#ffffff",
  orange: "#ff5a1f",
  orangeSoft: "#ffe2d4",
  paper: "#f4f3ef",
  line: "#e3e1da",
  muted: "#6b6a64",
  faint: "#9a988f",
  goFill: "#5fe08a",
  cautionFill: "#ffc233",
  stopFill: "#ff5a4a",
  goText: "#0f7a3a",
  cautionText: "#8a5a00",
  stopText: "#b4341c",
};

const VERDICT = {
  GO: { label: "GO", fill: c.goFill },
  BE_CAUTIOUS: { label: "BE CAUTIOUS", fill: c.cautionFill },
  WALK_AWAY: { label: "WALK AWAY", fill: c.stopFill },
} as const;

const FLAG = {
  HARD_STOP: { label: "HARD STOP", fill: c.stopFill, text: c.ink },
  HIGH: { label: "HIGH", fill: c.stopFill, text: c.ink },
  MEDIUM: { label: "MEDIUM", fill: c.cautionFill, text: c.ink },
  INFO: { label: "INFO", fill: c.line, text: c.ink },
} as const;

const CONFIDENCE = { high: "High", medium: "Medium", low: "Low" } as const;

const MARGIN = 36;

const s = StyleSheet.create({
  page: { paddingTop: 50, paddingBottom: 58, fontSize: 9, fontFamily: "Helvetica", color: c.ink },
  body: { paddingHorizontal: MARGIN },
  muted: { color: c.muted },
  row: { flexDirection: "row" },
  // hero (first page): a black band that bleeds to the page edges
  hero: { marginTop: -50, backgroundColor: c.ink, paddingTop: 22, paddingBottom: 16, paddingHorizontal: MARGIN },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  kicker: { fontSize: 7.5, fontFamily: "Helvetica-Bold", letterSpacing: 1.6, color: c.orange },
  heroMeta: { fontSize: 8, color: "#bdbbb2", textAlign: "right", marginTop: 3 },
  heroSource: { marginTop: 16, fontSize: 8.5, color: "#bdbbb2" },
  heroTitle: { marginTop: 4, fontSize: 25, fontFamily: "Helvetica-Bold", color: c.white, lineHeight: 1.1 },
  chips: { flexDirection: "row", flexWrap: "wrap", marginTop: 9, marginRight: -6 },
  chip: {
    marginRight: 6,
    marginBottom: 6,
    paddingVertical: 3.5,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: "#2a2a28",
    color: "#e8e6dd",
    fontSize: 8,
  },
  // photos
  photos: { flexDirection: "row", marginTop: 14 },
  photo: { height: 98, borderRadius: 6, objectFit: "cover" },
  // verdict
  verdictRow: { flexDirection: "row", marginTop: 14 },
  verdictCard: { width: 236, borderRadius: 10, padding: 16, justifyContent: "space-between" },
  verdictKicker: { fontSize: 7.5, fontFamily: "Helvetica-Bold", letterSpacing: 1.6, color: "#2b2b28" },
  verdictLabel: { fontSize: 16, fontFamily: "Helvetica-Bold", letterSpacing: 0.8, marginTop: 2 },
  bigLabel: { marginTop: 14, fontSize: 8.5, color: "#2b2b28" },
  big: { fontSize: 30, fontFamily: "Helvetica-Bold", marginTop: 1 },
  stats: { flexGrow: 1, flexDirection: "row", flexWrap: "wrap", marginLeft: 10, marginRight: -6 },
  stat: { width: "50%", paddingRight: 6, marginBottom: 6 },
  statInner: { flexGrow: 1, backgroundColor: c.paper, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 10 },
  statLabel: { fontSize: 7.5, color: c.muted },
  statValue: { fontSize: 14, fontFamily: "Helvetica-Bold", marginTop: 2 },
  statSub: { fontSize: 7.5, color: c.muted, marginTop: 1 },
  // score
  scoreRow: { flexDirection: "row", alignItems: "center", marginTop: 10 },
  scoreTrack: { flexGrow: 1, height: 7, borderRadius: 4, backgroundColor: c.paper, marginHorizontal: 10 },
  // sections
  h2Row: { flexDirection: "row", alignItems: "center", marginTop: 15, marginBottom: 6 },
  h2Mark: { width: 7, height: 7, backgroundColor: c.orange, marginRight: 6 },
  h2: { fontSize: 11.5, fontFamily: "Helvetica-Bold" },
  card: { backgroundColor: c.paper, borderRadius: 8, padding: 11 },
  callout: { borderRadius: 8, padding: 11, backgroundColor: c.orangeSoft, borderLeftWidth: 3, borderLeftColor: c.orange, marginTop: 14 },
  calloutTitle: { fontSize: 7.5, fontFamily: "Helvetica-Bold", letterSpacing: 1.2, color: c.orange },
  bullet: { flexDirection: "row", marginBottom: 3 },
  dot: { width: 3.5, height: 3.5, backgroundColor: c.orange, marginRight: 6, marginTop: 3.4 },
  // tables
  th: { fontSize: 7.5, fontFamily: "Helvetica-Bold", color: c.muted, paddingVertical: 5, paddingHorizontal: 6, backgroundColor: c.paper },
  td: { paddingVertical: 3.6, paddingHorizontal: 6, borderBottomWidth: 0.5, borderBottomColor: c.line },
  right: { textAlign: "right" },
  pill: { fontSize: 6.5, fontFamily: "Helvetica-Bold", letterSpacing: 0.6, paddingVertical: 2, paddingHorizontal: 5, borderRadius: 7 },
  box: { width: 9, height: 9, borderWidth: 1, borderColor: c.ink, borderRadius: 2, marginRight: 7, marginTop: 0.5 },
  // fixed furniture
  runningHead: {
    height: 38,
    backgroundColor: c.ink,
    paddingHorizontal: MARGIN,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  footer: {
    position: "absolute",
    bottom: 0,
    left: MARGIN,
    right: MARGIN,
    height: 46,
    borderTopWidth: 0.75,
    borderTopColor: c.line,
    flexDirection: "row",
    alignItems: "center",
  },
});

/** The FlagBid wordmark as vector art, the same shape the website draws: letters in `color`, the dot of the i in orange. */
function Logo({ height, color, dot = c.orange }: { height: number; color: string; dot?: string }) {
  return (
    <Svg viewBox={LOGO_VIEWBOX} style={{ height, width: height * LOGO_ASPECT, flexShrink: 0 }}>
      <Path d={LOGO_LETTERS} fill={color} fillRule="evenodd" />
      <Circle cx={LOGO_DOT.cx} cy={LOGO_DOT.cy} r={LOGO_DOT.r} fill={dot} />
    </Svg>
  );
}

function Heading({ children, minAhead = 60 }: { children: string; minAhead?: number }) {
  return (
    <View style={s.h2Row} wrap={false} minPresenceAhead={minAhead}>
      <View style={s.h2Mark} />
      <Text style={s.h2}>{children}</Text>
    </View>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <View style={s.stat}>
      <View style={s.statInner}>
        <Text style={s.statLabel}>{label}</Text>
        <Text style={[s.statValue, tone ? { color: tone } : {}]}>{value}</Text>
        {sub ? <Text style={s.statSub}>{sub}</Text> : null}
      </View>
    </View>
  );
}

function tone(n: number | null | undefined): string | undefined {
  return n !== null && n !== undefined && n < 0 ? c.stopText : undefined;
}

/** The sentence that says what a rational price is and how far to trust it (the same words as the report on screen). */
function rationalSentence(p: RationalPrice): string {
  switch (p.basis) {
    case "target":
      return `Up to ${usd(p.bid)} still earns the profit you asked for.`;
    case "breakEven":
      return `No price reaches your profit target. Up to ${usd(p.bid)} breaks even in the expected case: a ceiling, not a bargain.`;
    case "bestCase":
      return `No safe price. ${usd(p.bid)} is the ceiling: you only break even if everything goes right (cheap repairs, top resale). At that price the expected case loses ${usd(Math.max(0, -(p.expectedProfit ?? 0)))}.`;
    case "none":
      return `No price makes sense: in the expected case the car loses ${usd(p.lossAtZero)} even if it were free, because repairs and costs are bigger than what it resells for. They would have to fall by that much first.`;
  }
}

export interface ReportPdfProps {
  view: AnalysisView;
  calc: CalculationResult;
  assumptions: Assumptions;
  /** JPEG bytes of the lot's first photos (see `loadPdfPhotos`); none is fine. */
  photos?: Buffer[];
  /** What it is rational to pay, always an answer (see `rationalPrice`). */
  rational?: RationalPrice | null;
  /** The scenario figures at the rational price: what the first page and the table show when no bid reaches the profit target. */
  atPrice?: ScenariosAtBid | null;
  /** The auction is over: the report says what the max bid would have been and what the lot sold for. */
  ended?: boolean;
  /** The audit of the numbers (see `selfCheck`): a pass is one line at the end, a failure replaces the verdict and warns. */
  audit?: SelfCheckResult | null;
  /** What the expected resale is made of (the clean-title market value used and the rebuilt-title percentage); one line on the first page. */
  basis?: ResaleBasis | null;
  generatedAt?: Date;
}

export function ReportPdf({
  view,
  calc,
  assumptions,
  photos = [],
  rational = null,
  atPrice = null,
  ended = false,
  audit = null,
  basis = null,
  generatedAt = new Date(),
}: ReportPdfProps) {
  const l = view.listing!;
  const unconfirmed = audit !== null && !audit.ok;
  const v = unconfirmed ? { label: "NOT CONFIRMED", fill: c.cautionFill } : VERDICT[calc.verdict];
  const title = pdfText([l.year, l.make, l.model, l.trim].filter(Boolean).join(" ")) || "Vehicle";
  const sc = calc.scenarios;
  const lines = (view.overrides.lineItems ?? view.repair?.lineItems ?? []).filter((x) => x.included);
  const flags = visibleFlags(view.flags, assumptions);
  const currentBid = assumptions.currentBidOverride ?? view.base?.currentBid ?? l.currentBid ?? null;
  const made = day(generatedAt) ?? "";
  const hasMax = calc.maxBid !== null;
  const priceLabel = hasMax ? "Do not bid above" : rational && rational.bid !== null ? "Highest price worth considering" : "No profitable bid";
  const priceValue = hasMax ? usd(calc.maxBid) : rational && rational.bid !== null ? usd(rational.bid) : "None";
  const showRational = rational !== null && (ended || !hasMax);
  const place = [l.location.yardName, [l.location.city, l.location.state].filter(Boolean).join(", ")].filter(Boolean)[0] ?? null;
  const facts = [
    l.odometer !== null ? `${l.odometer.toLocaleString("en-US")} ${l.odometerUnit}` : null,
    l.titleRaw ?? (l.titleCategory !== "UNKNOWN" ? l.titleCategory : null),
    l.primaryDamage,
    l.runCondition && l.runCondition !== "UNKNOWN" ? l.runCondition.replace(/_/g, " ").toLowerCase() : null,
    place,
    ended ? "Auction ended" : day(l.saleDate) ? `Sale ${day(l.saleDate)}` : null,
  ]
    .filter(Boolean)
    .map((x) => pdfText(String(x)));
  type Scenario = "best" | "expected" | "worst";
  type CostRow = [label: string, value: (k: Scenario) => number | null, highlight?: boolean];
  // The table is worked at the max bid; with none, at the highest price worth considering; with no price at all, as resale against costs.
  const tableAt = hasMax ? null : atPrice;
  const nonAcq = (k: Scenario) => sc[k].nonAcquisitionCosts;
  const costRows: CostRow[] = [
    ["Resale value", (k) => sc[k].resale],
    ...(hasMax
      ? ([["Bid + fees + taxes", (k) => (sc[k].totalCostAtMaxBid !== null ? -(sc[k].totalCostAtMaxBid! - nonAcq(k)) : null)]] as CostRow[])
      : tableAt
        ? ([["Bid + fees + taxes", () => -tableAt.acquisition]] as CostRow[])
        : []),
    ["Repairs (incl. contingency)", (k) => -sc[k].repair],
    ["Transport / logistics", (k) => -sc[k].logistics],
    ["Title, inspection & storage", (k) => -sc[k].admin],
    ["Holding", (k) => -sc[k].holding],
    ["Selling costs", (k) => -sc[k].selling],
    hasMax
      ? ["Net profit", (k) => sc[k].profitAtMaxBid, true]
      : tableAt
        ? ["Net profit", (k) => tableAt.profit[k], true]
        : ["Left for bid, fees and taxes", (k) => sc[k].resale - nonAcq(k), true],
  ];
  const tableTitle = hasMax
    ? "Scenarios at the max bid"
    : tableAt
      ? `Scenarios at ${usd(tableAt.bid)}, the highest price worth considering`
      : "Resale value against costs";
  const known = l.source !== "OTHER" && l.source !== "MANUAL";
  const sourceLine = pdfText(
    [known ? String(l.source).replace(/_/g, " ") : null, l.lotNumber ? `lot ${l.lotNumber}` : null, l.vin ? `VIN ${l.vin}` : null]
      .filter(Boolean)
      .join("   |   "),
  );
  const repairRow = (x: (typeof lines)[number]) => {
    const band = confidenceBand(x);
    return (
      <View key={x.id} style={s.row} wrap={false}>
        <Text style={[s.td, { width: "38%" }]}>
          {pdfText(x.partName)}
          {x.origin === "HIDDEN_LIKELY" ? <Text style={s.muted}>{` (likely hidden, ${Math.round(x.probability * 100)}%)`}</Text> : null}
        </Text>
        <Text style={[s.td, { width: "11%" }]}>{x.kind === "SUBLET" ? "sublet" : x.action.toLowerCase()}</Text>
        <Text style={[s.td, { width: "13%", color: band === "low" ? c.stopText : band === "medium" ? c.cautionText : c.goText }]}>{CONFIDENCE[band]}</Text>
        <Text style={[s.td, s.right, { width: "14%" }]}>{usd(linePrice(x, "expected", assumptions.partsSourcePreference))}</Text>
        <Text style={[s.td, s.right, { width: "12%" }]}>{x.bodyHours.mid}</Text>
        <Text style={[s.td, s.right, { width: "12%" }]}>{x.paintHours.mid}</Text>
      </View>
    );
  };
  const score = Math.max(0, Math.min(100, Math.round(calc.dealScore)));
  const ref = view.id.slice(-8).toUpperCase();

  return (
    <Document title={`${title} - FlagBid report`} author="FlagBid" subject="Auction bid analysis" creator="FlagBid" producer="FlagBid">
      <Page size="LETTER" style={s.page}>
        {/* the running head sits on every page; on the first one the black band below covers it */}
        <View fixed style={[s.runningHead, { position: "absolute", top: 0, left: 0, right: 0 }]}>
          <Logo height={15} color={c.white} />
          <Text style={{ fontSize: 8, color: "#bdbbb2" }}>{`${title}${l.lotNumber ? `  |  lot ${pdfText(l.lotNumber)}` : ""}`}</Text>
        </View>

        <View style={s.hero}>
          <View style={s.heroTop}>
            <Logo height={22} color={c.white} />
            <View>
              <Text style={[s.kicker, { textAlign: "right" }]}>AUCTION REPORT</Text>
              <Text style={s.heroMeta}>{`${made}  |  Ref ${ref}`}</Text>
            </View>
          </View>
          {sourceLine ? <Text style={s.heroSource}>{sourceLine}</Text> : null}
          <Text style={s.heroTitle}>{title}</Text>
          <View style={s.chips}>
            {facts.map((f) => (
              <Text key={f} style={s.chip}>
                {f}
              </Text>
            ))}
          </View>
        </View>

        <View style={s.body}>
          {photos.length > 0 ? (
            <View style={s.photos}>
              {photos.map((data, i) => (
                // react-pdf's Image draws into the PDF; it has no alt attribute (the rule is about HTML images)
                // eslint-disable-next-line jsx-a11y/alt-text
                <Image
                  key={i}
                  src={{ data, format: "jpg" }}
                  style={[s.photo, { width: (540 - 8 * (photos.length - 1)) / photos.length, marginRight: i < photos.length - 1 ? 8 : 0 }]}
                />
              ))}
            </View>
          ) : null}

          {unconfirmed ? (
            <View style={[s.card, { marginBottom: 8, borderColor: c.stopText }]} wrap={false}>
              <Text style={{ fontFamily: "Helvetica-Bold", color: c.stopText }}>These numbers did not reconcile. Do not bid on this report.</Text>
              <Text style={{ fontSize: 8, marginTop: 2 }}>{pdfText(audit.failed.map((f) => f.detail ?? f.key).join("; ")).slice(0, 420)}</Text>
            </View>
          ) : null}

          <View style={s.verdictRow} wrap={false}>
            <View style={[s.verdictCard, { backgroundColor: v.fill }]}>
              <View>
                <Text style={s.verdictKicker}>VERDICT</Text>
                <Text style={s.verdictLabel}>{v.label}</Text>
                <Text style={s.bigLabel}>{priceLabel}</Text>
                <Text style={[s.big, !hasMax && priceValue === "None" ? { fontSize: 22, marginTop: 6 } : {}]}>{priceValue}</Text>
              </View>
              <View style={{ marginTop: 12 }}>
                <Text style={{ fontSize: 8, color: "#2b2b28" }}>{`Comfort bid ${calc.comfortBid !== null ? usd(calc.comfortBid) : "none"}`}</Text>
                <Text
                  style={{ fontSize: 8, color: "#2b2b28", marginTop: 2 }}
                >{`Break-even bid ${calc.breakEvenBid !== null ? usd(calc.breakEvenBid) : "none"}`}</Text>
              </View>
            </View>
            <View style={s.stats}>
              {hasMax ? (
                <>
                  <Stat
                    label="Expected profit at max bid"
                    value={usd(sc.expected.profitAtMaxBid)}
                    tone={tone(sc.expected.profitAtMaxBid)}
                    sub={`ROI ${pct(sc.expected.roiAtMaxBidBps)}`}
                  />
                  <Stat
                    label={ended ? "Sold for" : "Current bid"}
                    value={currentBid !== null ? usd(currentBid) : "Not shown"}
                    sub={ended ? "final price" : "at the time of the report"}
                  />
                  <Stat label="Worst case profit" value={usd(sc.worst.profitAtMaxBid)} tone={tone(sc.worst.profitAtMaxBid)} sub="repairs and resale go badly" />
                  <Stat label="Best case profit" value={usd(sc.best.profitAtMaxBid)} tone={tone(sc.best.profitAtMaxBid)} sub="repairs and resale go well" />
                </>
              ) : tableAt ? (
                <>
                  <Stat
                    label={`Expected result at ${usd(tableAt.bid)}`}
                    value={usd(tableAt.profit.expected)}
                    tone={tone(tableAt.profit.expected)}
                    sub="the price shown on the left"
                  />
                  <Stat
                    label={ended ? "Sold for" : "Current bid"}
                    value={currentBid !== null ? usd(currentBid) : "Not shown"}
                    sub={ended ? "final price" : "at the time of the report"}
                  />
                  <Stat
                    label="Worst case at that price"
                    value={usd(tableAt.profit.worst)}
                    tone={tone(tableAt.profit.worst)}
                    sub="repairs and resale go badly"
                  />
                  <Stat label="Best case at that price" value={usd(tableAt.profit.best)} tone={tone(tableAt.profit.best)} sub="repairs and resale go well" />
                </>
              ) : (
                <>
                  <Stat
                    label="Expected result on a free car"
                    value={usd(rational ? -rational.lossAtZero : null)}
                    tone={c.stopText}
                    sub="repairs and costs exceed the resale value"
                  />
                  <Stat
                    label={ended ? "Sold for" : "Current bid"}
                    value={currentBid !== null ? usd(currentBid) : "Not shown"}
                    sub={ended ? "final price" : "at the time of the report"}
                  />
                </>
              )}
              <Stat label="Expected resale" value={usd(sc.expected.resale)} sub="once repaired" />
              <Stat label="Expected repairs" value={usd(sc.expected.repair)} sub={`labor $${assumptions.laborRate}/h`} />
            </View>
          </View>

          <View style={s.scoreRow} wrap={false}>
            <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 9 }}>Deal score</Text>
            <View style={s.scoreTrack}>
              <View style={{ width: `${Math.max(score, 3)}%`, height: 7, borderRadius: 4, backgroundColor: v.fill }} />
            </View>
            <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 9 }}>{`${score} / 100`}</Text>
          </View>

          {basis ? <Text style={{ fontSize: 7.5, color: c.muted, marginTop: 4 }}>{pdfText(resaleBasisText(basis))}</Text> : null}

          {audit && audit.ok ? (
            <Text style={{ fontSize: 7.5, color: c.muted, marginTop: 4 }}>
              {`Numbers check: all ${audit.checks.length} checks passed. Every total was re-worked from its parts by a second, independent calculation.`}
            </Text>
          ) : null}

          {calc.verdictReasons.length > 0 ? (
            <View style={{ marginTop: 8 }} wrap={false}>
              {calc.verdictReasons.slice(0, 4).map((r) => (
                <View key={r} style={s.bullet}>
                  <View style={s.dot} />
                  <Text style={{ flex: 1 }}>{pdfText(r)}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {showRational ? (
            <View style={s.callout} wrap={false}>
              <Text style={s.calloutTitle}>{ended ? "THIS AUCTION HAS ENDED  |  A RATIONAL PRICE TO PAY" : "A RATIONAL PRICE TO PAY"}</Text>
              {rational!.bid !== null ? <Text style={{ fontSize: 17, fontFamily: "Helvetica-Bold", marginTop: 4 }}>{usd(rational!.bid)}</Text> : null}
              <Text style={{ marginTop: 3 }}>{rationalSentence(rational!)}</Text>
              {ended ? (
                <Text style={{ marginTop: 4, fontSize: 7.5, color: c.muted }}>
                  Worked out with today&apos;s settings and auction fees, not the ones in force on the day.
                </Text>
              ) : null}
            </View>
          ) : null}

          <View wrap={false}>
            <Heading>{tableTitle}</Heading>
            <View style={s.row}>
              <Text style={[s.th, { width: "40%", borderTopLeftRadius: 5 }]} />
              <Text style={[s.th, s.right, { width: "20%" }]}>Best</Text>
              <Text style={[s.th, s.right, { width: "20%" }]}>Expected</Text>
              <Text style={[s.th, s.right, { width: "20%", borderTopRightRadius: 5 }]}>Worst</Text>
            </View>
            {costRows.map(([label, fn, total]) => (
              <View key={label} style={[s.row, total ? { backgroundColor: c.orangeSoft } : {}]}>
                <Text style={[s.td, { width: "40%" }, total ? { fontFamily: "Helvetica-Bold" } : {}]}>{label}</Text>
                {(["best", "expected", "worst"] as const).map((k) => {
                  const n = fn(k);
                  return (
                    <Text
                      key={k}
                      style={[
                        s.td,
                        s.right,
                        { width: "20%" },
                        total ? { fontFamily: "Helvetica-Bold" } : {},
                        n !== null && n < 0 && total ? { color: c.stopText } : {},
                      ]}
                    >
                      {usd(n)}
                    </Text>
                  );
                })}
              </View>
            ))}
          </View>

          {/* the heading, the column titles and the first lines stay together: a table never starts alone at the foot of a page */}
          <View wrap={false}>
            <Heading>Repair estimate (expected case)</Heading>
            <View style={s.row}>
              <Text style={[s.th, { width: "38%" }]}>Part / service</Text>
              <Text style={[s.th, { width: "11%" }]}>Action</Text>
              <Text style={[s.th, { width: "13%" }]}>Confidence</Text>
              <Text style={[s.th, s.right, { width: "14%" }]}>Price</Text>
              <Text style={[s.th, s.right, { width: "12%" }]}>Body h</Text>
              <Text style={[s.th, s.right, { width: "12%" }]}>Paint h</Text>
            </View>
            {lines.slice(0, 3).map(repairRow)}
          </View>
          {lines.slice(3).map(repairRow)}
          <View style={[s.card, { marginTop: 8 }]} wrap={false}>
            <Text>
              <Text style={{ fontFamily: "Helvetica-Bold" }}>Total repair </Text>
              {`best ${usd(sc.best.repair)}   |   expected ${usd(sc.expected.repair)}   |   worst ${usd(sc.worst.repair)}   |   labor $${assumptions.laborRate}/h`}
            </Text>
          </View>

          {view.narrative ? (
            <>
              <Heading>Summary</Heading>
              {pdfText(view.narrative)
                .slice(0, 1400)
                .split(/\n+/)
                .map((t) => t.replace(/^\s*[-*]\s*/, "").trim())
                .filter(Boolean)
                .map((t) => (
                  <View key={t} style={s.bullet} wrap={false}>
                    <View style={s.dot} />
                    <Text style={{ flex: 1 }}>{t}</Text>
                  </View>
                ))}
            </>
          ) : null}

          {flags.length > 0 ? (
            <>
              <Heading>Risk flags</Heading>
              {flags.map((f) => {
                const fl = FLAG[f.level];
                return (
                  <View key={f.code} style={[s.row, { marginBottom: 6 }]} wrap={false}>
                    <View style={{ width: 54, paddingTop: 1 }}>
                      <Text style={[s.pill, { backgroundColor: fl.fill, color: fl.text, alignSelf: "flex-start" }]}>{fl.label}</Text>
                    </View>
                    <Text style={{ flex: 1 }}>
                      <Text style={{ fontFamily: "Helvetica-Bold" }}>{pdfText(f.title)}</Text>
                      <Text style={s.muted}>{`  ${pdfText(f.detail)}`}</Text>
                    </Text>
                  </View>
                );
              })}
            </>
          ) : null}

          {view.checklist.length > 0 ? (
            <>
              <Heading>Before you bid</Heading>
              {view.checklist.map((item) => (
                <View key={item} style={[s.row, { marginBottom: 4 }]} wrap={false}>
                  <View style={s.box} />
                  <Text style={{ flex: 1 }}>{pdfText(item)}</Text>
                </View>
              ))}
            </>
          ) : null}
        </View>

        <View fixed style={s.footer}>
          <Logo height={11} color={c.ink} />
          <Text style={{ width: 370, fontSize: 6.5, color: c.muted, marginLeft: 12 }}>
            Estimates only: not an appraisal, insurance estimate or guarantee. Verify fees, title rules and vehicle condition before bidding. Generated by
            FlagBid on {made}.
          </Text>
          <Text
            style={{ flexGrow: 1, textAlign: "right", fontSize: 7.5, color: c.muted }}
            render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
          />
        </View>
      </Page>
    </Document>
  );
}
