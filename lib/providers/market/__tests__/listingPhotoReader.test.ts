import { beforeEach, describe, expect, it, vi } from "vitest";

const net = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock("../../http", () => ({
  assertPublicUrl: async (raw: string) => {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.hostname === "127.0.0.1") throw new Error("Blocked");
    return u;
  },
  fetchWithTimeout: (...args: unknown[]) => net.fetch(...args),
}));
const cfg = vi.hoisted(() => ({ key: "bee-key" as string | undefined }));
vi.mock("@/lib/config/env", () => ({ env: () => ({ SCRAPINGBEE_API_KEY: cfg.key }) }));
const spend = vi.hoisted(() => ({ assert: vi.fn() }));
vi.mock("@/lib/security/spend", () => {
  class ScrapeCapError extends Error {}
  return { ScrapeCapError, assertScrapeBudget: spend.assert };
});

const { findListingPhoto } = await import("../listingPhoto");

const AD = "https://dealer.example/vdp/2017-audi-a4";
const page = (body: string, status = 200) => new Response(`<html><head>${body}</head><body></body></html>`, { status });
const og = (u: string) => `<meta property="og:image" content="${u}">`;
const opts = { anyHost: true, reader: true } as const;

/** Answers the dealer's own address with `direct`, and the reader's address with `reader`. */
function answer(direct: () => Response, reader?: () => Response) {
  net.fetch.mockImplementation(async (url: string) => {
    if (url.startsWith("https://app.scrapingbee.com/")) {
      if (!reader) throw new Error("the reader should not have been called");
      return reader();
    }
    return direct();
  });
}
const readerCalls = () => net.fetch.mock.calls.filter((c) => String(c[0]).startsWith("https://app.scrapingbee.com/"));

describe("the picture of an ad when the dealer's site turns the plain read away", () => {
  beforeEach(() => {
    net.fetch.mockReset();
    spend.assert.mockReset();
    spend.assert.mockResolvedValue(undefined);
    cfg.key = "bee-key";
  });

  it("uses the page's own picture and never calls the paid reader when the direct read works", async () => {
    answer(() => page(og("https://cdn.example/a.jpg")));
    expect(await findListingPhoto(AD, opts)).toEqual({ photo: "https://cdn.example/a.jpg", via: "page", why: null });
    expect(readerCalls()).toHaveLength(0);
  });

  it("asks the paid reader when the site answers 403, and takes the picture from what it returns", async () => {
    answer(
      () => new Response("Access Denied", { status: 403 }),
      () => page(og("https://cdn.example/b.jpg")),
    );
    expect(await findListingPhoto(AD, opts)).toEqual({ photo: "https://cdn.example/b.jpg", via: "reader", why: null });
    const [call] = readerCalls();
    const api = new URL(String(call?.[0]));
    expect(api.searchParams.get("url")).toBe(AD);
    // the cheap kind of call: the tags are in the first bytes, the page's scripts are not needed
    expect(api.searchParams.get("render_js")).toBe("false");
    expect(api.searchParams.get("premium_proxy")).toBe("true");
    expect(spend.assert).toHaveBeenCalledTimes(1);
  });

  it("asks the paid reader when a 200 answer is a bot-protection page or a bare stub", async () => {
    answer(
      () => page("<title>Just a moment...</title>"),
      () => page(og("https://cdn.example/c.jpg")),
    );
    expect((await findListingPhoto(AD, opts)).via).toBe("reader");
    net.fetch.mockReset();
    answer(
      () => page("<title>Loading</title>"),
      () => page(og("https://cdn.example/d.jpg")),
    );
    expect((await findListingPhoto(AD, opts)).photo).toBe("https://cdn.example/d.jpg");
  });

  it("does not pay for a page that was read fine and simply has no picture", async () => {
    answer(() => page('<title>Ad</title><meta property="og:title" content="Audi A4">'));
    expect(await findListingPhoto(AD, opts)).toEqual({ photo: null, via: null, why: "no-picture" });
    expect(readerCalls()).toHaveLength(0);
  });

  it("does nothing extra without the reader option or without a key", async () => {
    answer(() => new Response("no", { status: 403 }));
    expect(await findListingPhoto(AD, { anyHost: true })).toEqual({ photo: null, via: null, why: "page-unreadable" });
    expect(readerCalls()).toHaveLength(0);
    cfg.key = undefined;
    expect(await findListingPhoto(AD, opts)).toEqual({ photo: null, via: null, why: "reader-off" });
    expect(readerCalls()).toHaveLength(0);
  });

  it("says so when today's reader cap is used up, and when the reader fails too", async () => {
    answer(() => new Response("no", { status: 403 }));
    const { ScrapeCapError } = await import("@/lib/security/spend");
    spend.assert.mockRejectedValueOnce(new ScrapeCapError());
    expect((await findListingPhoto(AD, opts)).why).toBe("reader-capped");
    expect(readerCalls()).toHaveLength(0);

    answer(
      () => new Response("no", { status: 403 }),
      () => new Response("bad", { status: 500 }),
    );
    expect(await findListingPhoto(AD, opts)).toEqual({ photo: null, via: null, why: "reader-failed" });
  });

  it("never sends a private address or a plain-http link to the reader", async () => {
    answer(() => new Response("no", { status: 403 }));
    expect((await findListingPhoto("https://127.0.0.1/ad/1", opts)).photo).toBeNull();
    expect((await findListingPhoto("http://dealer.example/ad/1", opts)).photo).toBeNull();
    expect(readerCalls()).toHaveLength(0);
  });

  it("does not send a site outside the market list to the reader unless the caller vouched for the link", async () => {
    answer(() => new Response("no", { status: 403 }));
    expect((await findListingPhoto("https://example.com/ad/1", { reader: true })).photo).toBeNull();
    expect(readerCalls()).toHaveLength(0);
  });
});
