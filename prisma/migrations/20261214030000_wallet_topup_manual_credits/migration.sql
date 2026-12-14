CREATE TABLE `wallet_topup_manual_credits` (
  `id` VARCHAR(36) NOT NULL,
  `topup_id` VARCHAR(36) NOT NULL,
  `admin_user_id` INTEGER NOT NULL,
  `network` VARCHAR(20) NOT NULL,
  `transaction_hash` VARCHAR(128) NOT NULL,
  `transaction_key` CHAR(64) NOT NULL,
  `gateway_trade_id` VARCHAR(20) NOT NULL,
  `gateway_status` INTEGER NOT NULL,
  `gateway_status_detail` VARCHAR(32) NULL,
  `gateway_payment_amount` VARCHAR(40) NOT NULL,
  `gateway_receive_address` VARCHAR(128) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `wallet_topup_manual_credits_topup_id_key` (`topup_id`),
  UNIQUE INDEX `wallet_topup_manual_credits_transaction_key_key` (`transaction_key`),
  CONSTRAINT `wallet_topup_manual_credits_topup_id_fkey`
    FOREIGN KEY (`topup_id`) REFERENCES `wallet_topups` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
