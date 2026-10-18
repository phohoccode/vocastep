-- Add editorial lifecycle/review metadata without changing existing content or review status.
ALTER TABLE `VocabularyEntry` ADD COLUMN `status` ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT';

ALTER TABLE `MediaAsset`
    ADD COLUMN `reviewedById` VARCHAR(30) NULL,
    ADD COLUMN `reviewedAt` DATETIME(3) NULL,
    ADD COLUMN `rejectionReason` VARCHAR(500) NULL;

CREATE INDEX `MediaAsset_reviewedById_reviewedAt_idx` ON `MediaAsset`(`reviewedById`, `reviewedAt`);

ALTER TABLE `MediaAsset` ADD CONSTRAINT `MediaAsset_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
