-- What a repaired car sells for next to an undamaged one (the rebuilt-title percentage) now starts at 100% for everyone; it was 70%
-- for a resale in the US. The report, the calculator and the settings keep it locked behind a "Change value percentage" button.
-- New settings get 100%, and a saved 70% (the old starting point) moves to 100%. Reports already made keep the percentage stored in
-- their own settings snapshot, so none of their figures change.
ALTER TABLE "UserSettings" ALTER COLUMN "rebuiltFactorBps" SET DEFAULT 10000;
UPDATE "UserSettings" SET "rebuiltFactorBps" = 10000 WHERE "rebuiltFactorBps" = 7000;
