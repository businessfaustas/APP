-- A buyer whose country has no shared export profile can make an estimated one in the setup. It belongs to that buyer alone
-- (ownerUserId); the shared profiles seeded and managed by admins keep ownerUserId NULL.
ALTER TABLE "ExportProfile" ADD COLUMN "ownerUserId" TEXT;

CREATE INDEX "ExportProfile_ownerUserId_idx" ON "ExportProfile"("ownerUserId");

ALTER TABLE "ExportProfile" ADD CONSTRAINT "ExportProfile_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
