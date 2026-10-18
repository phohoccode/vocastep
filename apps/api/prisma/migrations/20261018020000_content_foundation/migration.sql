CREATE TABLE `Topic` (
    `id` VARCHAR(30) NOT NULL,
    `slug` VARCHAR(120) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `description` VARCHAR(500) NULL,
    `cefrLevel` ENUM('PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2') NOT NULL,
    `displayOrder` INTEGER NOT NULL DEFAULT 0,
    `status` ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `publishedAt` DATETIME(3) NULL,
    `coverMediaId` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Topic_slug_key`(`slug`),
    INDEX `Topic_cefrLevel_status_displayOrder_idx`(`cefrLevel`, `status`, `displayOrder`),
    INDEX `Topic_status_title_id_idx`(`status`, `title`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `VocabularyEntry` (
    `id` VARCHAR(30) NOT NULL,
    `headword` VARCHAR(255) NOT NULL,
    `normalizedHeadword` VARCHAR(255) NOT NULL,
    `ipa` VARCHAR(120) NULL,
    `pronunciationAudioId` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `VocabularyEntry_normalizedHeadword_key`(`normalizedHeadword`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `VocabularySense` (
    `id` VARCHAR(30) NOT NULL,
    `entryId` VARCHAR(30) NOT NULL,
    `meaningVi` VARCHAR(255) NOT NULL,
    `definitionEn` VARCHAR(500) NULL,
    `partOfSpeech` VARCHAR(60) NULL,
    `exampleSentence` VARCHAR(500) NULL,
    `exampleTranslationVi` VARCHAR(500) NULL,
    `cefrLevel` ENUM('PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2') NOT NULL,
    `status` ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `imageMediaId` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `VocabularySense_cefrLevel_status_idx`(`cefrLevel`, `status`),
    INDEX `VocabularySense_entryId_status_idx`(`entryId`, `status`),
    UNIQUE INDEX `VocabularySense_entryId_cefrLevel_meaningVi_key`(`entryId`, `cefrLevel`, `meaningVi`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `TopicVocabulary` (
    `topicId` VARCHAR(30) NOT NULL,
    `vocabularySenseId` VARCHAR(30) NOT NULL,
    `displayOrder` INTEGER NOT NULL DEFAULT 0,
    `note` VARCHAR(255) NULL,

    INDEX `TopicVocabulary_vocabularySenseId_displayOrder_idx`(`vocabularySenseId`, `displayOrder`),
    UNIQUE INDEX `TopicVocabulary_topicId_displayOrder_key`(`topicId`, `displayOrder`),
    PRIMARY KEY (`topicId`, `vocabularySenseId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `MediaAsset` (
    `id` VARCHAR(30) NOT NULL,
    `type` ENUM('IMAGE', 'AUDIO') NOT NULL,
    `status` ENUM('DRAFT', 'APPROVED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `publicUrl` VARCHAR(2048) NULL,
    `storageKey` VARCHAR(512) NULL,
    `mimeType` VARCHAR(120) NULL,
    `altText` VARCHAR(255) NULL,
    `locale` VARCHAR(20) NULL,
    `accent` VARCHAR(60) NULL,
    `source` VARCHAR(255) NULL,
    `attribution` VARCHAR(500) NULL,
    `license` VARCHAR(120) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `MediaAsset_type_status_idx`(`type`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `Topic` ADD CONSTRAINT `Topic_coverMediaId_fkey` FOREIGN KEY (`coverMediaId`) REFERENCES `MediaAsset`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `VocabularyEntry` ADD CONSTRAINT `VocabularyEntry_pronunciationAudioId_fkey` FOREIGN KEY (`pronunciationAudioId`) REFERENCES `MediaAsset`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `VocabularySense` ADD CONSTRAINT `VocabularySense_entryId_fkey` FOREIGN KEY (`entryId`) REFERENCES `VocabularyEntry`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `VocabularySense` ADD CONSTRAINT `VocabularySense_imageMediaId_fkey` FOREIGN KEY (`imageMediaId`) REFERENCES `MediaAsset`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `TopicVocabulary` ADD CONSTRAINT `TopicVocabulary_topicId_fkey` FOREIGN KEY (`topicId`) REFERENCES `Topic`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `TopicVocabulary` ADD CONSTRAINT `TopicVocabulary_vocabularySenseId_fkey` FOREIGN KEY (`vocabularySenseId`) REFERENCES `VocabularySense`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
