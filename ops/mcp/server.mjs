import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { statfsSync } from "node:fs";
import { promisify } from "node:util";
import { pageAudit, robotsSitemapCheck, siteCrawl, checkLinks, sslAndHeaders } from "./seo.mjs";
import {
  serverHealth,
  processesTop,
  portsListening,
  diskUsage,
  systemUpdates,
  timersStatus,
  serviceLogs,
  nginxLogs,
} from "./system.mjs";

const execFileAsync = promisify(execFile);
const GMPAY_URL = process.env.MCP_GMPAY_URL ?? "https://pay.leadsbuysell.ru/";
const BACKUP_STATUS_FILE = process.env.MCP_BACKUP_STATUS_FILE ?? "/var/lib/leadsbuysell-backup/status.json";
const PORT = Number(process.env.MCP_PORT ?? 3100);
const SECRET = process.env.MCP_SECRET ?? "";
const SITE_URL = process.env.MCP_SITE_URL ?? "http://127.0.0.1:3000/";
const MAX_BODY = 64 * 1024;
const RATE_LIMIT = 60;

if (SECRET.length < 32) {
  console.error("MCP_SECRET must be set and at least 32 characters long");
  process.exit(1);
}

const secretBuffer = Buffer.from(SECRET);
const hits = [];

function isAuthorized(pathname) {
  const prefix = "/mcp/";
  if (!pathname.startsWith(prefix)) return false;
  const given = Buffer.from(pathname.slice(prefix.length));
  return given.length === secretBuffer.length && timingSafeEqual(given, secretBuffer);
}

function rateLimited() {
  const now = Date.now();
  while (hits.length && now - hits[0] > 60_000) hits.shift();
  if (hits.length >= RATE_LIMIT) return true;
  hits.push(now);
  return false;
}

