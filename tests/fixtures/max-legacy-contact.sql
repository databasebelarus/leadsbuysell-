-- Test data for a disposable database before the MAX migration.
UPDATE listings SET contact_whatsapp = 'legacy-test-only' WHERE id = 999001;
