import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";

const PROJECT_ROOT = path.dirname(fileURLToPath(import.meta.url));
const STATIC_INDEX = path.join(PROJECT_ROOT, "prototype", "index.html");
const ASSETS_DIR = path.join(PROJECT_ROOT, "assets");
const DEFAULT_DB_PATH = path.join(PROJECT_ROOT, "work", "portal-data", "portal.sqlite");
const SESSION_COOKIE = "portal_session";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const MAX_BODY_BYTES = 64 * 1024;
const ALLOWED_PRODUCT_MANAGERS = new Set(["周远", "陈晨", "侯荣彬"]);
const DEMO_SALT = "requirement-portal-demo-salt-v1";
const DEMO_PASSWORD_HASH = crypto.scryptSync("prototype", DEMO_SALT, 32);

const DEMO_USERS = new Map([
  [
    "li.na",
    {
      account: "li.na",
      name: "李娜",
      role: "业务人员",
      department: "销售运营部",
      avatar: "李",
    },
  ],
  [
    "zhou.yuan",
    {
      account: "zhou.yuan",
      name: "周远",
      role: "产品经理",
      department: "产品研发部",
      avatar: "周",
    },
  ],
  [
    "sun.qi",
    {
      account: "sun.qi",
      name: "孙琦",
      role: "系统管理员",
      department: "产品研发部",
      avatar: "孙",
    },
  ],
]);

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
};

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "SAMEORIGIN",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'",
};

const pad2 = (value) => String(value).padStart(2, "0");

const verifyDemoPassword = (password) => {
  if (typeof password !== "string") return false;
  const actual = crypto.scryptSync(password, DEMO_SALT, 32);
  return actual.length === DEMO_PASSWORD_HASH.length && crypto.timingSafeEqual(actual, DEMO_PASSWORD_HASH);
};

const parseCookies = (headerValue = "") => {
  const cookies = {};
  for (const part of headerValue.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) cookies[key] = decodeURIComponent(value);
  }
  return cookies;
};

const sendJson = (response, statusCode, payload, extraHeaders = {}) => {
  const body = JSON.stringify(payload);
  response.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  response.end(body);
};

const sendText = (response, statusCode, body, contentType = "text/plain; charset=utf-8") => {
  response.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    "Content-Type": contentType,
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
  });
  response.end(body);
};

const readJsonBody = (request) =>
  new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("请求体过大"), { status: 413 }));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => {
      if (!chunks.length) {
        reject(Object.assign(new Error("请求体不能为空"), { status: 400 }));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (error) {
        reject(Object.assign(new Error("请求体不是有效 JSON"), { status: 400 }));
      }
    });
    request.on("error", reject);
  });

const hasValidOrigin = (request) => {
  const origin = request.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.host;
  } catch (error) {
    return false;
  }
};

const isNonEmptyString = (value, min, max) =>
  typeof value === "string" && value.trim().length >= min && value.trim().length <= max;

const validateRequirementPayload = (body) => {
  if (!body || typeof body !== "object" || Array.isArray(body)) return "提交内容格式无效";
  if (!isNonEmptyString(body.title, 1, 60)) return "需求标题必须为 1 至 60 个字符";
  if (!isNonEmptyString(body.background, 10, 2000)) return "需求背景必须为 10 至 2000 个字符";
  if (!isNonEmptyString(body.expectedChange, 10, 2000)) return "预期变化必须为 10 至 2000 个字符";
  if (!ALLOWED_PRODUCT_MANAGERS.has(body.productManager)) return "关联产品经理无效";
  if (!body.analysis || typeof body.analysis !== "object" || Array.isArray(body.analysis)) {
    return "四层需求分析不能为空";
  }
  const analysis = body.analysis;
  for (const [label, value] of [
    ["业务需求", analysis.business],
    ["用户需求", analysis.user],
    ["功能需求", analysis.functional],
    ["非功能需求", analysis.quality],
  ]) {
    if (!isNonEmptyString(value, 8, 2000)) return `${label}必须为 8 至 2000 个字符`;
  }
  if (!Number.isInteger(Number(analysis.version)) || Number(analysis.version) < 1 || Number(analysis.version) > 999) {
    return "分析版本无效";
  }
  if (
    !Number.isFinite(Number(analysis.completeness)) ||
    Number(analysis.completeness) < 0 ||
    Number(analysis.completeness) > 100
  ) {
    return "信息完整度无效";
  }
  if (body.consent !== true) return "请先确认已核对四层需求分析";
  return null;
};

