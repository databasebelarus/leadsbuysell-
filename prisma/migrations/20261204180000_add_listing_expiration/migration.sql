ALTER TABLE `listings`
  ADD COLUMN `last_refreshed_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);

CREATE INDEX `listings_last_refreshed_at_idx`
  ON `listings` (`last_refreshed_at`);
