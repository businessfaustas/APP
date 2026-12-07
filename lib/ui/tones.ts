/**
 * The accent tones: the brand indigo plus violet, cyan and pink (neighbours of it on the colour wheel) and the status colours
 * green and amber. They give tiles, icons and section accents some variety without leaving the palette. The class names are
 * written out in full on purpose: Tailwind finds classes by reading the source text, so they cannot be built from pieces.
 */
export type Tone = "indigo" | "violet" | "cyan" | "pink" | "amber" | "green" | "red";

/** A small tinted tile behind an icon. */
export const TONE_TILE: Record<Tone, string> = {
  indigo: "bg-primary/12 text-primary",
  violet: "bg-violet-soft text-violet",
  cyan: "bg-cyan-soft text-cyan",
  pink: "bg-pink-soft text-pink",
  amber: "bg-caution-soft text-caution",
  green: "bg-go-soft text-go",
  red: "bg-stop-soft text-stop",
};

/** Just the colour of an icon or a word. */
export const TONE_TEXT: Record<Tone, string> = {
  indigo: "text-primary",
  violet: "text-violet",
  cyan: "text-cyan",
  pink: "text-pink",
  amber: "text-caution",
  green: "text-go",
  red: "text-stop",
};

/** Sets `--t` (and the second icon colour) for everything inside; see `.tone-*` in globals.css. */
export const TONE_VARS: Record<Tone, string> = {
  indigo: "tone-indigo",
  violet: "tone-violet",
  cyan: "tone-cyan",
  pink: "tone-pink",
  amber: "tone-amber",
  green: "tone-green",
  red: "tone-indigo",
};

/** The colour of a small dot or bar. */
export const TONE_DOT: Record<Tone, string> = {
  indigo: "bg-primary",
  violet: "bg-violet",
  cyan: "bg-cyan",
  pink: "bg-pink",
  amber: "bg-caution",
  green: "bg-go",
  red: "bg-stop",
};

/** The order tones are handed out in when a list of cards gets one each. */
export const TONE_CYCLE: readonly Tone[] = ["indigo", "violet", "cyan", "pink", "amber", "green"];

export function toneAt(index: number): Tone {
  return TONE_CYCLE[index % TONE_CYCLE.length] ?? "indigo";
}
