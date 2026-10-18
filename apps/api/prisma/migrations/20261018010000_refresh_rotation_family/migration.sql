-- Add rotation families without rewriting the previously delivered migration.
ALTER TABLE `RefreshTokenSession` ADD COLUMN `familyId` VARCHAR(36) NULL;

-- Existing sessions become independent families; this retains their revocation history.
UPDATE `RefreshTokenSession` SET `familyId` = `id` WHERE `familyId` IS NULL;
ALTER TABLE `RefreshTokenSession` MODIFY COLUMN `familyId` VARCHAR(36) NOT NULL;
CREATE INDEX `RefreshTokenSession_familyId_revokedAt_idx` ON `RefreshTokenSession`(`familyId`, `revokedAt`);
