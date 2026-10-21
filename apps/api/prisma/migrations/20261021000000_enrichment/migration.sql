CREATE TABLE `EnrichmentSuggestion` (
    `id` VARCHAR(30) NOT NULL,
    `ownerId` VARCHAR(30) NOT NULL,
    `topicId` VARCHAR(30) NOT NULL,
    `entryId` VARCHAR(30) NOT NULL,
    `senseId` VARCHAR(30) NULL,
    `provider` VARCHAR(32) NOT NULL,
    `requestKey` VARCHAR(36) NOT NULL,
    `requestHash` CHAR(64) NOT NULL,
    `targetHash` CHAR(64) NOT NULL,
    `candidates` JSON NULL,
    `status` ENUM('FETCHING', 'CANDIDATES_AVAILABLE', 'NO_MATCH', 'FAILED', 'ACCEPTED', 'REJECTED') NOT NULL DEFAULT 'FETCHING',
    `revision` INTEGER NOT NULL DEFAULT 1,
    `failureCode` VARCHAR(40) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,

    INDEX `EnrichmentSuggestion_ownerId_topicId_entryId_createdAt_idx`(`ownerId`, `topicId`, `entryId`, `createdAt`),
    INDEX `EnrichmentSuggestion_status_expiresAt_idx`(`status`, `expiresAt`),
    UNIQUE INDEX `EnrichmentSuggestion_ownerId_requestKey_key`(`ownerId`, `requestKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `EnrichmentDecision` (
    `id` VARCHAR(30) NOT NULL,
    `suggestionId` VARCHAR(30) NOT NULL,
    `key` VARCHAR(36) NOT NULL,
    `requestHash` CHAR(64) NOT NULL,
    `provenance` JSON NOT NULL,
    `result` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `EnrichmentDecision_suggestionId_key_key`(`suggestionId`, `key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `EnrichmentSuggestion` ADD CONSTRAINT `EnrichmentSuggestion_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `EnrichmentSuggestion` ADD CONSTRAINT `EnrichmentSuggestion_topicId_fkey` FOREIGN KEY (`topicId`) REFERENCES `Topic`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `EnrichmentSuggestion` ADD CONSTRAINT `EnrichmentSuggestion_entryId_fkey` FOREIGN KEY (`entryId`) REFERENCES `VocabularyEntry`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `EnrichmentSuggestion` ADD CONSTRAINT `EnrichmentSuggestion_senseId_fkey` FOREIGN KEY (`senseId`) REFERENCES `VocabularySense`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `EnrichmentDecision` ADD CONSTRAINT `EnrichmentDecision_suggestionId_fkey` FOREIGN KEY (`suggestionId`) REFERENCES `EnrichmentSuggestion`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `VocabularyEntry` ADD COLUMN `syntheticOnly` BOOLEAN NOT NULL DEFAULT false;
