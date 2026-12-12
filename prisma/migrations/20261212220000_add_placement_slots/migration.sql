-- Limit how many listings can occupy the paid advertising block at once.
-- NULL keeps the previous behaviour: no limit.
ALTER TABLE `paid_service_settings`
  ADD COLUMN `placement_slots` INT NULL;
