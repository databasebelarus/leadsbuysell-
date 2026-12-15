import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";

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
];

async function callTool(name) {
  if (name !== "site_status") return null;
  const started = Date.now();
  try {
    const response = await fetch(SITE_URL, { signal: AbortSignal.timeout(10_000) });
    const text = `Сайт отвечает: HTTP ${response.status}, ${Date.now() - started} мс. Время сервера: ${new Date().toISOString()}`;
    return { content: [{ type: "text", text }] };
  } catch {
    return { content: [{ type: "text", text: "Сайт не отвечает" }], isError: true };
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
      const result = await callTool(params?.name);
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
