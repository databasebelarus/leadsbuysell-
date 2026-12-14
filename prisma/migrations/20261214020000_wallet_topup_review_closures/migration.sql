ALTER TABLE `wallet_topups`
  ADD COLUMN `review_event_version` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `payment_evidence` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `review_closed_at` DATETIME(3) NULL,
  ADD COLUMN `review_checked_at` DATETIME(3) NULL,
  ADD INDEX `wallet_topups_status_review_checked_at_idx` (`status`, `review_checked_at`);

CREATE TABLE `wallet_topup_review_closures` (
  `id` VARCHAR(36) NOT NULL,
  `topup_id` VARCHAR(36) NOT NULL,
  `admin_user_id` INTEGER NOT NULL,
  `gateway_trade_id` VARCHAR(20) NOT NULL,
  `gateway_expires_at` DATETIME(3) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `wallet_topup_review_closures_topup_id_idx` (`topup_id`),
  CONSTRAINT `wallet_topup_review_closures_topup_id_fkey`
    FOREIGN KEY (`topup_id`) REFERENCES `wallet_topups` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
