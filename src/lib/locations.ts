export const COUNTRY_OPTIONS = [
  "Австралия",
  "Австрия",
  "Азербайджан",
  "Армения",
  "Беларусь",
  "Бразилия",
  "Великобритания",
  "Вьетнам",
  "Германия",
  "Грузия",
  "Израиль",
  "Индия",
  "Индонезия",
  "Испания",
  "Италия",
  "Казахстан",
  "Канада",
  "Китай",
  "Латвия",
  "Литва",
  "Мексика",
  "Нидерланды",
  "Объединённые Арабские Эмираты",
  "Польша",
  "Португалия",
  "Россия",
  "Саудовская Аравия",
  "Сингапур",
  "Соединённые Штаты Америки",
  "Таиланд",
  "Турция",
  "Узбекистан",
  "Украина",
  "Финляндия",
  "Франция",
  "Чехия",
  "Швейцария",
  "Швеция",
  "Южная Корея",
  "Япония",
] as const;

export type LocationString = string;

export function parseLocations(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
}

function baseLocation(location: string) {
  return location.split(" — ", 1)[0].trim().toLocaleLowerCase("ru-RU");
}

export function locationsOverlap(
  listingLocations: unknown,
  selected: string[],
): boolean {
  if (!selected.length) return true;
  const selectedCountries = new Set(selected.map(baseLocation));
  const locs = parseLocations(listingLocations);
  return locs.some((location) =>
    selectedCountries.has(baseLocation(location)),
  );
}
