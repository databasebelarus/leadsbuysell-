-- Срок жизни объявления без редактирования и поднятия (UP).
-- Значение по умолчанию 31 день повторяет прежнее поведение.
ALTER TABLE `paid_service_settings`
  ADD COLUMN `listing_lifetime_days` INT NOT NULL DEFAULT 31;
