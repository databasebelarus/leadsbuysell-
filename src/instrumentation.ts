const CLEANUP_INTERVAL_MS = 15 * 60 * 1000;

const globalForCleanup = globalThis as typeof globalThis & {
  unverifiedAccountCleanupTimer?: ReturnType<typeof setInterval>;
  expiredListingCleanupTimer?: ReturnType<typeof setInterval>;
};

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  if (!globalForCleanup.unverifiedAccountCleanupTimer) {
    const { cleanupExpiredUnverifiedAccounts } = await import(
      "@/lib/unverified-account-cleanup"
    );
    const timer = setInterval(() => {
      void cleanupExpiredUnverifiedAccounts()
        .then((deletedCount) => {
          if (deletedCount > 0) {
            console.info(`Removed ${deletedCount} expired unverified account(s)`);
          }
        })
        .catch((error: unknown) => {
          console.error("Failed to clean up expired unverified accounts", error);
        });
    }, CLEANUP_INTERVAL_MS);

    timer.unref();
    globalForCleanup.unverifiedAccountCleanupTimer = timer;
  }

  if (!globalForCleanup.expiredListingCleanupTimer) {
    const { cleanupExpiredListings } = await import(
      "@/lib/expired-listing-cleanup"
    );
    const runCleanup = () => {
      void cleanupExpiredListings()
        .then((deletedCount) => {
          if (deletedCount > 0) {
            console.info(`Removed ${deletedCount} expired listing(s)`);
          }
        })
        .catch((error: unknown) => {
          console.error("Failed to clean up expired listings", error);
        });
    };

    runCleanup();
    const timer = setInterval(runCleanup, CLEANUP_INTERVAL_MS);
    timer.unref();
    globalForCleanup.expiredListingCleanupTimer = timer;
  }
}
