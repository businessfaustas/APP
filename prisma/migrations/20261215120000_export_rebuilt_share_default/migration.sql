-- The rebuilt-title share (what a repaired car sells for next to an undamaged one) was forced to 100% for every export: the saved
-- value, the report's snapshot and What-if values were all ignored. It is a starting point again (100% for an export, adjustable),
-- so the stored values are set to what the app has been showing, and every existing report keeps its numbers.
UPDATE "UserSettings" SET "rebuiltFactorBps" = 10000 WHERE "exitStrategy" = 'EXPORT' AND "rebuiltFactorBps" <> 10000;

UPDATE "Analysis"
SET "settingsSnapshot" = jsonb_set("settingsSnapshot", '{rebuiltFactorBps}', '10000')
WHERE "settingsSnapshot"->>'exitStrategy' = 'EXPORT' AND "settingsSnapshot" ? 'rebuiltFactorBps' AND ("settingsSnapshot"->>'rebuiltFactorBps')::int <> 10000;

-- A share typed under What if? was ignored for an export too. A report that is an export by its snapshot loses it (the snapshot's 100%
-- applies); one that was switched to an export there gets 100% written in, so each shows the same figure as before.
UPDATE "Analysis"
SET "userOverrides" = jsonb_set("userOverrides", '{assumptions,rebuiltFactorBps}', '10000')
WHERE "userOverrides" #>> '{assumptions,exitStrategy}' = 'EXPORT' AND "settingsSnapshot"->>'exitStrategy' <> 'EXPORT';

UPDATE "Analysis"
SET "userOverrides" = "userOverrides" #- '{assumptions,rebuiltFactorBps}'
WHERE "userOverrides" #> '{assumptions,rebuiltFactorBps}' IS NOT NULL
  AND "settingsSnapshot"->>'exitStrategy' = 'EXPORT'
  AND COALESCE("userOverrides" #>> '{assumptions,exitStrategy}', 'EXPORT') = 'EXPORT';
