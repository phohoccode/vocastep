CREATE TABLE `ContentImportBatch` (
    `id` VARCHAR(30) NOT NULL,
    `ownerId` VARCHAR(30) NOT NULL,
    `createKey` VARCHAR(36) NOT NULL,
    `inputHash` CHAR(64) NOT NULL,
    `previewHash` CHAR(64) NOT NULL,
    `policyVersion` VARCHAR(30) NOT NULL DEFAULT 'text-import-v1',
    `revision` INTEGER NOT NULL DEFAULT 1,
    `status` ENUM('NEEDS_REVIEW', 'PREVIEW_READY', 'RUNNING', 'SUCCEEDED', 'PARTIAL_FAILED', 'FAILED') NOT NULL,
    `target` JSON NOT NULL,
    `sourceDeclaration` JSON NOT NULL,
    `topicId` VARCHAR(30) NULL,
    `createResponse` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ContentImportBatch_ownerId_status_createdAt_idx`(`ownerId`, `status`, `createdAt`),
    UNIQUE INDEX `ContentImportBatch_ownerId_createKey_key`(`ownerId`, `createKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ContentImportRow` (
    `id` VARCHAR(30) NOT NULL,
    `batchId` VARCHAR(30) NOT NULL,
    `clientRowId` VARCHAR(64) NOT NULL,
    `rowNumber` INTEGER NOT NULL,
    `candidate` JSON NOT NULL,
    `diagnostics` JSON NOT NULL,
    `status` ENUM('INVALID', 'NEEDS_REVIEW', 'READY', 'SKIPPED', 'QUEUED', 'COMMITTED_DRAFT', 'REUSED', 'FAILED') NOT NULL,
    `decision` JSON NULL,
    `result` JSON NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `retryable` BOOLEAN NOT NULL DEFAULT false,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ContentImportRow_batchId_clientRowId_idx`(`batchId`, `clientRowId`),
    INDEX `ContentImportRow_batchId_status_rowNumber_idx`(`batchId`, `status`, `rowNumber`),
    UNIQUE INDEX `ContentImportRow_batchId_rowNumber_key`(`batchId`, `rowNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ContentImportAction` (
    `id` VARCHAR(30) NOT NULL,
    `batchId` VARCHAR(30) NOT NULL,
    `operation` VARCHAR(10) NOT NULL,
    `key` VARCHAR(36) NOT NULL,
    `requestHash` CHAR(64) NOT NULL,
    `request` JSON NOT NULL,
    `response` JSON NULL,
    `leaseToken` VARCHAR(36) NOT NULL,
    `leaseUntil` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ContentImportAction_batchId_operation_key_key`(`batchId`, `operation`, `key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `ContentImportBatch` ADD CONSTRAINT `ContentImportBatch_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `ContentImportBatch` ADD CONSTRAINT `ContentImportBatch_topicId_fkey` FOREIGN KEY (`topicId`) REFERENCES `Topic`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `ContentImportRow` ADD CONSTRAINT `ContentImportRow_batchId_fkey` FOREIGN KEY (`batchId`) REFERENCES `ContentImportBatch`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `ContentImportAction` ADD CONSTRAINT `ContentImportAction_batchId_fkey` FOREIGN KEY (`batchId`) REFERENCES `ContentImportBatch`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
