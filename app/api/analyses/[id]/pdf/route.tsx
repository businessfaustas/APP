import { renderToBuffer } from "@react-pdf/renderer";

import { applyAssumptionPatch, UserOverridesSchema, type UserOverrides } from "@/lib/analysis/overrides";
import { getAnalysisView, type AnalysisView } from "@/lib/analysis/view";
import { errorResponse, notFound, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/auth/session";
import { auctionHasEnded } from "@/lib/analysis/ended";
import { assumptionsFromSettings, buildCalc, runAnalysisCalc } from "@/lib/calc/build";
import { rationalPrice, scenariosAtBid } from "@/lib/calc/insights";
import { selfCheck } from "@/lib/calc/selfCheck";
import { resaleBasis } from "@/lib/pdf/basis";
import { loadPdfPhotos } from "@/lib/pdf/photos";
import { ReportPdf } from "@/lib/pdf/report";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/** The report's owner and a finished analysis, or the response to send instead. */
async function readyView(params: Ctx["params"]): Promise<{ view: AnalysisView } | { response: Response }> {
  const user = await getSessionUser();
  if (!user) return { response: unauthorized() };
  const { id } = await params;
  const view = await getAnalysisView(id, { userId: user.id });
  if (!view) return { response: notFound() };
  if (view.status !== "COMPLETED" || !view.base || !view.listing) return { response: errorResponse("The report isn't ready yet.", 409) };
  return { view };
}

/** The PDF for a finished report worked with these What-if choices (the saved ones, or what the buyer has on screen). */
async function pdfResponse(view: AnalysisView, overrides: UserOverrides): Promise<Response> {
  const base0 = view.base!;
  const listing = view.listing!;
  const assumptions = applyAssumptionPatch(assumptionsFromSettings(view.settings), overrides.assumptions);
  const lineItems = overrides.lineItems ?? base0.lineItems;
  const base = { ...base0, lineItems };
  const calc = runAnalysisCalc(base, assumptions);
  const built = buildCalc(base, assumptions);
  const photos = await loadPdfPhotos(view.photos);
  const rational = rationalPrice(built.input, built.settings, calc);
  // the report page draws its repair table from these two, so the PDF is given the same choices
  const shown: AnalysisView = { ...view, overrides: { assumptions: overrides.assumptions, lineItems: overrides.lineItems } };
  const buffer = await renderToBuffer(
    <ReportPdf
      view={shown}
      calc={calc}
      assumptions={assumptions}
      photos={photos}
      rational={rational}
      atPrice={calc.maxBid === null && rational.bid !== null ? scenariosAtBid(built.input, built.settings, calc, rational.bid) : null}
      ended={auctionHasEnded(listing)}
      audit={selfCheck(built.input, built.settings, calc)}
      basis={resaleBasis(built, assumptions, base0.destinationResale ? null : base0.destinationClean, calc.scenarios.expected.resale)}
    />,
  );
  const name =
    [listing.year, listing.make, listing.model, listing.lotNumber]
      .filter(Boolean)
      .join("-")
      .replace(/[^\w-]+/g, "_") || "report";
  return new Response(new Uint8Array(buffer), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${name}.pdf"`,
      "cache-control": "private, no-store",
    },
  });
}

/** The PDF of the report as it was last saved. */
export async function GET(_req: Request, { params }: Ctx) {
  const got = await readyView(params);
  if ("response" in got) return got.response;
  return pdfResponse(got.view, got.view.overrides);
}

/**
 * The PDF of the report as the buyer has it on screen right now: the page sends its current What-if choices (the clean market
 * value they typed, the rebuilt-title percentage, the repair lines), so a change that has not been saved with "Save to report"
 * still reaches the PDF. Nothing is stored.
 */
export async function POST(req: Request, { params }: Ctx) {
  const got = await readyView(params);
  if ("response" in got) return got.response;
  const body: unknown = await req.json().catch(() => null);
  const parsed = UserOverridesSchema.safeParse(body);
  if (!parsed.success) return errorResponse("The report settings could not be read.", 400);
  return pdfResponse(got.view, parsed.data);
}
