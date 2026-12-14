CREATE TABLE `telegram_moderation_notifications` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `listing_id` INTEGER NOT NULL,
  `resubmitted` BOOLEAN NOT NULL DEFAULT false,
  `status` ENUM('pending', 'sending', 'sent', 'failed', 'uncertain') NOT NULL DEFAULT 'pending',
  `next_attempt_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `error_code` INTEGER NULL,
  PRIMARY KEY (`id`),
  INDEX `telegram_moderation_status_attempt_idx` (`status`, `next_attempt_at`),
  INDEX `telegram_moderation_listing_id_idx` (`listing_id`),
  CONSTRAINT `telegram_moderation_notifications_listing_id_fkey`
    FOREIGN KEY (`listing_id`) REFERENCES `listings` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
