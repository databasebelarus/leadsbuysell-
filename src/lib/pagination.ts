export const CATEGORY_PAGE_SIZE = 12;
export const BLOG_PAGE_SIZE = 9;

export function parsePage(value: string | string[] | null | undefined) {
  const page = Number(Array.isArray(value) ? value[0] : value ?? "1");
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

export function isPageOutOfRange(page: number, total: number, pageSize: number) {
  return page > Math.max(Math.ceil(total / pageSize), 1);
}
