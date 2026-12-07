"use client";

import { useSyncExternalStore } from "react";

const YEAR_CHECK_INTERVAL_MS = 60 * 60 * 1000;

function subscribe(onStoreChange: () => void) {
  const intervalId = window.setInterval(
    onStoreChange,
    YEAR_CHECK_INTERVAL_MS,
  );
  window.addEventListener("focus", onStoreChange);

  return () => {
    window.clearInterval(intervalId);
    window.removeEventListener("focus", onStoreChange);
  };
}

function getCurrentYear() {
  return new Date().getFullYear();
}

export function CurrentYear({ initialYear }: { initialYear: number }) {
  const year = useSyncExternalStore(subscribe, getCurrentYear, () => initialYear);
  return <>{year}</>;
}
