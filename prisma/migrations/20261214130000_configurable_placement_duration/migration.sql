ALTER TABLE `paid_service_settings`
  ADD COLUMN `placement_duration_days` INT NOT NULL DEFAULT 10;

ALTER TABLE `paid_service_orders`
  ADD COLUMN `placement_duration_days` INT NOT NULL DEFAULT 10;

ALTER TABLE `wallet_transactions`
  ADD COLUMN `placement_duration_days` INT NULL;

UPDATE `wallet_transactions`
SET `placement_duration_days` = 10
WHERE `kind` = 'placement';
