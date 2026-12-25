import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import * as icons from "@/components/icons";

const { VerdictFlag, ...rest } = icons;

describe("icons", () => {
  it.each(Object.entries(rest))("%s is a decorative 24-unit drawing with at most one dot", (_, Icon) => {
    const html = renderToStaticMarkup(createElement(Icon, { className: "size-4" }));
    expect(html).toContain('viewBox="0 0 24 24"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("size-4");
    expect(html.match(/--ic-dot/g)?.length ?? 0).toBeLessThanOrEqual(1);
  });

  it("the verdict's flag stands lower the worse the verdict is", () => {
    const height = (verdict: "GO" | "BE_CAUTIOUS" | "WALK_AWAY") =>
      Number(/translate\(8\.4 ([\d.]+)\)/.exec(renderToStaticMarkup(createElement(VerdictFlag, { verdict })))?.[1]);
    expect(height("GO")).toBeLessThan(height("BE_CAUTIOUS"));
    expect(height("BE_CAUTIOUS")).toBeLessThan(height("WALK_AWAY"));
  });
});
