-- Run only against the isolated paid_services_integration_test database.
DELETE FROM paid_service_reservations WHERE listing_id IN (998001, 998002, 998003, 998004, 998005);
DELETE FROM paid_service_orders WHERE listing_id IN (998001, 998002, 998003, 998004, 998005);
DELETE FROM listings WHERE id IN (998001, 998002, 998003, 998004, 998005, 998010, 998011, 998012, 998013, 998014, 998015, 998016, 998017);
DELETE FROM users WHERE id = 998001 AND email = 'paid-services-test@example.invalid';
DELETE FROM users WHERE id = 998002 AND email = 'paid-services-admin@example.invalid';
DELETE FROM categories WHERE id = 998001 AND slug = 'paid-service-test';
DELETE FROM paid_service_settings WHERE id = 1;
