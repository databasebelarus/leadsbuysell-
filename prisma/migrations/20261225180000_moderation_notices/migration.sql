-- Уведомления о решении модерации: когда объявление одобрено или отклонено
-- и когда пользователь последний раз видел эти решения.
ALTER TABLE `listings`
  ADD COLUMN `moderated_at` DATETIME(3) NULL;

ALTER TABLE `users`
  ADD COLUMN `moderation_seen_at` DATETIME(3) NULL;

CREATE INDEX `listings_user_id_moderated_at_idx` ON `listings`(`user_id`, `moderated_at`);
