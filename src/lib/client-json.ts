export async function readJsonResponse(
  response: Response,
  failureMessage = "Не удалось загрузить данные",
): Promise<unknown> {
  if (!response.ok) throw new Error(failureMessage);
  const body = await response.text();
  if (!body.trim()) throw new Error("Получен пустой ответ сервера");
  try {
    return JSON.parse(body);
  } catch {
    throw new Error("Получен некорректный ответ сервера");
  }
}
