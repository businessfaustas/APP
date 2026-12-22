-- Why the buyer wants the car: RESELL (the profit target they already have) or PERSONAL (a fair price, only a small saving against a
-- clean car). Everyone starts on RESELL, so no saved figure and no report changes.
CREATE TYPE "BuyPurpose" AS ENUM ('RESELL', 'PERSONAL');
ALTER TABLE "UserSettings" ADD COLUMN "buyPurpose" "BuyPurpose" NOT NULL DEFAULT 'RESELL';
