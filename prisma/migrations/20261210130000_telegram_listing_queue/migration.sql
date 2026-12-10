CREATE TABLE `telegram_listing_posts` (
  `listing_id` INTEGER NOT NULL,
  `status` ENUM('pending', 'sending', 'sent', 'failed', 'uncertain') NOT NULL DEFAULT 'pending',
  `next_attempt_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `message_id` INTEGER NULL,
  `error_code` INTEGER NULL,
  PRIMARY KEY (`listing_id`),
  INDEX `telegram_listing_posts_status_next_attempt_at_idx` (`status`, `next_attempt_at`),
  CONSTRAINT `telegram_listing_posts_listing_id_fkey` FOREIGN KEY (`listing_id`) REFERENCES `listings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
