/** Whether a lot's auction is over: said so by the page or the person, or its sale date has passed (the report's header already counts it as ended then). */
export function auctionHasEnded(
  listing: { auctionEnded?: boolean | null; saleDate?: Date | string | null } | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!listing) return false;
  if (listing.auctionEnded) return true;
  if (!listing.saleDate) return false;
  const sale = new Date(listing.saleDate).getTime();
  return Number.isFinite(sale) && sale <= now.getTime();
}
