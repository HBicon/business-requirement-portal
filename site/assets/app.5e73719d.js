(function () {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const safeStorageGet = (storageName, key) => {
    try {
      const storage = window[storageName];
      return storage ? storage.getItem(key) : null;
    } catch (error) {
      return null;
    }
  };
  const safeStorageSet = (storageName, key, value) => {
    try {
      const storage = window[storageName];
      if (storage) storage.setItem(key, value);
    } catch (error) {
      // 受限页面或隐私模式禁用存储时继续使用内存状态，不阻断主流程。
    }
  };
  const EDITABLE_STATUSES = new Set(["草稿", "AI 澄清中", "待确认分析", "AI 澄清异常"]);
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
  const SERVICE_TARGET_OPTIONS = [
    "报价师",
    "店员（店长）",
    "零售商",
    "区域人员",
    "内部业务支撑",
  ];

  const NAV_GROUPS = [
    {
      label: "工作台",
      items: [
        { key: "requests", label: "我的需求", icon: "layout-dashboard", roles: ["业务人员", "产品经理", "系统管理员"] },
        { key: "create", label: "提交需求", icon: "square-pen", roles: ["业务人员", "产品经理", "系统管理员"] },
      ],
    },
    {
      label: "需求处理",
      items: [
        { key: "pool", label: "产品需求池", icon: "inbox", roles: ["产品经理", "系统管理员"] },
        { key: "routing", label: "人员路由", icon: "route", roles: ["产品经理", "系统管理员"] },
        { key: "takeover", label: "AI 异常接管", icon: "triangle-alert", roles: ["产品经理", "系统管理员"] },
      ],
    },
    {
      label: "系统配置",
      items: [
        { key: "users", label: "授权人员", icon: "users", roles: ["系统管理员"] },
        { key: "integrations", label: "集成与队列", icon: "settings-2", roles: ["系统管理员"] },
      ],
    },
    {
      label: "运行审计",
      items: [
        { key: "import", label: "需求导入", icon: "file-up", roles: ["系统管理员"] },
        { key: "audit", label: "通知与审计", icon: "scroll-text", roles: ["系统管理员"] },
      ],
    },
  ];

  const ROUTE_ROLES = {
    requests: ["业务人员", "产品经理", "系统管理员"],
    create: ["业务人员", "产品经理", "系统管理员"],
    clarify: ["业务人员", "产品经理", "系统管理员"],
    analysis: ["业务人员", "产品经理", "系统管理员"],
    progress: ["业务人员", "产品经理", "系统管理员"],
    pool: ["产品经理", "系统管理员"],
    routing: ["产品经理", "系统管理员"],
    takeover: ["产品经理", "系统管理员"],
    users: ["系统管理员"],
    integrations: ["系统管理员"],
    import: ["系统管理员"],
    audit: ["系统管理员"],
  };

  const ROLE_ACTIVE_NAV = {
    clarify: "requests",
    analysis: "requests",
    progress: "requests",
  };

  const state = {
    health: null,
    authMode: "shanhs-docs",
    session: null,
    devAccounts: [],
    requirements: [],
    productManagers: [],
    sidebarCollapsed: false,
    renderVersion: 0,
  };

  const declaredStaticMode =
    document.querySelector('meta[name="portal-runtime"]')?.getAttribute("content") === "static";
  const isStaticMode = () =>
    declaredStaticMode ||
    state.health?.mode === "static" ||
    state.authMode === "shanhs-docs-static";
  const modeCopy = (staticText, serverText) =>
    isStaticMode() ? staticText : serverText;

  const els = {};
  let routeToken = 0;
  let lastFocusedElement = null;
  let lastRenderedRouteKey = "";
  let progressPollTimer = null;
  let progressPollCount = 0;

  const icon = (name) => {
    const node = document.createElement("i");
    node.dataset.lucide = name;
    node.setAttribute("aria-hidden", "true");
    return node;
  };

  const refreshIcons = () => {
    if (window.lucide && typeof window.lucide.createIcons === "function") {
      window.lucide.createIcons();
    }
  };

  const appendChildren = (node, children) => {
    for (const child of children) {
      if (child === null || child === undefined || child === false) continue;
      if (Array.isArray(child)) {
        appendChildren(node, child);
      } else if (child instanceof Node) {
        node.appendChild(child);
      } else {
        node.appendChild(document.createTextNode(String(child)));
      }
    }
  };

  const h = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value === null || value === undefined || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key === "dataset") Object.assign(node.dataset, value);
      else if (key.startsWith("on") && typeof value === "function") {
        node.addEventListener(key.slice(2).toLowerCase(), value);
      } else if (value === true) node.setAttribute(key, "");
      else node.setAttribute(key, String(value));
    }
    appendChildren(node, children);
    return node;
  };

  const pad2 = (value) => String(value).padStart(2, "0");
  const formatDateTime = (value) => {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  };
  const formatShortTime = (value) => {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    const now = new Date();
    const sameDay =
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate();
    const time = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
    return sameDay ? `今天 ${time}` : `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${time}`;
  };

  const truncateText = (value, max = 96) => {
    const text = String(value || "").replace(/\s+/g, " ").trim();
    return text.length > max ? `${text.slice(0, max)}…` : text;
  };

  const newIdempotencyKey = (prefix) => {
    const random =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    return `${prefix}-${random}`.slice(0, 120);
  };

  const showToast = (message, tone = "success") => {
    if (!els.toast) return;
    els.toast.className = `toast show ${tone}`;
    const text = $("span", els.toast);
    if (text) text.textContent = message;
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => {
      els.toast.classList.remove("show");
    }, 2800);
  };

  const copyText = async (text) => {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const textarea = h("textarea", { value: text, readonly: true, style: "position:fixed;opacity:0" });
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
  };

  const setBusy = (button, busy, label = "") => {
    if (!button) return;
    if (busy) {
      button.dataset.originalText = button.textContent;
      button.disabled = true;
      if (label) {
        button.replaceChildren(document.createTextNode(label));
      }
    } else {
      button.disabled = false;
      if (button.dataset.originalText) {
        button.textContent = button.dataset.originalText;
        delete button.dataset.originalText;
      }
    }
  };

  const api = async (path, options = {}) => {
    const { method = "GET", body, headers = {}, timeoutMs = 20000 } = options;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const init = {
        method,
        credentials: "same-origin",
        headers: { ...headers },
        signal: controller.signal,
      };
      if (body !== undefined) {
        init.headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(body);
      }
      const response = await fetch(path, init);
      const text = await response.text();
      let payload = null;
      if (text) {
        const contentType = response.headers.get("content-type") || "";
        try {
          payload = contentType.includes("application/json") ? JSON.parse(text) : text;
        } catch (error) {
          payload = text;
        }
      }
      if (!response.ok) {
        const message =
          payload && typeof payload === "object" && typeof payload.error === "string"
            ? payload.error
            : `请求失败（${response.status}）`;
        const error = new Error(message);
        error.status = response.status;
        error.payload = payload;
        if (response.status === 401 && state.session) {
          state.session = null;
          showLogin();
          showToast("会话已失效，请重新通过 Shanhs Docs 授权登录", "error");
        }
        throw error;
      }
      return payload;
    } catch (error) {
      if (error.name === "AbortError") {
        const timeoutError = new Error("请求超时，请稍后重试");
        timeoutError.status = 408;
        throw timeoutError;
      }
      throw error;
    } finally {
      window.clearTimeout(timer);
    }
  };

  const isEditable = (record) =>
    Boolean(record) && !record.submittedAt && EDITABLE_STATUSES.has(record.status);

  const isAdmin = () => state.session?.role === "系统管理员";
  const isManager = () => state.session?.role === "产品经理";

  const statusTone = (status) => {
    if (["已上线", "已关闭", "已确认"].includes(status)) return "success";
    if (["AI 澄清异常", "提交同步中"].includes(status)) return "danger";
    if (["待确认分析", "已关联", "已排期"].includes(status)) return "info";
    if (["实施中", "验证中"].includes(status)) return "violet";
    if (["AI 澄清中", "待产品输出"].includes(status)) return "warning";
    return "";
  };

  const statusBadge = (status) => h("span", { class: `status-badge ${statusTone(status)}` }, status || "未知");

  const nextActionLabel = (record) => {
    if (record.submittedAt || SUBMITTED_STATUSES.has(record.status)) {
      return "查看详情";
    }
    if (record.status === "草稿") return "继续填写";
    if (record.status === "AI 澄清中") return "回答澄清问题";
    if (record.status === "AI 澄清异常") return isManager() || isAdmin() ? "人工接管" : "查看异常";
    if (record.status === "待确认分析") return "确认四层分析";
    return "查看详情";
  };

  const openRequirement = (record) => {
    if (!record) return;
    if (record.submittedAt || SUBMITTED_STATUSES.has(record.status)) {
      navigate(`/progress/${encodeURIComponent(record.id)}`);
    } else if (record.status === "待确认分析" && record.analysis?.version > 0) {
      navigate(`/analysis/${encodeURIComponent(record.id)}`);
    } else {
      navigate(`/clarify/${encodeURIComponent(record.id)}`);
    }
  };

  const loadRequirements = async () => {
    const result = await api("/api/requirements");
    state.requirements = Array.isArray(result?.requirements) ? result.requirements : [];
    return state.requirements;
  };

  const loadProductManagers = async (force = false) => {
    if (!force && state.productManagers.length) return state.productManagers;
    const result = await api("/api/users/product-managers");
    state.productManagers = Array.isArray(result?.productManagers) ? result.productManagers : [];
    return state.productManagers;
  };

  const loadRequirement = async (id) => {
    const result = await api(`/api/requirements/${encodeURIComponent(id)}`);
    return result?.requirement || null;
  };

  const setPageHeader = (title, subtitle) => {
    els.pageTitle.textContent = title;
    els.pageSubtitle.textContent = subtitle || "";
    document.title = `${title} | 需求智理`;
  };

  const renderLoading = () => {
    els.viewRoot.replaceChildren(h("div", { class: "loading-state" }, "正在加载数据…"));
  };

  const renderErrorView = (error, retry = () => renderRoute()) => {
    const message = error?.message || "加载失败";
    els.viewRoot.replaceChildren(
      h(
        "div",
        { class: "card stack" },
        h(
          "div",
          { class: "error-banner" },
          icon("circle-alert"),
          h("div", {}, h("strong", {}, "数据加载失败"), h("div", {}, message))
        ),
        h(
          "div",
          { class: "row end" },
          h(
            "button",
            {
              class: "secondary-button",
              type: "button",
              onClick: () => navigate("/requests"),
            },
            icon("layout-dashboard"),
            "返回我的需求"
          ),
          h("button", { class: "secondary-button", type: "button", onClick: retry }, icon("refresh-cw"), "重试")
        )
      )
    );
    refreshIcons();
  };

  const emptyState = ({ iconName = "inbox", title, description, action }) =>
    h(
      "div",
      { class: "empty-state" },
      h("div", { class: "empty-icon" }, icon(iconName)),
      h("h3", {}, title),
      h("p", {}, description),
      action || null
    );

  const kv = (label, value) =>
    h(
      "div",
      { class: "kv-item" },
      h("dt", {}, label),
      h("dd", {}, value ?? "—")
    );

  const linkOrText = (url, text) => {
    if (!url) return text || "—";
    return h(
      "a",
      { href: url, target: "_blank", rel: "noopener noreferrer" },
      text || url
    );
  };

  // ---------- Boot & authentication ----------

  const boot = async () => {
    els.bootScreen.hidden = false;
    els.bootRetry.hidden = true;
    els.bootMessage.textContent = declaredStaticMode
      ? "正在加载 Shanhs Docs 静态发布版并校验访问会话…"
      : "正在连接服务端并校验 Shanhs Docs 授权会话…";
    try {
      const health = await api("/api/health", { timeoutMs: 8000 });
      state.health = health;
      state.authMode = health?.runtime?.authMode || "shanhs-docs";
      const session = await api("/api/session", { timeoutMs: 8000 });
      if (session?.authenticated && session.user) {
        state.session = session.user;
        state.authMode = session.authMode || state.authMode;
        els.bootScreen.hidden = true;
        showApp();
        await renderRoute();
      } else {
        els.bootScreen.hidden = true;
        showLogin();
      }
    } catch (error) {
      els.bootMessage.textContent = declaredStaticMode
        ? `静态发布版初始化失败：${error.message || "资源加载异常"}。请刷新页面重试。`
        : `无法连接服务端：${error.message || "网络异常"}。请确认服务已启动或联系管理员。`;
      els.bootRetry.hidden = false;
    }
  };

  const showLogin = () => {
    els.appShell.hidden = true;
    els.loginView.hidden = false;
    els.bootScreen.hidden = true;
    els.loginMessage.hidden = true;
    els.loginMessage.textContent = "";
    els.shanhsLoginButton.disabled = false;
    const staticMode = isStaticMode();
    const isGateway = state.authMode === "shanhs-docs";
    const productMaster = state.health?.integrations?.productMaster || {};
    const aiSummary =
      productMaster.mode === "live"
        ? `真实模型 ${productMaster.model || "—"}`
        : productMaster.mode === "static"
          ? "规则预览"
        : productMaster.mode === "dev"
          ? "开发规则适配器"
          : "未启用真实模型";
    els.loginRuntimeNote.textContent = staticMode
      ? "静态发布版 · 浏览器内体验数据"
      : isGateway
        ? `Shanhs Docs 公司授权 · ${aiSummary}`
        : `本地联调 · ${aiSummary}`;
    if (els.loginDesc) {
      els.loginDesc.textContent = modeCopy(
        "Shanhs Docs 授权进入，无需账号密码。",
        "Shanhs Docs 授权进入，无需账号密码，自动同步钉钉姓名、部门与岗位。"
      );
    }
    if (els.loginIntroDesc) {
      els.loginIntroDesc.textContent = modeCopy(
        "公司授权进入，AI 逐轮澄清，提交后追踪进度。",
        "公司授权进入，产品大师逐轮澄清，提交后追踪进度。"
      );
    }
    if (els.loginFeatureAi) {
      els.loginFeatureAi.textContent = modeCopy(
        "规则预览逐轮澄清关键信息",
        "产品大师逐轮澄清关键信息"
      );
    }
    if (els.loginFootnote) {
      els.loginFootnote.textContent = modeCopy(
        "业务数据仅保存在当前浏览器。",
        "会话使用 HttpOnly Cookie 保护。"
      );
    }
    if (els.loginNoticeTitle) {
      els.loginNoticeTitle.textContent = modeCopy(
        "静态发布版体验",
        "自动同步钉钉资料"
      );
    }
    if (els.loginDevAccountLabel) {
      els.loginDevAccountLabel.textContent = modeCopy(
        "静态体验身份（无需账号密码）",
        "本地授权身份（仅开发模式）"
      );
    }
    if (els.loginDevAccountHelp) {
      els.loginDevAccountHelp.textContent = modeCopy(
        "仅用于体验不同角色页面。",
        "仅本地联调使用，生产由 Shanhs Docs 网关注入。"
      );
    }
    if (staticMode || !isGateway) {
      void loadDevAccounts();
    } else if (els.loginDevAccountField) {
      els.loginDevAccountField.hidden = true;
    }
    refreshIcons();
  };

  const loadDevAccounts = async () => {
    if (
      (!isStaticMode() && state.authMode !== "dev-shanhs") ||
      !els.loginDevAccountField
    ) {
      return;
    }
    try {
      const result = await api("/api/auth/dev-options", { timeoutMs: 8000 });
      const accounts = Array.isArray(result?.accounts) ? result.accounts : [];
      state.devAccounts = accounts;
      const requested = new URLSearchParams(window.location.search).get("devAccount") || "";
      const preferred = requested || els.loginDevAccount.value || "";
      els.loginDevAccount.replaceChildren(
        ...accounts.map((item) =>
          h(
            "option",
            {
              value: item.account,
              selected:
                item.account === preferred ||
                (!preferred && !isStaticMode() && item.account === "huang.zhong") ||
                (!preferred && accounts[0]?.account === item.account),
            },
            `${item.name} · ${item.role} · ${item.account}`
          )
        )
      );
      els.loginDevAccountField.hidden = !accounts.length;
    } catch (error) {
      els.loginDevAccountField.hidden = true;
    }
  };

  const login = async () => {
    els.loginMessage.hidden = true;
    els.loginMessage.textContent = "";
    setBusy(els.shanhsLoginButton, true, "正在校验 Shanhs Docs 授权…");
    try {
      const body = {};
      if (state.authMode === "dev-shanhs" || isStaticMode()) {
        const devAccount =
          els.loginDevAccount?.value ||
          new URLSearchParams(window.location.search).get("devAccount") ||
          "";
        if (devAccount) body.account = devAccount;
      }
      await api("/api/auth/shanhs", { method: "POST", body });
      const session = await api("/api/session");
      if (!session?.authenticated || !session.user) {
        throw new Error("授权会话建立失败，请重试");
      }
      state.session = session.user;
      state.authMode = session.authMode || state.authMode;
      els.loginView.hidden = true;
      showApp();
      await renderRoute();
    } catch (error) {
      if (!els.appShell.hidden && !els.viewRoot.childElementCount) {
        state.session = null;
        els.appShell.hidden = true;
        els.loginView.hidden = false;
      }
      els.loginMessage.textContent = error.message || "授权失败";
      els.loginMessage.hidden = false;
    } finally {
      setBusy(els.shanhsLoginButton, false);
    }
  };

  const logout = async () => {
    try {
      await api("/api/logout", { method: "POST" });
    } catch (error) {
      // 忽略注销网络错误，清理本地状态并回到登录页。
    }
    state.session = null;
    state.requirements = [];
    state.productManagers = [];
    history.replaceState(null, "", window.location.pathname + window.location.search);
    showLogin();
  };

  const showApp = () => {
    els.loginView.hidden = true;
    els.bootScreen.hidden = true;
    els.appShell.hidden = false;
    els.userName.textContent = state.session?.name || "—";
    els.userRole.textContent = [state.session?.role, state.session?.department]
      .filter(Boolean)
      .join(" · ") || "—";
    els.userChip.title = [
      state.session?.name,
      state.session?.department,
      state.session?.jobTitle,
      state.session?.role,
    ]
      .filter(Boolean)
      .join(" · ");
    els.userAvatar.textContent = (state.session?.name || "我").slice(0, 1);
    const staticMode = isStaticMode();
    els.sidebarEnvironment.textContent = staticMode
      ? "Shanhs Docs 静态发布版 · 浏览器数据"
      : state.authMode === "shanhs-docs"
        ? "Shanhs Docs 公司授权会话"
        : "本地全栈联调会话";
    if (els.runtimeBanner) els.runtimeBanner.hidden = !staticMode;
    const storedCollapsed = safeStorageGet("localStorage", "portal.sidebarCollapsed") === "1";
    state.sidebarCollapsed = storedCollapsed;
    els.appShell.classList.toggle("sidebar-collapsed", storedCollapsed);
    renderNav();
    refreshIcons();
  };

  // ---------- Navigation & routing ----------

  const allowedForRole = (routeName) => {
    const roles = ROUTE_ROLES[routeName] || [];
    return roles.includes(String(state.session?.role || "").trim());
  };

  const renderNav = (activeKey) => {
    const role = String(state.session?.role || "").trim();
    const groups = NAV_GROUPS.map((group) => {
      const items = group.items.filter((item) => item.roles.includes(role));
      if (!items.length) return null;
      return h(
        "div",
        { class: "nav-group" },
        h("div", { class: "nav-group-label" }, group.label),
        ...items.map((item) => {
          const active = item.key === activeKey;
          return h(
            "button",
            {
              class: `nav-item${active ? " is-active" : ""}`,
              type: "button",
              title: item.label,
              "aria-current": active ? "page" : null,
              onClick: () => navigate(`/${item.key}`),
            },
            icon(item.icon),
            h("span", { class: "nav-item-label" }, item.label)
          );
        })
      );
    }).filter(Boolean);
    els.appNav.replaceChildren(...groups);
    refreshIcons();
  };

  const parseHash = () => {
    const raw = window.location.hash.replace(/^#\/?/, "");
    const segments = raw.split("/").filter(Boolean);
    const name = segments[0] || "requests";
    const id = segments.length > 1 ? decodeURIComponent(segments.slice(1).join("/")) : null;
    return { name, id };
  };

  const navigate = (path) => {
    const normalized = path.startsWith("/") ? path : `/${path}`;
    if (window.location.hash === `#${normalized}`) {
      renderRoute();
    } else {
      window.location.hash = `#${normalized}`;
    }
  };

  const renderForbidden = () => {
    const content = h(
      "div",
      { class: "card forbidden-card empty-state" },
      h("div", { class: "empty-icon" }, icon("shield-alert")),
      h("h2", {}, "当前角色无权访问该页面"),
      h("p", {}, `当前身份为${state.session?.role || "未知角色"}。请返回工作台，或联系系统管理员分配对应角色。`),
      h(
        "button",
        { class: "primary-button", type: "button", onClick: () => navigate("/requests") },
        icon("layout-dashboard"),
        "返回我的需求"
      )
    );
    setPageHeader("无权访问", "当前账号没有该页面的访问权限");
    els.viewRoot.replaceChildren(content);
    refreshIcons();
  };

  const renderRoute = async () => {
    if (!state.session) {
      showLogin();
      return;
    }
    const route = parseHash();
    const routeKey = `${route.name}:${route.id || ""}`;
    if (routeKey !== lastRenderedRouteKey) {
      lastRenderedRouteKey = routeKey;
      progressPollCount = 0;
      if (progressPollTimer) {
        window.clearTimeout(progressPollTimer);
        progressPollTimer = null;
      }
    }
    const activeKey = ROLE_ACTIVE_NAV[route.name] || route.name;
    renderNav(activeKey);
    closeSidebar();
    if (!allowedForRole(route.name)) {
      renderForbidden();
      return;
    }
    const token = ++routeToken;
    state.renderVersion = token;
    renderLoading();
    try {
      if (route.name === "requests") await renderRequestsView(token);
      else if (route.name === "create") await renderCreateView(token, route.id);
      else if (route.name === "clarify") await renderClarifyView(token, route.id);
      else if (route.name === "analysis") await renderAnalysisView(token, route.id);
      else if (route.name === "progress") await renderProgressView(token, route.id);
      else if (route.name === "pool") await renderPoolView(token);
      else if (route.name === "routing") await renderRoutingView(token);
      else if (route.name === "takeover") await renderTakeoverView(token);
      else if (route.name === "users") await renderUsersView(token);
      else if (route.name === "integrations") await renderIntegrationsView(token);
      else if (route.name === "import") await renderImportView(token);
      else if (route.name === "audit") await renderAuditView(token);
      else {
        navigate("/requests");
      }
    } catch (error) {
      if (token !== routeToken) return;
      if (error.status === 401) return;
      if (
        isStaticMode() &&
        error.status === 404 &&
        route.id &&
        ["create", "clarify", "analysis", "progress"].includes(route.name)
      ) {
        showToast("该需求不在当前浏览器，已返回我的需求", "error");
        history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}#/requests`
        );
        await renderRoute();
        return;
      }
      setPageHeader("加载失败", "无法获取页面数据");
      renderErrorView(error, () => renderRoute());
    }
  };

  const closeSidebar = () => {
    els.appShell.classList.remove("sidebar-open");
    els.sidebarOverlay.hidden = true;
  };

  const openSidebar = () => {
    els.appShell.classList.add("sidebar-open");
    els.sidebarOverlay.hidden = false;
  };

  // ---------- Views ----------

  const renderRequestsView = async (token) => {
    setPageHeader("我的需求", "查看需求、待补事项和处理进度");
    const requirements = await loadRequirements();
    if (token !== routeToken) return;
    let filter = "all";
    let keyword = "";

    const pendingStatuses = new Set(["草稿", "AI 澄清中", "AI 澄清异常", "待确认分析"]);
    const processingStatuses = new Set(["提交同步中", "待产品输出", "已关联", "已排期", "实施中", "验证中"]);
    const doneStatuses = new Set(["已上线", "已关闭"]);

    const metrics = h(
      "div",
      { class: "metrics" },
      h(
        "div",
        { class: "metric-card" },
        h("span", {}, "全部需求"),
        h("strong", {}, String(requirements.length)),
        h("small", {}, "当前身份可见范围")
      ),
      h(
        "div",
        { class: "metric-card attention" },
        h("span", {}, "待补充 / 待确认"),
        h("strong", {}, String(requirements.filter((item) => pendingStatuses.has(item.status)).length)),
        h("small", {}, "草稿、澄清和确认分析")
      ),
      h(
        "div",
        { class: "metric-card" },
        h("span", {}, "处理中"),
        h("strong", {}, String(requirements.filter((item) => processingStatuses.has(item.status)).length)),
        h("small", {}, "已提交并进入产品处理")
      ),
      h(
        "div",
        { class: "metric-card" },
        h("span", {}, "已完成"),
        h("strong", {}, String(requirements.filter((item) => doneStatuses.has(item.status)).length)),
        h("small", {}, "已上线或已关闭")
      )
    );

    const tableHost = h("div");

    const matchesFilter = (record) => {
      if (keyword) {
        const text = `${record.id} ${record.title}`.toLowerCase();
        if (!text.includes(keyword.toLowerCase())) return false;
      }
      if (filter === "pending") return pendingStatuses.has(record.status);
      if (filter === "processing") return processingStatuses.has(record.status);
      if (filter === "done") return doneStatuses.has(record.status);
      return true;
    };

    const buildTable = () => {
      const rows = requirements.filter(matchesFilter);
      if (!requirements.length) {
        tableHost.replaceChildren(
          h(
            "div",
            { class: "card" },
            emptyState({
              iconName: "clipboard-list",
              title: "还没有需求记录",
              description: modeCopy(
                "填写业务诉求后，页面会生成静态规则预览与四层分析，再进入提交流程。",
                "填写业务诉求后，系统会调用产品大师完成澄清与四层分析，再进入正式提交。"
              ),
              action: h(
                "button",
                { class: "primary-button", type: "button", onClick: () => navigate("/create") },
                icon("plus"),
                "提交新需求"
              ),
            })
          )
        );
        refreshIcons();
        return;
      }
      if (!rows.length) {
        tableHost.replaceChildren(
          h(
            "div",
            { class: "card" },
            emptyState({
              iconName: "search",
              title: "没有匹配的需求",
              description: "调整搜索关键词或状态筛选后重试。",
            })
          )
        );
        refreshIcons();
        return;
      }
      const table = h(
        "div",
        { class: "table-wrap" },
        h(
          "table",
          { class: "data-table" },
          h(
            "thead",
            {},
            h(
              "tr",
              {},
              h("th", {}, "需求"),
              h("th", {}, "当前状态"),
              h("th", {}, "当前跟进人"),
              h("th", {}, "更新时间"),
              h("th", {}, "下一步"),
              h("th", {}, "操作")
            )
          ),
          h(
            "tbody",
            {},
            ...rows.map((record) =>
              h(
                "tr",
                {},
                h(
                  "td",
                  {},
                  h(
                    "button",
                    {
                      class: "ghost-button compact",
                      type: "button",
                      onClick: () => openRequirement(record),
                    },
                    h("strong", {}, record.title)
                  ),
                  h("small", {}, `${record.id} · ${record.submitter?.department || "未填写部门"}`)
                ),
                h("td", {}, statusBadge(record.status)),
                h("td", {}, record.currentManager || record.productManager || "未指定"),
                h("td", {}, formatShortTime(record.updatedAt || record.createdAt)),
                h(
                  "td",
                  {},
                  record.syncError ? h("span", { class: "muted" }, "同步异常，请查看详情") : nextActionLabel(record)
                ),
                h(
                  "td",
                  {},
                  h(
                    "div",
                    { class: "table-actions" },
                    h(
                      "button",
                      {
                        class: "secondary-button compact",
                        type: "button",
                        onClick: () => openRequirement(record),
                      },
                      nextActionLabel(record)
                    )
                  )
                )
              )
            )
          )
        )
      );
      tableHost.replaceChildren(table);
      refreshIcons();
    };

    const searchInput = h("input", {
      type: "search",
      placeholder: "搜索需求标题或编号",
      "aria-label": "搜索需求",
      onInput: (event) => {
        keyword = event.target.value.trim();
        buildTable();
      },
    });
    const filterButtons = [
      { key: "all", label: "全部" },
      { key: "pending", label: "待处理" },
      { key: "processing", label: "处理中" },
      { key: "done", label: "已完成" },
    ].map((item) =>
      h(
        "button",
        {
          class: item.key === filter ? "active" : "",
          type: "button",
          onClick: (event) => {
            filter = item.key;
            $$("button", event.currentTarget.parentElement).forEach((btn) => btn.classList.remove("active"));
            event.currentTarget.classList.add("active");
            buildTable();
          },
        },
        item.label
      )
    );

    buildTable();
    const content = h(
      "div",
      { class: "stack" },
      h(
        "div",
        { class: "page-header" },
        h(
          "div",
          {},
          h("h2", {}, "我的需求"),
          h(
            "p",
            {},
            modeCopy(
              "当前为 Shanhs Docs 静态发布版，业务数据保存在当前浏览器，并按当前体验角色的数据范围展示。",
              "以下数据来自当前服务端数据库，按当前 Shanhs Docs 授权身份的数据范围展示。"
            )
          )
        ),
        h(
          "div",
          { class: "page-actions" },
          h(
            "button",
            { class: "secondary-button", type: "button", onClick: () => renderRoute() },
            icon("refresh-cw"),
            "刷新"
          ),
          h(
            "button",
            { class: "primary-button", type: "button", onClick: () => navigate("/create") },
            icon("plus"),
            "提交新需求"
          )
        )
      ),
      metrics,
      h(
        "div",
        { class: "toolbar" },
        h("label", { class: "search-input" }, icon("search"), searchInput),
        h("div", { class: "segmented", role: "group", "aria-label": "状态筛选" }, ...filterButtons)
      ),
      tableHost
    );
    els.viewRoot.replaceChildren(content);
    refreshIcons();
  };

  const renderCreateView = async (token, id) => {
    setPageHeader(
      id ? "编辑需求草稿" : "提交需求",
      modeCopy("填写后进入规则预览与澄清", "填写后进入 AI 澄清")
    );
    const productManagers = await loadProductManagers(true);
    let existing = null;
    if (id) {
      existing = await loadRequirement(id);
      if (!existing) throw new Error("需求不存在");
      if (existing.submittedAt || SUBMITTED_STATUSES.has(existing.status)) {
        navigate(`/progress/${encodeURIComponent(existing.id)}`);
        return;
      }
      const owner =
        existing.submitter?.id === state.session?.id ||
        existing.submitter?.account === state.session?.account;
      if (!owner) {
        els.viewRoot.replaceChildren(
          h(
            "div",
            { class: "stack" },
            h(
              "div",
              { class: "page-header" },
              h("div", {}, h("h2", {}, "无权编辑该需求"), h("p", {}, `需求 ${existing.id} 由 ${existing.submitter?.name || "其他成员"} 提交。`))
            ),
            h(
              "div",
              { class: "card" },
              emptyState({
                iconName: "shield-alert",
                title: "仅原提交人可编辑",
                description: "产品经理和管理员可以查看、路由、接管或处理该需求，但不能代替提交人修改原始输入。",
                action: h(
                  "button",
                  { class: "primary-button", type: "button", onClick: () => navigate(`/clarify/${encodeURIComponent(existing.id)}`) },
                  icon("arrow-left"),
                  "返回需求详情"
                ),
              })
            )
          )
        );
        refreshIcons();
        return;
      }
    }
    if (token !== routeToken) return;

    const titleInput = h("input", {
      id: "requirement-title",
      type: "text",
      maxlength: "60",
      value: existing?.title || "",
      placeholder: "一句话描述要解决的问题",
      required: true,
    });
    const backgroundInput = h("textarea", {
      id: "requirement-background",
      rows: "5",
      maxlength: "2000",
      placeholder: "谁在什么场景遇到什么问题",
      required: true,
    });
    backgroundInput.value = existing?.background || "";
    const expectedInput = h("textarea", {
      id: "requirement-expected",
      rows: "5",
      maxlength: "2000",
      placeholder: "希望达到什么结果",
      required: true,
    });
    expectedInput.value = existing?.expectedChange || "";
    const selectedServiceTargets = new Set(
      Array.isArray(existing?.serviceTargets) ? existing.serviceTargets : []
    );
    const serviceTargetInputs = SERVICE_TARGET_OPTIONS.map((target, index) => {
      const input = h("input", {
        type: "checkbox",
        id: `service-target-${index}`,
        name: "serviceTargets",
        value: target,
      });
      input.checked = selectedServiceTargets.has(target);
      return h(
        "label",
        { class: "multi-option", for: `service-target-${index}` },
        input,
        h("span", {}, target)
      );
    });
    const serviceTargetGroup = h(
      "div",
      { class: "field" },
      h(
        "span",
        { id: "service-target-label" },
        "服务对象 ",
        h("b", { class: "required" }, "*")
      ),
      h(
        "div",
        {
          class: "multi-option-grid",
          role: "group",
          "aria-labelledby": "service-target-label",
          "aria-describedby": "service-target-help",
        },
        ...serviceTargetInputs
      ),
      h("small", { id: "service-target-help" }, "可多选，至少选择 1 项")
    );
    const managerSelect = h(
      "select",
      { id: "related-product-manager", required: true },
      h("option", { value: "" }, productManagers.length ? "请选择关联产品经理" : "暂无启用的产品经理"),
      ...productManagers.map((user) =>
        h(
          "option",
          {
            value: user.id,
            selected: existing?.productManagerId === user.id || existing?.productManager === user.name,
          },
          `${user.name}${user.department ? ` · ${user.department}` : ""}`
        )
      )
    );
    if (existing?.productManagerId) managerSelect.value = existing.productManagerId;
    const errorBanner = h("div", { class: "error-banner", hidden: true }, icon("circle-alert"), h("div"));
    const saveButton = h(
      "button",
      { class: "primary-button", type: "submit" },
      icon("save"),
      "保存草稿"
    );

    const showError = (message) => {
      const body = $("div", errorBanner);
      if (body) body.textContent = message;
      errorBanner.hidden = false;
    };

    const form = h(
      "form",
      {
        class: "card form-grid",
        onSubmit: async (event) => {
          event.preventDefault();
          errorBanner.hidden = true;
          const serviceTargets = $$(
            'input[name="serviceTargets"]:checked',
            form
          ).map((input) => input.value);
          const payload = {
            title: titleInput.value.trim(),
            background: backgroundInput.value.trim(),
            expectedChange: expectedInput.value.trim(),
            productManager: managerSelect.value,
            serviceTargets,
          };
          if (!payload.title || payload.title.length > 60) {
            showError("需求标题必须为 1 至 60 个字符");
            return;
          }
          if (payload.background.length < 10) {
            showError("需求背景必须为 10 至 2000 个字符");
            return;
          }
          if (payload.expectedChange.length < 10) {
            showError("预期变化必须为 10 至 2000 个字符");
            return;
          }
          if (!payload.productManager) {
            showError("请选择有效的关联产品经理");
            return;
          }
          if (!payload.serviceTargets.length) {
            showError("请选择至少一个服务对象");
            return;
          }
          setBusy(saveButton, true, "保存中…");
          try {
            let result;
            if (existing) {
              result = await api(`/api/requirements/${encodeURIComponent(existing.id)}`, {
                method: "PATCH",
                body: payload,
              });
            } else {
              result = await api("/api/requirements/drafts", {
                method: "POST",
                headers: { "Idempotency-Key": newIdempotencyKey("draft") },
                body: payload,
              });
            }
            const saved = result?.requirement;
            showToast("需求草稿已保存");
            navigate(`/clarify/${encodeURIComponent(saved.id)}`);
          } catch (error) {
            showError(error.message || "保存失败");
          } finally {
            setBusy(saveButton, false);
          }
        },
      },
      !productManagers.length
        ? h("div", { class: "info-banner" }, icon("info"), h("div", {}, "当前没有启用的产品经理，请先由管理员配置。"))
        : null,
      h("label", { class: "field" }, h("span", {}, "需求标题 ", h("b", { class: "required" }, "*")), titleInput),
      h(
        "label",
        { class: "field" },
        h("span", {}, "需求背景 / 当前问题 ", h("b", { class: "required" }, "*")),
        backgroundInput
      ),
      h(
        "label",
        { class: "field" },
        h("span", {}, "期望变化 ", h("b", { class: "required" }, "*")),
        expectedInput
      ),
      serviceTargetGroup,
      h(
        "label",
        { class: "field" },
        h("span", {}, "关联产品经理 ", h("b", { class: "required" }, "*")),
        managerSelect
      ),
      errorBanner,
      h(
        "div",
        { class: "row between" },
        h(
          "button",
          { class: "secondary-button", type: "button", onClick: () => history.back() },
          icon("arrow-left"),
          "返回"
        ),
        saveButton
      )
    );

    const content = h(
      "div",
      { class: "stack" },
      h(
        "div",
        { class: "page-header" },
        h(
          "div",
          {},
          h("h2", {}, existing ? `编辑 ${existing.id}` : "提交新需求")
        )
      ),
      form
    );
    els.viewRoot.replaceChildren(content);
    refreshIcons();
  };

  const fileToBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || "");
        const index = result.indexOf(",");
        resolve(index >= 0 ? result.slice(index + 1) : result);
      };
      reader.onerror = () => reject(new Error("读取附件失败"));
      reader.readAsDataURL(file);
    });

  const suggestedRepliesForQuestion = (question) => {
    const text = String(question || "");
    let replies;
    if (/入口|从哪里进入|从哪里查看|在哪里查看|查看入口|操作路径|查看路径|能做什么操作/.test(text)) {
      replies = ["从现有工作台进入", "从钉钉待办进入", "从需求列表进入"];
    } else if (/条件|识别|判定|口径|阈值|规则/.test(text) && !/关联/.test(text)) {
      replies = [
        "按业务阈值或条件自动判断",
        "先按现有规则执行，上线后调整",
        "由业务人员手工标记异常",
      ];
    } else if (/状态|流转|进度/.test(text)) {
      replies = [
        "待处理 → 处理中 → 已完成",
        "处理后由负责人确认关闭",
        "只记录处理结果，不流转状态",
      ];
    } else if (/渠道|通知|提醒|消息|推送/.test(text)) {
      replies = ["通过钉钉通知负责人", "在站内待办中提醒", "汇总到清单由主管查看"];
    } else if (/来源|从哪里取|多久更新|数据|同步/.test(text)) {
      replies = [
        "从现有业务系统每日同步",
        "通过接口实时获取",
        "先人工维护，后续接入系统",
      ];
    } else if (/关联|绑定|映射/.test(text)) {
      replies = ["按业务编号关联", "关联现有产品需求", "允许一个需求关联多个对象"];
    } else if (/角色|权限|谁能|分工|各自能/.test(text)) {
      replies = [
        "提交人只处理本人需求",
        "产品经理查看并跟进全部需求",
        "管理员查看全局并维护配置",
      ];
    } else if (/失败|超时|重试|兜底/.test(text) && !/渠道/.test(text)) {
      replies = ["失败自动重试 3 次", "失败后进入人工兜底清单", "保留失败记录并告警"];
    } else if (/验收|指标|上线标准|达成|结果判断/.test(text)) {
      replies = ["按处理时效和闭环率验收", "识别准确率达到 95%", "上线后按周复盘效果"];
    } else if (/范围|首期|阶段|灰度|覆盖/.test(text)) {
      replies = ["首期覆盖核心场景", "先小范围试点", "全量分批上线"];
    } else {
      replies = ["按现有业务规则执行", "先覆盖核心闭环", "上线前补充关键规则"];
    }
    return [...new Set(replies)];
  };

  const buildClarificationRounds = (messages = []) => {
    const rounds = [];
    let current = null;
    for (const message of messages) {
      if (message.role === "assistant") {
        const questions = (Array.isArray(message.questions) ? message.questions : [])
          .map((item) => String(item || "").trim())
          .filter(Boolean);
        if (!questions.length) {
          current = null;
          continue;
        }
        current = {
          round: rounds.length + 1,
          content: String(message.content || "").trim(),
          questions,
          answers: [],
          createdAt: message.createdAt || "",
        };
        rounds.push(current);
      } else if (message.role === "user" && current) {
        const content = String(message.content || "").trim();
        if (content) current.answers.push(content);
      }
    }
    return rounds;
  };

  const renderClarifyView = async (token, id) => {
    if (!id) {
      navigate("/requests");
      return;
    }
    setPageHeader(
      "AI 澄清",
      modeCopy("每轮只问 1 个问题，规则预览同步更新", "每轮只问 1 个问题")
    );
    const detail = await loadRequirement(id);
    if (token !== routeToken) return;
    if (detail.submittedAt || SUBMITTED_STATUSES.has(detail.status)) {
      navigate(`/progress/${encodeURIComponent(id)}`);
      return;
    }
    const owner =
      detail.submitter?.id === state.session?.id ||
      detail.submitter?.account === state.session?.account;
    const canEdit = isEditable(detail) && owner;
    const latestAnalysis = detail.analyses?.[0] || null;
    const minCompleteness = Number(state.health?.integrations?.productMaster?.minCompleteness) || 85;
    const productMaster = state.health?.integrations?.productMaster || {};
    const productMasterMode = productMaster.mode || "disabled";
    const productMasterModel = productMaster.model || "—";
    const completeness = Math.max(
      0,
      Math.min(100, Number(latestAnalysis?.completeness) || 0)
    );
    const gaps = Array.isArray(latestAnalysis?.gaps) ? latestAnalysis.gaps : [];
    const messages = detail.clarifications || [];
    const userMessages = messages.filter((message) => message.role === "user");
    const latestAssistant = [...messages]
      .reverse()
      .find((message) => message.role === "assistant");
    const pendingQuestions =
      detail.status === "AI 澄清中" &&
      Array.isArray(latestAssistant?.questions) &&
      latestAssistant.questions.length
        ? latestAssistant.questions
        : [];
    const latestAssistantHasQuestions =
      Array.isArray(latestAssistant?.questions) && latestAssistant.questions.length > 0;
    const assistantSaidComplete =
      Boolean(latestAnalysis) &&
      Boolean(latestAssistant) &&
      !latestAssistantHasQuestions &&
      /关键信息已补齐|可确认分析/.test(String(latestAssistant.content || ""));
    const assistantNeedsManual =
      Boolean(latestAnalysis) &&
      Boolean(latestAssistant) &&
      !latestAssistantHasQuestions &&
      /人工补齐|进入分析页/.test(String(latestAssistant.content || ""));
    const currentQuestion =
      pendingQuestions[0] ||
      (detail.status === "AI 澄清中" &&
      !assistantSaidComplete &&
      !assistantNeedsManual &&
      gaps.length
        ? `请补充：${gaps[0]}`
        : "");
    const quickReplies = currentQuestion ? suggestedRepliesForQuestion(currentQuestion) : [];
    const currentRound =
      detail.status === "AI 澄清中"
        ? userMessages.length + 1
        : Math.max(1, userMessages.length);
    const isComplete =
      Boolean(latestAnalysis) &&
      completeness >= minCompleteness &&
      gaps.length === 0;
    const clarificationClosed = (assistantSaidComplete || assistantNeedsManual) && !isComplete;
    const canEnterAnalysis =
      Boolean(latestAnalysis) &&
      (isComplete || detail.status === "待确认分析" || clarificationClosed);
    const modelLabel = isStaticMode()
      ? "规则预览"
      : productMasterMode === "live"
        ? `产品大师 · ${productMasterModel}`
        : productMasterMode === "dev"
          ? "产品大师 · 开发模式"
          : "产品大师未配置";

    const header = h(
      "div",
      { class: "page-header" },
      h(
        "div",
        {},
        h(
          "div",
          { class: "eyebrow-row" },
          h("span", { class: "eyebrow mono" }, detail.id),
          statusBadge(detail.status)
        ),
        h("h2", {}, detail.title),
        h(
          "p",
          {},
          `${detail.submitter?.name || "—"} 提交 · ${detail.productManager || "未指定"} 跟进 · 输入 v${detail.inputVersion || 1}`
        )
      ),
      h(
        "div",
        { class: "page-actions" },
        canEdit
          ? h(
              "button",
              { class: "secondary-button", type: "button", onClick: () => navigate(`/create/${encodeURIComponent(id)}`) },
              icon("pencil"),
              "编辑输入"
            )
          : null,
        h(
          "button",
          { class: "icon-button", type: "button", title: "刷新", "aria-label": "刷新", onClick: () => renderRoute() },
          icon("refresh-cw"),
        )
      )
    );

    const stats = latestAnalysis
      ? h(
          "div",
          { class: "clarify-stats" },
          h(
            "div",
            { class: "clarify-stat" },
            h("span", {}, "已答轮次"),
            h("strong", {}, String(userMessages.length))
          ),
          h(
            "div",
            { class: "clarify-stat" },
            h("span", {}, "信息完整度"),
            h("strong", {}, `${completeness}%`)
          ),
          h(
            "div",
            { class: "clarify-stat" },
            h("span", {}, "待补充项"),
            h("strong", {}, String(gaps.length))
          )
        )
      : null;

    const createAnalysisButton = (label, primary = true) => {
      const button = h(
        "button",
        {
          id: "start-analysis-button",
          class: primary ? "primary-button" : "secondary-button",
          type: "button",
        },
        icon("sparkles"),
        label
      );
      button.addEventListener("click", async () => {
        setBusy(button, true, modeCopy("正在生成预览…", "分析中…"));
        try {
          const result = await api(
            `/api/requirements/${encodeURIComponent(id)}/analysis`,
            { method: "POST" }
          );
          const nextQuestions = Array.isArray(result?.questions)
            ? result.questions
            : [];
          state.scrollClarifyChat = true;
          if (nextQuestions.length) {
            showToast("已生成澄清问题");
            renderRoute();
          } else {
            showToast("信息已补齐，可确认分析");
            navigate(`/analysis/${encodeURIComponent(id)}`);
          }
        } catch (error) {
          showToast(error.message || "分析失败", "error");
          renderRoute();
        } finally {
          setBusy(button, false);
        }
      });
      return button;
    };

    const renderChatRow = (message, index) => {
      const isUser = message.role === "user";
      const questions = Array.isArray(message.questions)
        ? message.questions.filter(Boolean)
        : [];
      const assistantRound =
        messages
          .slice(0, index + 1)
          .filter((item) => item.role === "user").length + 1;
      const isCurrent =
        !isUser &&
        index === messages.length - 1 &&
        questions.length > 0 &&
        detail.status === "AI 澄清中";
      const content = String(message.content || "").trim();
      return h(
        "div",
        {
          class: `chat-row ${isUser ? "from-user" : "from-ai"}${isCurrent ? " is-current" : ""}`,
        },
        h(
          "span",
          { class: "chat-avatar", "aria-hidden": "true" },
          isUser ? (state.session?.name || "我").slice(0, 1) : "AI"
        ),
        h(
          "div",
          { class: "chat-bubble-wrap" },
          h(
            "div",
            { class: "chat-meta" },
            isUser
              ? `我 · ${formatShortTime(message.createdAt)}`
              : `产品大师${questions.length ? ` · 第 ${assistantRound} 轮` : ""} · ${formatShortTime(message.createdAt)}`
          ),
          h(
            "div",
            { class: "chat-bubble" },
            content ? h("p", {}, content) : null,
            questions.length
              ? h(
                  "ol",
                  { class: "chat-questions" },
                  ...questions.map((question) =>
                    h("li", { class: "chat-question" }, String(question))
                  )
                )
              : null
          )
        )
      );
    };

    const errorBanner = detail.status === "AI 澄清异常"
      ? h(
          "div",
          { class: "error-banner" },
          icon("circle-alert"),
          h(
            "div",
            {},
            h("strong", {}, "分析失败"),
            h("div", {}, detail.syncError || "请重试，或由产品经理人工接管。")
          )
        )
      : null;

    const modelNotice =
      !isStaticMode() && productMasterMode === "disabled"
        ? h(
            "div",
            { class: "error-banner" },
            icon("circle-alert"),
            h(
              "div",
              {},
              "产品大师尚未接入真实模型，请配置后重试。"
            )
          )
        : null;

    const ownershipNotice = canEdit
      ? null
      : h(
          "div",
          { class: "readonly-note" },
          icon("lock"),
          h("span", {}, `只读查看 · 由 ${detail.submitter?.name || "原提交人"} 继续澄清和提交`)
        );

    const emptyChat = h(
      "div",
      { class: "chat-empty" },
      h("div", { class: "empty-icon" }, icon("messages-square")),
      h("strong", {}, "开始多轮澄清"),
      h("p", {}, "每次只问 1 个问题。")
    );

    const answerInput = h("textarea", {
      id: "answer-text",
      class: "chat-answer-input",
      rows: "3",
      maxlength: "4000",
      enterkeyhint: "send",
      placeholder: currentQuestion ? "直接回答当前问题…" : "补充关键信息…",
      "aria-label": "回答当前问题",
    });
    const resizeAnswerInput = () => {
      answerInput.style.height = "auto";
      answerInput.style.height = `${Math.min(220, Math.max(112, answerInput.scrollHeight))}px`;
    };
    answerInput.addEventListener("input", resizeAnswerInput);
    const answerButton = h(
      "button",
      { id: "clarify-send-button", class: "primary-button", type: "submit" },
      icon("send"),
      "发送回答"
    );
    const answerForm = h(
      "form",
      {
        class: "answer-composer",
        onSubmit: async (event) => {
          event.preventDefault();
          const content = answerInput.value.trim();
          if (content.length < 2) {
            showToast("请填写至少 2 个字符", "error");
            return;
          }
          setBusy(answerButton, true, "分析中…");
          try {
            const result = await api(
              `/api/requirements/${encodeURIComponent(id)}/answers`,
              {
                method: "POST",
                body: { content },
              }
            );
            const nextQuestions = Array.isArray(result?.questions)
              ? result.questions
              : [];
            state.scrollClarifyChat = true;
            showToast(
              nextQuestions.length
                ? "已收到回答，进入下一轮"
                : "信息已补齐，可确认分析"
            );
            renderRoute();
          } catch (error) {
            showToast(error.message || "提交失败", "error");
            renderRoute();
          } finally {
            setBusy(answerButton, false);
          }
        },
      },
      quickReplies.length
        ? h(
            "div",
            { class: "quick-replies", "aria-label": "快捷回答" },
            h("span", { class: "subtle" }, "快捷回答"),
            ...quickReplies.map((reply) =>
              h(
                "button",
                {
                  class: "quick-reply",
                  type: "button",
                  onClick: () => {
                    answerInput.value = reply;
                    resizeAnswerInput();
                    answerInput.focus();
                  },
                },
                reply
              )
            )
          )
        : null,
      answerInput,
      h(
        "div",
        { class: "composer-actions" },
        h("small", { class: "subtle" }, "Enter 发送 · Shift + Enter 换行"),
        h(
          "div",
          { class: "composer-action-buttons" },
          detail.status === "AI 澄清中" && !pendingQuestions.length
            ? h(
                "button",
                {
                  id: "clarify-open-analysis-button",
                  class: "secondary-button",
                  type: "button",
                  onClick: () => navigate(`/analysis/${encodeURIComponent(id)}`),
                },
                icon("layers-3"),
                "进入分析页"
              )
            : null,
          answerButton
        )
      )
    );
    answerInput.addEventListener("keydown", (event) => {
      if (
        event.key !== "Enter" ||
        event.shiftKey ||
        event.isComposing ||
        event.keyCode === 229
      ) {
        return;
      }
      event.preventDefault();
      if (!answerButton.disabled) answerForm.requestSubmit();
    });

    let composer = null;
    if (canEdit) {
      if (detail.status === "AI 澄清异常") {
        composer = h(
          "div",
          { class: "chat-action-panel" },
          h("strong", {}, "重新分析"),
          h("p", {}, "保留当前输入与历史回答。"),
          createAnalysisButton("重新分析")
        );
      } else if (!latestAnalysis) {
        composer = h(
          "div",
          { class: "chat-action-panel" },
          h("strong", {}, modeCopy("生成规则预览", "开始 AI 澄清")),
          h("p", {}, "逐轮补充信息，每轮只问 1 个问题。"),
          createAnalysisButton(
            modeCopy("生成规则预览", "开始 AI 分析")
          )
        );
      } else if (isComplete) {
        composer = h(
          "div",
          { class: "chat-action-panel complete" },
          icon("circle-check-big"),
          h("strong", {}, "关键信息已补齐"),
          h("p", {}, `完整度 ${completeness}%`),
          h(
            "button",
            {
              id: "clarify-next-button",
              class: "primary-button",
              type: "button",
              onClick: () => navigate(`/analysis/${encodeURIComponent(id)}`),
            },
            icon("layers-3"),
            "下一步：确认分析"
          )
        );
      } else if (canEnterAnalysis) {
        composer = h(
          "div",
          { class: "chat-action-panel complete-pending" },
          icon("circle-alert"),
          h(
            "strong",
            {},
            clarificationClosed ? "AI 已结束追问" : "分析已生成"
          ),
          h(
            "p",
            {},
            gaps.length
              ? `仍有 ${gaps.length} 项待补充，可在分析页补齐后确认。`
              : "可进入分析页继续确认。"
          ),
          h(
            "button",
            {
              id: "clarify-next-button",
              class: "primary-button",
              type: "button",
              onClick: () => navigate(`/analysis/${encodeURIComponent(id)}`),
            },
            icon("layers-3"),
            "下一步：确认分析"
          )
        );
      } else if (detail.status === "AI 澄清中") {
        composer = answerForm;
      }
    }

    const attachmentInput = h("input", { type: "file", accept: ".txt,.md,.csv,.json,.pdf,.docx,.xlsx,.png,.jpg,.jpeg,.webp" });
    const aiConsent = h("input", { type: "checkbox" });
    const uploadButton = h("button", { class: "secondary-button", type: "button" }, icon("upload"), "上传附件");
    uploadButton.addEventListener("click", async () => {
      const file = attachmentInput.files?.[0];
      if (!file) {
        showToast("请先选择要上传的附件", "error");
        return;
      }
      setBusy(uploadButton, true, "上传中…");
      try {
        const contentBase64 = await fileToBase64(file);
        await api(`/api/requirements/${encodeURIComponent(id)}/attachments`, {
          method: "POST",
          body: {
            fileName: file.name,
            mimeType: file.type || "application/octet-stream",
            sizeBytes: file.size,
            aiConsent: aiConsent.checked,
            contentBase64,
          },
          timeoutMs: 30000,
        });
        showToast(modeCopy("附件信息已记录", "附件已上传"));
        renderRoute();
      } catch (error) {
        showToast(error.message || "上传失败", "error");
      } finally {
        setBusy(uploadButton, false);
      }
    });
    const attachmentsCard = h(
      "details",
      {
        class: "card compact-details",
        open: (detail.attachments || []).length ? true : undefined,
      },
      h(
        "summary",
        {},
        icon("paperclip"),
        h("span", {}, "需求附件"),
        h("small", {}, `选填 · ${(detail.attachments || []).length} 个`)
      ),
      h(
        "div",
        { class: "details-body stack" },
        (detail.attachments || []).length
          ? h(
              "ul",
              { class: "chip-list" },
              ...detail.attachments.map((item) =>
                h(
                  "li",
                  {},
                  item.downloadUrl
                    ? h(
                        "a",
                        { href: item.downloadUrl, download: item.fileName },
                        item.fileName
                      )
                    : item.fileName,
                  ` · ${item.status}${item.aiConsent ? " · 已授权 AI" : ""}`
                )
              )
            )
          : h("p", { class: "muted" }, "尚未上传附件。"),
        canEdit
          ? h(
              "div",
              { class: "form-grid" },
              h("label", { class: "field" }, h("span", {}, "选择文件"), attachmentInput),
              h(
                "label",
                { class: "check-line" },
                aiConsent,
                modeCopy("允许 AI 读取（静态版仅记录元数据）", "允许产品大师读取该附件")
              ),
              h("div", { class: "row end" }, uploadButton)
            )
          : null
      )
    );

    const analysisSummary = latestAnalysis
      ? h(
          "div",
          { class: "card stack compact-card" },
          h(
            "div",
            { class: "card-head" },
            h(
              "div",
              {},
              h("h3", {}, "分析摘要"),
              h("p", {}, `v${latestAnalysis.version} · ${latestAnalysis.model || modelLabel}`)
            ),
            statusBadge(isComplete ? "可确认" : "待补充")
          ),
          h(
            "div",
            { class: "progress-head" },
            h("span", {}, "完整度"),
            h("strong", {}, `${completeness}%`)
          ),
          h(
            "div",
            { class: "progress-track", "aria-label": `完整度 ${completeness}%` },
            h("span", { style: `width:${completeness}%` })
          ),
          h(
            "dl",
            { class: "kv-list compact-kv" },
            kv("业务", truncateText(latestAnalysis.business, 60)),
            kv("用户", truncateText(latestAnalysis.user, 60)),
            kv("功能", truncateText(latestAnalysis.functional, 60)),
            kv("非功能", truncateText(latestAnalysis.quality, 60))
          ),
          gaps.length
            ? h(
                "div",
                { class: "gap-block" },
                h("span", { class: "subtle" }, "待补充"),
                h(
                  "ul",
                  { class: "chip-list" },
                  ...gaps.map((gap) => h("li", {}, gap))
                )
              )
            : null,
          h(
            "div",
            { class: "row end" },
            h(
              "button",
              {
                class: "secondary-button",
                type: "button",
                onClick: () => navigate(`/analysis/${encodeURIComponent(id)}`),
              },
              icon("layers-3"),
              "查看当前分析"
            )
          )
        )
      : null;

    const originalCard = h(
      "details",
      { class: "card compact-details" },
      h(
        "summary",
        {},
        icon("file-text"),
        h("span", {}, "原始输入"),
        h("small", {}, `v${detail.inputVersion || 1}`)
      ),
      h(
        "div",
        { class: "details-body" },
        h(
          "dl",
          { class: "kv-list compact-kv" },
          kv("背景", detail.background),
          kv("期望", detail.expectedChange),
          kv("产品经理", detail.productManager || "—")
        )
      )
    );

    const chatCard = h(
      "section",
      { class: "card chat-card" },
      h(
        "div",
        { class: "chat-head" },
        h(
          "div",
          {},
          h("h3", {}, "AI 多轮澄清"),
          h(
            "p",
            {},
            latestAnalysis
              ? `已回答 ${userMessages.length} 轮`
              : "每轮只问 1 个问题"
          )
        ),
        h(
          "span",
          { class: "round-pill" },
          latestAnalysis
            ? isComplete
              ? "可确认"
              : `第 ${currentRound} 轮`
            : "待开始"
        )
      ),
      h(
        "div",
        {
          class: "chat-stream",
          role: "log",
          "aria-live": "polite",
          "aria-label": "澄清对话",
        },
        messages.length ? messages.map(renderChatRow) : emptyChat
      ),
      composer
    );

    const left = h(
      "div",
      { class: "stack" },
      errorBanner,
      ownershipNotice,
      chatCard,
      modelNotice,
      attachmentsCard
    );

    const right = h(
      "div",
      { class: "stack" },
      analysisSummary,
      originalCard
    );

    els.viewRoot.replaceChildren(
      h(
        "div",
        { class: "stack" },
        header,
        stats,
        h("div", { class: "detail-grid clarify-grid" }, left, right)
      )
    );
    refreshIcons();
    window.requestAnimationFrame(() => {
      const stream = $(".chat-stream", els.viewRoot);
      if (stream) stream.scrollTop = stream.scrollHeight;
      state.scrollClarifyChat = false;
    });
  };

  const renderAnalysisView = async (token, id) => {
    if (!id) {
      navigate("/requests");
      return;
    }
    setPageHeader(
      "产品方案与四层分析",
      "先看产品方案，再确认四层分析并提交"
    );
    const detail = await loadRequirement(id);
    if (token !== routeToken) return;
    if (detail.submittedAt || SUBMITTED_STATUSES.has(detail.status)) {
      navigate(`/progress/${encodeURIComponent(id)}`);
      return;
    }
    const latest = detail.analyses?.[0] || null;
    const owner =
      detail.submitter?.id === state.session?.id || detail.submitter?.account === state.session?.account;
    const canEdit = isEditable(detail) && owner;
    const minCompleteness = Number(state.health?.integrations?.productMaster?.minCompleteness) || 85;

    if (!latest) {
      const content = h(
        "div",
        { class: "stack" },
        h(
          "div",
          { class: "page-header" },
          h("div", {}, h("p", { class: "eyebrow mono" }, detail.id), h("h2", {}, detail.title), h("p", {}, "当前尚未生成四层分析。")),
          statusBadge(detail.status)
        ),
        h(
          "div",
          { class: "card" },
          emptyState({
            iconName: "sparkles",
            title: modeCopy("先生成规则预览", "先进行 AI 澄清"),
            description: modeCopy(
              "生成后会展示业务、用户、功能和非功能四层分析。",
              "产品大师会根据输入生成四层分析和待确认项。"
            ),
            action: h(
              "button",
              { class: "primary-button", type: "button", onClick: () => navigate(`/clarify/${encodeURIComponent(id)}`) },
              icon("arrow-left"),
              "返回 AI 澄清"
            ),
          })
        )
      );
      els.viewRoot.replaceChildren(content);
      refreshIcons();
      return;
    }

    const confirmed = Number(detail.confirmedAnalysisVersion) === Number(latest.version);
    const gaps = Array.isArray(latest.gaps) ? latest.gaps : [];
    const readyToConfirm = latest.completeness >= minCompleteness && gaps.length === 0;
    let dirty = false;

    const fields = {
      productPlan: h("textarea", {
        id: "product-plan-input",
        class: "product-plan-input",
        rows: "7",
        maxlength: "1200",
        placeholder: "推荐方案、方案范围、核心流程、关键规则、风险与待确认",
        disabled: !canEdit,
      }),
      business: h("textarea", { rows: "4", maxlength: "4000", disabled: !canEdit }),
      user: h("textarea", { rows: "4", maxlength: "4000", disabled: !canEdit }),
      functional: h("textarea", { rows: "4", maxlength: "4000", disabled: !canEdit }),
      quality: h("textarea", { rows: "4", maxlength: "4000", disabled: !canEdit }),
    };
    fields.productPlan.value = latest.productPlan || latest.product_plan || "";
    fields.business.value = latest.business || "";
    fields.user.value = latest.user || "";
    fields.functional.value = latest.functional || "";
    fields.quality.value = latest.quality || "";

    const saveButton = h("button", { class: "secondary-button", type: "button" }, icon("save"), "保存分析修订");
    const confirmButton = h("button", { class: "secondary-button", type: "button" }, icon("badge-check"), confirmed ? "已确认" : "确认当前分析");
    const submitButton = h("button", { class: "primary-button", type: "button" }, icon("send"), "正式提交");
    const copyPlanButton = h(
      "button",
      { class: "secondary-button compact", type: "button" },
      icon("copy"),
      "复制方案"
    );
    const regenerateButton = h(
      "button",
      { class: "secondary-button compact", type: "button" },
      icon("refresh-cw"),
      modeCopy("重新生成规则预览", "重新生成产品方案")
    );
    const statusNote = h("p", { class: "muted" });
    const manualComplete = h("input", { type: "checkbox", disabled: !canEdit });
    const manualCompleteLine = h(
      "label",
      { class: "check-line" },
      manualComplete,
      "我已人工补齐关键缺口，保存修订后按确认门槛更新完整度"
    );

    const updateButtons = () => {
      copyPlanButton.disabled = !fields.productPlan.value.trim();
      if (!canEdit) {
        saveButton.disabled = true;
        confirmButton.disabled = true;
        submitButton.disabled = true;
        regenerateButton.disabled = true;
        statusNote.textContent = "只读查看，仅原提交人可确认和提交。";
        return;
      }
      regenerateButton.disabled = false;
      saveButton.disabled = !dirty;
      confirmButton.disabled = dirty || confirmed || !readyToConfirm;
      submitButton.disabled = dirty || !confirmed;
      if (dirty) statusNote.textContent = "内容已修改，保存后会生成新版本。";
      else if (!readyToConfirm)
        statusNote.textContent = modeCopy(
          `完整度 ${latest.completeness}%，还有 ${gaps.length} 项待补充。`,
          `完整度 ${latest.completeness}%，还有 ${gaps.length} 项待澄清。`
        );
      else if (!confirmed) statusNote.textContent = "确认最新版本后即可提交。";
      else statusNote.textContent = `v${latest.version} 已确认。`;
    };
    manualComplete.addEventListener("change", updateButtons);

    for (const textarea of Object.values(fields)) {
      textarea.addEventListener("input", () => {
        dirty = true;
        updateButtons();
      });
    }

    copyPlanButton.addEventListener("click", async () => {
      const text = fields.productPlan.value.trim();
      if (!text) {
        showToast("暂无可复制的产品方案", "error");
        return;
      }
      try {
        await copyText(text);
        showToast("已复制产品方案");
      } catch (error) {
        showToast("复制失败，请手动复制", "error");
      }
    });

    regenerateButton.addEventListener("click", async () => {
      setBusy(regenerateButton, true, modeCopy("生成中…", "分析中…"));
      try {
        await api(`/api/requirements/${encodeURIComponent(id)}/analysis`, {
          method: "POST",
          timeoutMs: 60000,
        });
        showToast(
          modeCopy(
            "已重新生成规则预览",
            "已重新生成产品方案与四层分析"
          )
        );
        renderRoute();
      } catch (error) {
        showToast(error.message || "重新生成失败", "error");
        renderRoute();
      } finally {
        setBusy(regenerateButton, false);
      }
    });

    saveButton.addEventListener("click", async () => {
      setBusy(saveButton, true, "保存中…");
      try {
        await api(`/api/requirements/${encodeURIComponent(id)}/analysis`, {
          method: "PUT",
          body: {
            productPlan: fields.productPlan.value,
            business: fields.business.value,
            user: fields.user.value,
            functional: fields.functional.value,
            quality: fields.quality.value,
            completeness: latest.completeness,
            confirmComplete: manualComplete.checked,
          },
        });
        showToast("分析修订已保存为最新版本");
        renderRoute();
      } catch (error) {
        showToast(error.message || "保存失败", "error");
      } finally {
        setBusy(saveButton, false);
      }
    });

    confirmButton.addEventListener("click", async () => {
      setBusy(confirmButton, true, "确认中…");
      try {
        await api(`/api/requirements/${encodeURIComponent(id)}/confirm-analysis`, {
          method: "POST",
          body: { analysisVersion: latest.version },
        });
        showToast("最新分析版本已确认");
        renderRoute();
      } catch (error) {
        showToast(error.message || "确认失败", "error");
      } finally {
        setBusy(confirmButton, false);
      }
    });

    submitButton.addEventListener("click", () => {
      const consent = h("input", { type: "checkbox" });
      const content = h(
        "div",
        { class: "stack" },
        h(
          "div",
          { class: "info-banner" },
          icon("send"),
          h("div", {}, `将正式提交需求 ${detail.id}，锁定当前分析 v${latest.version}，进入人员路由与产品处理。`)
        ),
        h(
          "label",
          { class: "check-line" },
          consent,
          `我已核对产品方案与四层需求分析，并确认关联产品经理为 ${detail.productManager || "—"}`
        )
      );
      openDialog({
        title: "确认正式提交",
        description: modeCopy(
          "提交记录保存在当前浏览器。",
          "提交后创建需求记录并进入处理队列。"
        ),
        submitText: "确认提交",
        content,
        onSubmit: async () => {
          if (!consent.checked) throw new Error("请先勾选确认项");
          const result = await api(`/api/requirements/${encodeURIComponent(id)}/submit`, {
            method: "POST",
            headers: { "Idempotency-Key": newIdempotencyKey("submit") },
            body: { consent: true },
          });
          return result?.requirement || detail;
        },
        onSuccess: (record) => {
          showToast(modeCopy("需求已在浏览器内正式提交", "需求已正式提交"));
          showReceiptDialog(record);
        },
      });
    });

    updateButtons();

    const productPlanCard = h(
      "section",
      {
        class: "card stack product-plan-card",
        "aria-labelledby": "product-plan-title",
      },
      h(
        "div",
        { class: "card-head" },
        h(
          "div",
          {},
          h(
            "h3",
            { id: "product-plan-title", class: "product-plan-title" },
            icon("sparkles"),
            "产品方案"
          ),
          h(
            "p",
            {},
            modeCopy(
              "面向产品评审的精简方案，可直接复制或修订。",
              "产品大师输出的最小有效方案，可直接复制或修订。"
            )
          )
        ),
        h("div", { class: "product-plan-actions" }, copyPlanButton, regenerateButton)
      ),
      fields.productPlan,
      h(
        "p",
        { class: "subtle product-plan-hint" },
        "建议保持 5 行：推荐方案、方案范围、核心流程、关键规则、风险与待确认。"
      )
    );

    const analysisCards = h(
      "div",
      { class: "analysis-grid" },
      h(
        "div",
        { class: "analysis-card why" },
        h("label", {}, icon("briefcase-business"), "业务需求"),
        fields.business
      ),
      h(
        "div",
        { class: "analysis-card who" },
        h("label", {}, icon("users-round"), "用户需求"),
        fields.user
      ),
      h(
        "div",
        { class: "analysis-card how" },
        h("label", {}, icon("workflow"), "功能需求"),
        fields.functional
      ),
      h(
        "div",
        { class: "analysis-card quality" },
        h("label", {}, icon("shield-check"), "非功能需求"),
        fields.quality
      )
    );

    const content = h(
      "div",
      { class: "stack" },
      h(
        "div",
        { class: "page-header" },
        h(
          "div",
          {},
          h("p", { class: "eyebrow mono" }, detail.id),
          h("h2", {}, detail.title),
          h("p", {}, `提交人：${detail.submitter?.name || "—"} · 关联产品经理：${detail.productManager || "—"}`)
        ),
        h(
          "div",
          { class: "page-actions" },
          statusBadge(detail.status),
          canEdit
            ? h(
                "button",
                { class: "secondary-button", type: "button", onClick: () => navigate(`/clarify/${encodeURIComponent(id)}`) },
                icon("message-square"),
                "继续补充"
              )
            : null
        )
      ),
      h(
        "div",
        { class: "card stack" },
        h(
          "div",
          { class: "row between" },
          h(
            "div",
            {},
            h("strong", {}, `分析版本 v${latest.version}`),
            h("p", { class: "muted" }, `${latest.model || "—"} · ${formatDateTime(latest.createdAt)}`)
          ),
          h(
            "div",
            { class: "row" },
            h("span", { class: "muted" }, `完整度 ${latest.completeness}%`),
            statusBadge(confirmed ? "已确认" : readyToConfirm ? "待确认" : "待补充")
          )
        ),
        h("div", { class: "progress-track", "aria-label": `完整度 ${latest.completeness}%` }, h("span", { style: `width:${Math.max(0, Math.min(100, latest.completeness))}%` })),
        gaps.length
          ? h(
              "div",
              { class: "gap-banner" },
              icon("circle-alert"),
              h(
                "div",
                { class: "gap-banner-body" },
                h("strong", {}, `待补充 ${gaps.length} 项`),
                h(
                  "div",
                  { class: "gap-chips" },
                  ...gaps.slice(0, 3).map((gap) => h("span", {}, gap))
                )
              )
            )
          : null
      ),
      productPlanCard,
      analysisCards,
      h(
        "div",
        { class: "card stack" },
        h("div", { class: "row between" }, h("div", {}, h("strong", {}, "确认与提交"), statusNote), h("div", { class: "row" }, saveButton, confirmButton, submitButton)),
        canEdit && !readyToConfirm ? manualCompleteLine : null,
        Array.isArray(latest.sources) && latest.sources.length
          ? h(
              "p",
              { class: "subtle source-line" },
              `来源：${latest.sources
                .slice(0, 4)
                .map((source) => source?.label || source?.type || "来源")
                .join(" · ")}`
            )
          : null
      )
    );
    els.viewRoot.replaceChildren(content);
    refreshIcons();
  };

  const showReceiptDialog = (record) => {
    const staticMode = isStaticMode();
    const dingtalkRecord = record.dingtalkRecord || null;
    const syncFailed = !staticMode && Boolean(record.syncError) && !dingtalkRecord;
    const receiptTitle = staticMode
      ? "需求已正式提交"
      : dingtalkRecord
        ? "已写入钉钉需求收集表"
        : syncFailed
          ? "需求已保存，表写入重试中"
          : "需求已保存，正在写入需求收集表";
    const receiptDescription = staticMode
      ? "提交快照已保存在当前浏览器。当前为 Shanhs Docs 静态体验版，不写入真实钉钉需求收集表。"
      : dingtalkRecord
        ? "已写入现有钉钉需求收集表，后续由现有同步任务创建云效需求并回填。"
        : syncFailed
          ? "需求已保存。钉钉需求收集表写入异常，系统会按原幂等键自动重试，不会重复建行。"
          : "需求已保存，正在写入现有钉钉需求收集表。可在需求详情查看最新结果。";
    const tableValue = staticMode
      ? "静态体验版不写入"
      : dingtalkRecord
        ? h(
            "span",
            {},
            linkOrText(
              dingtalkRecord.url,
              dingtalkRecord.recordId || "查看钉钉记录"
            ),
            ` · ${dingtalkRecord.syncStatus || record.syncStatus || "已写入"}`
          )
        : syncFailed
          ? "写入异常，自动重试中"
          : "正在写入";
    const content = h(
      "div",
      { class: "stack" },
      h(
        "div",
        { class: syncFailed ? "error-banner" : "info-banner" },
        icon(syncFailed ? "circle-alert" : "check-circle-2"),
        h(
          "div",
          {},
          h("strong", {}, receiptTitle),
          h("div", {}, receiptDescription)
        )
      ),
      h(
        "dl",
        { class: "kv-list" },
        kv("需求编号", h("span", { class: "mono" }, record.id)),
        kv("需求标题", record.title),
        kv("当前状态", record.status),
        kv("关联产品经理", record.productManager || "—"),
        kv("钉钉需求收集表", tableValue),
        kv("提交时间", formatDateTime(record.submittedAt || record.updatedAt))
      )
    );
    openInfoDialog("提交回执", content, () => {
      navigate(`/progress/${encodeURIComponent(record.id)}`);
    });
  };

  const renderProgressView = async (token, id) => {
    if (!id) {
      navigate("/requests");
      return;
    }
    setPageHeader(
      "需求详情",
      modeCopy(
        "查看提交诉求、AI 追问建议与处理进度",
        "查看提交诉求、AI 追问建议、分析方案与处理进度"
      )
    );
    const detail = await loadRequirement(id);
    if (token !== routeToken) return;
    const latestAnalysis = detail.analyses?.[0] || detail.analysis || null;
    const clarificationRounds = buildClarificationRounds(detail.clarifications || []);
    const owner =
      detail.submitter?.id === state.session?.id || detail.submitter?.account === state.session?.account;
    const syncMode = state.health?.integrations?.yunxiao?.mode || "disabled";
    const tableMode = state.health?.integrations?.dingtalkTable?.mode || "disabled";
    const syncModeText = isStaticMode()
      ? "静态发布版（浏览器流程模拟，不连接真实云效）"
      : syncMode === "disabled" && tableMode === "live"
        ? "由现有钉钉需求同步任务按表创建"
        : syncMode;
    const tableStatusText = isStaticMode()
      ? "静态体验版不写入真实钉钉表"
      : detail.dingtalkRecord
        ? h(
            "span",
            {},
            linkOrText(
              detail.dingtalkRecord.url,
              detail.dingtalkRecord.recordId || "查看钉钉记录"
            ),
            ` · ${detail.dingtalkRecord.syncStatus || detail.syncStatus || "已写入"}`
          )
        : detail.syncError
          ? `写入异常：${detail.syncError}`
          : detail.submittedAt
            ? "等待写入"
            : "正式提交后写入";

    const copyLinkButton = h("button", { class: "secondary-button", type: "button" }, icon("link-2"), "复制链接");
    copyLinkButton.addEventListener("click", async () => {
      const url = `${window.location.origin}${window.location.pathname}#/progress/${encodeURIComponent(detail.id)}`;
      try {
        await copyText(url);
        showToast("已复制需求详情链接");
      } catch (error) {
        showToast("复制失败，请手动复制地址栏链接", "error");
      }
    });

    const syncButton = h(
      "button",
      { class: "secondary-button", type: "button" },
      icon("refresh-cw"),
      isStaticMode()
        ? "推进静态流程状态"
        : detail.productWorkItem
          ? "同步云效状态"
          : detail.dingtalkRecord
            ? "刷新云效回填"
            : "同步云效状态"
    );
    if (
      isStaticMode()
        ? !detail.productWorkItem
        : !detail.productWorkItem && !detail.dingtalkRecord
    ) {
      syncButton.disabled = true;
    }
    syncButton.addEventListener("click", async () => {
      setBusy(syncButton, true, modeCopy("推进中…", "同步中…"));
      try {
        await api(`/api/requirements/${encodeURIComponent(detail.id)}/sync`, { method: "POST" });
        showToast(
          modeCopy("浏览器内流程状态已更新", "同步状态已刷新")
        );
        renderRoute();
      } catch (error) {
        showToast(error.message || "同步失败", "error");
      } finally {
        setBusy(syncButton, false);
      }
    });

    const timeline = h(
      "ol",
      { class: "timeline" },
      ...(detail.timeline || []).map((item) =>
        h(
          "li",
          { class: `timeline-item ${item.state || ""}` },
          h("span", { class: "timeline-dot", "aria-hidden": "true" }),
          h("strong", {}, item.title || "处理节点"),
          h("p", {}, item.detail || ""),
          item.time ? h("time", {}, formatDateTime(item.time)) : null
        )
      )
    );

    const notifications = h(
      "div",
      { class: "stack" },
      (detail.notifications || []).length
        ? detail.notifications.map((item) =>
            h(
              "div",
              { class: "message-item" },
              h("strong", {}, `${item.template} · ${item.recipient}`),
              h("p", {}, `${item.status} · 尝试 ${item.attempts} 次${item.error ? ` · ${item.error}` : ""}`),
              h("time", {}, formatDateTime(item.sentAt || item.createdAt))
            )
          )
        : h("p", { class: "muted" }, "尚未产生通知记录。")
    );

    const serviceTargets = Array.isArray(detail.serviceTargets)
      ? detail.serviceTargets.filter(Boolean)
      : [];
    const submitterText = [
      detail.submitter?.name,
      detail.submitter?.department,
    ]
      .filter(Boolean)
      .join(" · ");
    const requestDetailCard = h(
      "section",
      { class: "card stack" },
      h(
        "div",
        { class: "card-head" },
        h(
          "div",
          {},
          h("h3", {}, "提交诉求"),
          h("p", {}, "正式提交时保存的业务背景、预期功能与分派信息。")
        ),
        h("span", { class: "round-pill" }, `输入 v${detail.inputVersion || 1}`)
      ),
      h(
        "dl",
        { class: "kv-list" },
        kv("需求背景", h("p", { class: "detail-copy" }, detail.background || "—")),
        kv("预期功能", h("p", { class: "detail-copy" }, detail.expectedChange || "—")),
        kv("项目名称", detail.projectName || "其他"),
        kv("优先级", detail.priority || "P2/主要"),
        kv("服务对象", serviceTargets.length ? serviceTargets.join("、") : "—"),
        kv("提交人", submitterText || "—"),
        kv("正式提交时间", formatDateTime(detail.submittedAt))
      )
    );

    const renderSuggestedReplies = (question) => {
      const suggestions = suggestedRepliesForQuestion(question);
      if (!suggestions.length) return null;
      return h(
        "div",
        { class: "clarification-suggestions" },
        h("span", { class: "subtle" }, "建议方案"),
        h(
          "ul",
          { class: "chip-list" },
          ...suggestions.map((item) => h("li", {}, item))
        )
      );
    };

    const answeredRounds = clarificationRounds.filter((round) => round.answers.length).length;
    const clarificationHistory = clarificationRounds.length
      ? h(
          "div",
          { class: "clarification-history" },
          ...clarificationRounds.map((round) =>
            h(
              "article",
              { class: "clarification-round" },
              h(
                "div",
                { class: "clarification-round-head" },
                h("strong", {}, `第 ${round.round} 轮`),
                round.createdAt ? h("time", {}, formatDateTime(round.createdAt)) : null
              ),
              round.content ? h("p", { class: "detail-copy" }, round.content) : null,
              ...round.questions.map((question) =>
                h(
                  "div",
                  { class: "clarification-question-block" },
                  h("span", { class: "clarification-label" }, "AI 追问"),
                  h("p", { class: "clarification-question" }, question),
                  renderSuggestedReplies(question)
                )
              ),
              round.answers.length
                ? h(
                    "div",
                    { class: "clarification-answer" },
                    h("span", { class: "clarification-label" }, "提交人回答"),
                    ...round.answers.map((answer) =>
                      h("p", { class: "detail-copy" }, answer)
                    )
                  )
                : round.questions.length
                  ? h(
                      "div",
                      { class: "clarification-answer is-pending" },
                      h("span", { class: "clarification-label" }, "提交人回答"),
                      h("p", { class: "detail-copy" }, "尚未填写")
                    )
                  : null
            )
          )
        )
      : h("p", { class: "muted" }, "该需求提交前未产生 AI 追问记录。");

    const clarificationCard = h(
      "section",
      { class: "card stack" },
      h(
        "div",
        { class: "card-head" },
        h(
          "div",
          {},
          h("h3", {}, "AI 追问与建议方案"),
          h("p", {}, "回看每轮追问、参考建议和提交人的补充回答。")
        ),
        clarificationRounds.length
          ? h("span", { class: "round-pill" }, `已答 ${answeredRounds}/${clarificationRounds.length} 轮`)
          : null
      ),
      clarificationHistory
    );

    const productPlanText = String(
      latestAnalysis?.productPlan || latestAnalysis?.product_plan || ""
    ).trim();
    const copyPlanButton = h(
      "button",
      { class: "secondary-button compact", type: "button" },
      icon("copy"),
      "复制方案"
    );
    copyPlanButton.disabled = !productPlanText;
    copyPlanButton.addEventListener("click", async () => {
      if (!productPlanText) {
        showToast("暂无可复制的产品方案", "error");
        return;
      }
      try {
        await copyText(productPlanText);
        showToast("已复制产品方案");
      } catch (error) {
        showToast("复制失败，请手动复制", "error");
      }
    });
    const productPlanCard = latestAnalysis
      ? h(
          "section",
          {
            class: "card stack product-plan-card",
            "aria-labelledby": "detail-product-plan-title",
          },
          h(
            "div",
            { class: "card-head" },
            h(
              "div",
              {},
              h(
                "h3",
                { id: "detail-product-plan-title", class: "product-plan-title" },
                icon("sparkles"),
                "产品方案"
              ),
              h("p", {}, "面向产品评审的推荐方案、实施范围与关键待确认项。")
            ),
            h("div", { class: "product-plan-actions" }, copyPlanButton)
          ),
          h(
            "p",
            { class: "product-plan-view" },
            productPlanText || "暂无产品方案，原提交人可重新生成。"
          )
        )
      : null;

    const analysisLabels = [
      { key: "business", tone: "why", iconName: "briefcase-business", label: "业务需求" },
      { key: "user", tone: "who", iconName: "users-round", label: "用户需求" },
      { key: "functional", tone: "how", iconName: "workflow", label: "功能需求" },
      { key: "quality", tone: "quality", iconName: "shield-check", label: "非功能需求" },
    ];
    const analysisCard = latestAnalysis
      ? h(
          "section",
          { class: "card stack" },
          h(
            "div",
            { class: "card-head" },
            h(
              "div",
              {},
              h("h3", {}, "AI 四层分析方案"),
              h(
                "p",
                {},
                `v${latestAnalysis.version || 1} · ${latestAnalysis.model || "产品大师"} · 完整度 ${latestAnalysis.completeness ?? 0}%`
              )
            ),
            statusBadge(
              Number(detail.confirmedAnalysisVersion) === Number(latestAnalysis.version)
                ? "已确认"
                : "分析版本"
            )
          ),
          h(
            "div",
            { class: "analysis-grid" },
            ...analysisLabels.map((item) =>
              h(
                "div",
                { class: `analysis-card ${item.tone}` },
                h("label", {}, icon(item.iconName), item.label),
                h(
                  "p",
                  { class: "detail-copy" },
                  latestAnalysis[item.key] || "暂无内容"
                )
              )
            )
          )
        )
      : null;

    const content = h(
      "div",
      { class: "stack" },
      h(
        "div",
        { class: "page-header" },
        h(
          "div",
          {},
          h("p", { class: "eyebrow mono" }, detail.id),
          h("h2", {}, detail.title),
          h("p", {}, `提交人：${detail.submitter?.name || "—"} · 当前跟进人：${detail.currentManager || detail.productManager || "—"}`)
        ),
        h(
          "div",
          { class: "page-actions" },
          statusBadge(detail.status),
          copyLinkButton,
          h("button", { class: "secondary-button", type: "button", onClick: () => renderRoute() }, icon("refresh-cw"), "刷新")
        )
      ),
      h(
        "div",
        { class: "card" },
        h(
          "dl",
          { class: "kv-list" },
          kv("业务状态", detail.status),
          kv("外部同步状态", detail.syncStatus || "—"),
          kv("最后同步时间", formatDateTime(detail.lastSyncedAt)),
          kv("关联产品经理", detail.productManager || "—"),
          kv("当前跟进人", `${detail.currentManager || "—"}${detail.productLine ? ` · ${detail.productLine}` : ""}`),
          kv("创建时间", formatDateTime(detail.createdAt)),
          kv("正式提交时间", formatDateTime(detail.submittedAt)),
          detail.routeNote ? kv("路由说明", detail.routeNote) : null
        )
      ),
      requestDetailCard,
      productPlanCard,
      clarificationCard,
      analysisCard,
      detail.syncError ? h("div", { class: "error-banner" }, icon("circle-alert"), h("div", {}, detail.syncError)) : null,
      h(
        "div",
        { class: "detail-grid" },
        h(
          "div",
          { class: "stack" },
          h(
            "div",
            { class: "card" },
            h("div", { class: "card-head" }, h("div", {}, h("h3", {}, "处理时间线"), h("p", {}, "记录提交、人员路由、产品输出、状态同步和上线节点。"))),
            timeline
          ),
          h(
            "div",
            { class: "card stack" },
            h(
              "div",
              { class: "card-head" },
              h(
                "div",
                {},
                h("h3", {}, "通知记录"),
                h(
                  "p",
                  {},
                  modeCopy(
                    "通知记录由浏览器内静态流程生成，不表示真实钉钉发送成功。",
                    "通知发送状态与失败信息来自服务端通知表。"
                  )
                )
              )
            ),
            notifications
          )
        ),
        h(
          "div",
          { class: "stack" },
          h(
            "div",
            { class: "card stack" },
            h(
              "div",
              { class: "card-head" },
              h(
                "div",
                {},
                h("h3", {}, "钉钉需求收集表与云效"),
                h("p", {}, `钉钉表：${tableMode} · 云效：${syncModeText}`)
              )
            ),
            h(
              "dl",
              { class: "kv-list" },
              kv("钉钉需求收集表", tableStatusText),
              kv(
                "云效客户诉求",
                detail.customerWorkItem
                  ? h("span", {}, linkOrText(detail.customerWorkItem.url, detail.customerWorkItem.id), ` · ${detail.customerWorkItem.status || ""}`)
                  : "尚未创建"
              ),
              kv(
                "产品类型需求",
                detail.productWorkItem
                  ? h("span", {}, linkOrText(detail.productWorkItem.url, detail.productWorkItem.id), ` · ${detail.productWorkItem.status || ""}`)
                  : "尚未关联"
              )
            ),
            h("div", { class: "row" }, syncButton)
          ),
          owner && isEditable(detail)
            ? h(
                "div",
                { class: "card row between" },
                h("div", {}, h("strong", {}, "继续完善需求"), h("p", { class: "muted" }, "当前需求仍处于可编辑状态。")),
                h(
                  "button",
                  { class: "secondary-button", type: "button", onClick: () => navigate(`/clarify/${encodeURIComponent(detail.id)}`) },
                  icon("square-pen"),
                  "继续编辑"
                )
              )
            : null
        )
      )
    );
    els.viewRoot.replaceChildren(content);
    refreshIcons();

    const outboxPending = (detail.outbox || []).some((item) =>
      ["pending", "processing"].includes(item.status)
    );
    const stillSyncing =
      Boolean(detail.submittedAt) &&
      !detail.productWorkItem &&
      !detail.customerWorkItem &&
      !detail.dingtalkRecord &&
      !detail.syncError &&
      !["已写入需求表", "未接入"].includes(detail.syncStatus) &&
      (outboxPending || detail.syncStatus === "待同步" || detail.syncStatus === "同步中");
    if (stillSyncing && progressPollCount < 30) {
      progressPollCount += 1;
      progressPollTimer = window.setTimeout(() => {
        if (token === routeToken) renderRoute();
      }, 1500);
    }
  };

  const renderRoutingView = async (token) => {
    setPageHeader(
      "人员路由",
      modeCopy(
        "调整实际跟进人",
        "调整实际跟进人"
      )
    );
    const [requirements] = await Promise.all([loadRequirements(), loadProductManagers(true)]);
    if (token !== routeToken) return;
    const submitted = requirements.filter((item) => item.submittedAt);

    const openRouteDialog = (record) => {
      const select = h(
        "select",
        { required: true },
        h("option", { value: "" }, "请选择跟进产品经理"),
        ...state.productManagers.map((user) =>
          h("option", { value: user.id, selected: user.id === (record.currentManagerId || record.productManagerId) }, `${user.name}${user.department ? ` · ${user.department}` : ""}`)
        )
      );
      const note = h("textarea", { rows: "3", placeholder: "填写调整原因或分工说明（可选）" });
      openDialog({
        title: "调整实际跟进人",
        description: `${record.id} · ${record.title}`,
        submitText: "保存路由",
        content: h(
          "div",
          { class: "form-grid" },
          h("label", { class: "field" }, h("span", {}, "目标产品经理 ", h("b", { class: "required" }, "*")), select),
          h("label", { class: "field" }, h("span", {}, "路由说明"), note)
        ),
        onSubmit: async () => {
          if (!select.value) throw new Error("请选择目标产品经理");
          await api(`/api/requirements/${encodeURIComponent(record.id)}/route`, {
            method: "POST",
            body: { managerId: select.value, note: note.value.trim() },
          });
          showToast(modeCopy("浏览器内人员路由已更新", "人员路由已更新"));
          closeDialog();
          renderRoute();
        },
      });
    };

    const tableHost = h("div");
    if (!submitted.length) {
      tableHost.appendChild(
        h(
          "div",
          { class: "card" },
          emptyState({
            iconName: "route",
            title: "暂无已提交需求",
            description: "需求正式提交后会进入人员路由，可按实际分工调整跟进人。",
          })
        )
      );
    } else {
      tableHost.appendChild(
        h(
          "div",
          { class: "table-wrap" },
          h(
            "table",
            { class: "data-table" },
            h("thead", {}, h("tr", {}, h("th", {}, "需求"), h("th", {}, "业务状态"), h("th", {}, "原关联产品经理"), h("th", {}, "当前跟进人"), h("th", {}, "产品线"), h("th", {}, "操作"))),
            h(
              "tbody",
              {},
              ...submitted.map((record) =>
                h(
                  "tr",
                  {},
                  h("td", {}, h("strong", {}, record.title), h("small", {}, record.id)),
                  h("td", {}, statusBadge(record.status)),
                  h("td", {}, record.productManager || "—"),
                  h("td", {}, record.currentManager || "—"),
                  h("td", {}, record.productLine || "—"),
                  h("td", {}, h("button", { class: "secondary-button compact", type: "button", onClick: () => openRouteDialog(record) }, "调整跟进人"))
                )
              )
            )
          )
        )
      );
    }

    els.viewRoot.replaceChildren(
      h(
        "div",
        { class: "stack" },
        h(
          "div",
          { class: "page-header" },
          h(
            "div",
            {},
            h("h2", {}, "人员路由"),
            h(
              "p",
              {},
              modeCopy(
                "静态发布版可体验调整实际跟进人，数据仅保存在当前浏览器。",
                "产品经理可调整实际跟进人；该动作不是需求审核。"
              )
            )
          ),
          h("button", { class: "secondary-button", type: "button", onClick: () => renderRoute() }, icon("refresh-cw"), "刷新")
        ),
        tableHost
      )
    );
    refreshIcons();
  };

  const renderPoolView = async (token) => {
    setPageHeader(
      "产品需求池",
      modeCopy(
        "查看已提交需求并关联产品工作项",
        "查看已提交需求并关联云效工作项"
      )
    );
    const requirements = await loadRequirements();
    if (token !== routeToken) return;
    const submitted = requirements.filter((item) => item.submittedAt);
    const yunxiaoMode = state.health?.integrations?.yunxiao?.mode || "disabled";

    const openLinkDialog = (record) => {
      const workItemId = h("input", {
        type: "text",
        value: record.productWorkItem?.id || "",
        placeholder: modeCopy(
          "输入模拟产品类型需求编号，例如 LOCAL-PR-001",
          "输入云效产品类型需求编号或工作项链接"
        ),
        required: true,
      });
      const productSummary = h("textarea", {
        rows: "3",
        placeholder: "补充产品方案摘要、范围或拆分说明（可选）",
      });
      productSummary.value = record.productSummary || "";
      openDialog({
        title: record.productWorkItem ? "更新产品类型需求关联" : "关联产品类型需求",
        description: `${record.id} · ${record.title}`,
        submitText: "校验并关联",
        content: h(
          "div",
          { class: "form-grid" },
          h("label", { class: "field" }, h("span", {}, "产品类型需求编号或链接 ", h("b", { class: "required" }, "*")), workItemId),
          h("label", { class: "field" }, h("span", {}, "产品输出摘要"), productSummary)
        ),
        onSubmit: async () => {
          if (!workItemId.value.trim()) throw new Error("请填写产品类型需求编号或链接");
          await api(`/api/requirements/${encodeURIComponent(record.id)}/link-product-item`, {
            method: "POST",
            body: { workItemId: workItemId.value.trim(), productSummary: productSummary.value.trim() },
          });
          showToast(
            modeCopy(
              "已在浏览器内记录产品需求关联（静态模拟）",
              "产品类型需求已校验并关联"
            )
          );
          closeDialog();
          renderRoute();
        },
      });
    };

    const syncRecord = async (record, button) => {
      setBusy(button, true, modeCopy("推进中…", "同步中…"));
      try {
        await api(`/api/requirements/${encodeURIComponent(record.id)}/sync`, { method: "POST" });
        showToast(modeCopy("浏览器内流程状态已更新", "状态已同步"));
        renderRoute();
      } catch (error) {
        showToast(error.message || "同步失败", "error");
      } finally {
        setBusy(button, false);
      }
    };

    const tableHost = h("div");
    if (!submitted.length) {
      tableHost.appendChild(
        h(
          "div",
          { class: "card" },
          emptyState({
            iconName: "inbox",
            title: "产品需求池为空",
            description: "业务人员正式提交需求后，会出现在这里等待产品输出与关联。",
          })
        )
      );
    } else {
      tableHost.appendChild(
        h(
          "div",
          { class: "table-wrap" },
          h(
            "table",
            { class: "data-table" },
            h("thead", {}, h("tr", {}, h("th", {}, "需求"), h("th", {}, "状态"), h("th", {}, "当前跟进人"), h("th", {}, "客户诉求"), h("th", {}, "产品类型需求"), h("th", {}, "同步状态"), h("th", {}, "操作"))),
            h(
              "tbody",
              {},
              ...submitted.map((record) => {
                const syncButton = h(
                  "button",
                  { class: "secondary-button compact", type: "button" },
                  modeCopy("推进静态状态", "同步状态")
                );
                syncButton.disabled = !record.productWorkItem;
                syncButton.addEventListener("click", () => syncRecord(record, syncButton));
                return h(
                  "tr",
                  {},
                  h(
                    "td",
                    {},
                    h(
                      "button",
                      {
                        class: "ghost-button compact",
                        type: "button",
                        onClick: () => navigate(`/progress/${encodeURIComponent(record.id)}`),
                      },
                      h("strong", {}, record.title)
                    ),
                    h("small", {}, record.id)
                  ),
                  h("td", {}, statusBadge(record.status)),
                  h("td", {}, record.currentManager || record.productManager || "—"),
                  h("td", {}, record.customerWorkItem ? record.customerWorkItem.id : "待创建"),
                  h("td", {}, record.productWorkItem ? record.productWorkItem.id : "未关联"),
                  h("td", {}, record.syncStatus || "—"),
                  h(
                    "td",
                    {},
                    h(
                      "div",
                      { class: "table-actions" },
                      h(
                        "button",
                        {
                          class: "secondary-button compact",
                          type: "button",
                          onClick: () => navigate(`/progress/${encodeURIComponent(record.id)}`),
                        },
                        icon("eye"),
                        "查看详情"
                      ),
                      h("button", { class: "secondary-button compact", type: "button", onClick: () => openLinkDialog(record) }, record.productWorkItem ? "更新关联" : "关联产品需求"),
                      syncButton
                    )
                  )
                );
              })
            )
          )
        )
      );
    }

    els.viewRoot.replaceChildren(
      h(
        "div",
        { class: "stack" },
        h(
          "div",
          { class: "page-header" },
          h(
            "div",
            {},
            h("h2", {}, "产品需求池"),
            h(
              "p",
              {},
              modeCopy(
                "静态体验仅记录在当前浏览器。",
                "关联时由服务端校验云效工作项。"
              )
            )
          ),
          h("button", { class: "secondary-button", type: "button", onClick: () => renderRoute() }, icon("refresh-cw"), "刷新")
        ),
        yunxiaoMode === "static"
          ? h(
              "div",
              { class: "info-banner" },
              icon("flask-conical"),
              h("div", {}, "静态体验：使用模拟工作项编号，不连接真实云效。")
            )
          : yunxiaoMode === "disabled"
          ? h("div", { class: "info-banner" }, icon("info"), h("div", {}, "云效集成未启用，请先由管理员配置。"))
          : null,
        tableHost
      )
    );
    refreshIcons();
  };

  const renderTakeoverView = async (token) => {
    setPageHeader(
      "AI 异常接管",
      modeCopy(
        "人工补齐分析，记录保存在当前浏览器",
        "产品大师失败时由产品经理补齐分析"
      )
    );
    const requirements = await loadRequirements();
    if (token !== routeToken) return;
    const failed = requirements.filter((item) => item.status === "AI 澄清异常");

    const openTakeoverDialog = (record) => {
      const reason = h("textarea", { rows: "2", placeholder: "说明人工接管原因", required: true });
      const business = h("textarea", { rows: "4", placeholder: "业务需求", required: true });
      const user = h("textarea", { rows: "4", placeholder: "用户需求", required: true });
      const functional = h("textarea", { rows: "4", placeholder: "功能需求", required: true });
      const quality = h("textarea", { rows: "4", placeholder: "非功能需求", required: true });
      const productPlan = h("textarea", {
        rows: "7",
        maxlength: "1200",
        placeholder: "推荐方案、方案范围、核心流程、关键规则、风险与待确认",
      });
      const latest = record.analysis || {};
      business.value = latest.business || "";
      user.value = latest.user || "";
      functional.value = latest.functional || "";
      quality.value = latest.quality || "";
      productPlan.value = latest.productPlan || latest.product_plan || "";
      openDialog({
        title: "人工接管 AI 分析",
        description: `${record.id} · ${record.title}`,
        submitText: "完成人工接管",
        content: h(
          "div",
          { class: "form-grid" },
          h("div", { class: "error-banner" }, icon("circle-alert"), h("div", {}, record.syncError || "产品大师调用失败")),
          h("label", { class: "field" }, h("span", {}, "接管原因 ", h("b", { class: "required" }, "*")), reason),
          h("label", { class: "field" }, h("span", {}, "业务需求 ", h("b", { class: "required" }, "*")), business),
          h("label", { class: "field" }, h("span", {}, "用户需求 ", h("b", { class: "required" }, "*")), user),
          h("label", { class: "field" }, h("span", {}, "功能需求 ", h("b", { class: "required" }, "*")), functional),
          h("label", { class: "field" }, h("span", {}, "非功能需求 ", h("b", { class: "required" }, "*")), quality),
          h("label", { class: "field" }, h("span", {}, "产品方案"), productPlan)
        ),
        onSubmit: async () => {
          await api(`/api/requirements/${encodeURIComponent(record.id)}/takeover`, {
            method: "POST",
            body: {
              reason: reason.value.trim(),
              business: business.value,
              user: user.value,
              functional: functional.value,
              quality: quality.value,
              productPlan: productPlan.value.trim(),
            },
          });
          showToast("人工接管已完成，分析已确认");
          closeDialog();
          navigate(`/analysis/${encodeURIComponent(record.id)}`);
        },
      });
    };

    const content = h(
      "div",
      { class: "stack" },
      h(
          "div",
          { class: "page-header" },
          h(
            "div",
            {},
            h("h2", {}, "AI 异常接管"),
            h(
              "p",
              {},
              modeCopy(
                "仅产品经理和管理员可操作。",
                "仅产品经理和管理员可操作，操作会写入审计。"
              )
            )
          ),
        h("button", { class: "secondary-button", type: "button", onClick: () => renderRoute() }, icon("refresh-cw"), "刷新")
      ),
      failed.length
        ? h(
            "div",
            { class: "table-wrap" },
            h(
              "table",
              { class: "data-table" },
              h("thead", {}, h("tr", {}, h("th", {}, "需求"), h("th", {}, "提交人"), h("th", {}, "异常信息"), h("th", {}, "更新时间"), h("th", {}, "操作"))),
              h(
                "tbody",
                {},
                ...failed.map((record) =>
                  h(
                    "tr",
                    {},
                    h("td", {}, h("strong", {}, record.title), h("small", {}, record.id)),
                    h("td", {}, record.submitter?.name || "—"),
                    h("td", {}, record.syncError || "产品大师调用失败"),
                    h("td", {}, formatDateTime(record.updatedAt)),
                    h("td", {}, h("button", { class: "secondary-button compact", type: "button", onClick: () => openTakeoverDialog(record) }, "人工接管"))
                  )
                )
              )
            )
          )
        : h(
            "div",
            { class: "card" },
            emptyState({
              iconName: "check-circle-2",
              title: "当前没有 AI 澄清异常",
              description: modeCopy(
                "静态规则预览不会调用真实模型；本页保留人工接管表单。",
                "产品大师调用失败达到需要人工接管的记录会出现在这里。"
              ),
            })
          )
    );
    els.viewRoot.replaceChildren(content);
    refreshIcons();
  };

  const renderUsersView = async (token) => {
    setPageHeader(
      "授权人员",
      modeCopy(
        "管理当前浏览器内的体验账号与角色",
        "维护 Shanhs Docs 身份与系统角色映射"
      )
    );
    const result = await api("/api/users");
    if (token !== routeToken) return;
    const users = Array.isArray(result?.users) ? result.users : [];

    const openUserDialog = (existing) => {
      const account = h("input", { type: "text", value: existing?.account || "", disabled: Boolean(existing), placeholder: "例如 huang.zhong", required: true });
      const name = h("input", { type: "text", value: existing?.name || "", placeholder: "真实姓名", required: true });
      const role = h(
        "select",
        {},
        ...["业务人员", "产品经理", "系统管理员"].map((option) =>
          h("option", { value: option, selected: existing?.role === option }, option)
        )
      );
      const department = h("input", { type: "text", value: existing?.department || "", placeholder: "部门" });
      const jobTitle = h("input", { type: "text", value: existing?.jobTitle || "", placeholder: "岗位" });
      const dingtalkUserId = h("input", { type: "text", value: existing?.dingtalkUserId || "", placeholder: "钉钉用户 ID" });
      openDialog({
        title: existing ? "编辑授权人员" : "新增授权人员",
        description: modeCopy(
          "仅保存在当前浏览器，用于体验账号与角色管理，不写入真实 Shanhs Docs 账号目录。",
          "该账号仅用于匹配 Shanhs Docs 公司授权身份，不设置密码。"
        ),
        submitText: existing ? "保存修改" : "创建授权人员",
        content: h(
          "div",
          { class: "form-grid two" },
          h("label", { class: "field" }, h("span", {}, "Shanhs Docs 账号 ", h("b", { class: "required" }, "*")), account),
          h("label", { class: "field" }, h("span", {}, "姓名 ", h("b", { class: "required" }, "*")), name),
          h("label", { class: "field" }, h("span", {}, "系统角色"), role),
          h("label", { class: "field" }, h("span", {}, "部门"), department),
          h("label", { class: "field" }, h("span", {}, "岗位"), jobTitle),
          h("label", { class: "field" }, h("span", {}, "钉钉用户 ID"), dingtalkUserId)
        ),
        onSubmit: async () => {
          const payload = {
            account: account.value.trim().toLowerCase(),
            name: name.value.trim(),
            role: role.value,
            department: department.value.trim(),
            jobTitle: jobTitle.value.trim(),
            dingtalkUserId: dingtalkUserId.value.trim(),
          };
          if (!payload.account || !payload.name) throw new Error("请填写账号和姓名");
          if (existing) {
            await api(`/api/users/${encodeURIComponent(existing.id)}`, {
              method: "PATCH",
              body: {
                name: payload.name,
                role: payload.role,
                department: payload.department,
                jobTitle: payload.jobTitle,
                dingtalkUserId: payload.dingtalkUserId || null,
              },
            });
            showToast(modeCopy("浏览器内体验账号已更新", "授权人员已更新"));
          } else {
            await api("/api/users", { method: "POST", body: payload });
            showToast(modeCopy("浏览器内体验账号已创建", "授权人员已创建"));
          }
          closeDialog();
          renderRoute();
        },
      });
    };

    const toggleStatus = async (user, button) => {
      const nextStatus = user.status === "active" ? "disabled" : "active";
      setBusy(button, true);
      try {
        await api(`/api/users/${encodeURIComponent(user.id)}`, {
          method: "PATCH",
          body: { status: nextStatus },
        });
        showToast(
          modeCopy(
            nextStatus === "active" ? "浏览器内体验账号已启用" : "浏览器内体验账号已停用",
            nextStatus === "active" ? "账号已启用" : "账号已停用，现有会话已撤销"
          )
        );
        renderRoute();
      } catch (error) {
        showToast(error.message || "操作失败", "error");
      } finally {
        setBusy(button, false);
      }
    };

    const tableHost = users.length
      ? h(
          "div",
          { class: "table-wrap" },
          h(
            "table",
            { class: "data-table" },
            h("thead", {}, h("tr", {}, h("th", {}, "Shanhs Docs 账号"), h("th", {}, "姓名"), h("th", {}, "角色"), h("th", {}, "部门 / 岗位"), h("th", {}, "状态"), h("th", {}, "更新时间"), h("th", {}, "操作"))),
            h(
              "tbody",
              {},
              ...users.map((user) => {
                const toggleButton = h(
                  "button",
                  { class: "secondary-button compact", type: "button" },
                  user.status === "active" ? "停用" : "启用"
                );
                toggleButton.addEventListener("click", () => toggleStatus(user, toggleButton));
                return h(
                  "tr",
                  {},
                  h("td", {}, h("span", { class: "mono" }, user.account)),
                  h("td", {}, user.name),
                  h("td", {}, h("span", { class: "status-badge info" }, user.role)),
                  h("td", {}, `${user.department || "—"}${user.jobTitle ? ` · ${user.jobTitle}` : ""}`),
                  h("td", {}, h("span", { class: `status-badge ${user.status === "active" ? "success" : "danger"}` }, user.status === "active" ? "已启用" : "已停用")),
                  h("td", {}, formatShortTime(user.updatedAt)),
                  h(
                    "td",
                    {},
                    h(
                      "div",
                      { class: "table-actions" },
                      h("button", { class: "secondary-button compact", type: "button", onClick: () => openUserDialog(user) }, "编辑"),
                      toggleButton
                    )
                  )
                );
              })
            )
          )
        )
      : h(
          "div",
          { class: "card" },
          emptyState({
            iconName: "users",
            title: "尚未配置授权人员",
            description: modeCopy(
              "当前浏览器内没有可用体验账号，可新建业务人员、产品经理或系统管理员体验身份。",
              "创建首位授权人员映射后，对应 Shanhs Docs 公司身份才能进入平台。"
            ),
            action: h("button", { class: "primary-button", type: "button", onClick: () => openUserDialog(null) }, icon("user-plus"), "新增授权人员"),
          })
        );

    els.viewRoot.replaceChildren(
      h(
        "div",
        { class: "stack" },
        h(
          "div",
          { class: "page-header" },
          h("div", {}, h("h2", {}, "授权人员"), h("p", {}, "账号必须与 Shanhs Docs 公司授权账号一致；停用后立即撤销该账号现有会话。")),
          h(
            "div",
            { class: "page-actions" },
            h("button", { class: "secondary-button", type: "button", onClick: () => renderRoute() }, icon("refresh-cw"), "刷新"),
            h("button", { class: "primary-button", type: "button", onClick: () => openUserDialog(null) }, icon("user-plus"), "新增授权人员")
          )
        ),
        tableHost
      )
    );
    refreshIcons();
  };

  const renderIntegrationsView = async (token) => {
    setPageHeader(
      "集成与队列",
      modeCopy(
        "查看静态集成与本地队列",
        "查看集成模式、Outbox 队列与任务状态"
      )
    );
    const [integrationsResult, outboxResult] = await Promise.all([api("/api/integrations"), api("/api/outbox")]);
    if (token !== routeToken) return;
    const integrations = integrationsResult?.integrations || {};
    const worker = outboxResult?.worker || {};
    const events = Array.isArray(outboxResult?.events) ? outboxResult.events : [];

    const modeLabel = (mode) => {
      if (mode === "live") return "已接入";
      if (mode === "dev") return "开发适配器";
      if (mode === "static") return "静态模拟";
      return "未启用";
    };
    const modeTone = (mode) =>
      mode === "live" ? "success" : mode === "dev" || mode === "static" ? "warning" : "";
    const integrationCards = [
      { key: "productMaster", label: "产品大师", detail: `模型：${integrations.productMaster?.model || "—"} · 完整度门槛：${integrations.productMaster?.minCompleteness ?? "—"}%` },
      { key: "yunxiao", label: "阿里云效", detail: "客户诉求创建、产品类型需求校验与状态同步" },
      { key: "dingtalkTable", label: "钉钉需求表", detail: "按本站需求编号幂等更新需求记录" },
      { key: "dingtalkBot", label: "钉钉机器人", detail: "新需求、产品关联和上线通知" },
    ].map((item) => {
      const info = integrations[item.key] || {};
      return h(
        "div",
        { class: "metric-card" },
        h("span", {}, item.label),
        h("strong", { style: "font-size:16px;margin:8px 0 5px" }, h("span", { class: `status-badge ${modeTone(info.mode)}` }, modeLabel(info.mode))),
        h("small", {}, item.detail),
        h(
          "div",
          { class: "subtle", style: "margin-top:6px" },
          info.configured === false
            ? "配置不完整，请在服务端环境变量中补齐"
            : modeCopy("浏览器内静态模拟已就绪", "服务端配置已就绪")
        )
      );
    });

    const runButton = h(
      "button",
      { class: "primary-button", type: "button" },
      icon("play"),
      modeCopy("处理本地队列", "立即执行后台任务")
    );
    runButton.addEventListener("click", async () => {
      setBusy(runButton, true, "执行中…");
      try {
        const result = await api("/api/outbox/run", { method: "POST" });
        showToast(`已处理 ${result?.processed ?? 0} 个队列事件`);
        renderRoute();
      } catch (error) {
        showToast(error.message || "执行失败", "error");
      } finally {
        setBusy(runButton, false);
      }
    });

    const outboxTable = events.length
      ? h(
          "div",
          { class: "table-wrap" },
          h(
            "table",
            { class: "data-table" },
            h("thead", {}, h("tr", {}, h("th", {}, "事件"), h("th", {}, "需求"), h("th", {}, "状态"), h("th", {}, "尝试次数"), h("th", {}, "最近更新"), h("th", {}, "错误信息"))),
            h(
              "tbody",
              {},
              ...events.map((event) =>
                h(
                  "tr",
                  {},
                  h("td", {}, h("span", { class: "mono" }, event.eventType)),
                  h("td", {}, event.aggregateId),
                  h("td", {}, h("span", { class: `status-badge ${event.status === "processed" ? "success" : event.status === "failed" || event.status === "dead_letter" ? "danger" : "info"}` }, event.status)),
                  h("td", {}, `${event.attempts}/${event.maxAttempts}`),
                  h("td", {}, formatShortTime(event.updatedAt)),
                  h("td", {}, event.lastError || "—")
                )
              )
            )
          )
        )
      : h("div", { class: "card" }, emptyState({ iconName: "list-checks", title: "队列为空", description: "正式提交需求后，相关异步任务会出现在这里。" }));

    els.viewRoot.replaceChildren(
      h(
        "div",
        { class: "stack" },
        h(
          "div",
          { class: "page-header" },
          h(
            "div",
            {},
            h("h2", {}, "集成与队列"),
            h(
              "p",
              {},
              modeCopy(
                "静态体验 · 不连接真实模型、云效或钉钉",
                "密钥仅在服务端使用，页面不回显凭据。"
              )
            )
          ),
          h("button", { class: "secondary-button", type: "button", onClick: () => renderRoute() }, icon("refresh-cw"), "刷新")
        ),
        h("div", { class: "metrics" }, ...integrationCards),
        h(
          "div",
          { class: "card stack" },
          h(
            "div",
            { class: "row between" },
            h(
              "div",
              {},
              h("strong", {}, modeCopy("本地流程队列", "Outbox Worker")),
              h(
                "p",
                { class: "muted" },
                modeCopy(
                  `队列模式：浏览器内按需处理 · 最近执行：${formatDateTime(worker.lastTick)}${worker.lastError ? ` · 最近错误：${worker.lastError}` : ""}`,
                  `运行状态：${worker.running ? "运行中" : "未运行"} · 启用：${worker.enabled ? "是" : "否"} · 最近执行：${formatDateTime(worker.lastTick)}${worker.lastError ? ` · 最近错误：${worker.lastError}` : ""}`
                )
              )
            ),
            runButton
          ),
          outboxTable
        )
      )
    );
    refreshIcons();
  };

  const parseCsv = (text) => {
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    for (let index = 0; index < text.length; index += 1) {
      const char = text[index];
      if (quoted) {
        if (char === '"' && text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else if (char === '"') {
          quoted = false;
        } else {
          cell += char;
        }
      } else if (char === '"') {
        quoted = true;
      } else if (char === ",") {
        row.push(cell);
        cell = "";
      } else if (char === "\n" || char === "\r") {
        if (char === "\r" && text[index + 1] === "\n") index += 1;
        row.push(cell);
        cell = "";
        if (row.some((value) => value.trim() !== "")) rows.push(row);
        row = [];
      } else {
        cell += char;
      }
    }
    if (cell !== "" || row.length) {
      row.push(cell);
      if (row.some((value) => value.trim() !== "")) rows.push(row);
    }
    return rows;
  };

  const csvToRecords = (text) => {
    const rows = parseCsv(text);
    if (rows.length < 2) return [];
    const headers = rows[0].map((item) => item.trim());
    return rows.slice(1).map((row) => {
      const data = {};
      headers.forEach((header, index) => {
        data[header] = (row[index] || "").trim();
      });
      const consentText = String(data.consent || "").toLowerCase();
      return {
        externalId: data.externalId || "",
        title: data.title || "",
        background: data.background || "",
        expectedChange: data.expectedChange || "",
        productManager: data.productManager || "",
        analysis: {
          business: data.analysisBusiness || "",
          user: data.analysisUser || "",
          functional: data.analysisFunctional || "",
          quality: data.analysisQuality || "",
          version: Number(data.analysisVersion) || 1,
          completeness: Number(data.analysisCompleteness) || 0,
        },
        consent: ["true", "1", "yes", "是"].includes(consentText),
      };
    });
  };

  const renderImportView = async (token) => {
    setPageHeader(
      "历史需求导入",
      modeCopy(
        "JSON / CSV 先预检，再导入当前浏览器",
        "JSON / CSV 先预检，再写入主数据"
      )
    );
    let records = [];
    let previewJob = null;
    const fileInput = h("input", { type: "file", accept: ".json,.csv" });
    const fileStatus = h("p", { class: "muted" }, "尚未选择文件。");
    const previewHost = h("div");
    const previewButton = h("button", { class: "secondary-button", type: "button" }, icon("scan-search"), "预检文件");
    const confirmButton = h("button", { class: "primary-button", type: "button", disabled: true }, icon("check-circle-2"), "确认导入");

    const downloadTemplate = () => {
      const csv = "externalId,title,background,expectedChange,productManager,analysisBusiness,analysisUser,analysisFunctional,analysisQuality,analysisVersion,analysisCompleteness,consent\n";
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = h("a", { href: url, download: "requirements-import-template.csv" });
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    };
    const templateButton = h("button", { class: "secondary-button", type: "button", onClick: downloadTemplate }, icon("download"), "下载 CSV 模板");

    fileInput.addEventListener("change", async () => {
      const file = fileInput.files?.[0];
      previewJob = null;
      confirmButton.disabled = true;
      previewHost.replaceChildren();
      if (!file) {
        fileStatus.textContent = "尚未选择文件。";
        return;
      }
      try {
        const text = await file.text();
        if (file.name.toLowerCase().endsWith(".json")) {
          const parsed = JSON.parse(text);
          records = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.records) ? parsed.records : [];
        } else {
          records = csvToRecords(text);
        }
        fileStatus.textContent = `已读取 ${file.name}，解析到 ${records.length} 条记录。`;
      } catch (error) {
        records = [];
        fileStatus.textContent = `文件解析失败：${error.message}`;
        fileStatus.className = "form-error";
      }
    });

    previewButton.addEventListener("click", async () => {
      if (!records.length) {
        showToast("请先选择包含有效记录的文件", "error");
        return;
      }
      setBusy(previewButton, true, "预检中…");
      try {
        const result = await api("/api/import-requirements/preview", {
          method: "POST",
          body: { records },
        });
        previewJob = result?.job || null;
        const rows = Array.isArray(result?.rows) ? result.rows : [];
        previewHost.replaceChildren(
          h(
            "div",
            { class: "card stack" },
            h(
              "div",
              { class: "row between" },
              h("strong", {}, `预检结果：共 ${previewJob?.total ?? records.length} 条`),
              h("div", { class: "row" }, h("span", { class: "status-badge success" }, `通过 ${previewJob?.valid ?? 0}`), h("span", { class: "status-badge danger" }, `失败 ${previewJob?.invalid ?? 0}`))
            ),
            rows.some((row) => row.error)
              ? h(
                  "div",
                  { class: "table-wrap" },
                  h(
                    "table",
                    { class: "data-table" },
                    h("thead", {}, h("tr", {}, h("th", {}, "行号"), h("th", {}, "状态"), h("th", {}, "失败原因"))),
                    h(
                      "tbody",
                      {},
                      ...rows.filter((row) => row.error).map((row) =>
                        h("tr", {}, h("td", {}, String(row.rowNumber)), h("td", {}, h("span", { class: "status-badge danger" }, "未通过")), h("td", {}, row.error))
                      )
                    )
                  )
                )
              : h("p", { class: "muted" }, "所有记录均通过预检，可以直接确认导入。")
          )
        );
        confirmButton.disabled = !previewJob?.valid;
      } catch (error) {
        previewJob = null;
        confirmButton.disabled = true;
        showToast(error.message || "预检失败", "error");
      } finally {
        setBusy(previewButton, false);
      }
    });

    confirmButton.addEventListener("click", async () => {
      if (!previewJob?.id) return;
      setBusy(confirmButton, true, "导入中…");
      try {
        const result = await api(`/api/import-requirements/${encodeURIComponent(previewJob.id)}/confirm`, {
          method: "POST",
        });
        showToast(`导入完成：成功 ${result?.job?.created ?? 0} 条，失败 ${result?.job?.failed ?? 0} 条`);
        confirmButton.disabled = true;
      } catch (error) {
        showToast(error.message || "导入失败", "error");
      } finally {
        setBusy(confirmButton, false);
      }
    });

    if (token !== routeToken) return;
    els.viewRoot.replaceChildren(
      h(
        "div",
        { class: "stack" },
        h(
          "div",
          { class: "page-header" },
          h(
            "div",
            {},
            h("h2", {}, "历史需求导入"),
            h(
              "p",
              {},
              modeCopy(
                "支持 JSON / CSV；确认后才写入当前浏览器。",
                "支持 JSON / CSV；预检不写入，确认后逐条创建。"
              )
            )
          ),
          templateButton
        ),
        isStaticMode()
          ? h(
              "div",
              { class: "info-banner" },
              icon("flask-conical"),
              h("div", {}, "静态体验：导入记录仅保存在当前浏览器。")
            )
          : null,
        h(
          "div",
          { class: "card stack" },
          h("div", { class: "card-head" }, h("div", {}, h("h3", {}, "选择导入文件"), h("p", {}, "CSV 字段请先下载模板查看。"))),
          fileInput,
          fileStatus,
          h("div", { class: "row end" }, previewButton, confirmButton),
          previewHost
        )
      )
    );
    refreshIcons();
  };

  const renderAuditView = async (token) => {
    setPageHeader(
      "通知与审计",
      modeCopy(
        "查看当前浏览器内的通知与操作记录",
        "查看通知发送与系统操作审计"
      )
    );
    const [notificationsResult, auditResult] = await Promise.all([
      api("/api/notifications?limit=100"),
      api("/api/audit?limit=100"),
    ]);
    if (token !== routeToken) return;
    const notifications = Array.isArray(notificationsResult?.notifications) ? notificationsResult.notifications : [];
    const logs = Array.isArray(auditResult?.logs) ? auditResult.logs : [];

    const notificationTable = notifications.length
      ? h(
          "div",
          { class: "table-wrap" },
          h(
            "table",
            { class: "data-table" },
            h("thead", {}, h("tr", {}, h("th", {}, "需求"), h("th", {}, "模板"), h("th", {}, "接收人"), h("th", {}, "状态"), h("th", {}, "尝试"), h("th", {}, "时间"), h("th", {}, "错误"))),
            h(
              "tbody",
              {},
              ...notifications.map((item) =>
                h(
                  "tr",
                  {},
                  h("td", {}, h("strong", {}, item.requirementTitle || item.requirementId), h("small", {}, item.requirementId)),
                  h("td", {}, item.template),
                  h("td", {}, item.recipient),
                  h("td", {}, h("span", { class: `status-badge ${item.status === "sent" ? "success" : item.status === "failed" ? "danger" : "warning"}` }, item.status)),
                  h("td", {}, String(item.attempts)),
                  h("td", {}, formatShortTime(item.sentAt || item.createdAt)),
                  h("td", {}, item.error || "—")
                )
              )
            )
          )
        )
      : h("div", { class: "card" }, emptyState({ iconName: "bell", title: "暂无通知记录", description: "需求进入通知节点后，发送记录会出现在这里。" }));

    const auditTable = logs.length
      ? h(
          "div",
          { class: "table-wrap" },
          h(
            "table",
            { class: "data-table" },
            h("thead", {}, h("tr", {}, h("th", {}, "时间"), h("th", {}, "操作人"), h("th", {}, "动作"), h("th", {}, "对象"), h("th", {}, "详情"))),
            h(
              "tbody",
              {},
              ...logs.map((log) =>
                h(
                  "tr",
                  {},
                  h("td", {}, formatShortTime(log.createdAt)),
                  h("td", {}, log.actorAccount || "系统"),
                  h("td", {}, h("span", { class: "mono" }, log.action)),
                  h("td", {}, `${log.entityType}${log.entityId ? ` · ${log.entityId}` : ""}`),
                  h("td", {}, JSON.stringify(log.detail || {}).slice(0, 180))
                )
              )
            )
          )
        )
      : h("div", { class: "card" }, emptyState({ iconName: "scroll-text", title: "暂无审计日志", description: "系统操作和状态变更会记录在审计日志中。" }));

    els.viewRoot.replaceChildren(
      h(
        "div",
        { class: "stack" },
        h(
          "div",
          { class: "page-header" },
          h(
            "div",
            {},
            h("h2", {}, "通知与审计"),
            h(
              "p",
              {},
              modeCopy(
                "静态体验 · 不发送真实钉钉消息",
                "数据来自服务端通知表与审计表。"
              )
            )
          ),
          h("button", { class: "secondary-button", type: "button", onClick: () => renderRoute() }, icon("refresh-cw"), "刷新")
        ),
        h("div", { class: "card stack" }, h("div", { class: "card-head" }, h("div", {}, h("h3", {}, "通知记录"), h("p", {}, `共 ${notifications.length} 条`))), notificationTable),
        h("div", { class: "card stack" }, h("div", { class: "card-head" }, h("div", {}, h("h3", {}, "操作审计"), h("p", {}, `最近 ${logs.length} 条`))), auditTable)
      )
    );
    refreshIcons();
  };

  // ---------- Dialogs ----------

  const openDialog = ({
    title,
    description,
    submitText = "确认",
    cancelText = "取消",
    content,
    onSubmit,
    onSuccess,
  }) => {
    lastFocusedElement = document.activeElement;
    els.dialogTitle.textContent = title;
    els.dialogDescription.textContent = description || "";
    els.dialogDescription.hidden = !description;
    els.dialogBody.replaceChildren(content || "");
    els.dialogError.hidden = true;
    els.dialogError.textContent = "";
    els.dialogSubmit.textContent = submitText;
    els.dialogSubmit.hidden = false;
    els.dialogSubmit.disabled = false;
    els.dialogCancel.textContent = cancelText;
    els.dialogForm.onsubmit = async (event) => {
      event.preventDefault();
      els.dialogError.hidden = true;
      els.dialogSubmit.disabled = true;
      const original = els.dialogSubmit.textContent;
      els.dialogSubmit.textContent = "处理中…";
      try {
        const result = await onSubmit();
        if (result !== false) {
          closeDialog();
          if (typeof onSuccess === "function") onSuccess(result);
        }
      } catch (error) {
        els.dialogError.textContent = error.message || "操作失败";
        els.dialogError.hidden = false;
      } finally {
        els.dialogSubmit.disabled = false;
        els.dialogSubmit.textContent = original;
      }
    };
    if (els.appDialog.open) els.appDialog.close();
    els.appDialog.showModal();
    refreshIcons();
    const firstField = $("input, textarea, select, button", els.dialogBody);
    if (firstField) firstField.focus();
  };

  const openInfoDialog = (title, content, onClose) => {
    lastFocusedElement = document.activeElement;
    els.dialogTitle.textContent = title;
    els.dialogDescription.hidden = true;
    els.dialogBody.replaceChildren(content);
    els.dialogError.hidden = true;
    els.dialogSubmit.hidden = true;
    els.dialogCancel.textContent = "关闭";
    els.dialogForm.onsubmit = (event) => event.preventDefault();
    els.appDialog.dataset.onCloseNavigate = "";
    els.appDialog.addEventListener(
      "close",
      () => {
        if (typeof onClose === "function") onClose();
      },
      { once: true }
    );
    if (els.appDialog.open) els.appDialog.close();
    els.appDialog.showModal();
    refreshIcons();
    els.dialogCancel.focus();
  };

  const closeDialog = () => {
    if (els.appDialog.open) els.appDialog.close();
    if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
      lastFocusedElement.focus();
    }
  };

  // ---------- Bindings & init ----------

  const bindElements = () => {
    els.bootScreen = $("#boot-screen");
    els.bootMessage = $("#boot-message");
    els.bootRetry = $("#boot-retry");
    els.loginView = $("#login-view");
    els.loginIntroDesc = $("#login-intro-desc");
    els.loginFeatureAi = $("#login-feature-ai");
    els.shanhsLoginButton = $("#shanhs-login-button");
    els.loginRuntimeNote = $("#login-runtime-note");
    els.loginNoticeTitle = $("#login-notice-title");
    els.loginDevAccountField = $("#login-dev-account-field");
    els.loginDevAccount = $("#login-dev-account");
    els.loginDevAccountLabel = $("#login-dev-account-label");
    els.loginDevAccountHelp = $("#login-dev-account-help");
    els.loginDesc = $("#login-desc");
    els.loginFootnote = $("#login-footnote");
    els.loginMessage = $("#login-message");
    els.appShell = $("#app-shell");
    els.appSidebar = $("#app-sidebar");
    els.sidebarOverlay = $("#sidebar-overlay");
    els.sidebarOpen = $("#sidebar-open");
    els.sidebarClose = $("#sidebar-close");
    els.sidebarToggle = $("#sidebar-toggle");
    els.appNav = $("#app-nav");
    els.sidebarEnvironment = $("#sidebar-environment");
    els.pageTitle = $("#page-title");
    els.pageSubtitle = $("#page-subtitle");
    els.userAvatar = $("#user-avatar");
    els.userName = $("#user-name");
    els.userRole = $("#user-role");
    els.userChip = $("#user-chip");
    els.logoutButton = $("#logout-button");
    els.runtimeBanner = $("#runtime-banner");
    els.viewRoot = $("#view-root");
    els.appDialog = $("#app-dialog");
    els.dialogForm = $("#dialog-form");
    els.dialogTitle = $("#dialog-title");
    els.dialogDescription = $("#dialog-description");
    els.dialogBody = $("#dialog-body");
    els.dialogError = $("#dialog-error");
    els.dialogSubmit = $("#dialog-submit");
    els.dialogCancel = $("#dialog-cancel");
    els.dialogClose = $("#dialog-close");
    els.toast = $("#toast");
  };

  const bindEvents = () => {
    els.bootRetry.addEventListener("click", boot);
    els.shanhsLoginButton.addEventListener("click", login);
    els.logoutButton.addEventListener("click", logout);
    els.sidebarOpen.addEventListener("click", openSidebar);
    els.sidebarClose.addEventListener("click", closeSidebar);
    els.sidebarOverlay.addEventListener("click", closeSidebar);
    els.sidebarToggle.addEventListener("click", () => {
      state.sidebarCollapsed = !state.sidebarCollapsed;
      els.appShell.classList.toggle("sidebar-collapsed", state.sidebarCollapsed);
      safeStorageSet(
        "localStorage",
        "portal.sidebarCollapsed",
        state.sidebarCollapsed ? "1" : "0"
      );
      const useIcon = els.sidebarToggle.querySelector("i, svg");
      if (useIcon) {
        useIcon.outerHTML = `<i data-lucide="${state.sidebarCollapsed ? "panel-left-open" : "panel-left-close"}" aria-hidden="true"></i>`;
        refreshIcons();
      }
      els.sidebarToggle.setAttribute("aria-label", state.sidebarCollapsed ? "展开侧栏" : "收起侧栏");
    });
    els.dialogClose.addEventListener("click", closeDialog);
    els.dialogCancel.addEventListener("click", closeDialog);
    els.appDialog.addEventListener("click", (event) => {
      if (event.target === els.appDialog) closeDialog();
    });
    window.addEventListener("hashchange", () => {
      if (state.session) renderRoute();
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 900) closeSidebar();
    });
  };

  document.addEventListener("DOMContentLoaded", () => {
    bindElements();
    bindEvents();
    boot();
  });
})();
