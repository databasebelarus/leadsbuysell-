ALTER TABLE `listings`
  ADD COLUMN `bumped_at` DATETIME(3) NULL;

CREATE INDEX `listings_status_paused_bumped_at_created_at_idx`
  ON `listings` (`status`, `is_paused`, `bumped_at`, `created_at`);
