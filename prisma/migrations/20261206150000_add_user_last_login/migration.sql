ALTER TABLE `users`
  ADD COLUMN `last_login_at` DATETIME(3) NULL,
  ADD COLUMN `last_login_ip` VARCHAR(45) NULL,
  ADD COLUMN `last_login_country` CHAR(2) NULL;
