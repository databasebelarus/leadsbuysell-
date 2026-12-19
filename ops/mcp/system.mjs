import { execFile } from "node:child_process";
import { open, readFile, stat } from "node:fs/promises";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const MAX_TEXT = 4000;
const LOG_UNITS = new Set([
  "leadsbuysell",
  "leadsbuysell-mcp",
  "leadsbuysell-backup",
  "mysql",
  "nginx",
  "docker",
  "certbot",
]);

async function run(command, args, timeout = 8000) {
  const { stdout } = await execFileAsync(command, args, { timeout, maxBuffer: 2 * 1024 * 1024 });
  return stdout;
}

function asText(value) {
  const body =
    value.length > MAX_TEXT
      ? `${value.slice(0, MAX_TEXT)}\n… (обрезано, всего ${value.length} символов)`
      : value;
  return { content: [{ type: "text", text: body }] };
}

function asFailure(message) {
  return { content: [{ type: "text", text: message }], isError: true };
}

function clamp(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(Math.max(Math.trunc(number), min), max);
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return [days ? `${days} д` : null, hours ? `${hours} ч` : null, `${minutes} мин`]
    .filter(Boolean)
    .join(" ");
}

export async function serverHealth() {
  const [loadavg, meminfo, uptimeRaw, cpuinfo] = await Promise.all([
    readFile("/proc/loadavg", "utf8"),
    readFile("/proc/meminfo", "utf8"),
    readFile("/proc/uptime", "utf8"),
    readFile("/proc/cpuinfo", "utf8"),
  ]);

  const [load1, load5, load15, processes] = loadavg.trim().split(/\s+/);
  const cores = (cpuinfo.match(/^processor\s*:/gm) ?? []).length || 1;

  const memory = new Map();
  for (const line of meminfo.split("\n")) {
    const match = line.match(/^(\w+):\s+(\d+)/);
    if (match) memory.set(match[1], Number(match[2]));
  }
  const toMb = (kilobytes) => Math.round(kilobytes / 1024);
  const total = memory.get("MemTotal") ?? 0;
  const available = memory.get("MemAvailable") ?? 0;
  const swapTotal = memory.get("SwapTotal") ?? 0;
  const swapFree = memory.get("SwapFree") ?? 0;
  const used = total - available;
  const swapUsed = swapTotal - swapFree;

  const lines = [
    `Uptime: ${formatDuration(Number(uptimeRaw.trim().split(/\s+/)[0]))}`,
    `Ядер CPU: ${cores}`,
    `Load average: ${load1} / ${load5} / ${load15} (на ядро: ${(Number(load1) / cores).toFixed(2)})`,
    `Процессов: ${processes}`,
    `Память: занято ${toMb(used)} МБ из ${toMb(total)} МБ (${Math.round((used / total) * 100)}%), доступно ${toMb(available)} МБ`,
    swapTotal
      ? `Swap: занято ${toMb(swapUsed)} МБ из ${toMb(swapTotal)} МБ (${Math.round((swapUsed / swapTotal) * 100)}%)`
      : "Swap: не настроен",
  ];

  const warnings = [];
  if (Number(load1) / cores > 1.5) warnings.push("высокий load average");
  if (used / total > 0.9) warnings.push("мало свободной памяти");
  if (swapTotal && swapUsed / swapTotal > 0.5) warnings.push("swap заполнен более чем наполовину");
  if (warnings.length) lines.push(`Внимание: ${warnings.join(", ")}`);

  return asText(lines.join("\n"));
}

export async function processesTop({ sort = "memory", limit = 10 } = {}) {
  const byCpu = sort === "cpu";
  const count = clamp(limit, 1, 30, 10);
  const stdout = await run("ps", [
    "-eo",
    "pid,user,pcpu,pmem,rss,etime,comm",
    `--sort=${byCpu ? "-pcpu" : "-pmem"}`,
  ]);
  const rows = stdout.trim().split("\n");
  const body = rows.slice(1, count + 1);
  const header = `Топ ${body.length} процессов по ${byCpu ? "CPU" : "памяти"} (RSS в КБ):`;
  return asText([header, rows[0], ...body].join("\n"));
}

export async function portsListening() {
  const stdout = await run("ss", ["-tlnH"]);
  const rows = stdout
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const local = line.split(/\s+/)[3] ?? "";
      const separator = local.lastIndexOf(":");
      const host = separator === -1 ? local : local.slice(0, separator);
      const port = separator === -1 ? "" : local.slice(separator + 1);
      const isLocal = host.startsWith("127.") || host === "[::1]" || host === "::1";
      return { port, host, scope: isLocal ? "локальный" : "публичный" };
    })
    .sort((a, b) => Number(a.port) - Number(b.port));

  if (!rows.length) return asText("Слушающих TCP-портов нет.");

  const publicCount = rows.filter((row) => row.scope === "публичный").length;
  const table = rows.map((row) => `${row.port.padStart(6)}  ${row.host.padEnd(22)} ${row.scope}`);
  return asText(
    [`Слушающих TCP-портов: ${rows.length}, публичных: ${publicCount}`, "  Порт  Адрес                  Доступ", ...table].join("\n"),
  );
}