const tools = [
  {
    name: "site_status",
    description: "Проверяет, отвечает ли сайт leadsbuysell, и возвращает HTTP-код и время ответа.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "services_status",
    description: "Состояние сервисов (сайт, MySQL, nginx, Docker, GMPay) и свободное место на диске.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "backup_status",
    description: "Когда был последний успешный бэкап в Backblaze B2 и сколько снимков сохранено.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "page_audit",
    description: "SEO-аудит одной страницы leadsbuysell.ru: код ответа, редиректы, title, description, H1, canonical, noindex, Open Graph, микроразметка, картинки без alt, ссылки, скорость.",
    inputSchema: {
      type: "object",
      properties: { url: { type: "string", description: "Путь (например /blog) или полный адрес на leadsbuysell.ru. По умолчанию главная." } },
      additionalProperties: false,
    },
  },
  {
    name: "robots_sitemap_check",
    description: "Проверяет robots.txt и sitemap.xml: содержимое, число адресов, выборку адресов на коды ответа.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "site_crawl",
    description: "SEO-обход страниц из sitemap.xml: ошибки HTTP, редиректы, дубли title и description, отсутствие H1, canonical, noindex, медленные страницы.",
    inputSchema: {
      type: "object",
      properties: { limit: { type: "integer", minimum: 1, maximum: 100, description: "Сколько страниц проверить (по умолчанию 30, максимум 100)." } },
      additionalProperties: false,
    },
  },
  {
    name: "check_links",
    description: "Проверяет внутренние ссылки страницы на битые (4xx/5xx) и редиректы.",
    inputSchema: {
      type: "object",
      properties: { url: { type: "string", description: "Путь или адрес на leadsbuysell.ru. По умолчанию главная." } },
      additionalProperties: false,
    },
  },
  {
    name: "ssl_and_headers",
    description: "Срок SSL-сертификата, заголовки безопасности и кеширования, редиректы http→https и www→без www.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "server_health",
    description: "Здоровье VDS: uptime, число ядер, load average, память, swap, число процессов и предупреждения о перегрузке.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "processes_top",
    description: "Топ процессов сервера по потреблению памяти или CPU.",
    inputSchema: {
      type: "object",
      properties: {
        sort: { type: "string", enum: ["memory", "cpu"], description: "Сортировка: memory (по умолчанию) или cpu." },
        limit: { type: "integer", minimum: 1, maximum: 30, description: "Сколько процессов показать (по умолчанию 10)." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "ports_listening",
    description: "Слушающие TCP-порты сервера с пометкой, локальный порт или публичный.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "disk_usage",
    description: "Занятое место и иноды по файловым системам сервера.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "system_updates",
    description: "Сколько пакетов ждёт обновления, сколько из них security, и требуется ли перезагрузка сервера.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "timers_status",
    description: "Состояние systemd-таймеров: бэкап, certbot, apt и другие запланированные задачи.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "service_logs",
    description: "Последние строки журнала systemd по выбранной службе (сайт, MySQL, nginx, Docker, бэкап, MCP).",
    inputSchema: {
      type: "object",
      properties: {
        unit: {
          type: "string",
          enum: ["leadsbuysell", "leadsbuysell-mcp", "leadsbuysell-backup", "mysql", "nginx", "docker", "certbot"],
          description: "Служба (по умолчанию leadsbuysell).",
        },
        lines: { type: "integer", minimum: 1, maximum: 300, description: "Сколько строк показать (по умолчанию 50)." },
        errorsOnly: { type: "boolean", description: "Показать только ошибки." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "nginx_logs",
    description: "Логи nginx: последние строки и сводка кодов ответов для access-лога.",
    inputSchema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["error", "access"], description: "Тип лога: error (по умолчанию) или access." },
        lines: { type: "integer", minimum: 1, maximum: 300, description: "Сколько строк показать (по умолчанию 50)." },
      },
      additionalProperties: false,
    },
  },
];

async function siteStatus() {
  const started = Date.now();
  try {
    const response = await fetch(SITE_URL, { signal: AbortSignal.timeout(10_000) });
    const text = `Сайт отвечает: HTTP ${response.status}, ${Date.now() - started} мс. Время сервера: ${new Date().toISOString()}`;
    return { content: [{ type: "text", text }] };
  } catch {
    return { content: [{ type: "text", text: "Сайт не отвечает" }], isError: true };
  }
}

async function unitState(unit) {
  try {
    const { stdout } = await execFileAsync("systemctl", ["is-active", unit], { timeout: 5000 });
    return stdout.trim();
  } catch (error) {
    return typeof error.stdout === "string" && error.stdout.trim() ? error.stdout.trim() : "unknown";
  }
}

async function httpState(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    return `HTTP ${response.status}`;
  } catch {
    return "не отвечает";
  }
}

async function servicesStatus() {
  const units = ["leadsbuysell", "mysql", "nginx", "docker", "leadsbuysell-mcp"];
  const states = await Promise.all(units.map(unitState));
  const lines = units.map((unit, index) => `${unit}: ${states[index]}`);
  lines.push(`GMPay: ${await httpState(GMPAY_URL)}`);

  const fsStat = statfsSync("/");
  const total = fsStat.blocks * fsStat.bsize;
  const free = fsStat.bavail * fsStat.bsize;
  const gb = (bytes) => (bytes / 1024 ** 3).toFixed(1);
  lines.push(`Диск /: свободно ${gb(free)} ГБ из ${gb(total)} ГБ (${Math.round((free / total) * 100)}% свободно)`);

  const problems = states.some((state) => state !== "active");
  return { content: [{ type: "text", text: lines.join("\n") }], isError: problems };
}

async function backupStatus() {
  const lines = [];
  try {
    const raw = await readFile(BACKUP_STATUS_FILE, "utf8");
    const data = JSON.parse(raw);
    lines.push(`Последний успешный бэкап: ${data.lastSuccessAt}`);
    lines.push(`Снимков ежедневных бэкапов в B2: ${data.dbSnapshotCount}`);
    lines.push(`Самый свежий снимок: ${data.latestSnapshotAt}`);
  } catch {
    lines.push("Файл статуса бэкапа не найден или повреждён");
  }

  try {
    const { stdout } = await execFileAsync(
      "systemctl",
      ["show", "leadsbuysell-backup.service", "-p", "Result", "-p", "ExecMainStartTimestamp", "-p", "ExecMainStatus"],
      { timeout: 5000 },
    );
    lines.push(`Последний запуск службы:\n${stdout.trim()}`);
  } catch {
    lines.push("Не удалось прочитать состояние службы бэкапа");
  }
  lines.push(`Таймер бэкапа: ${await unitState("leadsbuysell-backup.timer")}`);

  return { content: [{ type: "text", text: lines.join("\n") }] };
}

const handlers = {
  site_status: siteStatus,
  services_status: servicesStatus,
  backup_status: backupStatus,
  page_audit: pageAudit,
  robots_sitemap_check: robotsSitemapCheck,
  site_crawl: siteCrawl,
  check_links: checkLinks,
  ssl_and_headers: sslAndHeaders,
  server_health: serverHealth,
  processes_top: processesTop,
  ports_listening: portsListening,
  disk_usage: diskUsage,
  system_updates: systemUpdates,
  timers_status: timersStatus,
  service_logs: serviceLogs,
  nginx_logs: nginxLogs,
};

async function callTool(name, args) {
  const handler = Object.hasOwn(handlers, name) ? handlers[name] : null;
  if (!handler) return null;
  try {
    return await handler(args ?? {});
  } catch (error) {
    return { content: [{ type: "text", text: `Ошибка: ${error?.message ?? "неизвестная ошибка"}` }], isError: true };
  }
}

async function handleMessage(message) {
  const { id, method, params } = message ?? {};
  const isNotification = id === undefined;

  switch (method) {
    case "initialize":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: params?.protocolVersion ?? "2025-03-26",
          capabilities: { tools: {} },
          serverInfo: { name: "leadsbuysell-mcp", version: "0.1.0" },
        },
      };
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return { jsonrpc: "2.0", id, result: { tools } };
    case "tools/call": {
      const result = await callTool(params?.name, params?.arguments);
      if (!result) {
        return { jsonrpc: "2.0", id, error: { code: -32602, message: "Unknown tool" } };
      }
      return { jsonrpc: "2.0", id, result };
    }
    default:
      if (isNotification) return null;
      return { jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } };
  }
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error("too large"));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });
}

function send(response, status, body) {
  const payload = body === undefined ? "" : JSON.stringify(body);
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(payload);
}

const server = createServer(async (request, response) => {
  const pathname = new URL(request.url ?? "/", "http://localhost").pathname;

  if (!isAuthorized(pathname)) return send(response, 404, { error: "Not found" });
  if (rateLimited()) return send(response, 429, { error: "Too many requests" });
  if (request.method !== "POST") return send(response, 405, { error: "Method not allowed" });

  let parsed;
  try {
    parsed = JSON.parse(await readBody(request));
  } catch {
    return send(response, 400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
  }

  const messages = Array.isArray(parsed) ? parsed : [parsed];
  const replies = (await Promise.all(messages.map(handleMessage))).filter(Boolean);

  if (replies.length === 0) return send(response, 202);
  return send(response, 200, Array.isArray(parsed) ? replies : replies[0]);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`MCP server listening on 127.0.0.1:${PORT}`);
});
