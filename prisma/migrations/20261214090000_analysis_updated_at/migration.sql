-- When an analysis last moved. A run that is cut off (the server's time limit, a restart) never reports back, so without this
-- it would show "Running" for ever; a run with no sign of life for a while is now failed and its credit returned.
ALTER TABLE "Analysis" ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX "Analysis_status_updatedAt_idx" ON "Analysis"("status", "updatedAt");
