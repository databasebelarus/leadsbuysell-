CREATE TABLE `user_reports` (
  `id` VARCHAR(36) NOT NULL,
  `reporter_id` INTEGER NOT NULL,
  `reported_id` INTEGER NOT NULL,
  `subject` VARCHAR(100) NOT NULL,
  `text` TEXT NOT NULL,
  `status` ENUM('open', 'resolved', 'rejected') NOT NULL DEFAULT 'open',
  `resolved_at` DATETIME(3) NULL,
  `resolved_by_id` INTEGER NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `user_reports_reporter_id_created_at_idx` (`reporter_id`, `created_at`),
  INDEX `user_reports_reported_id_created_at_idx` (`reported_id`, `created_at`),
  INDEX `user_reports_status_created_at_idx` (`status`, `created_at`),
  CONSTRAINT `user_reports_reporter_id_fkey`
    FOREIGN KEY (`reporter_id`) REFERENCES `users` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `user_reports_reported_id_fkey`
    FOREIGN KEY (`reported_id`) REFERENCES `users` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `user_reports_resolved_by_id_fkey`
    FOREIGN KEY (`resolved_by_id`) REFERENCES `users` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
