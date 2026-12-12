CREATE TABLE `wallets` (
  `user_id` INTEGER NOT NULL,
  `balance_minor` INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `wallets_user_id_fkey` FOREIGN KEY (`user_id`)
    REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `wallet_topups` (
  `id` VARCHAR(36) NOT NULL,
  `user_id` INTEGER NOT NULL,
  `status` ENUM('creating', 'pending', 'paid', 'closed', 'review') NOT NULL DEFAULT 'creating',
  `amount_minor` INTEGER NOT NULL,
  `trade_id` VARCHAR(128) NULL,
  `actual_amount` VARCHAR(40) NULL,
  `receive_address` VARCHAR(128) NULL,
  `payment_url` VARCHAR(500) NULL,
  `expires_at` DATETIME(3) NULL,
  `paid_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `wallet_topups_trade_id_key` (`trade_id`),
  INDEX `wallet_topups_user_id_created_at_idx` (`user_id`, `created_at`),
  INDEX `wallet_topups_status_updated_at_idx` (`status`, `updated_at`),
  CONSTRAINT `wallet_topups_user_id_fkey` FOREIGN KEY (`user_id`)
    REFERENCES `wallets` (`user_id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `wallet_transactions` (
  `id` VARCHAR(36) NOT NULL,
  `user_id` INTEGER NOT NULL,
  `kind` ENUM('topup', 'placement', 'bump') NOT NULL,
  `amount_minor` INTEGER NOT NULL,
  `balance_after_minor` INTEGER NOT NULL,
  `listing_id` INTEGER NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `wallet_transactions_user_id_created_at_idx` (`user_id`, `created_at`),
  CONSTRAINT `wallet_transactions_user_id_fkey` FOREIGN KEY (`user_id`)
    REFERENCES `wallets` (`user_id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
