/**
 * Which parts shops are read for part prices, and in which countries (pure: no I/O, so env.ts and the tests can use it).
 *
 * These shops have no public price feed, so their search pages are read the way a browser reads them (see shops.ts).
 * The three the owner asked for are on by default; more can be added without code:
 *   PARTS_SHOPS        unset  → the default shops plus any in PARTS_SHOPS_EXTRA
 *                      "off"  → no shops
 *                      "rrr,xdalys,autodoc"  → exactly these (ids of built-in or extra shops)
 *   PARTS_SHOPS_EXTRA  JSON array: [{"id":"mano-dalys","name":"ManoDalys.lt","home":"https://manodalys.lt/",
 *                      "searchUrl":"https://manodalys.lt/paieska?q={q}","condition":"USED","countries":["LT"]}]
 */
import { z } from "zod";

export interface PartsShop {
  id: string;
  /** As shown to the buyer on the report ("rrr.lt"). */
  name: string;
  /** The shop's front page; its search form is looked up here when no searchUrl is given. */
  home: string;
  /** A search address with {q} where the search words go; skips the lookup of the search form. */
  searchUrl?: string;
  /** What the shop sells: MIXED reads each listing's own condition (and says used when it doesn't say). */
  condition: "NEW" | "USED" | "MIXED";
  /** Destination countries (ISO 3166-1 alpha-2) whose repairs this shop prices. */
  countries: string[];
}

const BALTICS = ["LT", "LV", "EE"];

export const BUILT_IN_SHOPS: PartsShop[] = [
  { id: "rrr", name: "rrr.lt", home: "https://rrr.lt/", condition: "USED", countries: BALTICS },
  { id: "xdalys", name: "Xdalys.lt", home: "https://www.xdalys.lt/", condition: "MIXED", countries: BALTICS },
  { id: "webautoparts", name: "WebAutoParts.lt", home: "https://webautoparts.lt/", condition: "NEW", countries: BALTICS },
  { id: "autodoc", name: "Autodoc.lt", home: "https://www.autodoc.lt/", condition: "NEW", countries: BALTICS },
];

const DEFAULT_ON = ["rrr", "xdalys", "webautoparts"];

const ExtraShopSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,24}$/),
  name: z.string().min(2).max(40),
  home: z.string().url().startsWith("https://"),
  searchUrl: z
    .string()
    .url()
    .startsWith("https://")
    .refine((u) => u.includes("{q}"))
    .optional(),
  condition: z.enum(["NEW", "USED", "MIXED"]).default("MIXED"),
  countries: z.array(z.string().length(2).toUpperCase()).min(1).default(BALTICS),
});

export function parseExtraShops(raw: string | undefined): PartsShop[] {
  if (!raw?.trim()) return [];
  try {
    const parsed = z.array(ExtraShopSchema).max(10).safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

/** The shops that are switched on, from the PARTS_SHOPS and PARTS_SHOPS_EXTRA settings. */
export function parseShops(shops: string | undefined, extra: string | undefined): PartsShop[] {
  const setting = shops?.trim().toLowerCase() ?? "";
  if (["off", "false", "none", "0"].includes(setting)) return [];
  const extras = parseExtraShops(extra);
  const known = [...BUILT_IN_SHOPS, ...extras.filter((x) => !BUILT_IN_SHOPS.some((b) => b.id === x.id))];
  if (!setting || setting === "default") return known.filter((s) => DEFAULT_ON.includes(s.id) || extras.some((x) => x.id === s.id));
  if (setting === "all") return known;
  const wanted = setting.split(/[\s,;]+/).filter(Boolean);
  return known.filter((s) => wanted.includes(s.id));
}
