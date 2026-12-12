-- Data for the isolated paid_services_integration_test database only.
INSERT INTO users (id, email, password_hash, name, role, email_verified_at)
VALUES (998100, 'wallet-test@example.invalid', 'test-only', 'Wallet test', 'user', NOW(3));
INSERT INTO categories (id, name, slug)
VALUES (998100, 'Wallet test', 'wallet-test');
INSERT INTO listings (id, user_id, category_id, type, title, description, locations, status, is_paused, updated_at)
VALUES
  (998101, 998100, 998100, 'buy', 'Wallet placement 1', 'Test', '[]', 'approved', false, NOW(3)),
  (998102, 998100, 998100, 'buy', 'Wallet placement 2', 'Test', '[]', 'approved', false, NOW(3)),
  (998103, 998100, 998100, 'buy', 'Wallet bump', 'Test', '[]', 'approved', false, NOW(3));
