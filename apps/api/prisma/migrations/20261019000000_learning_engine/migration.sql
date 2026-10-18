CREATE TABLE `LearningSession` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `topicId` VARCHAR(30) NOT NULL,
    `targetCefrLevel` ENUM('PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2') NOT NULL,
    `status` ENUM('ACTIVE', 'COMPLETED', 'ABANDONED') NOT NULL DEFAULT 'ACTIVE',
    `activeKey` VARCHAR(80) NULL,
    `contentSnapshot` JSON NOT NULL,
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `completedAt` DATETIME(3) NULL,
    `lastActivityAt` DATETIME(3) NOT NULL,
    `completedActivities` INTEGER NOT NULL DEFAULT 0,
    `totalScore` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `LearningSession_activeKey_key`(`activeKey`),
    INDEX `LearningSession_userId_status_updatedAt_idx`(`userId`, `status`, `updatedAt`),
    INDEX `LearningSession_topicId_status_idx`(`topicId`, `status`),
    INDEX `LearningSession_userId_topicId_status_idx`(`userId`, `topicId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `LearningActivityAttempt` (
    `id` VARCHAR(30) NOT NULL,
    `sessionId` VARCHAR(30) NOT NULL,
    `activityType` ENUM('AUDIO_TO_WORD', 'WORD_TO_IMAGE', 'AUDIO_TO_IMAGE', 'FILL_IN', 'DICTATION') NOT NULL,
    `sequenceOrder` INTEGER NOT NULL,
    `attemptNumber` INTEGER NOT NULL,
    `status` ENUM('IN_PROGRESS', 'COMPLETED', 'ABANDONED') NOT NULL DEFAULT 'IN_PROGRESS',
    `activeKey` VARCHAR(64) NULL,
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `completedAt` DATETIME(3) NULL,
    `score` INTEGER NULL,
    `maxScore` INTEGER NULL,
    `correctCount` INTEGER NULL,
    `questionCount` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `LearningActivityAttempt_activeKey_key`(`activeKey`),
    INDEX `LearningActivityAttempt_sessionId_activityType_status_idx`(`sessionId`, `activityType`, `status`),
    INDEX `LearningActivityAttempt_sessionId_sequenceOrder_status_idx`(`sessionId`, `sequenceOrder`, `status`),
    UNIQUE INDEX `LearningActivityAttempt_sessionId_activityType_attemptNumber_key`(`sessionId`, `activityType`, `attemptNumber`),
    UNIQUE INDEX `LearningActivityAttempt_sessionId_sequenceOrder_attemptNumbe_key`(`sessionId`, `sequenceOrder`, `attemptNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `LearningQuestion` (
    `id` VARCHAR(30) NOT NULL,
    `activityAttemptId` VARCHAR(30) NOT NULL,
    `ordinal` INTEGER NOT NULL,
    `activityType` ENUM('AUDIO_TO_WORD', 'WORD_TO_IMAGE', 'AUDIO_TO_IMAGE', 'FILL_IN', 'DICTATION') NOT NULL,
    `senseId` VARCHAR(30) NOT NULL,
    `prompt` JSON NOT NULL,
    `answerKey` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LearningQuestion_activityAttemptId_ordinal_idx`(`activityAttemptId`, `ordinal`),
    INDEX `LearningQuestion_senseId_idx`(`senseId`),
    UNIQUE INDEX `LearningQuestion_activityAttemptId_ordinal_key`(`activityAttemptId`, `ordinal`),
    UNIQUE INDEX `LearningQuestion_id_activityAttemptId_key`(`id`, `activityAttemptId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `AnswerRecord` (
    `id` VARCHAR(30) NOT NULL,
    `questionId` VARCHAR(30) NOT NULL,
    `activityAttemptId` VARCHAR(30) NOT NULL,
    `responseNumber` INTEGER NOT NULL DEFAULT 1,
    `rawResponse` VARCHAR(500) NOT NULL,
    `normalizedResponse` VARCHAR(500) NOT NULL,
    `isCorrect` BOOLEAN NOT NULL,
    `responseTimeMs` INTEGER NULL,
    `audioReplayCount` INTEGER NULL,
    `submittedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AnswerRecord_activityAttemptId_submittedAt_idx`(`activityAttemptId`, `submittedAt`),
    INDEX `AnswerRecord_questionId_responseNumber_idx`(`questionId`, `responseNumber`),
    UNIQUE INDEX `AnswerRecord_questionId_responseNumber_key`(`questionId`, `responseNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `LearningSession` ADD CONSTRAINT `LearningSession_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `LearningSession` ADD CONSTRAINT `LearningSession_topicId_fkey` FOREIGN KEY (`topicId`) REFERENCES `Topic`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `LearningActivityAttempt` ADD CONSTRAINT `LearningActivityAttempt_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `LearningSession`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `LearningQuestion` ADD CONSTRAINT `LearningQuestion_activityAttemptId_fkey` FOREIGN KEY (`activityAttemptId`) REFERENCES `LearningActivityAttempt`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `LearningQuestion` ADD CONSTRAINT `LearningQuestion_senseId_fkey` FOREIGN KEY (`senseId`) REFERENCES `VocabularySense`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `AnswerRecord` ADD CONSTRAINT `AnswerRecord_questionId_activityAttemptId_fkey` FOREIGN KEY (`questionId`, `activityAttemptId`) REFERENCES `LearningQuestion`(`id`, `activityAttemptId`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `AnswerRecord` ADD CONSTRAINT `AnswerRecord_activityAttemptId_fkey` FOREIGN KEY (`activityAttemptId`) REFERENCES `LearningActivityAttempt`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `LearningActivityAttempt` ADD CONSTRAINT `LearningActivityAttempt_order_chk` CHECK ((`activityType` = 'AUDIO_TO_WORD' AND `sequenceOrder` = 1) OR (`activityType` = 'WORD_TO_IMAGE' AND `sequenceOrder` = 2) OR (`activityType` = 'AUDIO_TO_IMAGE' AND `sequenceOrder` = 3) OR (`activityType` = 'FILL_IN' AND `sequenceOrder` = 4) OR (`activityType` = 'DICTATION' AND `sequenceOrder` = 5));

ALTER TABLE `AnswerRecord` ADD CONSTRAINT `AnswerRecord_responseNumber_chk` CHECK (`responseNumber` BETWEEN 1 AND 5);
