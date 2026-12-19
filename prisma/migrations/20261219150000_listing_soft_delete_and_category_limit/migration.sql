-- Мягкое удаление объявлений: запись остаётся 30 дней в разделе «Удалённые».
ALTER TABLE `listings`
  ADD COLUMN `deleted_at` DATETIME(3) NULL;

CREATE INDEX `listings_deleted_at_idx` ON `listings`(`deleted_at`);

-- Лимит объявлений одного пользователя в одной категории.
ALTER TABLE `paid_service_settings`
  ADD COLUMN `listings_per_category_limit` INT NULL;
