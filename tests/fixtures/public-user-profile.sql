-- Additional test data for a disposable database seeded with telegram-listings.sql.
INSERT INTO listings
  (id, user_id, category_id, type, title, description, locations, status, is_paused, updated_at)
VALUES
  (999010, 999001, 999001, 'buy', 'Public listing 10', 'Public listing', '[]', 'approved', false, NOW(3)),
  (999011, 999001, 999001, 'buy', 'Public listing 11', 'Public listing', '[]', 'approved', false, NOW(3)),
  (999012, 999001, 999001, 'buy', 'Public listing 12', 'Public listing', '[]', 'approved', false, NOW(3)),
  (999013, 999001, 999001, 'buy', 'Public listing 13', 'Public listing', '[]', 'approved', false, NOW(3)),
  (999014, 999001, 999001, 'buy', 'Public listing 14', 'Public listing', '[]', 'approved', false, NOW(3)),
  (999015, 999001, 999001, 'buy', 'Public listing 15', 'Public listing', '[]', 'approved', false, NOW(3)),
  (999016, 999001, 999001, 'buy', 'Public listing 16', 'Public listing', '[]', 'approved', false, NOW(3)),
  (999017, 999001, 999001, 'buy', 'Public listing 17', 'Public listing', '[]', 'approved', false, NOW(3)),
  (999018, 999001, 999001, 'buy', 'Public listing 18', 'Public listing', '[]', 'approved', false, NOW(3)),
  (999019, 999001, 999001, 'buy', 'Public listing 19', 'Public listing', '[]', 'approved', false, NOW(3)),
  (999020, 999001, 999001, 'buy', 'Public listing 20', 'Public listing', '[]', 'approved', false, NOW(3)),
  (999021, 999001, 999001, 'buy', 'Public listing 21', 'Public listing', '[]', 'approved', false, NOW(3));
