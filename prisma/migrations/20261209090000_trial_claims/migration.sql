-- One free trial per person. A phone number or email address that has had the free reports is remembered as a keyed hash, with no
-- foreign key to "User", so deleting an account does not give its phone number or email a second trial.
CREATE TYPE "TrialStatus" AS ENUM ('GRANTED', 'NEEDS_PHONE', 'USED');
CREATE TYPE "TrialClaimKind" AS ENUM ('PHONE', 'EMAIL');

ALTER TABLE "User" ADD COLUMN "trialStatus" "TrialStatus" NOT NULL DEFAULT 'GRANTED';

CREATE TABLE "TrialClaim" (
    "id" TEXT NOT NULL,
    "kind" "TrialClaimKind" NOT NULL,
    "hash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrialClaim_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TrialClaim_kind_hash_key" ON "TrialClaim"("kind", "hash");
CREATE INDEX "TrialClaim_userId_idx" ON "TrialClaim"("userId");

-- Deny by default, like every other table (see 20261122114400_enable_row_level_security): only the server reads or writes it.
ALTER TABLE "TrialClaim" ENABLE ROW LEVEL SECURITY;
