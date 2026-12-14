const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
if (!token) {
  console.error("TELEGRAM_BOT_TOKEN is not set in the environment.");
  process.exitCode = 1;
} else {
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/getUpdates`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ limit: 100, timeout: 0 }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await response.json();
    if (!response.ok || data.ok !== true || !Array.isArray(data.result)) {
      console.error(`Telegram could not read updates (HTTP ${response.status}). Check the bot and webhook configuration.`);
      process.exitCode = 1;
    } else {
      const ids = [...new Set(data.result
        .map((update) => update.message)
        .filter((message) => message?.chat?.type === "private" &&
          typeof message.text === "string" && /^\/start(?:@\w+)?(?:\s|$)/.test(message.text) &&
          Number.isSafeInteger(message.chat.id) && message.chat.id > 0)
        .map((message) => message.chat.id))];
      if (!ids.length) {
        console.error("No private /start found in the returned updates. Open the bot and send /start, then try again.");
        process.exitCode = 1;
      } else {
        console.log("Private chat IDs from /start messages:");
        for (const id of ids) console.log(id);
      }
      if (data.result.length === 100) {
        console.error("Only the first 100 updates were read; newer messages may not be shown.");
      }
    }
  } catch {
    console.error("Could not reach Telegram or read its response.");
    process.exitCode = 1;
  }
}
