-- Add nullable provenance: existing assets retain their editorial review contract.
ALTER TABLE `MediaAsset` ADD COLUMN `enrichmentProvenance` JSON NULL;

-- Operational reservations are separate from editorial approval and publication.
CREATE TABLE `MediaEnrichmentOperation` (
    `id` VARCHAR(30) NOT NULL,
    `ownerId` VARCHAR(30) NOT NULL,
    `requestKey` CHAR(36) NOT NULL,
    `inputHash` CHAR(64) NOT NULL,
    `kind` VARCHAR(10) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'RUNNING',
    `input` JSON NOT NULL,
    `uploadRequest` CHAR(36) NOT NULL,
    `mediaId` VARCHAR(30) NULL,
    `characters` INTEGER NOT NULL DEFAULT 0,
    `errorCode` VARCHAR(60) NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `MediaEnrichmentOperation_uploadRequest_key`(`uploadRequest`),
    UNIQUE INDEX `MediaEnrichmentOperation_mediaId_key`(`mediaId`),
    INDEX `MediaEnrichmentOperation_createdAt_idx`(`createdAt`),
    INDEX `MediaEnrichmentOperation_ownerId_createdAt_idx`(`ownerId`, `createdAt`),
    INDEX `MediaEnrichmentOperation_status_expiresAt_idx`(`status`, `expiresAt`),
    UNIQUE INDEX `MediaEnrichmentOperation_ownerId_requestKey_key`(`ownerId`, `requestKey`),
    UNIQUE INDEX `MediaEnrichmentOperation_ownerId_inputHash_key`(`ownerId`, `inputHash`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `MediaEnrichmentOperation` ADD CONSTRAINT `MediaEnrichmentOperation_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `MediaEnrichmentOperation` ADD CONSTRAINT `MediaEnrichmentOperation_mediaId_fkey` FOREIGN KEY (`mediaId`) REFERENCES `MediaAsset`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
