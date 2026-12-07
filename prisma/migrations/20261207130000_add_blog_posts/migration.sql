CREATE TABLE `blog_posts` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `slug` VARCHAR(255) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `excerpt` TEXT NOT NULL,
  `content` LONGTEXT NOT NULL,
  `cover_image` VARCHAR(500) NULL,
  `niche_category_slug` VARCHAR(100) NULL,
  `meta_title` VARCHAR(255) NULL,
  `meta_description` VARCHAR(500) NULL,
  `faq_json` JSON NULL,
  `status` ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
  `reading_time_min` INTEGER NOT NULL DEFAULT 3,
  `published_at` DATETIME(3) NULL,
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  UNIQUE INDEX `blog_posts_slug_key` (`slug`),
  INDEX `blog_posts_status_published_at_idx` (`status`, `published_at`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
