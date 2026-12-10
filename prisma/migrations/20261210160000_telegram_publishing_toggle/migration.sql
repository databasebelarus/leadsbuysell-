CREATE TABLE `telegram_publishing_settings` (
  `id` INTEGER NOT NULL,
  `enabled` BOOLEAN NOT NULL DEFAULT true,
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `telegram_publishing_settings` (`id`, `enabled`) VALUES (1, true);
