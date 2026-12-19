import { afterEach, describe, expect, it, vi } from "vitest";

import nextConfig from "../next.config";

type Rule = { source: string; has?: { type: string; value: string }[]; headers: { key: string; value: string }[] };
const rules = async (): Promise<Rule[]> => (await nextConfig.headers!()) as Rule[];
const vercelHostRule = (all: Rule[]) => all.find((r) => r.has?.some((h) => h.type === "host"));

afterEach(() => vi.unstubAllEnvs());

describe("keeping the temporary vercel.app address out of search results", () => {
  it("does nothing while the app's address is unset or is still the vercel.app one", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    expect(vercelHostRule(await rules())).toBeUndefined();
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://auctionpulse-ai.vercel.app");
    expect(vercelHostRule(await rules())).toBeUndefined();
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
    expect(vercelHostRule(await rules())).toBeUndefined();
  });

  it("marks every page on a vercel.app host noindex once the app has its own https domain", async () => {
    for (const address of ["https://flagbid.com", "https://flagbid.com/", "https://www.flagbid.com"]) {
      vi.stubEnv("NEXT_PUBLIC_APP_URL", address);
      const rule = vercelHostRule(await rules());
      expect(rule?.source).toBe("/:path*");
      expect(rule?.headers).toEqual([{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }]);
      const host = new RegExp(`^${rule?.has?.[0]?.value ?? "no-rule"}$`);
      expect(host.test("auctionpulse-ai.vercel.app")).toBe(true);
      expect(host.test("flagbid.com")).toBe(false);
      expect(host.test("www.flagbid.com")).toBe(false);
    }
  });
});
