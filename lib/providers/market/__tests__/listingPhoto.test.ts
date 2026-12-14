import { describe, expect, it } from "vitest";

import { extractPageImage, isAllowedListingHost, listingPhotoUrl } from "../listingPhoto";

describe("which pages are read for a listing picture", () => {
  it("allows the market sites and their subdomains only", () => {
    expect(isAllowedListingHost("autoplius.lt")).toBe(true);
    expect(isAllowedListingHost("en.autoplius.lt")).toBe(true);
    expect(isAllowedListingHost("www.mobile.de")).toBe(true);
    expect(isAllowedListingHost("evil-autoplius.lt")).toBe(false);
    expect(isAllowedListingHost("autoplius.lt.evil.example")).toBe(false);
    expect(isAllowedListingHost("localhost")).toBe(false);
    expect(isAllowedListingHost("169.254.169.254")).toBe(false);
  });

  it("never contacts a host that is not on the list", async () => {
    expect(await listingPhotoUrl("https://example.com/ad/1")).toBeNull();
    expect(await listingPhotoUrl("http://autoplius.lt/ad/1")).toBeNull();
    expect(await listingPhotoUrl("https://127.0.0.1/ad/1")).toBeNull();
    expect(await listingPhotoUrl(null)).toBeNull();
  });
});

describe("the picture a page names", () => {
  const page = "https://autoplius.lt/skelbimai/bmw-m4-1.html";

  it("reads og:image in either attribute order, with entities decoded", () => {
    expect(extractPageImage('<head><meta property="og:image" content="https://cdn.example/a.jpg?x=1&amp;y=2"></head>', page)).toBe(
      "https://cdn.example/a.jpg?x=1&y=2",
    );
    expect(extractPageImage("<meta content='https://cdn.example/b.jpg' property='og:image'/>", page)).toBe("https://cdn.example/b.jpg");
  });

  it("falls back to twitter:image and resolves a relative path", () => {
    expect(extractPageImage('<meta name="twitter:image" content="/img/c.jpg">', page)).toBe("https://autoplius.lt/img/c.jpg");
  });

  it("prefers og:image over twitter:image", () => {
    expect(
      extractPageImage('<meta name="twitter:image" content="https://t.example/t.jpg"><meta property="og:image" content="https://o.example/o.jpg">', page),
    ).toBe("https://o.example/o.jpg");
  });

  it("refuses anything that is not a plain https picture", () => {
    expect(extractPageImage('<meta property="og:image" content="http://cdn.example/a.jpg">', page)).toBeNull();
    expect(extractPageImage('<meta property="og:image" content="javascript:alert(1)">', page)).toBeNull();
    expect(extractPageImage('<meta property="og:image" content="data:image/png;base64,AAAA">', page)).toBeNull();
    expect(extractPageImage('<meta property="og:image" content="https://user:pw@cdn.example/a.jpg">', page)).toBeNull();
    expect(extractPageImage("<head><title>no picture</title></head>", page)).toBeNull();
  });
});
