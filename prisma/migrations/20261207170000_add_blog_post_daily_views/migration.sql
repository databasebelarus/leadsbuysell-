CREATE TABLE `blog_post_daily_views` (
  `post_id` INTEGER NOT NULL,
  `viewed_on` DATE NOT NULL,
  `visitor_hash` CHAR(64) NOT NULL,
  PRIMARY KEY (`post_id`, `viewed_on`, `visitor_hash`),
  CONSTRAINT `blog_post_daily_views_post_id_fkey` FOREIGN KEY (`post_id`) REFERENCES `blog_posts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
