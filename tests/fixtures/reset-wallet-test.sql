-- Remove only records belonging to the isolated wallet test fixture.
DELETE FROM wallet_topup_manual_credits
WHERE topup_id IN (SELECT id FROM wallet_topups WHERE user_id = 998100);
DELETE FROM wallet_topup_review_closures
WHERE topup_id IN (SELECT id FROM wallet_topups WHERE user_id = 998100);
DELETE FROM wallet_transactions WHERE user_id = 998100;
DELETE FROM wallet_topups WHERE user_id = 998100;
DELETE FROM wallets WHERE user_id = 998100;
DELETE FROM listings WHERE user_id = 998100 AND id IN (998101, 998102, 998103);
DELETE FROM users WHERE id = 998100 AND email = 'wallet-test@example.invalid';
DELETE FROM categories WHERE id = 998100 AND slug = 'wallet-test';