const createSchema = (db, memory = false) => {
  if (!memory) {
    try {
      db.exec("PRAGMA journal_mode = WAL;");
    } catch (error) {
      // 某些文件系统不支持 WAL，退回默认日志模式。
    }
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS requirements (
      id TEXT PRIMARY KEY,
      idempotency_key TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      background TEXT NOT NULL,
      expected_change TEXT NOT NULL,
      product_manager TEXT NOT NULL,
      analysis_json TEXT NOT NULL,
      submitter_account TEXT NOT NULL,
      submitter_name TEXT NOT NULL,
      submitter_department TEXT NOT NULL,
      status TEXT NOT NULL,
      sync_status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requirement_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (requirement_id) REFERENCES requirements(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_requirements_submitter_created
      ON requirements(submitter_account, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_events_requirement
      ON events(requirement_id, id);
  `);
};

const createRequirementStore = (db) => {
  const findByKey = db.prepare("SELECT * FROM requirements WHERE idempotency_key = ?");
  const findById = db.prepare("SELECT * FROM requirements WHERE id = ?");
  const listBySubmitter = db.prepare(
    "SELECT * FROM requirements WHERE submitter_account = ? ORDER BY created_at DESC LIMIT 100"
  );
  const listBySubmitterOrManager = db.prepare(
    "SELECT * FROM requirements WHERE submitter_account = ? OR product_manager = ? ORDER BY created_at DESC LIMIT 100"
  );
  const listAll = db.prepare("SELECT * FROM requirements ORDER BY created_at DESC LIMIT 200");
  const listIdsByPrefix = db.prepare("SELECT id FROM requirements WHERE id LIKE ?");
  const insertRequirement = db.prepare(`
    INSERT INTO requirements (
      id, idempotency_key, title, background, expected_change, product_manager,
      analysis_json, submitter_account, submitter_name, submitter_department,
      status, sync_status, created_at, updated_at
    ) VALUES (
      @id, @idempotencyKey, @title, @background, @expectedChange, @productManager,
      @analysisJson, @submitterAccount, @submitterName, @submitterDepartment,
      @status, @syncStatus, @createdAt, @updatedAt
    )
  `);
  const insertEvent = db.prepare(`
    INSERT INTO events (requirement_id, event_type, detail, created_at)
    VALUES (?, ?, ?, ?)
  `);
  const listEvents = db.prepare("SELECT * FROM events WHERE requirement_id = ? ORDER BY id ASC");

  const serialize = (row) => {
    if (!row) return null;
    const analysis = JSON.parse(row.analysis_json);
    const events = listEvents.all(row.id);
    const submittedEvent = events.find((event) => event.event_type === "requirement.submitted");
    return {
      id: row.id,
      idempotencyKey: row.idempotency_key,
      title: row.title,
      background: row.background,
      expectedChange: row.expected_change,
      productManager: row.product_manager,
      analysis,
      submitter: {
        account: row.submitter_account,
        name: row.submitter_name,
        department: row.submitter_department,
      },
      status: row.status,
      syncStatus: row.sync_status,
      sourceMode: "server",
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      timeline: [
        {
          title: "业务需求已提交",
          detail:
            submittedEvent?.detail ||
            `四层分析由${row.submitter_name}确认，版本 v${analysis.version}`,
          time: row.created_at,
          state: "done",
        },
        {
          title: "客户诉求创建",
          detail: "当前版本未接入云效，已保留待集成事件",
          time: "",
          state: "active",
        },
        {
          title: "产品人员路由",
          detail: `关联产品经理：${row.product_manager}`,
          time: "",
          state: "",
        },
        {
          title: "产品类型需求关联",
          detail: "等待后续集成与产品经理处理",
          time: "",
          state: "",
        },
        {
          title: "需求上线通知",
          detail: "等待后续集成",
          time: "",
          state: "",
        },
      ],
    };
  };

  const nextRequirementId = (now) => {
    const prefix = `REQ-${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-`;
    const rows = listIdsByPrefix.all(`${prefix}%`);
    const max = rows.reduce((current, row) => {
      const numeric = Number.parseInt(row.id.slice(prefix.length), 10);
      return Number.isFinite(numeric) ? Math.max(current, numeric) : current;
    }, 0);
    return `${prefix}${String(max + 1).padStart(3, "0")}`;
  };

  const create = (payload, user, idempotencyKey) => {
    db.exec("BEGIN IMMEDIATE");
    try {
      const existing = findByKey.get(idempotencyKey);
      if (existing) {
        db.exec("COMMIT");
        return { requirement: serialize(existing), created: false };
      }
      const now = new Date();
      const timestamp = now.toISOString();
      const id = nextRequirementId(now);
      const analysis = {
        business: payload.analysis.business.trim(),
        user: payload.analysis.user.trim(),
        functional: payload.analysis.functional.trim(),
        quality: payload.analysis.quality.trim(),
        version: Number(payload.analysis.version),
        completeness: Number(payload.analysis.completeness),
      };
      const record = {
        id,
        idempotencyKey,
        title: payload.title.trim(),
        background: payload.background.trim(),
        expectedChange: payload.expectedChange.trim(),
        productManager: payload.productManager,
        analysisJson: JSON.stringify(analysis),
        submitterAccount: user.account,
        submitterName: user.name,
        submitterDepartment: user.department,
        status: "已提交",
        syncStatus: "未接入外部系统",
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      insertRequirement.run(record);
      insertEvent.run(
        id,
        "requirement.submitted",
        `四层分析由${user.name}确认，版本 v${analysis.version}`,
        timestamp
      );
      db.exec("COMMIT");
      return { requirement: serialize(findById.get(id)), created: true };
    } catch (error) {
      db.exec("ROLLBACK");
      if (String(error?.message || "").includes("UNIQUE constraint failed: requirements.idempotency_key")) {
        const existing = findByKey.get(idempotencyKey);
        if (existing) return { requirement: serialize(existing), created: false };
      }
      throw error;
    }
  };

  const listVisible = (user) => {
    if (user.role === "系统管理员") return listAll.all().map(serialize);
    if (user.role === "产品经理") {
      return listBySubmitterOrManager.all(user.account, user.name).map(serialize);
    }
    return listBySubmitter.all(user.account).map(serialize);
  };

  const canView = (user, requirement) => {
    if (!user || !requirement) return false;
    if (user.role === "系统管理员") return true;
    if (requirement.submitter?.account === user.account) return true;
    if (user.role === "产品经理" && requirement.productManager === user.name) return true;
    return false;
  };

  return {
    create,
    listVisible,
    canView,
    listBySubmitter: (account) => listBySubmitter.all(account).map(serialize),
    findById: (id) => serialize(findById.get(id)),
  };
};

const resolveStaticFile = (requestUrl) => {
  const pathname = decodeURIComponent(requestUrl.pathname);
  if (pathname === "/" || pathname === "/index.html" || pathname === "/prototype/" || pathname === "/prototype/index.html") {
    return STATIC_INDEX;
  }
  if (!pathname.startsWith("/assets/")) return null;
  const relative = pathname.slice("/assets/".length);
  if (!relative || relative.includes("..") || relative.includes("\\") || relative.startsWith("/")) return null;
  const candidate = path.resolve(ASSETS_DIR, relative);
  const rootWithSeparator = `${path.resolve(ASSETS_DIR)}${path.sep}`;
  if (!candidate.startsWith(rootWithSeparator) && candidate !== path.resolve(ASSETS_DIR)) return null;
  return candidate;
};

const serveStatic = (response, filePath, method) => {
  if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    sendText(response, 404, "资源不存在");
    return;
  }
  if (filePath === STATIC_INDEX) {
    const html = fs
      .readFileSync(filePath, "utf8")
      .replace(
        '<meta name="portal-runtime" content="static">',
        '<meta name="portal-runtime" content="server">'
      );
    response.writeHead(200, {
      ...SECURITY_HEADERS,
      "Content-Type": "text/html; charset=utf-8",
      "Content-Length": Buffer.byteLength(html),
      "Cache-Control": "no-store",
    });
    response.end(method === "HEAD" ? undefined : html);
    return;
  }
  const extension = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[extension] || "application/octet-stream";
  const stat = fs.statSync(filePath);
  response.writeHead(200, {
    ...SECURITY_HEADERS,
    "Content-Type": contentType,
    "Content-Length": stat.size,
    "Cache-Control": extension === ".html" ? "no-store" : "public, max-age=300",
  });
  if (method === "HEAD") {
    response.end();
    return;
  }
  fs.createReadStream(filePath).pipe(response);
};

export const startPortalServer = async ({ port = 8788, host = "127.0.0.1", dbPath = DEFAULT_DB_PATH } = {}) => {
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON;");
  createSchema(db, dbPath === ":memory:");
  const store = createRequirementStore(db);

  const sessions = new Map();
  const loginAttempts = new Map();

  const getSession = (request) => {
    const cookies = parseCookies(request.headers.cookie || "");
    const token = cookies[SESSION_COOKIE];
    if (!token) return null;
    const session = sessions.get(token);
    if (!session) return null;
    if (session.expiresAt <= Date.now()) {
      sessions.delete(token);
      return null;
    }
    return { token, ...session };
  };

  const createSession = (user) => {
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, { user, expiresAt: Date.now() + SESSION_TTL_MS });
    return token;
  };

  const sessionCookie = (token, maxAgeSeconds) =>
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}`;

  const checkLoginRateLimit = (key) => {
    const now = Date.now();
    const item = loginAttempts.get(key);
    if (!item) return { blocked: false };
    if (item.resetAt <= now) {
      loginAttempts.delete(key);
      return { blocked: false };
    }
    return { blocked: item.count >= 5, retryAfter: Math.ceil((item.resetAt - now) / 1000) };
  };

  const recordLoginFailure = (key) => {
    const now = Date.now();
    const item = loginAttempts.get(key);
    if (!item || item.resetAt <= now) {
      loginAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
      return;
    }
    item.count += 1;
  };

  const server = http.createServer(async (request, response) => {
    let requestUrl;
    try {
      requestUrl = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
    } catch (error) {
      sendJson(response, 400, { error: "请求地址无效" });
      return;
    }

    const method = request.method || "GET";
    const pathname = requestUrl.pathname;

    try {
      if (pathname === "/api/health" && method === "GET") {
        sendJson(response, 200, { ok: true, service: "requirement-portal", mode: "server" });
        return;
      }

      if (pathname === "/api/session" && method === "GET") {
        const session = getSession(request);
        sendJson(response, 200, session ? { authenticated: true, user: session.user } : { authenticated: false });
        return;
      }

      if (pathname === "/api/login" && method === "POST") {
        if (!hasValidOrigin(request)) {
          sendJson(response, 403, { error: "来源校验失败" });
          return;
        }
        const body = await readJsonBody(request);
        const account = typeof body.account === "string" ? body.account.trim().toLowerCase() : "";
        const password = typeof body.password === "string" ? body.password : "";
        const clientIp = request.socket.remoteAddress || "unknown";
        const attemptKey = `${clientIp}|${account}`;
        const rate = checkLoginRateLimit(attemptKey);
        if (rate.blocked) {
          sendJson(
            response,
            429,
            { error: "登录失败次数过多，请稍后再试" },
            { "Retry-After": String(rate.retryAfter || 900) }
          );
          return;
        }
        const user = DEMO_USERS.get(account);
        if (!user || !verifyDemoPassword(password)) {
          recordLoginFailure(attemptKey);
          sendJson(response, 401, { error: "账号或密码错误" });
          return;
        }
        loginAttempts.delete(attemptKey);
        const token = createSession(user);
        sendJson(response, 200, { user }, { "Set-Cookie": sessionCookie(token, Math.floor(SESSION_TTL_MS / 1000)) });
        return;
      }

      if (pathname === "/api/logout" && method === "POST") {
        if (!hasValidOrigin(request)) {
          sendJson(response, 403, { error: "来源校验失败" });
          return;
        }
        const session = getSession(request);
        if (session) sessions.delete(session.token);
        sendJson(response, 200, { ok: true }, { "Set-Cookie": sessionCookie("", 0) });
        return;
      }

      if (pathname === "/api/requirements" && method === "GET") {
        const session = getSession(request);
        if (!session) {
          sendJson(response, 401, { error: "请先登录" });
          return;
        }
        sendJson(response, 200, { requirements: store.listVisible(session.user) });
        return;
      }

      if (pathname === "/api/requirements" && method === "POST") {
        if (!hasValidOrigin(request)) {
          sendJson(response, 403, { error: "来源校验失败" });
          return;
        }
        const session = getSession(request);
        if (!session) {
          sendJson(response, 401, { error: "会话已失效，请重新登录" });
          return;
        }
        const idempotencyKey = String(request.headers["idempotency-key"] || "").trim();
        if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
          sendJson(response, 400, { error: "缺少有效的 Idempotency-Key" });
          return;
        }
        const body = await readJsonBody(request);
        const validationError = validateRequirementPayload(body);
        if (validationError) {
          sendJson(response, 400, { error: validationError });
          return;
        }
        const result = store.create(body, session.user, idempotencyKey);
        sendJson(response, result.created ? 201 : 200, result);
        return;
      }

      const requirementMatch = pathname.match(/^\/api\/requirements\/([^/]+)$/);
      if (requirementMatch && method === "GET") {
        const session = getSession(request);
        if (!session) {
          sendJson(response, 401, { error: "请先登录" });
          return;
        }
        const requirementId = decodeURIComponent(requirementMatch[1]);
        if (!/^REQ-[A-Za-z0-9-]{3,60}$/.test(requirementId)) {
          sendJson(response, 400, { error: "需求编号无效" });
          return;
        }
        const requirement = store.findById(requirementId);
        if (!requirement) {
          sendJson(response, 404, { error: "需求不存在" });
          return;
        }
        if (!store.canView(session.user, requirement)) {
          sendJson(response, 403, { error: "无权访问该需求" });
          return;
        }
        sendJson(response, 200, { requirement });
        return;
      }

      if (method === "GET" || method === "HEAD") {
        const staticFile = resolveStaticFile(requestUrl);
        serveStatic(response, staticFile, method);
        return;
      }

      sendJson(response, 404, { error: "接口或资源不存在" });
    } catch (error) {
      const status = Number(error?.status) || 500;
      if (status >= 500) {
        console.error("请求处理失败", error);
      }
      if (!response.headersSent) {
        sendJson(response, status, { error: status >= 500 ? "服务器内部错误" : error.message });
      } else {
        response.end();
      }
    }
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.off("error", reject);
      resolve();
    });
  });

  const address = server.address();
  const actualPort = typeof address === "object" && address ? address.port : port;

  const close = async () => {
    await new Promise((resolve) => server.close(() => resolve()));
    db.close();
  };

  return { server, db, port: actualPort, host, close };
};

const isMainModule =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  const port = Number(process.env.PORT) || 8788;
  const host = process.env.HOST || "127.0.0.1";
  const dbPath = process.env.PORTAL_DB_PATH || DEFAULT_DB_PATH;
  const instance = await startPortalServer({ port, host, dbPath });
  console.log(`需求智理全栈预览服务已启动: http://${host}:${instance.port}/`);
  console.log(`SQLite 数据库: ${dbPath}`);

  const shutdown = async () => {
    try {
      await instance.close();
    } finally {
      process.exit(0);
    }
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
