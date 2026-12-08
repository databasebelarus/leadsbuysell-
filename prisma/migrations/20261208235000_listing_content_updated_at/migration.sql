ALTER TABLE `listings`
  ADD COLUMN `content_updated_at` DATETIME(3) NULL;

ALTER TABLE `listings`
  MODIFY COLUMN `content_updated_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3);
