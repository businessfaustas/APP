import { describe, expect, it } from "vitest";

import { heuristicExtract } from "../heuristicExtract";
import { finalizeListing } from "../normalize";

/** The text of a Copart lot page whose sale is over: the details stay, the price does not. */
const ENDED_LOT = `
2016 BMW 228 XI SULEV
Run and Drive
VIN: WBA1G9C57GV******  Lot number: 63208946  Lane/Item: A/6
Sale name: NJ - GLASSBORO EAST   Location: NJ - GLASSBORO EAST
Engine starts Copart verified that the engine starts.
Sale ended
You haven't bid · Sold
Find similar vehicles
Seller: USAA
Title code: NJ - Certificate Of Title
Odometer: 54,970 mi Actual
Primary damage: Front End
Secondary damage: Side
Estimated retail value: $16,284.00 USD
Cylinders: 4
Color: Blue
Has key: Yes
Engine type: 2.0L 4
Transmission: Automatic
`;

describe("an auction that already ended", () => {
  it("is recognised from the lot page's own text, and the details are still read", () => {
    const l = finalizeListing(heuristicExtract(ENDED_LOT), "PARSER");
    expect(l.auctionEnded).toBe(true);
    expect(l.odometer).toBe(54970);
    expect(l.primaryDamage).toBe("FRONT END");
    expect(l.listedRetailValue).toBe(16284);
    // "Run and Drive" is a badge on a line of its own, and the key line reads "Has key"
    expect(l.runCondition).toBe("RUNS_AND_DRIVES");
    expect(l.hasKeys).toBe(true);
    // no price is shown once it sold, so there is no bid to compare with
    expect(l.currentBid).toBeNull();
  });

  it("is not guessed for a lot that is still running", () => {
    const live = ENDED_LOT.replace("Sale ended", "Current bid: $1,850").replace("You haven't bid · Sold", "Time left: 2d 4h");
    expect(finalizeListing(heuristicExtract(live), "PARSER").auctionEnded).toBeUndefined();
  });

  it("is kept when the person says so, with the price it sold for as the bid", () => {
    const l = finalizeListing({ year: 2016, make: "BMW", model: "228", primaryDamage: "FRONT END", currentBid: 3400, auctionEnded: true }, "MANUAL");
    expect(l.auctionEnded).toBe(true);
    expect(l.currentBid).toBe(3400);
  });
});
