/**
 * Ссылка на профиль пользователя.
 * Администратор попадает в админ-карточку с полными данными,
 * остальные — на публичную страницу с именем и объявлениями.
 */
export function userProfileHref(userId: number, isAdmin: boolean) {
  return isAdmin ? `/admin/users/${userId}` : `/users/${userId}`;
}
