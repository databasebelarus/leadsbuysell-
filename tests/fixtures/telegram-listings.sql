-- Test data for a disposable database only.
INSERT INTO users (id, email, password_hash, name, role, email_verified_at)
VALUES
  (999001, 'telegram-test@example.invalid', 'test-only', 'Telegram test', 'admin', NOW(3)),
  (999002, 'telegram-user@example.invalid', 'test-only', 'Telegram user', 'user', NOW(3));

INSERT INTO categories (id, name, slug)
VALUES (999001, 'Telegram test category', 'telegram-test-category');

INSERT INTO listings
  (id, user_id, category_id, type, title, description, locations, status, is_paused, updated_at)
VALUES
  (999001, 999001, 999001, 'buy', 'Existing active', 'Private description', '[]', 'approved', false, NOW(3)),
  (999002, 999001, 999001, 'sell', 'Paused', 'Private description', '[]', 'approved', true, NOW(3)),
  (999003, 999001, 999001, 'buy', 'Pending retry', 'Private description', '[]', 'pending', false, NOW(3)),
  (999004, 999001, 999001, 'sell', 'Pending failure', 'Private description', '[]', 'pending', false, NOW(3)),
  (999005, 999001, 999001, 'buy', 'Pending concurrency', 'Private description', '[]', 'pending', false, NOW(3)),
  (999006, 999001, 999001, 'buy', 'Manual sending', 'Private description', '[]', 'pending', false, NOW(3));
