const CLEANUP_INTERVAL_MS = 15 * 60 * 1000;

const globalForCleanup = globalThis as typeof globalThis & {
  unverifiedAccountCleanupTimer?: ReturnType<typeof setInterval>;
  expiredListingCleanupTimer?: ReturnType<typeof setInterval>;
  telegramListingTimer?: ReturnType<typeof setInterval>;
  telegramModerationTimer?: ReturnType<typeof setInterval>;
  paidServiceTimer?: ReturnType<typeof setInterval>;
};

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  if (!globalForCleanup.paidServiceTimer && process.env.GMPAY_TEST_ENABLED === "true" &&
      process.env.NEXT_PHASE !== "phase-production-build") {
    const { processPaidServiceOrders } = await import("@/lib/paid-service-orders");
    const { processWalletTopups } = await import("@/lib/test-wallet");
    let running = false;
    const run = () => {
      if (running) return;
      running = true;
      void Promise.allSettled([processPaidServiceOrders(), processWalletTopups()])
        .then((results) => {
          for (const result of results) {
            if (result.status === "rejected") console.error("Payment reconciliation failed", result.reason);
          }
        })
        .catch((error: unknown) => console.error("Paid service reconciliation failed", error))
        .finally(() => { running = false; });
    };
    run();
    const timer = setInterval(run, 30_000);
    timer.unref();
    globalForCleanup.paidServiceTimer = timer;
  }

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
    const { cleanupExpiredListings, purgeExpiredDeletedListings } = await import(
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
      void purgeExpiredDeletedListings()
        .then((purgedCount) => {
          if (purgedCount > 0) {
            console.info(`Purged ${purgedCount} deleted listing(s) past retention`);
          }
        })
        .catch((error: unknown) => {
          console.error("Failed to purge deleted listings", error);
        });
    };

    runCleanup();
    const timer = setInterval(runCleanup, CLEANUP_INTERVAL_MS);
    timer.unref();
    globalForCleanup.expiredListingCleanupTimer = timer;
  }

  if (!globalForCleanup.telegramListingTimer && process.env.NEXT_PHASE !== "phase-production-build") {
    const { processTelegramListings, telegramChannelConfig } = await import(
      "@/lib/telegram-listings"
    );
    const config = telegramChannelConfig();
    if (config) {
      const { prisma } = await import("@/lib/prisma");
      void prisma.telegramListingPost.count({
        where: { status: { in: ["failed", "uncertain", "sending"] } },
      }).then((count) => {
        if (count) console.error(`Telegram queue has ${count} unresolved delivery record(s); check channel and database`);
      }).catch(() => console.error("Could not check unresolved Telegram deliveries"));
      let running = false;
      const run = () => {
        if (running) return;
        running = true;
        void processTelegramListings(config)
          .catch((error: unknown) => console.error("Telegram listing queue failed", error))
          .finally(() => { running = false; });
      };
      run();
      const timer = setInterval(run, 5000);
      timer.unref();
      globalForCleanup.telegramListingTimer = timer;
    }

    if (!globalForCleanup.telegramModerationTimer && process.env.NEXT_PHASE !== "phase-production-build") {
      const { processTelegramModeration, telegramModerationConfig } = await import("@/lib/telegram-moderation");
      const config = telegramModerationConfig();
      if (config) {
        const { prisma } = await import("@/lib/prisma");
        void prisma.telegramModerationNotification.count({
          where: { status: { in: ["failed", "uncertain", "sending"] } },
        }).then((count) => {
          if (count) console.error(`Telegram moderation has ${count} unresolved notification(s); check Telegram and database`);
        }).catch(() => console.error("Could not check Telegram moderation notifications"));
        let running = false;
        const run = () => {
          if (running) return;
          running = true;
          void processTelegramModeration(config)
            .catch(() => console.error("Telegram moderation notification queue failed"))
            .finally(() => { running = false; });
        };
        run();
        const timer = setInterval(run, 5000);
        timer.unref();
        globalForCleanup.telegramModerationTimer = timer;
      }
    }
  }
}
