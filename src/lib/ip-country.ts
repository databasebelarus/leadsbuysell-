import { isIP } from "node:net";
import { join } from "node:path";
import { open, type CountryResponse, type Reader } from "maxmind";

type CountryReader = Reader<CountryResponse>;

let readerPromise: Promise<CountryReader> | undefined;

function getReader() {
  readerPromise ??= open<CountryResponse>(
    join(process.cwd(), "data", "user-country.mmdb"),
  );
  return readerPromise;
}

export async function getCountryCode(ip: string | null) {
  if (!ip || !isIP(ip)) return null;

  const result = (await getReader()).get(ip);
  return result?.country?.iso_code ?? result?.registered_country?.iso_code ?? null;
}
