ALTER TABLE `listings`
  DROP COLUMN `contact_whatsapp`,
  ADD COLUMN `contact_max` VARCHAR(50) NULL;
