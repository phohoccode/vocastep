-- Additive topic orchestration; no content/media mutation.
CREATE TABLE `MediaAutoRun` (
    `id` VARCHAR(30) NOT NULL,
    `ownerId` VARCHAR(30) NOT NULL,
    `topicId` VARCHAR(30) NOT NULL,
    `requestKey` CHAR(36) NOT NULL,
    `inputHash` CHAR(64) NOT NULL,
    `revision` CHAR(64) NOT NULL,
    `options` JSON NOT NULL,
    `leaseToken` CHAR(36) NULL,
    `leaseUntil` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `MediaAutoRun_ownerId_createdAt_idx`(`ownerId`, `createdAt`),
    INDEX `MediaAutoRun_topicId_idx`(`topicId`),
    UNIQUE INDEX `MediaAutoRun_ownerId_requestKey_key`(`ownerId`, `requestKey`),
    UNIQUE INDEX `MediaAutoRun_ownerId_inputHash_key`(`ownerId`, `inputHash`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `MediaAutoItem` (
    `id` VARCHAR(30) NOT NULL,
    `runId` VARCHAR(30) NOT NULL,
    `ordinal` INTEGER NOT NULL,
    `type` ENUM('IMAGE', 'AUDIO') NOT NULL,
    `targetId` VARCHAR(30) NOT NULL,
    `snapshot` JSON NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    `result` JSON NOT NULL,
    `operationKey` CHAR(36) NOT NULL,
    `operationId` VARCHAR(30) NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `errorCode` VARCHAR(60) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `MediaAutoItem_operationKey_key`(`operationKey`),
    INDEX `MediaAutoItem_runId_status_ordinal_idx`(`runId`, `status`, `ordinal`),
    UNIQUE INDEX `MediaAutoItem_runId_type_targetId_key`(`runId`, `type`, `targetId`),
    UNIQUE INDEX `MediaAutoItem_runId_ordinal_key`(`runId`, `ordinal`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `MediaAutoAttachment` (
    `id` VARCHAR(30) NOT NULL,
    `runId` VARCHAR(30) NOT NULL,
    `ownerId` VARCHAR(30) NOT NULL,
    `requestKey` CHAR(36) NOT NULL,
    `inputHash` CHAR(64) NOT NULL,
    `result` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `MediaAutoAttachment_runId_idx`(`runId`),
    UNIQUE INDEX `MediaAutoAttachment_ownerId_requestKey_key`(`ownerId`, `requestKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `MediaAutoItem` ADD CONSTRAINT `MediaAutoItem_runId_fkey` FOREIGN KEY (`runId`) REFERENCES `MediaAutoRun`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `MediaAutoAttachment` ADD CONSTRAINT `MediaAutoAttachment_runId_fkey` FOREIGN KEY (`runId`) REFERENCES `MediaAutoRun`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
