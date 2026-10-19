-- AlterTable
ALTER TABLE `LearningSession` ADD COLUMN `assignmentId` VARCHAR(30) NULL;

-- CreateTable
CREATE TABLE `Assignment` (
    `id` VARCHAR(30) NOT NULL,
    `teacherId` VARCHAR(30) NOT NULL,
    `topicId` VARCHAR(30) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `instructions` VARCHAR(2000) NULL,
    `targetCefrLevel` ENUM('PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2') NOT NULL,
    `dueAt` DATETIME(3) NULL,
    `maxRuns` INTEGER NOT NULL DEFAULT 1,
    `passPercent` INTEGER NULL,
    `status` ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `publishedAt` DATETIME(3) NULL,
    `archivedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Assignment_teacherId_status_createdAt_id_idx`(`teacherId`, `status`, `createdAt`, `id`),
    INDEX `Assignment_topicId_status_idx`(`topicId`, `status`),
    INDEX `Assignment_status_dueAt_id_idx`(`status`, `dueAt`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AssignmentClassroomTarget` (
    `assignmentId` VARCHAR(30) NOT NULL,
    `classroomId` VARCHAR(30) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AssignmentClassroomTarget_classroomId_assignmentId_idx`(`classroomId`, `assignmentId`),
    PRIMARY KEY (`assignmentId`, `classroomId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AssignmentStudentTarget` (
    `assignmentId` VARCHAR(30) NOT NULL,
    `studentId` VARCHAR(30) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AssignmentStudentTarget_studentId_assignmentId_idx`(`studentId`, `assignmentId`),
    PRIMARY KEY (`assignmentId`, `studentId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `LearningSession_assignmentId_userId_startedAt_id_idx` ON `LearningSession`(`assignmentId`, `userId`, `startedAt`, `id`);

-- AddForeignKey
ALTER TABLE `LearningSession` ADD CONSTRAINT `LearningSession_assignmentId_fkey` FOREIGN KEY (`assignmentId`) REFERENCES `Assignment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Assignment` ADD CONSTRAINT `Assignment_teacherId_fkey` FOREIGN KEY (`teacherId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Assignment` ADD CONSTRAINT `Assignment_topicId_fkey` FOREIGN KEY (`topicId`) REFERENCES `Topic`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AssignmentClassroomTarget` ADD CONSTRAINT `AssignmentClassroomTarget_assignmentId_fkey` FOREIGN KEY (`assignmentId`) REFERENCES `Assignment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AssignmentClassroomTarget` ADD CONSTRAINT `AssignmentClassroomTarget_classroomId_fkey` FOREIGN KEY (`classroomId`) REFERENCES `Classroom`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AssignmentStudentTarget` ADD CONSTRAINT `AssignmentStudentTarget_assignmentId_fkey` FOREIGN KEY (`assignmentId`) REFERENCES `Assignment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AssignmentStudentTarget` ADD CONSTRAINT `AssignmentStudentTarget_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

