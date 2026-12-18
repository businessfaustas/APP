import { describe, expect, it } from "vitest";

import { pdfText } from "@/lib/pdf/report";

/** The built-in PDF font draws Western European letters only, so anything else is turned into plain text instead of a box. */
describe("text for the PDF report", () => {
  it("keeps plain text and Western European letters as they are", () => {
    expect(pdfText("2019 AUDI A3 Premium 2.0T quattro")).toBe("2019 AUDI A3 Premium 2.0T quattro");
    expect(pdfText("Citroën Düsseldorf Ñandú")).toBe("Citroën Düsseldorf Ñandú");
  });

  it("turns typographic marks into their ASCII form", () => {
    expect(pdfText("worst case −$791 – best case $4,379 — “quoted” it’s…")).toBe('worst case -$791 - best case $4,379 - "quoted" it\'s...');
    expect(pdfText("a → b • c ≥ d ≈ e × f\u00a0g")).toBe("a -> b - c >= d ~ e x f g");
  });

  it("drops the accents of letters the font does not have (Lithuanian, Polish) instead of printing a box", () => {
    expect(pdfText("Žemaitija, Šiauliai, Ūkininkų, Łódź")).toBe("Zemaitija, Siauliai, Ukininku, Lódz");
  });

  it("is safe on nothing", () => {
    expect(pdfText(null)).toBe("");
    expect(pdfText(undefined)).toBe("");
    expect(pdfText("")).toBe("");
  });
});
