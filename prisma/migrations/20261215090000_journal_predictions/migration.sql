-- What the report forecast when a deal was logged (resale price and max bid), next to the estimated repair and profit that were
-- already kept, so the journal can compare every forecast with what happened.
ALTER TABLE "DealJournalEntry" ADD COLUMN "estimatedResale" INTEGER;
ALTER TABLE "DealJournalEntry" ADD COLUMN "estimatedMaxBid" INTEGER;
