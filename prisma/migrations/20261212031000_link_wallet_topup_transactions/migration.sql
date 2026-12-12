ALTER TABLE `wallet_transactions`
  ADD COLUMN `topup_id` VARCHAR(36) NULL,
  ADD UNIQUE INDEX `wallet_transactions_topup_id_key` (`topup_id`),
  ADD CONSTRAINT `wallet_transactions_topup_id_fkey`
    FOREIGN KEY (`topup_id`) REFERENCES `wallet_topups` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;
