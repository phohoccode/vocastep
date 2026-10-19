-- Additive S3-compatible media metadata and owner-scoped upload intents.
ALTER TABLE `MediaAsset`
  ADD COLUMN `storageProvider` VARCHAR(20) NULL,
  ADD COLUMN `storageScope` CHAR(64) NULL,
  ADD COLUMN `byteSize` INT NULL,
  ADD COLUMN `sha256` CHAR(64) NULL;

CREATE TABLE `MediaUploadIntent` (
  `id` VARCHAR(30) NOT NULL,
  `createdById` VARCHAR(30) NOT NULL,
  `requestId` VARCHAR(36) NOT NULL,
  `assetId` VARCHAR(30) NOT NULL,
  `pendingKey` VARCHAR(100) NOT NULL,
  `verifiedKey` VARCHAR(100) NOT NULL,
  `storageScope` CHAR(64) NOT NULL,
  `type` ENUM('IMAGE', 'AUDIO') NOT NULL,
  `mimeType` VARCHAR(120) NOT NULL,
  `byteSize` INT NOT NULL,
  `sha256` CHAR(64) NOT NULL,
  `metadata` JSON NOT NULL,
  `expiresAt` DATETIME(3) NOT NULL,
  `finalizedAt` DATETIME(3) NULL,
  `cancelledAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `MediaUploadIntent_assetId_key`(`assetId`),
  UNIQUE INDEX `MediaUploadIntent_pendingKey_key`(`pendingKey`),
  UNIQUE INDEX `MediaUploadIntent_verifiedKey_key`(`verifiedKey`),
  INDEX `MediaUploadIntent_createdById_expiresAt_idx`(`createdById`, `expiresAt`),
  UNIQUE INDEX `MediaUploadIntent_createdById_requestId_key`(`createdById`, `requestId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `MediaUploadIntent`
  ADD CONSTRAINT `MediaUploadIntent_createdById_fkey`
  FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
