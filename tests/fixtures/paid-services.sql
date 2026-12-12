-- Data for the isolated paid_services_integration_test database only.
INSERT INTO users (id, email, password_hash, name, role, email_verified_at)
VALUES
  (998001, 'paid-services-test@example.invalid', 'test-only', 'Paid service test', 'user', NOW(3)),
  (998002, 'paid-services-admin@example.invalid', 'test-only', 'Paid service admin', 'admin', NOW(3));

INSERT INTO categories (id, name, slug)
VALUES (998001, 'Paid service test', 'paid-service-test');

INSERT INTO listings
  (id, user_id, category_id, type, title, description, locations, status, is_paused, updated_at)
VALUES
  (998001, 998001, 998001, 'buy', 'Placement test', 'Test listing', '[]', 'approved', false, NOW(3)),
  (998002, 998001, 998001, 'buy', 'UP test', 'Test listing', '[]', 'approved', false, NOW(3)),
  (998003, 998001, 998001, 'buy', 'Hidden UP test', 'Test listing', '[]', 'approved', false, NOW(3)),
  (998004, 998001, 998001, 'buy', 'Retry test', 'Test listing', '[]', 'approved', false, NOW(3)),
  (998005, 998001, 998001, 'buy', 'Validation test', 'Test listing', '[]', 'approved', false, NOW(3));

INSERT INTO listings
  (id, user_id, category_id, type, title, description, locations, status, is_paused, is_paid_placement, updated_at)
VALUES
  (998010, 998001, 998001, 'buy', 'Paid block test 0', 'Test listing', '[]', 'approved', false, true, NOW(3)),
  (998011, 998001, 998001, 'buy', 'Paid block test 1', 'Test listing', '[]', 'approved', false, true, NOW(3)),
  (998012, 998001, 998001, 'buy', 'Paid block test 2', 'Test listing', '[]', 'approved', false, true, NOW(3)),
  (998013, 998001, 998001, 'buy', 'Paid block test 3', 'Test listing', '[]', 'approved', false, true, NOW(3)),
  (998014, 998001, 998001, 'buy', 'Paid block test 4', 'Test listing', '[]', 'approved', false, true, NOW(3)),
  (998015, 998001, 998001, 'buy', 'Paid block test 5', 'Test listing', '[]', 'approved', false, true, NOW(3)),
  (998016, 998001, 998001, 'buy', 'Paid block test 6', 'Test listing', '[]', 'approved', false, true, NOW(3)),
  (998017, 998001, 998001, 'buy', 'Paid block test 7', 'Test listing', '[]', 'approved', false, true, NOW(3));

INSERT INTO paid_service_settings (id, currency, placement_price_minor, bump_price_minor, placement_slots)
VALUES (1, 'USD', 100, 50, NULL);
