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

describe("an ad of the user's own report, from any dealer's site", () => {
  it("still refuses anything that is not a public https address", async () => {
    const any = { anyHost: true };
    expect(await listingPhotoUrl("http://dealer.example/ad/1", any)).toBeNull();
    expect(await listingPhotoUrl("https://127.0.0.1/ad/1", any)).toBeNull();
    expect(await listingPhotoUrl("https://169.254.169.254/latest/meta-data", any)).toBeNull();
    expect(await listingPhotoUrl("https://localhost/x", any)).toBeNull();
    expect(await listingPhotoUrl("not a url", any)).toBeNull();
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

describe("pages that name their picture another way", () => {
  const page = "https://dealer.example/vdp/1";

  it("reads <link rel=image_src>", () => {
    expect(extractPageImage('<link rel="image_src" href="https://cdn.example/d.jpg">', page)).toBe("https://cdn.example/d.jpg");
  });

  it("reads the image of a schema.org Car block", () => {
    const html =
      '<script type="application/ld+json">{"@context":"https://schema.org","@type":"Car","name":"BMW M4","image":["https://cdn.example/e.jpg","https://cdn.example/f.jpg"]}</script>';
    expect(extractPageImage(html, page)).toBe("https://cdn.example/e.jpg");
  });

  it("finds the image inside an @graph, as an object with a url", () => {
    const html =
      '<script type="application/ld+json">{"@graph":[{"@type":"WebSite"},{"@type":"Product","image":{"@type":"ImageObject","url":"https://cdn.example/g.jpg"}}]}</script>';
    expect(extractPageImage(html, page)).toBe("https://cdn.example/g.jpg");
  });

  it("skips a block that is not JSON, and prefers og:image to all of these", () => {
    const html = '<script type="application/ld+json">{oops</script><meta property="og:image" content="https://cdn.example/og.jpg">';
    expect(extractPageImage(html, page)).toBe("https://cdn.example/og.jpg");
    expect(extractPageImage('<script type="application/ld+json">{oops</script>', page)).toBeNull();
  });

  it("refuses a picture that is not https", () => {
    expect(extractPageImage('<script type="application/ld+json">{"image":"http://cdn.example/h.jpg"}</script>', page)).toBeNull();
  });
});
