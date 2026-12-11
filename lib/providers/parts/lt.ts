/**
 * The search words for a part in Lithuanian (isomorphic, no I/O). The estimator names parts in English ("Front bumper cover");
 * a Lithuanian shop is searched with the Lithuanian name plus the car's make and model, which are written the same way.
 * Side words (left, right) are left out: the shops' search matches loosely, and the titles are checked afterwards.
 * Returns null for something that is not a part (an alignment, an A/C recharge): nothing to look up in a parts shop.
 */
const RULES: [RegExp, string][] = [
  [/\b(alignment|recharge|calibration|programming|diagnos|labou?r|paint|refinish|blend|inspection)\b/i, ""],
  [/rear bumper|bumper cover rear/i, "galinis bamperis"],
  [/bumper (reinforcement|absorber|beam)/i, "bamperio sustiprinimas"],
  [/bumper/i, "priekinis bamperis"],
  [/head ?lamp|head ?light/i, "priekinis žibintas"],
  [/tail ?lamp|tail ?light|rear lamp/i, "galinis žibintas"],
  [/fog ?(lamp|light)/i, "rūko žibintas"],
  [/grille/i, "radiatoriaus grotelės"],
  [/\bhood\b|bonnet/i, "variklio dangtis"],
  [/fender|front wing/i, "priekinis sparnas"],
  [/quarter panel|rear wing/i, "galinis sparnas"],
  [/rear door/i, "galinės durys"],
  [/door (shell|skin|panel)|\bdoor\b/i, "priekinės durys"],
  [/door mirror|side mirror|mirror/i, "išorinis veidrodėlis"],
  [/windshield|windscreen|front glass/i, "priekinis stiklas"],
  [/radiator support|core support|front panel|slam panel/i, "priekinis panelis"],
  [/condenser/i, "kondicionieriaus radiatorius"],
  [/radiator/i, "vandens radiatorius"],
  [/cooling fan|fan assembly|fan shroud/i, "radiatoriaus ventiliatorius"],
  [/air ?bag/i, "oro pagalvė"],
  [/trunk lid|deck ?lid|tailgate|lift ?gate|boot lid/i, "bagažinės dangtis"],
  [/control arm|wishbone/i, "pakabos svirtis"],
  [/strut|shock/i, "amortizatorius"],
  [/wheel|rim\b/i, "ratlankis"],
  [/steering rack/i, "vairo kolonėlė"],
  [/intercooler/i, "tarpinis aušintuvas"],
  [/engine mount|motor mount/i, "variklio pagalvė"],
  [/hood latch|bonnet latch/i, "kapoto spyna"],
  [/sensor/i, "daviklis"],
];

export function ltPartQuery(partName: string): string | null {
  const name = partName.trim();
  if (!name) return null;
  for (const [re, lt] of RULES) {
    if (re.test(name)) return lt || null;
  }
  return null;
}

// First words that are only half of a model's name ("Model 3", "Grand Cherokee", "Land Cruiser").
const HALF_NAME = new Set(["model", "grand", "land", "range", "santa", "town", "great", "new"]);

/**
 * The model as a shop's search wants it: "M4 COMPETITION" → "M4", "A3 PREMIUM PLUS" → "A3", but "3 SERIES" and "MODEL 3" stay whole.
 * The auction's trim words make a shop's search find nothing.
 */
export function shopModel(model: string | null): string | null {
  const words = (model ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const first = words[0]!;
  const half = /^\d{1,2}$/.test(first) || first.length <= 1 || HALF_NAME.has(first.toLowerCase());
  return (half && words[1] ? `${first} ${words[1]}` : first).slice(0, 30);
}

/** "BMW M4 priekinis bamperis": the Lithuanian search text for a part on a car, or null when the part has no Lithuanian name here. */
export function ltSearchQuery(make: string | null, model: string | null, partName: string): string | null {
  const part = ltPartQuery(partName);
  if (!part) return null;
  return [make, shopModel(model), part]
    .filter((x): x is string => Boolean(x && x.trim()))
    .join(" ")
    .slice(0, 100);
}
