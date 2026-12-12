CREATE TABLE `paid_service_settings` (
  `id` INTEGER NOT NULL,
  `currency` VARCHAR(3) NOT NULL DEFAULT 'USD',
  `placement_price_minor` INTEGER NULL,
  `bump_price_minor` INTEGER NULL,
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `listings`
  ADD COLUMN `paid_placement_until` DATETIME(3) NULL,
  ADD COLUMN `paid_placement_paused_at` DATETIME(3) NULL;

CREATE TABLE `paid_service_orders` (
  `id` VARCHAR(36) NOT NULL,
  `user_id` INTEGER NOT NULL,
  `listing_id` INTEGER NOT NULL,
  `service` ENUM('placement', 'bump') NOT NULL,
  `status` ENUM('creating', 'pending', 'paid', 'closed', 'review') NOT NULL DEFAULT 'creating',
  `currency` VARCHAR(3) NOT NULL,
  `amount_minor` INTEGER NOT NULL,
  `trade_id` VARCHAR(128) NULL,
  `actual_amount` VARCHAR(40) NULL,
  `receive_address` VARCHAR(128) NULL,
  `payment_url` VARCHAR(500) NULL,
  `expires_at` DATETIME(3) NULL,
  `paid_at` DATETIME(3) NULL,
  `fulfilled_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `paid_service_orders_trade_id_key` (`trade_id`),
  INDEX `paid_service_orders_user_id_created_at_idx` (`user_id`, `created_at`),
  INDEX `paid_service_orders_status_updated_at_idx` (`status`, `updated_at`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `paid_service_reservations` (
  `listing_id` INTEGER NOT NULL,
  `service` ENUM('placement', 'bump') NOT NULL,
  `order_id` VARCHAR(36) NOT NULL,
  PRIMARY KEY (`listing_id`, `service`),
  UNIQUE INDEX `paid_service_reservations_order_id_key` (`order_id`),
  CONSTRAINT `paid_service_reservations_listing_id_fkey`
    FOREIGN KEY (`listing_id`) REFERENCES `listings` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `paid_service_reservations_order_id_fkey`
    FOREIGN KEY (`order_id`) REFERENCES `paid_service_orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
