CREATE TABLE `contact_reveals` (
  `user_id` INTEGER NOT NULL,
  `listing_id` INTEGER NOT NULL,
  `revealed_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`user_id`, `listing_id`),
  INDEX `contact_reveals_user_id_revealed_at_idx` (`user_id`, `revealed_at`),
  INDEX `contact_reveals_revealed_at_idx` (`revealed_at`),
  CONSTRAINT `contact_reveals_user_id_fkey`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `contact_reveal_ips` (
  `ip_hash` CHAR(64) NOT NULL,
  `listing_id` INTEGER NOT NULL,
  `revealed_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`ip_hash`, `listing_id`),
  INDEX `contact_reveal_ips_ip_hash_revealed_at_idx` (`ip_hash`, `revealed_at`),
  INDEX `contact_reveal_ips_revealed_at_idx` (`revealed_at`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `contact_reveal_ip_locks` (
  `ip_hash` CHAR(64) NOT NULL,
  `touched_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`ip_hash`),
  INDEX `contact_reveal_ip_locks_touched_at_idx` (`touched_at`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
