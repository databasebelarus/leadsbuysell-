CREATE TABLE `seller_votes` (
  `voter_id` INTEGER NOT NULL,
  `seller_id` INTEGER NOT NULL,
  `positive` BOOLEAN NOT NULL,
  PRIMARY KEY (`voter_id`, `seller_id`),
  INDEX `seller_votes_seller_id_idx` (`seller_id`),
  CONSTRAINT `seller_votes_voter_id_fkey` FOREIGN KEY (`voter_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `seller_votes_seller_id_fkey` FOREIGN KEY (`seller_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
