(function () {
  "use strict";

  const STATIC_VERSION = "2.9.0-static";
  const MIN_COMPLETENESS = 85;
  const EDITABLE_STATUSES = new Set(["草稿", "AI 澄清中", "待确认分析", "AI 澄清异常"]);
  const SERVICE_TARGET_OPTIONS = [
    "报价师",
    "店员（店长）",
    "零售商",
    "区域人员",
    "内部业务支撑",
  ];
  const SERVICE_TARGET_OPTION_SET = new Set(SERVICE_TARGET_OPTIONS);
  const SUBMITTED_STATUSES = new Set([
    "提交同步中",
    "待产品输出",
    "已关联",
    "已排期",
    "实施中",
    "验证中",
    "已上线",
    "已关闭",
  ]);
  const ALLOWED_ATTACHMENT_EXTENSIONS = new Set([
    ".txt",
    ".md",
    ".csv",
    ".json",
    ".log",
    ".pdf",
    ".docx",
    ".xlsx",
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
  ]);
  const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
  const MAX_RECORDS = 500;
  const AUTH_MODE = "shanhs-docs-static";

  const pathKey = (window.location.pathname || "/").replace(/\/index\.html$/i, "/");
  const STORAGE_KEY = `requirement-portal:static:v3:${pathKey}`;
  const SESSION_KEY = `${STORAGE_KEY}:session`;
  const WINDOW_STATE_PREFIX = "__REQ_PORTAL_STATE_V1__:";

  const STATIC_USERS = [
    {
      id: "usr_static_pm_huang",
      account: "huang.zhong",
      name: "黄中",
      role: "产品经理",
      department: "平台产品",
      jobTitle: "产品高级经理",
      avatar: "黄",
      dingtalkUserId: null,
    },
    {
      id: "usr_static_pm_liao",
      account: "liao.songping",
      name: "廖送平",
      role: "产品经理",
      department: "平台产品",
      jobTitle: "产品经理",
      avatar: "廖",
      dingtalkUserId: null,
    },
    {
      id: "usr_static_business",
      account: "business.demo",
      name: "业务体验人员",
      role: "业务人员",
      department: "平台产品",
      jobTitle: "业务体验",
      avatar: "业",
      dingtalkUserId: null,
    },
    {
      id: "usr_static_admin",
      account: "system.admin",
      name: "系统管理员",
      role: "系统管理员",
      department: "平台产品",
      jobTitle: "系统管理员",
      avatar: "管",
      dingtalkUserId: null,
    },
  ];

  const nowIso = () => new Date().toISOString();

  const randomToken = () => {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID().replace(/-/g, "");
    }
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  };

  const makeId = (prefix) => `${prefix}_${randomToken()}`;

  const pad = (value, size = 3) => String(value).padStart(size, "0");

  const errorWithStatus = (message, status = 400) =>
    Object.assign(new Error(message), { status });

  const isNonEmptyString = (value, min = 1, max = Infinity) => {
    if (typeof value !== "string") return false;
    const length = value.trim().length;
    return length >= min && length <= max;
  };

  const fitText = (value, max = 3800) => {
    const text = String(value || "").trim();
    if (text.length <= max) return text;
    return `${text.slice(0, Math.max(0, max - 1))}…`;
  };

  const compactStaticProductPlan = (value, max = 900) => {
    const text = String(value || "")
      .replace(/\r\n/g, "\n")
      .replace(/\*\*(.*?)\*\*/g, "$1")
      .trim();
    if (!text) return "";
    const lines = text
      .split(/\n+/)
      .map((line) =>
        fitText(
          line
            .replace(/^#{1,6}\s*/, "")
            .replace(/^\s*(?:[-*•·]|\d{1,2}[.、)])\s*/, "")
            .replace(/\s+/g, " ")
            .trim(),
          text.includes("\n") ? 180 : max
        )
      )
      .filter(Boolean)
      .slice(0, 5);
    return fitText(lines.join("\n"), max);
  };

  const buildStaticProductPlan = ({
    business = "",
    functional = "",
    quality = "",
    gaps = [],
  } = {}) => {
    const oneLine = (value, max = 120) =>
      fitText(String(value || "").replace(/\s+/g, " ").trim(), max);
    const gapList = (Array.isArray(gaps) ? gaps : [gaps])
      .map((item) => oneLine(item, 32))
      .filter(Boolean)
      .slice(0, 3);
    return compactStaticProductPlan(
      [
        `推荐方案：${oneLine(business) || "围绕已确认目标形成最小有效闭环。"}`,
        "方案范围：首期覆盖已确认核心场景，未明确能力暂缓。",
        `核心流程：${oneLine(functional) || "按已确认流程完成核心操作并记录处理状态。"}`,
        `关键规则：${oneLine(quality) || "按角色授权，异常可处理并保留审计。"}`,
        `风险与待确认：${
          gapList.length
            ? gapList.join("；")
            : "关键规则已补齐，评审前复核范围与验收口径。"
        }`,
      ].join("\n")
    );
  };

  const cloneUsers = () =>
    STATIC_USERS.map((user) => ({
      ...user,
      status: "active",
      contextSyncedAt: nowIso(),
      createdAt: nowIso(),
      updatedAt: nowIso(),
    }));

  const createInitialStore = () => ({
    schema: 3,
    users: cloneUsers(),
    requirements: [],
    notifications: [],
    outboxEvents: [],
    auditLogs: [],
    importJobs: [],
    sequences: {
      audit: 0,
      customer: 0,
    },
    workerLastTick: null,
  });

  const normalizeStore = (raw) => {
    if (!raw || typeof raw !== "object" || raw.schema !== 3) return createInitialStore();
    const fallback = createInitialStore();
    return {
      schema: 3,
      users: Array.isArray(raw.users) && raw.users.length ? raw.users : fallback.users,
      requirements: Array.isArray(raw.requirements) ? raw.requirements : [],
      notifications: Array.isArray(raw.notifications) ? raw.notifications : [],
      outboxEvents: Array.isArray(raw.outboxEvents) ? raw.outboxEvents : [],
      auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : [],
      importJobs: Array.isArray(raw.importJobs) ? raw.importJobs : [],
      sequences: {
        audit: Number(raw.sequences?.audit) || 0,
        customer: Number(raw.sequences?.customer) || 0,
      },
      workerLastTick: raw.workerLastTick || null,
    };
  };

  const storageAvailable = (name) => {
    try {
      const storage = window[name];
      const probeKey = `${STORAGE_KEY}:probe`;
      storage.setItem(probeKey, "1");
      storage.removeItem(probeKey);
      return true;
    } catch (error) {
      return false;
    }
  };

  const localStorageAvailable = storageAvailable("localStorage");
  const sessionStorageAvailable = storageAvailable("sessionStorage");
  const useWindowState = !localStorageAvailable || !sessionStorageAvailable;

  const readWindowState = () => {
    if (!useWindowState) return null;
    try {
      const raw = typeof window.name === "string" ? window.name : "";
      if (!raw.startsWith(WINDOW_STATE_PREFIX)) return null;
      const state = JSON.parse(raw.slice(WINDOW_STATE_PREFIX.length));
      if (!state || state.storageKey !== STORAGE_KEY) return null;
      return state;
    } catch (error) {
      return null;
    }
  };

  const windowState = readWindowState();
  let memorySessionUserId = null;
  let sessionUserId = null;
  let outboxTimer = null;

  const loadStoredState = () => {
    if (localStorageAvailable) {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) return normalizeStore(JSON.parse(raw));
      } catch (error) {
        // 继续使用同标签页兜底状态。
      }
    }
    if (windowState?.store) return normalizeStore(windowState.store);
    return createInitialStore();
  };

  const store = loadStoredState();

  const persistWindowState = () => {
    if (!useWindowState) return false;
    try {
      window.name = `${WINDOW_STATE_PREFIX}${JSON.stringify({
        storageKey: STORAGE_KEY,
        store,
        sessionUserId: sessionUserId || null,
      })}`;
      return true;
    } catch (error) {
      return false;
    }
  };

  const persistStore = () => {
    let persisted = false;
    if (localStorageAvailable) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
        persisted = true;
      } catch (error) {
        // 继续写入同标签页兜底状态。
      }
    }
    return persistWindowState() || persisted;
  };

  const readStoredSession = () => {
    if (sessionStorageAvailable) {
      try {
        const stored = window.sessionStorage.getItem(SESSION_KEY);
        if (stored) return stored;
      } catch (error) {
        // 继续使用同标签页兜底身份。
      }
    }
    return windowState?.sessionUserId || memorySessionUserId || null;
  };

  const writeStoredSession = (userId) => {
    memorySessionUserId = userId || null;
    sessionUserId = userId || null;
    if (sessionStorageAvailable) {
      try {
        if (userId) window.sessionStorage.setItem(SESSION_KEY, userId);
        else window.sessionStorage.removeItem(SESSION_KEY);
      } catch (error) {
        // 继续写入同标签页兜底身份。
      }
    }
    persistWindowState();
  };

  sessionUserId = readStoredSession();
  persistStore();

  const serializeUser = (user) => {
    if (!user) return null;
    return {
      id: user.id,
      account: user.account,
      name: user.name,
      role: user.role,
      department: user.department || "",
      jobTitle: user.jobTitle || "",
      avatar: user.avatar || String(user.name || "用").slice(0, 1),
      dingtalkUserId: user.dingtalkUserId || null,
      status: user.status,
      contextSyncedAt: user.contextSyncedAt || null,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  };

  const currentUser = () => {
    if (!sessionUserId) return null;
    const user = store.users.find((item) => item.id === sessionUserId && item.status === "active");
    if (!user) {
      sessionUserId = null;
      writeStoredSession(null);
      return null;
    }
    return user;
  };

  const requireUser = () => {
    const user = currentUser();
    if (!user) throw errorWithStatus("请先通过 Shanhs Docs 授权进入静态发布版", 401);
    return user;
  };

  const requireAdmin = () => {
    const user = requireUser();
    if (user.role !== "系统管理员") throw errorWithStatus("仅系统管理员可执行该操作", 403);
    return user;
  };

  const isManager = (user) => user?.role === "产品经理" || user?.role === "系统管理员";

  const resolveProductManager = (value) => {
    if (!value) return null;
    const text = String(value);
    const user = store.users.find(
      (item) =>
        (item.id === text || item.name === text) &&
        item.role === "产品经理" &&
        item.status === "active"
    );
    if (!user) return null;
    return {
      id: user.id,
      name: user.name,
      department: user.department || "",
      productLine: user.jobTitle || "",
    };
  };

  const logAudit = (actor, action, entityType, entityId, detail = {}) => {
    store.sequences.audit += 1;
    store.auditLogs.unshift({
      id: store.sequences.audit,
      actorId: actor?.id || null,
      actorAccount: actor?.account || null,
      action,
      entityType,
      entityId: entityId === null || entityId === undefined ? null : String(entityId),
      detail,
      createdAt: nowIso(),
    });
    if (store.auditLogs.length > 300) store.auditLogs.length = 300;
  };

  const canViewRaw = (user, requirement) => {
    if (!user || !requirement) return false;
    if (user.role === "系统管理员") return true;
    if (
      requirement.submitterId === user.id ||
      requirement.submitterAccount === user.account
    ) {
      return true;
    }
    if (user.role === "产品经理") {
      return (
        requirement.productManagerId === user.id ||
        requirement.productManager === user.name ||
        requirement.currentManagerId === user.id ||
        requirement.currentManager === user.name
      );
    }
    return false;
  };

  const requireRequirementView = (id, user) => {
    const requirement = store.requirements.find((item) => item.id === id);
    if (!requirement) throw errorWithStatus("需求不存在", 404);
    if (!canViewRaw(user, requirement)) throw errorWithStatus("无权访问该需求", 403);
    return requirement;
  };

  const isOwner = (user, requirement) =>
    Boolean(
      user &&
        requirement &&
        (requirement.submitterId === user.id ||
          requirement.submitterAccount === user.account)
    );

  const canEditRaw = (user, requirement) =>
    Boolean(
      isOwner(user, requirement) &&
        EDITABLE_STATUSES.has(requirement.status) &&
        !requirement.submittedAt
    );

  const requireEditable = (id, user) => {
    const requirement = requireRequirementView(id, user);
    if (!canEditRaw(user, requirement)) {
      throw errorWithStatus("当前需求不在可编辑状态", 409);
    }
    return requirement;
  };

  const canManageRaw = (user, requirement) =>
    Boolean(user && requirement && isManager(user) && canViewRaw(user, requirement));

  const nextRequirementId = () => {
    const date = new Date();
    const prefix = `REQ-${date.getFullYear()}${pad(date.getMonth() + 1, 2)}${pad(
      date.getDate(),
      2
    )}-`;
    const max = store.requirements.reduce((current, item) => {
      if (!String(item.id).startsWith(prefix)) return current;
      const numeric = Number.parseInt(String(item.id).slice(prefix.length), 10);
      return Number.isFinite(numeric) ? Math.max(current, numeric) : current;
    }, 0);
    return `${prefix}${pad(max + 1, 3)}`;
  };

  const serializeAnalysis = (analysis) => {
    if (!analysis) return null;
    const productPlan =
      compactStaticProductPlan(analysis.productPlan || analysis.product_plan) ||
      buildStaticProductPlan({
        business: analysis.business,
        functional: analysis.functional,
        quality: analysis.quality,
        gaps: analysis.gaps,
      });
    return {
      version: analysis.version,
      inputVersion: analysis.inputVersion,
      completeness: analysis.completeness,
      productPlan,
      business: analysis.business,
      user: analysis.user,
      functional: analysis.functional,
      quality: analysis.quality,
      gaps: Array.isArray(analysis.gaps) ? analysis.gaps : [],
      sources: Array.isArray(analysis.sources) ? analysis.sources : [],
      status: analysis.status,
      skillVersion: analysis.skillVersion,
      model: analysis.model,
      confirmedBy: analysis.confirmedBy || null,
      confirmedAt: analysis.confirmedAt || null,
      createdAt: analysis.createdAt,
    };
  };

  const emptyAnalysis = () => ({
    version: 0,
    inputVersion: 1,
    completeness: 0,
    productPlan: "",
    business: "",
    user: "",
    functional: "",
    quality: "",
    gaps: [],
    sources: [],
    status: "",
    skillVersion: "",
    model: "",
    confirmedBy: null,
    confirmedAt: null,
    createdAt: null,
  });

  const buildTimeline = (requirement) => {
    const events = Array.isArray(requirement.events) ? requirement.events : [];
    const submitted = events.find((event) => event.type === "requirement.submitted");
    const routed = events.find((event) => event.type === "requirement.routed");
    const linked = events.find((event) => event.type === "requirement.product_linked");
    const online = events.find((event) => event.type === "requirement.online");
    const isSubmitted =
      Boolean(requirement.submittedAt) || SUBMITTED_STATUSES.has(requirement.status);
    return [
      {
        title: isSubmitted ? "业务需求已提交（静态发布版）" : "需求草稿已创建",
        detail: isSubmitted
          ? submitted?.detail || `四层分析由${requirement.submitterName}确认`
          : `当前输入版本 v${requirement.inputVersion || 1}，分析版本 v${
              requirement.confirmedAnalysisVersion || 0
            }`,
        time: isSubmitted
          ? requirement.submittedAt || requirement.createdAt
          : requirement.createdAt,
        state: "done",
      },
      {
        title: "客户诉求创建（静态模拟）",
        detail: requirement.customerWorkItem
          ? `${requirement.customerWorkItem.id} · 仅浏览器内流程模拟，未连接真实云效`
          : isSubmitted
            ? "已进入浏览器内本地队列"
            : "正式提交后进入本地流程模拟",
        time: requirement.customerWorkItem
          ? requirement.lastSyncedAt || requirement.updatedAt
          : "",
        state: requirement.customerWorkItem ? "done" : isSubmitted ? "active" : "",
      },
      {
        title: "产品人员路由",
        detail: `当前跟进人：${
          requirement.currentManager || requirement.productManager || "未指定"
        }${requirement.productLine ? ` · ${requirement.productLine}` : ""}`,
        time: routed?.createdAt || "",
        state: requirement.customerWorkItem
          ? routed
            ? "done"
            : "active"
          : "",
      },
      {
        title: "产品类型需求关联",
        detail: requirement.productWorkItem
          ? `${requirement.productWorkItem.id} · ${requirement.productWorkItem.status}`
          : "等待产品经理在静态发布版中输入模拟工作项编号",
        time: linked?.createdAt || "",
        state: requirement.productWorkItem
          ? "done"
          : requirement.customerWorkItem
            ? "active"
            : "",
      },
      {
        title: "需求上线通知（静态模拟）",
        detail:
          requirement.status === "已上线"
            ? "仅记录在浏览器内，不发送真实钉钉消息"
            : "等待在静态发布版中推进到已上线",
        time: online?.createdAt || "",
        state: requirement.status === "已上线" ? "done" : "",
      },
    ];
  };

  const serializeRequirement = (requirement, detail = false) => {
    const latest = requirement.analyses?.[0] || null;
    const notifications = store.notifications
      .filter((item) => item.requirementId === requirement.id)
      .slice()
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 50)
      .map((item) => ({
        id: item.id,
        eventId: item.eventId,
        channel: item.channel,
        recipient: item.recipient,
        recipientUserId: item.recipientUserId,
        template: item.template,
        status: item.status,
        attempts: item.attempts,
        payloadSummary: item.payloadSummary,
        error: item.error || null,
        sentAt: item.sentAt || null,
        createdAt: item.createdAt,
      }));

    const base = {
      id: requirement.id,
      idempotencyKey: requirement.idempotencyKey,
      title: requirement.title,
      background: requirement.background,
      expectedChange: requirement.expectedChange,
      productManager: requirement.productManager,
      productManagerId: requirement.productManagerId,
      productLine: requirement.productLine || "",
      currentManager: requirement.currentManager || requirement.productManager,
      currentManagerId: requirement.currentManagerId || requirement.productManagerId,
      routeNote: requirement.routeNote || "",
      productSummary: requirement.productSummary || "",
      projectName: requirement.projectName || "其他",
      priority: requirement.priority || "P2/主要",
      serviceTargets: Array.isArray(requirement.serviceTargets) && requirement.serviceTargets.length
        ? requirement.serviceTargets.slice()
        : ["内部业务支撑"],
      analysis: latest ? serializeAnalysis(latest) : emptyAnalysis(),
      inputVersion: requirement.inputVersion || 1,
      confirmedAnalysisVersion: requirement.confirmedAnalysisVersion || null,
      submitter: {
        id: requirement.submitterId,
        account: requirement.submitterAccount,
        name: requirement.submitterName,
        department: requirement.submitterDepartment || "",
      },
      status: requirement.status,
      syncStatus: requirement.syncStatus,
      syncError: requirement.syncError || "",
      sourceMode: "static-browser",
      createdAt: requirement.createdAt,
      updatedAt: requirement.updatedAt,
      submittedAt: requirement.submittedAt || null,
      lastSyncedAt: requirement.lastSyncedAt || null,
      dingtalkRecord: requirement.dingtalkRecord || null,
      customerWorkItem: requirement.customerWorkItem || null,
      productWorkItem: requirement.productWorkItem || null,
      timeline: buildTimeline(requirement),
      notifications,
    };

    if (!detail) return base;

    return {
      ...base,
      analyses: (requirement.analyses || []).map(serializeAnalysis),
      inputs: (requirement.inputs || []).map((item) => ({ ...item })),
      clarifications: (requirement.clarifications || []).map((item) => ({
        ...item,
        questions: Array.isArray(item.questions) ? item.questions.slice() : [],
      })),
      attachments: (requirement.attachments || []).map((item) => ({ ...item })),
      outbox: store.outboxEvents
        .filter((event) => event.aggregateId === requirement.id)
        .map((event) => ({
          id: event.id,
          eventType: event.eventType,
          status: event.status,
          attempts: event.attempts,
          lastError: event.lastError || null,
          availableAt: event.availableAt,
          processedAt: event.processedAt || null,
        })),
    };
  };

  const addRequirementEvent = (requirement, type, detail, createdAt = nowIso()) => {
    requirement.events = requirement.events || [];
    requirement.events.push({
      id: makeId("re"),
      type,
      detail,
      createdAt,
    });
  };

  const enqueueOutbox = (eventType, aggregateId, idempotencyKey, payload = {}) => {
    const existing = store.outboxEvents.find(
      (event) => event.idempotencyKey === idempotencyKey
    );
    if (existing) return existing;
    const now = nowIso();
    const event = {
      id: makeId("evt"),
      eventType,
      aggregateId,
      idempotencyKey,
      payload,
      status: "pending",
      attempts: 0,
      maxAttempts: 6,
      availableAt: now,
      processedAt: null,
      lastError: null,
      createdAt: now,
      updatedAt: now,
    };
    store.outboxEvents.unshift(event);
    return event;
  };

  const addNotification = ({
    eventId,
    requirement,
    recipient,
    template,
    payloadSummary,
  }) => {
    const existing = store.notifications.find(
      (item) =>
        item.eventId === eventId &&
        item.requirementId === requirement.id &&
        item.template === template
    );
    if (existing) return existing;
    const now = nowIso();
    const notification = {
      id: makeId("ntf"),
      eventId,
      requirementId: requirement.id,
      channel: "browser-static",
      recipient: recipient?.name || recipient?.account || "未指定",
      recipientUserId: recipient?.id || null,
      template,
      status: "sent",
      attempts: 1,
      payloadSummary:
        payloadSummary || "静态发布版仅记录在浏览器内，未发送真实钉钉消息",
      error: null,
      sentAt: now,
      createdAt: now,
      updatedAt: now,
    };
    store.notifications.unshift(notification);
    return notification;
  };

  const findUser = (id, name) => {
    if (id) {
      const byId = store.users.find((user) => user.id === id);
      if (byId) return byId;
    }
    if (name) return store.users.find((user) => user.name === name) || null;
    return null;
  };

  const processOutboxEvent = (event) => {
    const requirement = store.requirements.find(
      (item) => item.id === event.aggregateId
    );
    if (!requirement) throw new Error(`需求不存在：${event.aggregateId}`);
    const now = nowIso();

    if (event.eventType === "yunxiao.customer.create") {
      if (!requirement.customerWorkItem) {
        store.sequences.customer += 1;
        const customerId = `LOCAL-BR-${pad(store.sequences.customer, 4)}`;
        requirement.customerWorkItem = {
          id: customerId,
          url: "",
          status: "静态模拟 · 待处理",
        };
        requirement.status = "待产品输出";
        requirement.syncStatus = "静态模拟 · 已排队";
        requirement.lastSyncedAt = now;
        requirement.syncError = "";
        requirement.updatedAt = now;
        addRequirementEvent(
          requirement,
          "local.customer.created",
          `静态发布版生成浏览器内客户诉求占位 ${customerId}（未连接真实云效）`,
          now
        );
        enqueueOutbox(
          "dingtalk.table.upsert",
          requirement.id,
          `static:table:${requirement.id}:customer-created`,
          { reason: "customer-created", requirementId: requirement.id }
        );
        enqueueOutbox(
          "dingtalk.bot.notify",
          requirement.id,
          `static:bot:${requirement.id}:new`,
          {
            recipientId: requirement.productManagerId,
            recipientName: requirement.productManager,
            template: "新需求待处理（静态模拟）",
            requirementId: requirement.id,
          }
        );
      }
      return;
    }

    if (event.eventType === "dingtalk.table.upsert") {
      requirement.syncStatus = "静态模拟 · 已记录";
      requirement.lastSyncedAt = now;
      requirement.updatedAt = now;
      return;
    }

    if (event.eventType === "dingtalk.bot.notify") {
      const payload = event.payload || {};
      const recipient =
        findUser(payload.recipientId, payload.recipientName) ||
        findUser(requirement.submitterId, requirement.submitterName) || {
          id: requirement.submitterId,
          name: requirement.submitterName,
        };
      addNotification({
        eventId: event.id,
        requirement,
        recipient,
        template: payload.template || "静态流程通知",
        payloadSummary: `【静态模拟】${requirement.title}`,
      });
      return;
    }

    if (event.eventType === "requirement.online") {
      const recipient =
        findUser(requirement.submitterId, requirement.submitterName) || {
          id: requirement.submitterId,
          name: requirement.submitterName,
        };
      addNotification({
        eventId: event.id,
        requirement,
        recipient,
        template: "需求已上线（静态模拟）",
        payloadSummary: `【静态模拟】${requirement.title} 已推进到已上线`,
      });
      return;
    }
  };

  const processOutboxBatch = () => {
    let processed = 0;
    while (processed < 50) {
      const event = store.outboxEvents.find((item) => item.status === "pending");
      if (!event) break;
      const now = nowIso();
      event.status = "processing";
      event.attempts = (Number(event.attempts) || 0) + 1;
      event.updatedAt = now;
      try {
        processOutboxEvent(event);
        event.status = "processed";
        event.processedAt = nowIso();
        event.updatedAt = event.processedAt;
        event.lastError = null;
      } catch (error) {
        event.status = "pending";
        event.lastError = error.message || "静态模拟流程失败";
        event.availableAt = new Date(Date.now() + 5000).toISOString();
        event.updatedAt = nowIso();
      }
      processed += 1;
    }
    if (processed) {
      store.workerLastTick = nowIso();
      persistStore();
    }
    return processed;
  };

  const flushMaturedOutbox = () => {
    const now = Date.now();
    const hasMaturePending = store.outboxEvents.some(
      (event) =>
        event.status === "pending" &&
        now - new Date(event.createdAt).getTime() >= 250
    );
    if (hasMaturePending) processOutboxBatch();
  };

  const scheduleOutbox = () => {
    if (outboxTimer) return;
    outboxTimer = window.setTimeout(() => {
      outboxTimer = null;
      processOutboxBatch();
    }, 450);
  };

  const workerStatus = () => {
    const counts = store.outboxEvents.reduce((acc, event) => {
      acc[event.status] = (acc[event.status] || 0) + 1;
      return acc;
    }, {});
    return {
      running: false,
      enabled: false,
      lastTick: store.workerLastTick,
      lastError: null,
      counts,
    };
  };

  const integrationsDescriptor = () => ({
    productMaster: {
      mode: "static",
      skillVersion: "static-preview@1.0",
      model: "静态规则预览引擎",
      wireApi: "browser",
      localConfig: null,
      minCompleteness: MIN_COMPLETENESS,
      configured: true,
    },
    yunxiao: {
      mode: "static",
      configured: true,
    },
    dingtalkTable: {
      mode: "static",
      configured: true,
    },
    dingtalkBot: {
      mode: "static",
      configured: true,
    },
  });

  const validateRequirementInput = (payload) => {
    if (!isNonEmptyString(payload.title, 1, 60)) {
      return "需求标题必须为 1 至 60 个字符";
    }
    if (!isNonEmptyString(payload.background, 10, 2000)) {
      return "需求背景必须为 10 至 2000 个字符";
    }
    if (!isNonEmptyString(payload.expectedChange, 10, 2000)) {
      return "预期变化必须为 10 至 2000 个字符";
    }
    return "";
  };

  const normalizeServiceTargets = (value, fallback = ["内部业务支撑"]) => {
    if (value === undefined) return fallback.slice();
    const raw = Array.isArray(value) ? value : [value];
    const selected = [
      ...new Set(
        raw
          .map((item) => String(item || "").trim())
          .filter(Boolean)
      ),
    ];
    if (!selected.length) {
      throw errorWithStatus("请选择至少一个服务对象", 400);
    }
    const invalid = selected.find((item) => !SERVICE_TARGET_OPTION_SET.has(item));
    if (invalid) {
      throw errorWithStatus(`服务对象“${invalid}”不在钉钉需求收集表选项中`, 400);
    }
    return SERVICE_TARGET_OPTIONS.filter((item) => selected.includes(item));
  };

  const validateLegacyPayload = (payload) => {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return "导入记录格式无效";
    }
    const inputError = validateRequirementInput(payload);
    if (inputError) return inputError;
    if (!resolveProductManager(payload.productManager)) {
      return "关联产品经理无效或已停用";
    }
    if (!payload.analysis || typeof payload.analysis !== "object") {
      return "四层需求分析不能为空";
    }
    for (const [label, value] of [
      ["业务需求", payload.analysis.business],
      ["用户需求", payload.analysis.user],
      ["功能需求", payload.analysis.functional],
      ["非功能需求", payload.analysis.quality],
    ]) {
      if (!isNonEmptyString(value, 8, 4000)) {
        return `${label}必须为 8 至 4000 个字符`;
      }
    }
    const suppliedPlan = String(
      payload.analysis.productPlan || payload.analysis.product_plan || ""
    ).trim();
    if (suppliedPlan && (suppliedPlan.length < 16 || suppliedPlan.length > 1200)) {
      return "产品方案必须为 16 至 1200 个字符";
    }
    const version = Number(payload.analysis.version);
    if (!Number.isInteger(version) || version < 1 || version > 999) {
      return "分析版本必须为 1 至 999 的整数";
    }
    const completeness = Number(payload.analysis.completeness);
    if (!Number.isFinite(completeness) || completeness < 0 || completeness > 100) {
      return "信息完整度必须为 0 至 100";
    }
    if (completeness < MIN_COMPLETENESS) {
      return `信息完整度未达到 ${MIN_COMPLETENESS}%`;
    }
    if (payload.consent !== true) {
      return "请先确认已核对四层需求分析";
    }
    return "";
  };

  const STATIC_GAP_DEFINITIONS = [
    {
      key: "rule",
      gap: "识别或判定规则待补充",
      question: "按什么条件识别或判定？",
      applies: /识别|判定|判断|预警|异常|匹配|计算|评分|检测|筛选|校验|统计|汇总/,
      resolved:
        /(?:识别|判定|判断|命中|触发).{0,6}(?:口径|规则|条件|阈值)|异常.{0,4}(?:判定|识别|判断).{0,6}(?:口径|规则|条件|阈值)|阈值|超过|低于|大于|小于|连续\s*\d+|\d+\s*%|日环比|周环比|月环比|同比|按.{0,12}(?:字段|维度|条件|规则)|命中/,
    },
    {
      key: "state",
      gap: "处理状态与流转待补充",
      question: "处理状态有哪些、如何流转？",
      applies: /处理|跟进|流转|状态|进度|审批|审核|关闭|完成/,
      resolved:
        /待处理|处理中|已完成|已关闭|已驳回|待确认|待审核|已通过|已拒绝|已退回|重试中|待跟进|跟进中|已处理|已流转|状态.{0,8}(?:包括|分为|为)/,
    },
    {
      key: "channel",
      gap: "通知渠道与触达对象待补充",
      question: "通过什么渠道提醒谁？",
      applies: /通知|提醒|推送|发送|消息/,
      resolved: /钉钉|企业微信|企微|短信|邮件|站内信|消息中心|APP|微信|电话|待办/,
    },
    {
      key: "source",
      gap: "数据来源与更新方式待补充",
      question: "数据从哪里取、多久更新？",
      applies: /日报|数据|同步|导入|获取|看板|列表|记录|进度/,
      resolved:
        /来源|从.{0,16}(?:取|同步|导入|接口)|(?:每日|每天|实时|定时).{0,16}(?:同步|更新|刷新|取数)|(?:同步|更新|刷新).{0,8}(?:每日|每天|实时|定时|小时|分钟)|现有.{0,8}系统|业务系统|接口/,
    },
    {
      key: "permission",
      gap: "角色分工与操作边界待补充",
      question: "不同角色分别能查看和处理什么？",
      applies: /区域经理|门店负责人|产品经理|管理员|业务人员|审核人|审批人|提交人|查看|处理|管理/,
      resolved:
        /(?:仅|只|只能|各自|分别).{0,24}(?:查看|看|操作|编辑|处理|管理|负责)|权限|授权|角色.{0,8}(?:分工|边界)/,
    },
    {
      key: "relation",
      gap: "关联规则待补充",
      question: "需要关联哪些对象、按什么规则？",
      applies: /关联|绑定|映射/,
      resolved:
        /关联.{0,16}(?:编号|ID|云效|项目|一个|多个|自动|手动)|按.{0,12}关联|绑定.{0,12}(?:编号|ID)|映射规则/,
    },
    {
      key: "fallback",
      gap: "失败兜底处理待补充",
      question: "失败或超时后怎么继续处理？",
      applies: /失败|超时|重试|兜底/,
      resolved: /重试|兜底|人工|补跑|告警|保留.{0,8}(?:清单|记录)/,
    },
    {
      key: "scope",
      gap: "首期交付边界待补充",
      question: "首期先覆盖哪些范围？",
      applies:
        /全部|所有|跨部门|集团|全域|多个.{0,6}(?:系统|部门|表格|区域)|统一.{0,8}(?:页面|看板|平台)/,
      resolved: /首期|范围|试点|分批|灰度|暂缓|不包含|仅覆盖|优先/,
    },
    {
      key: "metric",
      gap: "预期效果验收标准待补充",
      question: "上线后用什么结果判断做成了？",
      applies: /验收|指标|目标|降低.{0,12}(?:耗时|成本)|提升.{0,12}(?:效率|准确)|减少.{0,12}(?:遗漏|耗时)/,
      resolved: /验收|指标|准确率|成功率|闭环率|时效|时长|目标|达到|\d+\s*%/,
    },
  ];

  const normalizeQuestionKey = (value) =>
    String(value || "")
      .replace(/[？?。！!，,；;：:\s"'“”‘’（）()【】[\]]/g, "")
      .toLowerCase();

  const signalKeyForQuestion = (value) => {
    const text = String(value || "");
    if (/关联|绑定|映射/.test(text)) return "relation";
    if (/渠道|通知|提醒|推送|发给谁|触达/.test(text)) return "channel";
    if (/状态|流转/.test(text)) return "state";
    if (/来源|从哪里取|多久更新|数据|同步/.test(text)) return "source";
    if (/角色|权限|谁能|分工|各自能/.test(text)) return "permission";
    if (/失败|超时|重试|兜底/.test(text)) return "fallback";
    if (/验收|指标|上线标准|达成|结果判断|做成了/.test(text)) return "metric";
    if (/范围|首期|阶段|灰度|分批|覆盖/.test(text)) return "scope";
    if (/条件|判定|识别|口径|阈值|判断|规则/.test(text)) return "rule";
    return "";
  };

  const buildStaticPreview = (requirement) => {
    const userAnswers = (requirement.clarifications || [])
      .filter((item) => item.role === "user")
      .map((item) => item.content)
      .join("\n");
    const sourceText = `${requirement.background}\n${requirement.expectedChange}\n${userAnswers}`;
    const answeredQuestionKeys = new Set();
    const askedQuestionKeys = new Set();
    let pendingQuestionKey = "";
    for (const item of requirement.clarifications || []) {
      if (item.role === "assistant") {
        const question = Array.isArray(item.questions) ? String(item.questions[0] || "") : "";
        if (question) askedQuestionKeys.add(normalizeQuestionKey(question));
        pendingQuestionKey = signalKeyForQuestion(question);
      } else if (item.role === "user") {
        if (pendingQuestionKey) answeredQuestionKeys.add(pendingQuestionKey);
        pendingQuestionKey = "";
      }
    }
    const applicableDefinitions = STATIC_GAP_DEFINITIONS.filter((definition) =>
      definition.applies.test(sourceText)
    );
    const signals = Object.fromEntries(
      applicableDefinitions.map((definition) => [
        definition.key,
        definition.resolved.test(sourceText) || answeredQuestionKeys.has(definition.key),
      ])
    );

    const pendingDefinitions = applicableDefinitions.filter(
      (definition) => !signals[definition.key]
    );
    const gaps = pendingDefinitions.map((definition) => definition.gap).slice(0, 3);

    const resolvedCount = Object.values(signals).filter(Boolean).length;
    const totalCount = Math.max(1, applicableDefinitions.length);
    let completeness = 45 + Math.round((resolvedCount / totalCount) * 55);
    if (!gaps.length) completeness = Math.max(completeness, MIN_COMPLETENESS);
    if (gaps.length && completeness >= 100) completeness = 99;
    completeness = Math.max(0, Math.min(100, completeness));

    const nextDefinition = pendingDefinitions.find(
      (definition) =>
        !signals[definition.key] &&
        !askedQuestionKeys.has(normalizeQuestionKey(definition.question))
    );
    const questions = nextDefinition ? [nextDefinition.question] : [];
    const answersSummary = userAnswers
      ? `\n已补充：${fitText(userAnswers, 100)}`
      : "";
    const business = fitText(
      `背景：${requirement.background.slice(0, 58)}；目标：${requirement.expectedChange.slice(0, 58)}`,
      124
    );
    const user = fitText(
      `提交人发起并确认，${requirement.productManager}跟进，管理员查看全局。`,
      64
    );
    const functional = fitText(
      `逐轮澄清后生成四层分析，确认后提交并按人员路由推进。${answersSummary}`,
      120
    );
    const quality = fitText(
      `按角色授权，重复提交幂等，失败可重试并保留审计。待确认：${
        gaps.length ? gaps.slice(0, 2).join("、") : "无"
      }。`,
      120
    );
    const productPlan = buildStaticProductPlan({
      business: `优先实现“${requirement.expectedChange}”形成最小有效闭环。`,
      functional: `围绕“${requirement.title}”完成核心操作、状态记录与人员协同。`,
      quality: `按角色授权并保留处理记录${
        userAnswers ? `；已确认：${userAnswers}` : ""
      }。`,
      gaps,
    });

    return {
      productPlan,
      business,
      user,
      functional,
      quality,
      completeness,
      gaps,
      questions,
      sources: [
        { type: "requirement", label: "当前浏览器内的原始需求输入" },
        { type: "static-preview", label: "浏览器内规则预览（未调用真实模型）" },
      ],
    };
  };

  const runStaticAnalysis = (requirement, user) => {
    const preview = buildStaticPreview(requirement);
    const nextVersion =
      (requirement.analyses || []).reduce(
        (max, item) => Math.max(max, Number(item.version) || 0),
        0
      ) + 1;
    const now = nowIso();
    for (const analysis of requirement.analyses || []) {
      if (analysis.status === "confirmed") analysis.status = "superseded";
    }
    const analysis = {
      version: nextVersion,
      inputVersion: requirement.inputVersion || 1,
      completeness: preview.completeness,
      productPlan: preview.productPlan,
      business: preview.business,
      user: preview.user,
      functional: preview.functional,
      quality: preview.quality,
      gaps: preview.gaps,
      sources: preview.sources,
      status: "generated",
      skillVersion: "static-preview@1.0",
      model: "静态规则预览引擎",
      confirmedBy: null,
      confirmedAt: null,
      createdAt: now,
    };
    requirement.analyses = [analysis, ...(requirement.analyses || [])];
    requirement.status =
      preview.completeness >= MIN_COMPLETENESS && preview.gaps.length === 0
        ? "待确认分析"
        : "AI 澄清中";
    requirement.confirmedAnalysisVersion = null;
    requirement.syncError = "";
    requirement.updatedAt = now;

    const assistantContent = preview.questions.length
      ? ""
      : preview.gaps.length
        ? `仍有 ${preview.gaps.length} 项关键信息待补充，可进入分析页人工补齐。`
        : "关键信息已补齐，可确认分析。";
    const previousMessage = requirement.clarifications.at(-1);
    const repeatedNotice =
      !preview.questions.length &&
      previousMessage?.role === "assistant" &&
      Array.isArray(previousMessage.questions) &&
      previousMessage.questions.length === 0 &&
      String(previousMessage.content || "").trim() === assistantContent;
    if (!repeatedNotice) {
      requirement.clarifications.push({
        id: makeId("msg"),
        inputVersion: requirement.inputVersion || 1,
        role: "assistant",
        content: assistantContent,
        questions: preview.questions,
        createdAt: now,
      });
    }
    addRequirementEvent(
      requirement,
      "requirement.analysis_generated",
      `静态规则预览生成分析 v${nextVersion}，完整度 ${preview.completeness}%`,
      now
    );
    logAudit(user, "requirement.analysis_generated", "requirement", requirement.id, {
      version: nextVersion,
      completeness: preview.completeness,
      model: "static-preview",
    });
    return {
      requirement: serializeRequirement(requirement, true),
      questions: preview.questions,
    };
  };

  const createRequirementRecord = ({
    user,
    manager,
    payload,
    idempotencyKey,
    createdAt = nowIso(),
  }) => {
    const id = nextRequirementId();
    const now = createdAt;
    const requirement = {
      id,
      idempotencyKey,
      title: payload.title.trim(),
      background: payload.background.trim(),
      expectedChange: payload.expectedChange.trim(),
      productManagerId: manager.id,
      productManager: manager.name,
      productLine: manager.productLine || "",
      currentManagerId: manager.id,
      currentManager: manager.name,
      routeNote: "",
      productSummary: "",
      projectName: String(payload.projectName || "其他").trim() || "其他",
      priority: String(payload.priority || "P2/主要").trim() || "P2/主要",
      serviceTargets: normalizeServiceTargets(payload.serviceTargets),
      submitterId: user.id,
      submitterAccount: user.account,
      submitterName: user.name,
      submitterDepartment: user.department || "",
      status: "草稿",
      syncStatus: "未提交",
      syncError: "",
      inputVersion: 1,
      confirmedAnalysisVersion: null,
      submitIdempotencyKey: null,
      createdAt: now,
      updatedAt: now,
      submittedAt: null,
      lastSyncedAt: null,
      dingtalkRecord: null,
      customerWorkItem: null,
      productWorkItem: null,
      analyses: [],
      inputs: [
        {
          version: 1,
          title: payload.title.trim(),
          background: payload.background.trim(),
          expectedChange: payload.expectedChange.trim(),
          productManagerId: manager.id,
          changedBy: user.id,
          changeReason: "创建需求草稿（静态发布版）",
          createdAt: now,
        },
      ],
      clarifications: [],
      attachments: [],
      events: [],
    };
    addRequirementEvent(
      requirement,
      "requirement.created",
      `由${user.name}创建需求草稿（仅保存在当前浏览器）`,
      now
    );
    store.requirements.unshift(requirement);
    return requirement;
  };

  const createLegacySubmitted = (payload, user, idempotencyKey) => {
    const existing = store.requirements.find(
      (item) => item.idempotencyKey === idempotencyKey || item.submitIdempotencyKey === idempotencyKey
    );
    if (existing) {
      if (!isOwner(user, existing)) {
        throw errorWithStatus("幂等键已被其他账号使用", 409);
      }
      return { requirement: serializeRequirement(existing, true), created: false };
    }
    const validationError = validateLegacyPayload(payload);
    if (validationError) throw errorWithStatus(validationError, 400);
    const manager = resolveProductManager(payload.productManager);
    const serviceTargets = normalizeServiceTargets(payload.serviceTargets);
    const now = nowIso();
    const requirement = createRequirementRecord({
      user,
      manager,
      payload: { ...payload, serviceTargets },
      idempotencyKey,
      createdAt: now,
    });
    const version = Number(payload.analysis.version);
    const completeness = Number(payload.analysis.completeness);
    const suppliedPlan = String(
      payload.analysis.productPlan || payload.analysis.product_plan || ""
    ).trim();
    const productPlan =
      compactStaticProductPlan(suppliedPlan) ||
      buildStaticProductPlan({
        business: payload.analysis.business,
        functional: payload.analysis.functional,
        quality: payload.analysis.quality,
        gaps: [],
      });
    const analysis = {
      version,
      inputVersion: 1,
      completeness,
      productPlan,
      business: payload.analysis.business.trim(),
      user: payload.analysis.user.trim(),
      functional: payload.analysis.functional.trim(),
      quality: payload.analysis.quality.trim(),
      gaps: [],
      sources: [{ type: "import", label: "静态发布版导入数据" }],
      status: "confirmed",
      skillVersion: "static-import",
      model: "static-import",
      confirmedBy: user.id,
      confirmedAt: now,
      createdAt: now,
    };
    requirement.analyses = [analysis];
    requirement.confirmedAnalysisVersion = version;
    requirement.status = "提交同步中";
    requirement.syncStatus = "待同步";
    requirement.submitIdempotencyKey = idempotencyKey;
    requirement.submittedAt = now;
    requirement.updatedAt = now;
    addRequirementEvent(
      requirement,
      "requirement.submitted",
      `静态发布版导入提交，版本 v${version}`,
      now
    );
    enqueueOutbox(
      "yunxiao.customer.create",
      requirement.id,
      `yunxiao:customer:create:${requirement.id}`,
      { requirementId: requirement.id }
    );
    logAudit(user, "requirement.imported", "requirement", requirement.id, {
      version,
      mode: "static",
    });
    return { requirement: serializeRequirement(requirement, true), created: true };
  };

  const parseRequestBody = async (init) => {
    if (init.body === undefined || init.body === null || init.body === "") return {};
    if (typeof init.body === "string") {
      try {
        return init.body ? JSON.parse(init.body) : {};
      } catch (error) {
        throw errorWithStatus("请求体不是有效 JSON", 400);
      }
    }
    if (typeof init.body === "object" && !(init.body instanceof FormData)) {
      return init.body;
    }
    throw errorWithStatus("静态发布版暂不支持该请求体格式", 400);
  };

  const getHeader = (init, name) => {
    try {
      return new Headers(init?.headers || {}).get(name) || "";
    } catch (error) {
      return "";
    }
  };

  const jsonResponse = (status, payload) =>
    new Response(JSON.stringify(payload), {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });

  const requireRequirementId = (value) => {
    const id = decodeURIComponent(value);
    if (!/^REQ-[A-Za-z0-9-]{3,60}$/.test(id)) {
      throw errorWithStatus("需求编号无效", 400);
    }
    return id;
  };

  const listVisibleRequirements = (user, searchParams) => {
    const rows = store.requirements
      .filter((item) => canViewRaw(user, item))
      .slice()
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const keyword = String(searchParams.get("q") || "").trim().toLowerCase();
    const status = String(searchParams.get("status") || "").trim();
    return rows
      .filter((item) => !status || item.status === status)
      .filter(
        (item) =>
          !keyword ||
          item.title.toLowerCase().includes(keyword) ||
          item.id.toLowerCase().includes(keyword)
      )
      .map((item) => serializeRequirement(item, false));
  };

  const handleUsers = async (method, pathname, init) => {
    if (pathname === "/api/users/product-managers" && method === "GET") {
      requireUser();
      const productManagers = store.users
        .filter((user) => user.role === "产品经理" && user.status === "active")
        .sort((a, b) => a.name.localeCompare(b.name, "zh-CN"))
        .map(serializeUser);
      return jsonResponse(200, { productManagers });
    }

    if (pathname === "/api/users" && method === "GET") {
      requireAdmin();
      const users = store.users
        .slice()
        .sort(
          (a, b) =>
            a.role.localeCompare(b.role, "zh-CN") ||
            a.name.localeCompare(b.name, "zh-CN")
        )
        .map(serializeUser);
      return jsonResponse(200, { users });
    }

    if (pathname === "/api/users" && method === "POST") {
      const actor = requireAdmin();
      const body = await parseRequestBody(init);
      const account = String(body.account || "").trim().toLowerCase();
      if (!/^[a-z0-9._-]{2,60}$/.test(account)) {
        throw errorWithStatus("账号格式无效", 400);
      }
      if (store.users.some((user) => user.account === account)) {
        throw errorWithStatus("账号已存在", 409);
      }
      if (!["业务人员", "产品经理", "系统管理员"].includes(body.role)) {
        throw errorWithStatus("系统角色无效", 400);
      }
      if (!isNonEmptyString(body.name, 1, 60)) {
        throw errorWithStatus("姓名不能为空", 400);
      }
      const now = nowIso();
      const user = {
        id: makeId("usr"),
        account,
        name: body.name.trim().slice(0, 60),
        role: body.role,
        department: String(body.department || "").trim().slice(0, 120),
        jobTitle: String(body.jobTitle || "").trim().slice(0, 120),
        avatar: body.name.trim().slice(0, 1),
        dingtalkUserId: body.dingtalkUserId
          ? String(body.dingtalkUserId).slice(0, 80)
          : null,
        status: "active",
        contextSyncedAt: now,
        createdAt: now,
        updatedAt: now,
      };
      store.users.push(user);
      logAudit(actor, "account.created", "account", user.id, {
        account,
        role: user.role,
        mode: "static",
      });
      return jsonResponse(201, { user: serializeUser(user) });
    }

    const userMatch = pathname.match(/^\/api\/users\/([^/]+)$/);
    if (userMatch && method === "PATCH") {
      const actor = requireAdmin();
      const userId = decodeURIComponent(userMatch[1]);
      const user = store.users.find((item) => item.id === userId);
      if (!user) throw errorWithStatus("账号不存在", 404);
      const body = await parseRequestBody(init);
      if (body.role !== undefined) {
        if (!["业务人员", "产品经理", "系统管理员"].includes(body.role)) {
          throw errorWithStatus("系统角色无效", 400);
        }
        user.role = body.role;
      }
      if (body.status !== undefined) {
        if (!["active", "disabled"].includes(body.status)) {
          throw errorWithStatus("账号状态无效", 400);
        }
        user.status = body.status;
        if (body.status === "disabled" && sessionUserId === user.id) {
          sessionUserId = null;
          writeStoredSession(null);
        }
      }
      if (body.name !== undefined) {
        if (!isNonEmptyString(body.name, 1, 60)) {
          throw errorWithStatus("姓名不能为空", 400);
        }
        user.name = body.name.trim().slice(0, 60);
        user.avatar = user.name.slice(0, 1);
      }
      if (body.department !== undefined) {
        user.department = String(body.department || "").slice(0, 120);
      }
      if (body.jobTitle !== undefined) {
        user.jobTitle = String(body.jobTitle || "").slice(0, 120);
      }
      if (body.dingtalkUserId !== undefined) {
        user.dingtalkUserId = body.dingtalkUserId
          ? String(body.dingtalkUserId).slice(0, 80)
          : null;
      }
      user.updatedAt = nowIso();
      logAudit(actor, "account.updated", "account", user.id, {
        status: user.status,
        role: user.role,
        mode: "static",
      });
      return jsonResponse(200, { user: serializeUser(user) });
    }

    return null;
  };

  const handleRequirementActions = async (method, requirementId, action, init, user) => {
    const requirement = requireRequirementView(requirementId, user);

    if (action === "analysis" && method === "POST") {
      if (!canEditRaw(user, requirement)) {
        throw errorWithStatus("当前需求不在可编辑状态", 409);
      }
      return jsonResponse(200, runStaticAnalysis(requirement, user));
    }

    if (action === "analysis" && method === "PUT") {
      if (!canEditRaw(user, requirement)) {
        throw errorWithStatus("当前需求不在可编辑状态", 409);
      }
      const body = await parseRequestBody(init);
      const fields = {
        business: String(body.business || "").trim(),
        user: String(body.user || "").trim(),
        functional: String(body.functional || "").trim(),
        quality: String(body.quality || "").trim(),
      };
      const current = requirement.analyses?.[0] || null;
      const suppliedPlan =
        body.productPlan === undefined
          ? String(current?.productPlan || current?.product_plan || "").trim()
          : String(body.productPlan || "").trim();
      if (suppliedPlan && (suppliedPlan.length < 16 || suppliedPlan.length > 1200)) {
        throw errorWithStatus("产品方案必须为 16 至 1200 个字符", 400);
      }
      for (const [label, value] of [
        ["业务需求", fields.business],
        ["用户需求", fields.user],
        ["功能需求", fields.functional],
        ["非功能需求", fields.quality],
      ]) {
        if (value.length < 8 || value.length > 4000) {
          throw errorWithStatus(`${label}必须为 8 至 4000 个字符`, 400);
        }
      }
      const productPlan =
        compactStaticProductPlan(suppliedPlan) ||
        buildStaticProductPlan({
          business: fields.business,
          functional: fields.functional,
          quality: fields.quality,
          gaps: [],
        });
      const nextVersion = (current?.version || 0) + 1;
      const baseCompleteness = Math.max(
        0,
        Math.min(
          100,
          Number(body.completeness) || Number(current?.completeness) || 0
        )
      );
      const manualComplete = body.confirmComplete === true;
      const completeness = manualComplete
        ? Math.max(baseCompleteness, MIN_COMPLETENESS)
        : baseCompleteness;
      const now = nowIso();
      for (const analysis of requirement.analyses || []) {
        if (analysis.status === "confirmed") analysis.status = "superseded";
      }
      const analysis = {
        version: nextVersion,
        inputVersion: requirement.inputVersion || 1,
        completeness,
        productPlan,
        business: fields.business,
        user: fields.user,
        functional: fields.functional,
        quality: fields.quality,
        gaps: [],
        sources: [
          {
            type: "manual",
            label: manualComplete
              ? "业务人员人工修订并确认补齐关键缺口（静态发布版）"
              : "业务人员人工修订（静态发布版）",
          },
        ],
        status: "generated",
        skillVersion: "manual-edit",
        model: "manual-edit",
        confirmedBy: null,
        confirmedAt: null,
        createdAt: now,
      };
      requirement.analyses = [analysis, ...(requirement.analyses || [])];
      requirement.confirmedAnalysisVersion = null;
      requirement.status =
        completeness >= MIN_COMPLETENESS ? "待确认分析" : "AI 澄清中";
      requirement.updatedAt = now;
      addRequirementEvent(
        requirement,
        "requirement.analysis_edited",
        `业务人员编辑静态分析 v${nextVersion}`,
        now
      );
      logAudit(user, "requirement.analysis_edited", "requirement", requirement.id, {
        version: nextVersion,
      });
      return jsonResponse(200, {
        requirement: serializeRequirement(requirement, true),
      });
    }

    if (action === "answers" && method === "POST") {
      if (!canEditRaw(user, requirement)) {
        throw errorWithStatus("当前需求不在可编辑状态", 409);
      }
      const body = await parseRequestBody(init);
      const answer = String(body.content || body.answer || "").trim();
      if (answer.length < 2 || answer.length > 4000) {
        throw errorWithStatus("澄清回答必须为 2 至 4000 个字符", 400);
      }
      const nextInputVersion = (requirement.inputVersion || 1) + 1;
      const now = nowIso();
      requirement.inputVersion = nextInputVersion;
      requirement.confirmedAnalysisVersion = null;
      requirement.status = "AI 澄清中";
      requirement.updatedAt = now;
      requirement.clarifications.push({
        id: makeId("msg"),
        inputVersion: nextInputVersion,
        role: "user",
        content: answer,
        questions: [],
        createdAt: now,
      });
      addRequirementEvent(
        requirement,
        "requirement.answer_added",
        `提交第 v${nextInputVersion} 版澄清回答（静态发布版）`,
        now
      );
      return jsonResponse(200, runStaticAnalysis(requirement, user));
    }

    if (action === "confirm-analysis" && method === "POST") {
      if (!canEditRaw(user, requirement)) {
        throw errorWithStatus("当前需求不在可编辑状态", 409);
      }
      const body = await parseRequestBody(init);
      const latest = requirement.analyses?.[0];
      if (!latest) throw errorWithStatus("当前没有可确认的分析版本", 409);
      const requested = Number(body.analysisVersion);
      if (Number.isFinite(requested) && requested !== latest.version) {
        throw errorWithStatus("分析版本已更新，请确认最新版本", 409);
      }
      if (
        latest.completeness < MIN_COMPLETENESS ||
        (latest.gaps || []).length > 0
      ) {
        throw errorWithStatus("最新分析仍有关键缺口，不能确认提交", 409);
      }
      const now = nowIso();
      for (const analysis of requirement.analyses) {
        if (analysis.version === latest.version) analysis.status = "confirmed";
        else if (analysis.status === "confirmed") analysis.status = "superseded";
      }
      latest.confirmedBy = user.id;
      latest.confirmedAt = now;
      requirement.confirmedAnalysisVersion = latest.version;
      requirement.status = "待确认分析";
      requirement.updatedAt = now;
      addRequirementEvent(
        requirement,
        "requirement.analysis_confirmed",
        `确认静态分析 v${latest.version}`,
        now
      );
      logAudit(user, "requirement.analysis_confirmed", "requirement", requirement.id, {
        analysisVersion: latest.version,
      });
      return jsonResponse(200, {
        requirement: serializeRequirement(requirement, true),
      });
    }

    if (action === "submit" && method === "POST") {
      const idempotencyKey = getHeader(init, "Idempotency-Key").trim();
      if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
        throw errorWithStatus("缺少有效的 Idempotency-Key", 400);
      }
      const existingByKey = store.requirements.find(
        (item) => item.submitIdempotencyKey === idempotencyKey
      );
      if (existingByKey) {
        if (existingByKey.id !== requirement.id) {
          throw errorWithStatus("幂等键已用于其他需求", 409);
        }
        if (!canViewRaw(user, existingByKey)) {
          throw errorWithStatus("无权访问该需求", 403);
        }
        return jsonResponse(200, {
          requirement: serializeRequirement(existingByKey, true),
          created: false,
        });
      }
      if (!isOwner(user, requirement)) {
        throw errorWithStatus("只有原提交人可以正式提交该需求", 403);
      }
      if (requirement.submittedAt || SUBMITTED_STATUSES.has(requirement.status)) {
        throw errorWithStatus("该需求已正式提交", 409);
      }
      const body = await parseRequestBody(init);
      if (body.consent !== true) {
        throw errorWithStatus("请先确认已核对四层需求分析", 400);
      }
      const latest = requirement.analyses?.[0];
      if (!latest) throw errorWithStatus("请先生成四层需求分析", 409);
      if (
        Number(requirement.confirmedAnalysisVersion) !== Number(latest.version)
      ) {
        throw errorWithStatus("请先确认最新分析版本", 409);
      }
      if (
        latest.completeness < MIN_COMPLETENESS ||
        (latest.gaps || []).length > 0
      ) {
        throw errorWithStatus("最新分析仍有关键缺口，不能正式提交", 409);
      }
      if (!resolveProductManager(requirement.productManagerId || requirement.productManager)) {
        throw errorWithStatus("关联产品经理已失效，请先调整", 409);
      }
      const now = nowIso();
      requirement.status = "提交同步中";
      requirement.syncStatus = "待同步";
      requirement.submitIdempotencyKey = idempotencyKey;
      requirement.submittedAt = now;
      requirement.updatedAt = now;
      addRequirementEvent(
        requirement,
        "requirement.submitted",
        `四层分析由${user.name}确认，版本 v${latest.version}（静态发布版）`,
        now
      );
      enqueueOutbox(
        "yunxiao.customer.create",
        requirement.id,
        `yunxiao:customer:create:${requirement.id}`,
        { requirementId: requirement.id }
      );
      logAudit(user, "requirement.submitted", "requirement", requirement.id, {
        analysisVersion: latest.version,
        idempotencyKey,
        mode: "static",
      });
      scheduleOutbox();
      return jsonResponse(201, {
        requirement: serializeRequirement(requirement, true),
        created: true,
      });
    }

    if (action === "route" && method === "POST") {
      if (!canManageRaw(user, requirement)) {
        throw errorWithStatus("只有产品经理或系统管理员可以调整跟进人", 403);
      }
      if (!requirement.submittedAt) {
        throw errorWithStatus("需求正式提交后才能调整跟进人", 409);
      }
      const body = await parseRequestBody(init);
      const manager = resolveProductManager(body.managerId || body.productManager);
      if (!manager) throw errorWithStatus("目标产品经理无效或已停用", 400);
      const note = String(body.note || "").trim().slice(0, 500);
      const productLine = String(
        body.productLine || manager.productLine || requirement.productLine || ""
      ).slice(0, 120);
      const previousManager =
        requirement.currentManager || requirement.productManager || "未指定";
      const now = nowIso();
      requirement.currentManagerId = manager.id;
      requirement.currentManager = manager.name;
      requirement.productLine = productLine;
      requirement.routeNote = note;
      requirement.updatedAt = now;
      addRequirementEvent(
        requirement,
        "requirement.routed",
        `跟进人由 ${previousManager} 调整为 ${manager.name}（静态发布版）`,
        now
      );
      enqueueOutbox(
        "dingtalk.table.upsert",
        requirement.id,
        `static:table:${requirement.id}:route:${manager.id}:${now}`,
        { reason: "routed", requirementId: requirement.id }
      );
      logAudit(user, "requirement.routed", "requirement", requirement.id, {
        from: previousManager,
        to: manager.name,
        note,
        mode: "static",
      });
      scheduleOutbox();
      return jsonResponse(200, {
        requirement: serializeRequirement(requirement, true),
      });
    }

    if (action === "link-product-item" && method === "POST") {
      if (!canManageRaw(user, requirement)) {
        throw errorWithStatus("只有产品经理或系统管理员可以关联产品类型需求", 403);
      }
      if (!requirement.submittedAt) {
        throw errorWithStatus("需求正式提交后才能关联产品类型需求", 409);
      }
      const body = await parseRequestBody(init);
      const rawInput = String(body.workItemId || body.workItemUrl || "").trim();
      if (!rawInput) throw errorWithStatus("请填写产品类型需求编号或链接", 400);
      const matched = rawInput.match(/([A-Za-z][A-Za-z0-9_-]*-\d+)/);
      if (/^https?:\/\//i.test(rawInput) && !matched) {
        throw errorWithStatus(
          "静态发布版请输入可识别的工作项编号，例如 LOCAL-PR-001",
          400
        );
      }
      const workItemId = (matched ? matched[1] : rawInput)
        .toUpperCase()
        .slice(0, 60);
      if (workItemId.length < 3) {
        throw errorWithStatus("产品类型需求编号过短", 400);
      }
      const conflict = store.requirements.find(
        (item) =>
          item.id !== requirement.id &&
          item.productWorkItem?.id === workItemId
      );
      if (conflict) {
        throw errorWithStatus(`该产品类型需求已关联到 ${conflict.id}`, 409);
      }
      const mappedStatus = /9999|上线|完成|关闭/.test(workItemId)
        ? "已上线"
        : "实施中";
      const productSummary = String(body.productSummary || "").trim().slice(0, 2000);
      const now = nowIso();
      requirement.productWorkItem = {
        id: workItemId,
        url: "",
        status: `静态模拟 · ${mappedStatus}`,
      };
      requirement.productSummary = productSummary;
      requirement.status = mappedStatus;
      requirement.syncStatus = "静态模拟 · 待记录";
      requirement.lastSyncedAt = now;
      requirement.syncError = "";
      requirement.updatedAt = now;
      addRequirementEvent(
        requirement,
        "requirement.product_linked",
        `静态发布版已关联产品类型需求占位 ${workItemId}（未连接真实云效）`,
        now
      );
      enqueueOutbox(
        "dingtalk.table.upsert",
        requirement.id,
        `static:table:${requirement.id}:product-linked:${workItemId}`,
        { reason: "product-linked", requirementId: requirement.id }
      );
      enqueueOutbox(
        "dingtalk.bot.notify",
        requirement.id,
        `static:bot:${requirement.id}:product-linked:${workItemId}`,
        {
          recipientId: requirement.submitterId,
          recipientName: requirement.submitterName,
          template: "产品需求已关联（静态模拟）",
          requirementId: requirement.id,
        }
      );
      logAudit(user, "requirement.product_linked", "requirement", requirement.id, {
        workItemId,
        mappedStatus,
        mode: "static",
      });
      scheduleOutbox();
      return jsonResponse(200, {
        requirement: serializeRequirement(requirement, true),
      });
    }

    if (action === "sync" && method === "POST") {
      if (!requirement.productWorkItem) {
        throw errorWithStatus("尚未关联产品类型需求，无法推进静态流程", 409);
      }
      const stages = [
        "待产品输出",
        "已关联",
        "已排期",
        "实施中",
        "验证中",
        "已上线",
      ];
      const currentIndex = stages.indexOf(requirement.status);
      const nextStatus =
        currentIndex >= 0 && currentIndex < stages.length - 1
          ? stages[currentIndex + 1]
          : requirement.status === "已上线"
            ? "已上线"
            : "实施中";
      const now = nowIso();
      const becameOnline =
        nextStatus === "已上线" && requirement.status !== "已上线";
      requirement.status = nextStatus;
      requirement.productWorkItem.status = `静态模拟 · ${nextStatus}`;
      requirement.syncStatus = "静态模拟 · 已同步";
      requirement.lastSyncedAt = now;
      requirement.syncError = "";
      requirement.updatedAt = now;
      if (becameOnline) {
        addRequirementEvent(
          requirement,
          "requirement.online",
          "静态发布版已推进到已上线（未连接真实云效）",
          now
        );
        enqueueOutbox(
          "requirement.online",
          requirement.id,
          `requirement:online:${requirement.id}`,
          { requirementId: requirement.id }
        );
      } else {
        enqueueOutbox(
          "dingtalk.table.upsert",
          requirement.id,
          `static:table:${requirement.id}:sync:${nextStatus}:${now}`,
          { reason: "sync", requirementId: requirement.id }
        );
      }
      logAudit(user, "requirement.synced", "requirement", requirement.id, {
        mappedStatus: nextStatus,
        mode: "static",
      });
      scheduleOutbox();
      return jsonResponse(200, {
        requirement: serializeRequirement(requirement, true),
      });
    }

    if (action === "attachments" && method === "POST") {
      if (!canEditRaw(user, requirement)) {
        throw errorWithStatus("当前需求不在可编辑状态", 409);
      }
      const body = await parseRequestBody(init);
      const fileName = String(body.fileName || "").trim().slice(0, 200);
      if (!fileName) throw errorWithStatus("附件名称不能为空", 400);
      if (/[\\/\r\n\0]/.test(fileName)) {
        throw errorWithStatus("附件名称不合法", 400);
      }
      const dotIndex = fileName.lastIndexOf(".");
      const extension =
        dotIndex >= 0 ? fileName.slice(dotIndex).toLowerCase() : "";
      if (!ALLOWED_ATTACHMENT_EXTENSIONS.has(extension)) {
        throw errorWithStatus(
          "仅支持 txt、md、csv、json、pdf、docx、xlsx 和常见图片附件",
          415
        );
      }
      const sizeBytes = Math.max(0, Number(body.sizeBytes) || 0);
      if (sizeBytes > MAX_ATTACHMENT_BYTES) {
        throw errorWithStatus(
          `附件大小超过限制（最大 ${(MAX_ATTACHMENT_BYTES / 1024 / 1024).toFixed(1)} MB）`,
          413
        );
      }
      const now = nowIso();
      const attachment = {
        id: makeId("att"),
        fileName,
        mimeType: String(body.mimeType || "application/octet-stream").slice(0, 120),
        sizeBytes,
        status: "静态元数据",
        aiConsent: Boolean(body.aiConsent),
        hasFile: false,
        downloadUrl: null,
        createdAt: now,
      };
      requirement.attachments.push(attachment);
      addRequirementEvent(
        requirement,
        "requirement.attachment_added",
        `静态发布版记录附件元数据 ${fileName}（未上传文件内容）`,
        now
      );
      requirement.updatedAt = now;
      logAudit(user, "requirement.attachment_added", "requirement", requirement.id, {
        attachmentId: attachment.id,
        fileName,
        sizeBytes,
        aiConsent: attachment.aiConsent,
        mode: "static",
      });
      return jsonResponse(201, { attachment });
    }

    if (action === "takeover" && method === "POST") {
      if (!canManageRaw(user, requirement)) {
        throw errorWithStatus("只有产品经理或系统管理员可以执行人工接管", 403);
      }
      if (requirement.status !== "AI 澄清异常") {
        throw errorWithStatus("当前需求不在 AI 澄清异常状态，无需人工接管", 409);
      }
      const body = await parseRequestBody(init);
      const reason = String(body.reason || "").trim();
      if (reason.length < 4 || reason.length > 500) {
        throw errorWithStatus("人工接管原因必须为 4 至 500 个字符", 400);
      }
      const fields = {
        business: String(body.business || "").trim(),
        user: String(body.user || "").trim(),
        functional: String(body.functional || "").trim(),
        quality: String(body.quality || "").trim(),
      };
      const suppliedPlan = String(body.productPlan || "").trim();
      if (suppliedPlan && (suppliedPlan.length < 16 || suppliedPlan.length > 1200)) {
        throw errorWithStatus("产品方案必须为 16 至 1200 个字符", 400);
      }
      for (const [label, value] of [
        ["业务需求", fields.business],
        ["用户需求", fields.user],
        ["功能需求", fields.functional],
        ["非功能需求", fields.quality],
      ]) {
        if (value.length < 8 || value.length > 4000) {
          throw errorWithStatus(`${label}必须为 8 至 4000 个字符`, 400);
        }
      }
      const productPlan =
        compactStaticProductPlan(suppliedPlan) ||
        buildStaticProductPlan({
          business: fields.business,
          functional: fields.functional,
          quality: fields.quality,
          gaps: [],
        });
      const current = requirement.analyses?.[0] || null;
      const nextVersion = (current?.version || 0) + 1;
      const now = nowIso();
      for (const analysis of requirement.analyses || []) {
        if (analysis.status === "confirmed") analysis.status = "superseded";
      }
      const analysis = {
        version: nextVersion,
        inputVersion: requirement.inputVersion || 1,
        completeness: 100,
        productPlan,
        business: fields.business,
        user: fields.user,
        functional: fields.functional,
        quality: fields.quality,
        gaps: [],
        sources: [{ type: "manual", label: `产品经理人工接管：${reason}` }],
        status: "confirmed",
        skillVersion: "manual-takeover",
        model: "manual-takeover",
        confirmedBy: user.id,
        confirmedAt: now,
        createdAt: now,
      };
      requirement.analyses = [analysis, ...(requirement.analyses || [])];
      requirement.confirmedAnalysisVersion = nextVersion;
      requirement.status = "待确认分析";
      requirement.syncError = "";
      requirement.updatedAt = now;
      addRequirementEvent(
        requirement,
        "requirement.manual_takeover",
        `由${user.name}完成人工接管，形成分析 v${nextVersion}`,
        now
      );
      logAudit(user, "requirement.manual_takeover", "requirement", requirement.id, {
        reason,
        version: nextVersion,
      });
      return jsonResponse(200, {
        requirement: serializeRequirement(requirement, true),
      });
    }

    return null;
  };

  const handleApi = async (url, init) => {
    const method = String(init?.method || "GET").toUpperCase();
    const pathname = url.pathname;

    try {
      flushMaturedOutbox();

      if (pathname === "/api/health" && method === "GET") {
        return jsonResponse(200, {
          ok: true,
          service: "requirement-portal",
          mode: "static",
          version: STATIC_VERSION,
          database: "browser-local-storage",
          runtime: {
            authMode: AUTH_MODE,
            server: false,
            environment: "shanhs-docs-static",
          },
          integrations: integrationsDescriptor(),
          worker: workerStatus(),
        });
      }

      if (pathname === "/api/session" && method === "GET") {
        const user = currentUser();
        return jsonResponse(
          200,
          user
            ? { authenticated: true, user: serializeUser(user), authMode: AUTH_MODE }
            : { authenticated: false, authMode: AUTH_MODE }
        );
      }

      if (pathname === "/api/auth/dev-options" && method === "GET") {
        const accounts = store.users
          .filter((user) => user.status === "active")
          .map((user) => ({
            account: user.account,
            name: user.name,
            role: user.role,
            department: user.department || "",
            jobTitle: user.jobTitle || "",
          }));
        return jsonResponse(200, { accounts });
      }

      if (pathname === "/api/auth/shanhs" && method === "POST") {
        const body = await parseRequestBody(init);
        const account = String(body.account || "huang.zhong")
          .trim()
          .toLowerCase();
        const user = store.users.find(
          (item) => item.account === account && item.status === "active"
        );
        if (!user) {
          logAudit(null, "auth.shanhs_rejected", "account", account || "unknown", {
            mode: AUTH_MODE,
          });
          return jsonResponse(403, { error: "当前身份未开通静态体验权限" });
        }
        sessionUserId = user.id;
        writeStoredSession(user.id);
        logAudit(user, "auth.shanhs_succeeded", "account", user.id, {
          mode: AUTH_MODE,
        });
        return jsonResponse(200, {
          user: serializeUser(user),
          authMode: AUTH_MODE,
        });
      }

      if (pathname === "/api/logout" && method === "POST") {
        const user = currentUser();
        logAudit(user, "auth.logout", "account", user?.id || null, { mode: AUTH_MODE });
        sessionUserId = null;
        writeStoredSession(null);
        return jsonResponse(200, { ok: true });
      }

      const userHandled = await handleUsers(method, pathname, init);
      if (userHandled) return userHandled;

      if (pathname === "/api/integrations" && method === "GET") {
        requireUser();
        return jsonResponse(200, {
          integrations: integrationsDescriptor(),
          worker: workerStatus(),
        });
      }

      if (pathname === "/api/requirements" && method === "GET") {
        const user = requireUser();
        return jsonResponse(200, {
          requirements: listVisibleRequirements(user, url.searchParams),
        });
      }

      if (pathname === "/api/requirements" && method === "POST") {
        const user = requireUser();
        const idempotencyKey = getHeader(init, "Idempotency-Key").trim();
        if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
          throw errorWithStatus("缺少有效的 Idempotency-Key", 400);
        }
        const body = await parseRequestBody(init);
        const result = createLegacySubmitted(body, user, idempotencyKey);
        scheduleOutbox();
        return jsonResponse(result.created ? 201 : 200, result);
      }

      if (pathname === "/api/requirements/drafts" && method === "POST") {
        const user = requireUser();
        const body = await parseRequestBody(init);
        const validationError = validateRequirementInput(body);
        if (validationError) throw errorWithStatus(validationError, 400);
        const manager = resolveProductManager(body.productManager);
        if (!manager) {
          throw errorWithStatus("关联产品经理无效或已停用", 400);
        }
        const serviceTargets = normalizeServiceTargets(body.serviceTargets);
        const headerKey = getHeader(init, "Idempotency-Key").trim();
        const idempotencyKey =
          headerKey || `static-draft:${makeId("idem")}`.slice(0, 160);
        if (idempotencyKey.length < 8 || idempotencyKey.length > 160) {
          throw errorWithStatus("缺少有效的 Idempotency-Key", 400);
        }
        const existing = store.requirements.find(
          (item) => item.idempotencyKey === idempotencyKey
        );
        if (existing) {
          if (!isOwner(user, existing)) {
            throw errorWithStatus("幂等键已被其他账号使用", 409);
          }
          return jsonResponse(200, {
            requirement: serializeRequirement(existing, true),
            created: false,
          });
        }
        const requirement = createRequirementRecord({
          user,
          manager,
          payload: { ...body, serviceTargets },
          idempotencyKey,
        });
        logAudit(user, "requirement.draft_created", "requirement", requirement.id, {
          productManager: manager.name,
          mode: "static",
        });
        return jsonResponse(201, {
          requirement: serializeRequirement(requirement, true),
          created: true,
        });
      }

      const detailMatch = pathname.match(/^\/api\/requirements\/([^/]+)$/);
      if (detailMatch) {
        const requirementId = requireRequirementId(detailMatch[1]);
        const user = requireUser();
        if (method === "GET") {
          const requirement = requireRequirementView(requirementId, user);
          return jsonResponse(200, {
            requirement: serializeRequirement(requirement, true),
          });
        }
        if (method === "PATCH") {
          const requirement = requireEditable(requirementId, user);
          const body = await parseRequestBody(init);
          const title =
            body.title !== undefined ? String(body.title).trim() : requirement.title;
          const background =
            body.background !== undefined
              ? String(body.background).trim()
              : requirement.background;
          const expectedChange =
            body.expectedChange !== undefined
              ? String(body.expectedChange).trim()
              : requirement.expectedChange;
          const validationError = validateRequirementInput({
            title,
            background,
            expectedChange,
          });
          if (validationError) throw errorWithStatus(validationError, 400);
          const manager =
            body.productManager !== undefined
              ? resolveProductManager(body.productManager)
              : null;
          if (body.productManager !== undefined && !manager) {
            throw errorWithStatus("关联产品经理无效或已停用", 400);
          }
          const contentChanged =
            title !== requirement.title ||
            background !== requirement.background ||
            expectedChange !== requirement.expectedChange;
          const managerChanged =
            Boolean(manager) &&
            (manager.id !== requirement.productManagerId ||
              manager.name !== requirement.productManager);
          const currentServiceTargets = normalizeServiceTargets(
            requirement.serviceTargets
          );
          const nextServiceTargets =
            body.serviceTargets !== undefined
              ? normalizeServiceTargets(body.serviceTargets)
              : currentServiceTargets;
          const serviceTargetsChanged =
            JSON.stringify(nextServiceTargets) !==
            JSON.stringify(currentServiceTargets);
          if (!contentChanged && !managerChanged && !serviceTargetsChanged) {
            return jsonResponse(200, {
              requirement: serializeRequirement(requirement, true),
            });
          }
          const now = nowIso();
          if (contentChanged) {
            const nextInputVersion = (requirement.inputVersion || 1) + 1;
            requirement.title = title;
            requirement.background = background;
            requirement.expectedChange = expectedChange;
            requirement.inputVersion = nextInputVersion;
            requirement.confirmedAnalysisVersion = null;
            requirement.status = "AI 澄清中";
            requirement.inputs.unshift({
              version: nextInputVersion,
              title,
              background,
              expectedChange,
              productManagerId: manager?.id || requirement.productManagerId,
              changedBy: user.id,
              changeReason: String(body.changeReason || "修改需求输入").slice(0, 200),
              createdAt: now,
            });
            for (const analysis of requirement.analyses || []) {
              if (analysis.status === "confirmed") analysis.status = "superseded";
            }
            addRequirementEvent(
              requirement,
              "requirement.input_updated",
              `输入更新为 v${nextInputVersion}（静态发布版）`,
              now
            );
          }
          if (managerChanged) {
            const sameManager =
              requirement.currentManagerId === requirement.productManagerId;
            requirement.productManager = manager.name;
            requirement.productManagerId = manager.id;
            requirement.productLine = manager.productLine || "";
            if (sameManager) {
              requirement.currentManagerId = manager.id;
              requirement.currentManager = manager.name;
            }
            addRequirementEvent(
              requirement,
              "requirement.manager_changed",
              `关联产品经理更新为 ${manager.name}（静态发布版）`,
              now
            );
          }
          if (serviceTargetsChanged) {
            requirement.serviceTargets = nextServiceTargets;
            addRequirementEvent(
              requirement,
              "requirement.metadata_updated",
              `服务对象更新为 ${nextServiceTargets.join("、")}（静态发布版）`,
              now
            );
          }
          requirement.updatedAt = now;
          logAudit(user, "requirement.input_updated", "requirement", requirement.id, {
            contentChanged,
            managerChanged,
            inputVersion: requirement.inputVersion,
            mode: "static",
          });
          return jsonResponse(200, {
            requirement: serializeRequirement(requirement, true),
          });
        }
      }

      const actionMatch = pathname.match(
        /^\/api\/requirements\/([^/]+)\/([a-z-]+)$/
      );
      if (actionMatch) {
        const requirementId = requireRequirementId(actionMatch[1]);
        const action = actionMatch[2];
        const user = requireUser();
        const result = await handleRequirementActions(
          method,
          requirementId,
          action,
          init,
          user
        );
        if (result) return result;
      }

      const attachmentDownloadMatch = pathname.match(
        /^\/api\/requirements\/([^/]+)\/attachments\/([^/]+)$/
      );
      if (attachmentDownloadMatch && method === "GET") {
        const requirementId = requireRequirementId(attachmentDownloadMatch[1]);
        const user = requireUser();
        requireRequirementView(requirementId, user);
        throw errorWithStatus(
          "静态发布版仅保存附件元数据，不提供文件内容下载",
          404
        );
      }

      if (pathname === "/api/outbox" && method === "GET") {
        requireAdmin();
        const events = store.outboxEvents.slice(0, 100).map((event) => ({
          id: event.id,
          eventType: event.eventType,
          aggregateId: event.aggregateId,
          status: event.status,
          attempts: event.attempts,
          maxAttempts: event.maxAttempts,
          availableAt: event.availableAt,
          processedAt: event.processedAt || null,
          lastError: event.lastError || null,
          createdAt: event.createdAt,
          updatedAt: event.updatedAt,
        }));
        return jsonResponse(200, { worker: workerStatus(), events });
      }

      if (pathname === "/api/outbox/run" && method === "POST") {
        requireAdmin();
        const processed = processOutboxBatch();
        return jsonResponse(200, {
          ok: true,
          processed,
          skipped: false,
          worker: workerStatus(),
        });
      }

      if (pathname === "/api/notifications" && method === "GET") {
        requireAdmin();
        const limit = Math.max(
          1,
          Math.min(300, Number(url.searchParams.get("limit")) || 100)
        );
        const notifications = store.notifications
          .slice()
          .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
          .slice(0, limit)
          .map((item) => {
            const requirement = store.requirements.find(
              (row) => row.id === item.requirementId
            );
            return {
              ...item,
              requirementTitle: requirement?.title || "",
            };
          });
        return jsonResponse(200, { notifications });
      }

      if (pathname === "/api/audit" && method === "GET") {
        requireAdmin();
        const limit = Math.max(
          1,
          Math.min(300, Number(url.searchParams.get("limit")) || 100)
        );
        return jsonResponse(200, {
          logs: store.auditLogs.slice(0, limit),
        });
      }

      if (pathname === "/api/import-requirements/preview" && method === "POST") {
        const actor = requireAdmin();
        const body = await parseRequestBody(init);
        const records = Array.isArray(body.records) ? body.records : [];
        if (!records.length) throw errorWithStatus("导入记录不能为空", 400);
        if (records.length > MAX_RECORDS) {
          throw errorWithStatus(`单次最多预览 ${MAX_RECORDS} 条记录`, 400);
        }
        const jobId = makeId("imp");
        const now = nowIso();
        let valid = 0;
        let invalid = 0;
        const rows = records.map((record, index) => {
          const error = validateLegacyPayload(record);
          if (error) invalid += 1;
          else valid += 1;
          return {
            rowNumber: index + 1,
            status: error ? "invalid" : "valid",
            error: error || null,
            source: record,
          };
        });
        const job = {
          id: jobId,
          status: "previewed",
          total: records.length,
          valid,
          invalid,
          created: 0,
          failed: 0,
          createdBy: actor.account,
          createdAt: now,
          completedAt: null,
          rows,
        };
        store.importJobs.unshift(job);
        logAudit(actor, "requirement.import_previewed", "import_job", job.id, {
          total: records.length,
          valid,
          invalid,
          mode: "static",
        });
        return jsonResponse(200, {
          job: {
            id: job.id,
            status: job.status,
            total: job.total,
            valid: job.valid,
            invalid: job.invalid,
          },
          rows: rows.map((row) => ({
            rowNumber: row.rowNumber,
            status: row.status,
            error: row.error,
          })),
        });
      }

      const importConfirmMatch = pathname.match(
        /^\/api\/import-requirements\/([^/]+)\/confirm$/
      );
      if (importConfirmMatch && method === "POST") {
        const actor = requireAdmin();
        const jobId = decodeURIComponent(importConfirmMatch[1]);
        const job = store.importJobs.find((item) => item.id === jobId);
        if (!job) throw errorWithStatus("导入任务不存在", 404);
        if (job.status === "completed") {
          return jsonResponse(200, {
            job: {
              id: job.id,
              status: job.status,
              total: job.total,
              created: job.created,
              failed: job.failed,
            },
          });
        }
        let created = 0;
        let failed = 0;
        for (const row of job.rows.filter((item) => item.status === "valid")) {
          try {
            createLegacySubmitted(
              row.source,
              actor,
              `static-import:${job.id}:${row.rowNumber}`
            );
            row.status = "imported";
            row.error = null;
            created += 1;
          } catch (error) {
            row.status = "failed";
            row.error = error.message || "导入失败";
            failed += 1;
          }
        }
        job.status = "completed";
        job.created = created;
        job.failed = failed;
        job.completedAt = nowIso();
        scheduleOutbox();
        return jsonResponse(200, {
          job: {
            id: job.id,
            status: job.status,
            total: job.total,
            created,
            failed,
          },
        });
      }

      return jsonResponse(404, { error: "接口不存在" });
    } catch (error) {
      const status = Number(error?.status) || 500;
      return jsonResponse(status, {
        error: status >= 500 ? "静态发布版处理失败，请重试" : error.message || "请求失败",
      });
    } finally {
      persistStore();
    }
  };

  const originalFetch = window.fetch
    ? window.fetch.bind(window)
    : null;

  const resolveApiUrl = (input) => {
    const raw =
      typeof input === "string"
        ? input
        : input && typeof input.url === "string"
          ? input.url
          : String(input || "");
    if (!raw) return null;
    try {
      const resolved = new URL(raw, window.location.href);
      if (!resolved.pathname.startsWith("/api/")) return null;
      return resolved;
    } catch (error) {
      return null;
    }
  };

  window.fetch = async (input, init) => {
    const apiUrl = resolveApiUrl(input);
    if (!apiUrl) {
      if (originalFetch) return originalFetch(input, init);
      throw new Error("当前浏览器不支持网络请求");
    }
    return handleApi(apiUrl, init || {});
  };
})();
