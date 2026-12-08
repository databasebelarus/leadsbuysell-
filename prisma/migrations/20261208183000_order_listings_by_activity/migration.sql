ALTER TABLE `listings`
  ADD COLUMN `sort_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);

UPDATE `listings`
  SET `sort_at` = COALESCE(`bumped_at`, `created_at`);

CREATE INDEX `listings_status_paused_sort_at_id_idx`
  ON `listings` (`status`, `is_paused`, `sort_at`, `id`);