export async function diskUsage() {
  const [space, inodes] = await Promise.all([
    run("df", ["-h", "-x", "tmpfs", "-x", "devtmpfs", "-x", "squashfs"]),
    run("df", ["-i", "-x", "tmpfs", "-x", "devtmpfs", "-x", "squashfs"]),
  ]);
  return asText(`=== Место ===\n${space.trim()}\n\n=== Иноды ===\n${inodes.trim()}`);
}

export async function systemUpdates() {
  const lines = [];
  try {
    const stdout = await run("apt-get", ["-s", "-o", "Debug::NoLocking=1", "upgrade"], 30000);
    const installs = stdout.split("\n").filter((line) => line.startsWith("Inst "));
    const security = installs.filter((line) => /security/i.test(line));
    lines.push(`Пакетов к обновлению: ${installs.length}`);
    if (security.length) lines.push(`Из них security: ${security.length}`);
    if (installs.length) {
      const names = installs.map((line) => line.replace(/^Inst\s+/, "").split(" ")[0]);
      lines.push("Список:", ...names.slice(0, 20).map((name) => `  ${name}`));
      if (names.length > 20) lines.push(`  … и ещё ${names.length - 20}`);
    }
  } catch (error) {
    lines.push(`Не удалось проверить обновления: ${error?.message ?? "ошибка"}`);
  }

  try {
    await readFile("/var/run/reboot-required", "utf8");
    lines.push("Требуется перезагрузка сервера");
  } catch {
    lines.push("Перезагрузка не требуется");
  }

  return asText(lines.join("\n"));
}

export async function timersStatus() {
  const stdout = await run("systemctl", ["list-timers", "--all", "--no-pager"]);
  return asText(stdout.trim());
}

export async function serviceLogs({ unit = "leadsbuysell", lines = 50, errorsOnly = false } = {}) {
  const target = LOG_UNITS.has(unit) ? unit : "leadsbuysell";
  const count = clamp(lines, 1, 300, 50);
  const args = ["-u", target, "-n", String(count), "--no-pager", "-q", "--output=short-iso"];
  if (errorsOnly) args.push("-p", "err");

  try {
    const stdout = await run("journalctl", args, 15000);
    const body = stdout.trim();
    if (!body) return asText(`Логи ${target} пусты.`);
    const suffix = errorsOnly ? ", только ошибки" : "";
    return asText(`Логи ${target} (${count} строк${suffix}):\n${body}`);
  } catch (error) {
    return asFailure(`Не удалось прочитать логи ${target}: ${error?.message ?? "ошибка"}`);
  }
}

export async function nginxLogs({ kind = "error", lines = 50 } = {}) {
  const file = kind === "access" ? "/var/log/nginx/access.log" : "/var/log/nginx/error.log";
  const count = clamp(lines, 1, 300, 50);
  const MAX_READ = 4 * 1024 * 1024;

  let raw;
  let truncated = false;
  try {
    const info = await stat(file);
    const start = Math.max(0, info.size - MAX_READ);
    truncated = start > 0;
    const handle = await open(file, "r");
    try {
      const length = info.size - start;
      const buffer = Buffer.alloc(length);
      await handle.read(buffer, 0, length, start);
      raw = buffer.toString("utf8");
    } finally {
      await handle.close();
    }
  } catch (error) {
    const reason = error?.code === "EACCES" ? "нет прав на чтение" : error?.message ?? "ошибка";
    return asFailure(`Не удалось прочитать ${file}: ${reason}`);
  }

  if (truncated) raw = raw.slice(raw.indexOf("\n") + 1);
  const all = raw.trim().split("\n").filter(Boolean);
  const tail = all.slice(-count);
  const out = [
    `${file}: показаны последние ${tail.length} строк${truncated ? " (прочитан хвост файла)" : ""}`,
  ];

  if (kind === "access") {
    const codes = new Map();
    for (const line of all) {
      const match = line.match(/"\s+(\d{3})\s/);
      if (match) codes.set(match[1], (codes.get(match[1]) ?? 0) + 1);
    }
    const summary = [...codes.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([code, total]) => `${code}: ${total}`)
      .join(", ");
    if (summary) out.push(`Коды ответов${truncated ? " (по прочитанной части)" : ""}: ${summary}`);
  }

  out.push("", ...tail);
  return asText(out.join("\n"));
}
