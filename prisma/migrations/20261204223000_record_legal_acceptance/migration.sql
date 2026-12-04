ALTER TABLE `users`
  ADD COLUMN `legal_accepted_at` DATETIME(3) NULL,
  ADD COLUMN `legal_documents_version` VARCHAR(20) NULL;
