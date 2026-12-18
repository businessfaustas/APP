import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { NumbersCheck } from "@/components/report/numbers-check";
import { calculate } from "@/lib/calc/calculator";
import { SELF_CHECK_KEYS, selfCheck } from "@/lib/calc/selfCheck";
import { REFERENCE_SETTINGS, referenceInput } from "@/lib/calc/__tests__/fixtures";
import { I18nProvider } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/locales";
import { getMessages, type Messages } from "@/lib/i18n/messages";

// the provider's `children` is typed as a required prop, which `createElement`'s extra arguments do not satisfy
const Provider = I18nProvider as unknown as ComponentType<{ locale: Locale; messages: Messages }>;

function render(locale: Locale, result: ReturnType<typeof selfCheck> | null) {
  return renderToStaticMarkup(createElement(Provider, { locale, messages: getMessages(locale) }, createElement(NumbersCheck, { result })));
}

const input = referenceInput();
const good = selfCheck(input, REFERENCE_SETTINGS, calculate(input, REFERENCE_SETTINGS));
const broken = (() => {
  const r = JSON.parse(JSON.stringify(calculate(input, REFERENCE_SETTINGS))) as ReturnType<typeof calculate>;
  r.maxBid = r.maxBid! + 25;
  return selfCheck(input, REFERENCE_SETTINGS, r);
})();

describe("NumbersCheck", () => {
  it("shows nothing while there is nothing to audit", () => {
    expect(render("en", null)).toBe("");
  });

  it("is one quiet line when everything reconciles, with every check listed and ticked", () => {
    const html = render("en", good);
    expect(html).toContain('data-testid="numbers-check"');
    expect(html).toContain('data-ok="true"');
    expect(html).toContain("Numbers reconciled: 17 checks passed");
    expect(html).not.toContain('role="alert"');
    for (const k of SELF_CHECK_KEYS) expect(html).toContain(`data-testid="numbers-check-${k}"`);
  });

  it("is a warning that says not to bid when a check fails, and names the failed check", () => {
    const html = render("en", broken);
    expect(html).toContain('role="alert"');
    expect(html).toContain('data-ok="false"');
    expect(html).toContain("These numbers did not reconcile");
    expect(html).toContain("Do not place a bid on this report");
    expect(html).toContain("The max bid is the highest bid that still reaches your profit target");
  });

  it("speaks Lithuanian, and every check has a label in both languages", () => {
    expect(render("lt", good)).toContain("Skaičiai sutikrinti: patikrinta 17");
    expect(render("lt", broken)).toContain("Šie skaičiai nesutapo");
    for (const locale of ["en", "lt"] as const) {
      const checks = (getMessages(locale).report as unknown as { check: Record<string, string> }).check;
      expect(Object.keys(checks).sort()).toEqual([...SELF_CHECK_KEYS].sort());
    }
  });
});
