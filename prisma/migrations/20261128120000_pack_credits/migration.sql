-- Credits bought in packs never expire, so they are counted apart from the plan's monthly allowance: a top-up to the allowance
-- only looks at the plan part (creditsRemaining - packCredits), and credits are spent from the plan part first.
ALTER TABLE "User" ADD COLUMN "packCredits" INTEGER NOT NULL DEFAULT 0;
