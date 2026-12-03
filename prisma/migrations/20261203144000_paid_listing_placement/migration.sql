ALTER TABLE `listings`
    ADD COLUMN `is_paid_placement` BOOLEAN NOT NULL DEFAULT false,
    ADD INDEX `listings_status_is_paid_placement_created_at_idx` (`status`, `is_paid_placement`, `created_at`);
