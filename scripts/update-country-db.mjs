import { open } from "maxmind";
import { rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const databasePath = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "data",
  "user-country.mmdb",
);
const temporaryPath = `${databasePath}.${process.pid}.tmp`;
const response = await fetch(
  "https://github.com/sapics/ip-location-db/releases/download/latest/user-country.mmdb",
);

if (!response.ok) {
  throw new Error(`Country database download failed: HTTP ${response.status}`);
}

const database = Buffer.from(await response.arrayBuffer());
if (database.length < 1_000_000) {
  throw new Error("Downloaded country database is unexpectedly small");
}

await writeFile(temporaryPath, database);
try {
  await open(temporaryPath);
  await rename(temporaryPath, databasePath);
} catch (error) {
  await rm(temporaryPath, { force: true });
  throw error;
}

console.log(`Updated local country database (${database.length} bytes)`);
