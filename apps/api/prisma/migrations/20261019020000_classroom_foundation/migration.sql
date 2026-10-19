CREATE TABLE `Classroom` (
    `id` VARCHAR(30) NOT NULL,
    `teacherId` VARCHAR(30) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `description` VARCHAR(1000) NULL,
    `targetCefrLevel` ENUM('PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2') NULL,
    `status` ENUM('ACTIVE', 'ARCHIVED') NOT NULL DEFAULT 'ACTIVE',
    `archivedAt` DATETIME(3) NULL,
    `joinCodeHash` CHAR(64) NULL,
    `joinCodeEnabled` BOOLEAN NOT NULL DEFAULT false,
    `joinCodeExpiresAt` DATETIME(3) NULL,
    `joinCodeRotatedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Classroom_joinCodeHash_key`(`joinCodeHash`),
    INDEX `Classroom_teacherId_status_createdAt_id_idx`(`teacherId`, `status`, `createdAt`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ClassroomMembership` (
    `id` VARCHAR(30) NOT NULL,
    `classroomId` VARCHAR(30) NOT NULL,
    `studentId` VARCHAR(30) NOT NULL,
    `status` ENUM('ACTIVE', 'REMOVED') NOT NULL DEFAULT 'ACTIVE',
    `joinedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `removedAt` DATETIME(3) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ClassroomMembership_studentId_status_joinedAt_id_idx`(`studentId`, `status`, `joinedAt`, `id`),
    INDEX `ClassroomMembership_classroomId_status_joinedAt_id_idx`(`classroomId`, `status`, `joinedAt`, `id`),
    UNIQUE INDEX `ClassroomMembership_classroomId_studentId_key`(`classroomId`, `studentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `Classroom` ADD CONSTRAINT `Classroom_teacherId_fkey` FOREIGN KEY (`teacherId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `ClassroomMembership` ADD CONSTRAINT `ClassroomMembership_classroomId_fkey` FOREIGN KEY (`classroomId`) REFERENCES `Classroom`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `ClassroomMembership` ADD CONSTRAINT `ClassroomMembership_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
