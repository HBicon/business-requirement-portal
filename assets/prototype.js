(() => {
  "use strict";

  const STORAGE_KEY = "requirement-portal:v2";
  const ALLOWED_PRODUCT_MANAGERS = new Set(["周远", "陈晨", "侯荣彬"]);
  const ANALYSIS_FIELD_MAP = {
    business: "business",
    user: "user",
    "function": "functional",
    quality: "quality",
  };
  const DEMO_USERS = {
    "li.na": {
      account: "li.na",
      password: "prototype",
      name: "李娜",
      role: "业务人员",
      department: "销售运营部",
      avatar: "李",
    },
    "zhou.yuan": {
      account: "zhou.yuan",
      password: "prototype",
      name: "周远",
      role: "产品经理",
      department: "产品研发部",
      avatar: "周",
    },
    "sun.qi": {
      account: "sun.qi",
      password: "prototype",
      name: "孙琦",
      role: "系统管理员",
      department: "产品研发部",
      avatar: "孙",
    },
  };

  const sceneMeta = {
    login: {
      kicker: "公共场景 · 身份认证",
      title: "账号登录与钉钉身份绑定",
      subtitle: "使用管理员分配的账号登录，成功后加载钉钉通讯录中的部门、岗位和授权业务背景。",
      viewport: "访客视角",
      noteTitle: "账号登录",
      focus: "确认登录会话、公司授权访问与提交门禁的边界。",
      notes: [
        "Shanhs Docs 发布版在访问层启用公司 Boss 授权登录；进入页面后仍需演示账号建立业务人员会话。",
        "本地全栈模式下，登录接口校验账号密码并由服务端保存 HttpOnly 会话 Cookie。",
        "正式提交前必须存在有效会话；未登录时仍可查看分析页，但提交动作会跳转登录。",
        "账号、部门与岗位均为合成演示数据，不连接真实钉钉通讯录。",
        "连续登录失败会触发临时限流，错误提示不暴露账号是否存在。",
      ],
    },
    requests: {
      kicker: "业务人员 · 默认状态",
      title: "工作台集中展示待办与需求进度",
      subtitle: "业务人员优先看到需要自己继续处理的 AI 补充、分析确认和本次提交记录。",
      viewport: "业务人员 · 李娜",
      noteTitle: "我的需求",
      focus: "确认业务人员能否快速找到下一步动作和正式提交记录。",
      notes: [
        "顶部指标只统计当前登录人有权查看的需求，本次新增提交会即时出现在列表中。",
        "“待我处理”包含 AI 补充和分析确认，点击状态可直接进入对应节点。",
        "列表状态使用业务语言，不直接照搬外部研发状态。",
        "点击“提交新需求”进入轻量需求录入并选择关联产品经理。",
        "新增提交记录可进入进度详情，并可通过分享链接回放提交回执。",
      ],
    },
    create: {
      kicker: "业务人员 · 需求录入",
      title: "轻量提交与关联产品经理选择",
      subtitle: "描述标题、背景和预期变化，并选择一名关联产品经理接收客户诉求创建通知。",
      viewport: "业务人员 · 李娜",
      noteTitle: "提交需求",
      focus: "确认信息采集是否足够轻量，文件授权和提交边界是否清楚。",
      notes: [
        "标题、背景、预期变化和关联产品经理为首次分析必填项。",
        "关联产品经理从有效产品经理账户中选择，正式提交后锁定选择快照。",
        "草稿会保存在当前浏览器；本地全栈模式下正式提交记录写入 SQLite。",
        "当前版本使用流程演示分析，不调用真实产品大师或 OpenAI 模型。",
        "取消文件 AI 处理授权时，文件仍可保存但不参与分析。",
      ],
    },
    clarify: {
      kicker: "业务人员 · 产品大师会话",
      title: "一次集中追问 3 至 5 个关键问题",
      subtitle: "流程演示会结合提交内容生成追问，并把补充信息带入四层分析。",
      viewport: "业务人员 · 李娜",
      noteTitle: "AI 澄清",
      focus: "确认追问节奏、来源标记和中途退出规则。",
      notes: [
        "当前版本为流程演示，不代表已经完成真实模型调用。",
        "每轮优先展示会改变范围、数据、权限、安全或验收的关键问题。",
        "问答会保存在当前浏览器，离开后可继续。",
        "右侧完整度用于说明信息补齐进度，最终提交门禁由页面和服务端共同校验。",
        "重复点击提交不得创建重复分析任务。",
      ],
    },
    analysis: {
      kicker: "业务人员 · 分析确认",
      title: "四层需求分析实时修订与版本确认",
      subtitle: "业务需求、用户需求、功能需求和非功能需求支持编辑、保留版本和正式提交。",
      viewport: "业务人员 · 李娜",
      noteTitle: "四层分析",
      focus: "确认编辑、重新分析和正式提交门禁。",
      notes: [
        "四层分析是面向业务人员的最终分析产物，不自动扩展为 PRD、排期或优先级结论。",
        "用户点击铅笔可编辑，修改后旧确认立即失效，必须重新分析当前版本。",
        "正式提交前再次确认四层内容和关联产品经理，并填写核对勾选项。",
        "本地全栈模式下，提交接口校验会话、字段和服务端幂等键。",
        "静态发布模式下，提交记录保存在当前浏览器，可复制分享链接回放回执。",
      ],
    },
    progress: {
      kicker: "业务人员 · 需求详情",
      title: "业务视角查看提交回执与关联进度",
      subtitle: "同一时间线串联业务提交、客户诉求创建、产品需求关联、上线及通知结果。",
      viewport: "业务人员 · 李娜",
      noteTitle: "进度查询",
      focus: "确认状态来源、更新时间和外部集成边界是否透明。",
      notes: [
        "时间线优先展示业务可理解的阶段，并说明数据来自本地记录还是外部集成。",
        "当前版本未接入真实云效、钉钉需求表和机器人，外部节点明确标注为未接入。",
        "本次正式提交记录会立即进入进度页，并展示需求编号、版本和关联产品经理。",
        "分享链接可在另一个浏览器打开并回放提交回执。",
        "通知或外部同步失败时不能回滚已完成的本地提交记录。",
      ],
    },
    approval: {
      kicker: "产品经理 · 人员路由",
      title: "产品经理确认或调整实际跟进人",
      subtitle: "业务选择的关联产品经理是默认跟进人；一期不做需求审核。",
      viewport: "产品经理 · 周远",
      noteTitle: "人员路由",
      focus: "确认人员路由职责与一期不做审核的边界。",
      notes: [
        "列表展示已正式提交、等待确认实际跟进人的需求，不包含通过、拒绝等审核动作。",
        "业务选择的关联产品经理作为默认跟进人，可按实际分工调整。",
        "确认分派后记录实际跟进产品经理和所属产品线。",
        "实际外部同步尚未接入，页面仅演示路由交互。",
        "人员路由不单独发送消息。",
      ],
    },
    pool: {
      kicker: "产品经理 · 输出与关联",
      title: "产品经理输出并关联产品类型需求",
      subtitle: "产品经理在云效输出“产品类型需求”，回填本站完成关联并通知原提交人。",
      viewport: "产品经理 · 周远",
      noteTitle: "产品需求池",
      focus: "确认两类工作项的职责边界与异常处理。",
      notes: [
        "待输出列表展示四层分析完整度、客户诉求创建结果和当前关联状态。",
        "系统不自动创建“产品类型需求”，后者由产品经理在云效输出。",
        "产品经理补充产品需求说明并录入编号或链接，不设置审核通过或拒绝动作。",
        "当前版本不连接真实云效，关联和工作项均为演示数据。",
        "外部同步失败保留异常记录并提供重试入口。",
      ],
    },
    handover: {
      kicker: "产品经理 · AI 异常兜底",
      title: "产品大师连续失败后的人工接管",
      subtitle: "业务数据不丢失、不静默降级，产品经理补齐四层分析后可继续流程。",
      viewport: "产品经理 · 周远",
      noteTitle: "AI 异常接管",
      focus: "确认强制调用与业务可用性之间的兜底边界。",
      notes: [
        "当前版本未接入真实模型，本页仅演示人工接管与上下文保留方式。",
        "失败页保留原始需求、问答、附件解析和知识引用。",
        "人工四层分析必须全部填写，并显式标记人工接管。",
        "接管记录包含接管人、原因、时间、内容差异和后续提交结果。",
        "重新调用与人工接管互斥执行，重复操作需保持幂等。",
      ],
    },
    accounts: {
      kicker: "系统管理员 · 多账户管理",
      title: "统一管理本地账号与钉钉身份",
      subtitle: "支持多个账户的创建、批量导入、角色分配、停用和密码重置。",
      viewport: "系统管理员 · 孙琦",
      noteTitle: "账户管理",
      focus: "确认多账户生命周期、身份绑定和权限边界。",
      notes: [
        "管理员可单个创建或批量导入账号，业务人员不能自助注册。",
        "每个本地账号必须绑定唯一钉钉用户，姓名、部门和岗位来自通讯录。",
        "系统角色支持业务人员、产品经理和系统管理员。",
        "停用账号后禁止新登录，历史需求继续保留。",
        "当前页面使用合成演示数据，不执行真实通讯录写入。",
      ],
    },
    notifications: {
      kicker: "系统管理员 · 通知配置",
      title: "事件驱动的机器人通知配置",
      subtitle: "业务模块只产生通知事件，通知引擎统一选择机器人、接收对象和消息模板。",
      viewport: "系统管理员 · 孙琦",
      noteTitle: "机器人配置",
      focus: "确认三类通知节点、接收对象和通道扩展边界。",
      notes: [
        "一期通知节点固定为客户诉求创建成功、产品类型需求关联成功和需求上线。",
        "客户诉求创建成功通知业务选择的关联产品经理；关联成功和上线通知原提交人。",
        "发送前校验接收人钉钉身份、在职状态和角色。",
        "当前版本不保存真实 Webhook 或签名密钥。",
        "通知失败不改变业务状态，并进入可重试记录。",
      ],
    },
    import: {
      kicker: "系统管理员 · 历史数据",
      title: "批量导入先校验、再落库",
      subtitle: "历史需求在导入前完成字段映射、提交人匹配、去重和状态转换检查。",
      viewport: "系统管理员 · 孙琦",
      noteTitle: "批量导入",
      focus: "确认错误隔离、去重和导入结果是否可审计。",
      notes: [
        "导入前先完成文件类型和字段完整性校验。",
        "预校验不写主数据，逐行展示错误、重复和待确认结果。",
        "默认只导入通过校验的记录，失败行可修正后再次导入。",
        "当前版本仅演示导入预览，不写入真实数据库。",
        "导入任务记录操作者、原文件、处理统计和失败原因。",
      ],
    },
    forbidden: {
      kicker: "公共异常 · 权限拦截",
      title: "无权访问时不泄露需求摘要",
      subtitle: "权限校验失败只展示通用说明，不返回需求标题、AI 会话或附件信息。",
      viewport: "业务人员 · 李娜",
      noteTitle: "无权限",
      focus: "确认越权时的展示边界和申请访问路径。",
      notes: [
        "服务端应在返回需求内容前完成权限校验，不能只依靠前端隐藏。",
        "无权限页面不透露需求标题、提交人、部门、对话和附件元数据。",
        "点击“返回工作台”回到当前用户有权访问的列表。",
        "申请访问只创建权限申请，不自动授予权限。",
        "页面打开后权限被撤回时，下一次读取应立即失效。",
      ],
    },
  };

  const profileByScene = {
    requests: ["李", "李娜", "业务人员", "业务工作台"],
    create: ["李", "李娜", "业务人员", "提交需求"],
    clarify: ["李", "李娜", "业务人员", "AI 澄清"],
    analysis: ["李", "李娜", "业务人员", "分析确认"],
    progress: ["李", "李娜", "业务人员", "需求详情"],
    approval: ["周", "周远", "产品经理", "人员路由"],
    pool: ["周", "周远", "产品经理", "产品需求池"],
    handover: ["周", "周远", "产品经理", "AI 异常处理"],
    accounts: ["孙", "孙琦", "系统管理员", "账户管理"],
    notifications: ["孙", "孙琦", "系统管理员", "机器人配置"],
    import: ["孙", "孙琦", "系统管理员", "数据导入"],
    forbidden: ["李", "李娜", "业务人员", "权限提示"],
  };

  const DEFAULT_DRAFT = {
    id: "REQ-20260907-023",
    title: "优化门店销售日报的异常提醒",
    background:
      "目前区域经理每天查看门店销售日报时，需要逐家门店对比前一天数据，才能发现销量突然下降或长时间未开单的门店，通常要花 40 分钟。",
    expectedChange:
      "系统自动识别销量异常和未开单门店，提醒区域经理及时跟进，并能查看异常原因。",
    productManager: "周远",
  };

  const DEFAULT_ANALYSIS = {
    version: 3,
    completeness: 94,
    dirty: false,
    business:
      "缩短区域经理识别门店经营异常的时间，使异常门店能够在日报生成后 1 小时内被发现并开始跟进，减少持续低销量和长期未开单情况。",
    user:
      "区域经理需要在每天 10:00 前集中看到所辖门店的销量异常与未开单情况；门店负责人需要同步收到本人门店的异常提醒并及时反馈原因。",
    functional:
      "系统按门店计算近 7 日销量均值，识别当日销量低于均值 30% 或连续 2 日未开单的门店；生成异常清单，并通过钉钉向区域经理和对应门店负责人发送提醒。",
    quality:
      "日报数据 9:00 完整后开始计算，10:00 前完成提醒；仅向有门店数据权限的人员展示明细；通知失败需重试并记录，失败不影响异常清单生成。",
    history: [],
    updatedAt: "",
  };

  const SAMPLE_REQUIREMENT_ID = "REQ-20260901-016";

  const state = {
    mode: "static",
    session: null,
    draft: { ...DEFAULT_DRAFT },
    analysis: { ...DEFAULT_ANALYSIS, history: [] },
    requirements: [],
    selectedRequirementId: SAMPLE_REQUIREMENT_ID,
    pendingScene: null,
    pendingRequirementId: null,
    clarificationAnswer: "",
    lastReceipt: null,
    submitting: false,
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const clone = (value) => JSON.parse(JSON.stringify(value));

  const iconRefresh = () => {
    if (window.lucide) window.lucide.createIcons();
  };

  const make = (tag, className = "", text = "") => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };

  const icon = (name) => {
    const node = document.createElement("i");
    node.dataset.lucide = name;
    node.setAttribute("aria-hidden", "true");
    return node;
  };

  const pad2 = (value) => String(value).padStart(2, "0");

  const formatDateTime = (value) => {
    const date = value ? new Date(value) : new Date();
    if (Number.isNaN(date.getTime())) return "时间未知";
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  };

  const formatShortTime = (value) => {
    const date = value ? new Date(value) : new Date();
    if (Number.isNaN(date.getTime())) return "刚刚";
    const now = new Date();
    const sameDay =
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate();
    const time = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
    return sameDay ? `今天 ${time}` : `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${time}`;
  };

  const showToast = (message) => {
    const toast = $("#toast");
    if (!toast) return;
    const content = toast.querySelector("span");
    if (content) content.textContent = message;
    toast.classList.add("show");
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => toast.classList.remove("show"), 2600);
  };

  const setSyncState = (message) => {
    const syncState = $("#sync-state");
    if (!syncState) return;
    syncState.replaceChildren(icon("refresh-cw"), document.createTextNode(message));
    iconRefresh();
  };

  const hashString = (value) => {
    let hash = 0x811c9dc5;
    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
  };

  const encodeBase64Url = (value) => {
    const bytes = new TextEncoder().encode(value);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  };

  const decodeBase64Url = (value) => {
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  };

  const copyText = async (text) => {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.append(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    textarea.remove();
    if (!copied) throw new Error("复制失败，请手动选择文本复制");
  };

  const isPlainObject = (value) => value && typeof value === "object" && !Array.isArray(value);

  const isStoredRequirement = (record) => {
    if (!isPlainObject(record)) return false;
    if (typeof record.id !== "string" || typeof record.title !== "string") return false;
    return isPlainObject(record.analysis);
  };

  const sanitizeAnalysis = (analysis) => ({
    business: typeof analysis?.business === "string" ? analysis.business.slice(0, 2000) : "",
    user: typeof analysis?.user === "string" ? analysis.user.slice(0, 2000) : "",
    functional: typeof analysis?.functional === "string" ? analysis.functional.slice(0, 2000) : "",
    quality: typeof analysis?.quality === "string" ? analysis.quality.slice(0, 2000) : "",
    version: Math.max(1, Math.min(999, Number(analysis?.version) || 1)),
    completeness: Math.max(0, Math.min(100, Number(analysis?.completeness) || 0)),
  });

  const sanitizeSharedRequirement = (record) => {
    if (!isPlainObject(record)) return null;
    if (typeof record.id !== "string" || !/^REQ-[A-Za-z0-9-]{3,60}$/.test(record.id)) return null;
    if (typeof record.title !== "string" || !record.title.trim()) return null;
    if (!isPlainObject(record.analysis)) return null;
    if (typeof record.createdAt !== "string") return null;
    const timeline = Array.isArray(record.timeline)
      ? record.timeline.slice(0, 12).map((item) => ({
          title: typeof item?.title === "string" ? item.title.slice(0, 80) : "处理节点",
          detail: typeof item?.detail === "string" ? item.detail.slice(0, 400) : "",
          time: typeof item?.time === "string" ? item.time.slice(0, 40) : "",
          state: ["done", "active"].includes(item?.state) ? item.state : "",
        }))
      : [];
    return {
      id: record.id,
      title: record.title.slice(0, 80),
      background: typeof record.background === "string" ? record.background.slice(0, 2000) : "",
      expectedChange: typeof record.expectedChange === "string" ? record.expectedChange.slice(0, 2000) : "",
      productManager: typeof record.productManager === "string" ? record.productManager.slice(0, 40) : "未指定",
      analysis: sanitizeAnalysis(record.analysis),
      submitter: {
        account: typeof record.submitter?.account === "string" ? record.submitter.account.slice(0, 60) : "li.na",
        name: typeof record.submitter?.name === "string" ? record.submitter.name.slice(0, 40) : "李娜",
        department:
          typeof record.submitter?.department === "string" ? record.submitter.department.slice(0, 80) : "销售运营部",
      },
      status: typeof record.status === "string" ? record.status.slice(0, 40) : "已提交",
      syncStatus: typeof record.syncStatus === "string" ? record.syncStatus.slice(0, 80) : "未接入外部系统",
      sourceMode: "share",
      createdAt: record.createdAt,
      updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : record.createdAt,
      timeline,
    };
  };

  const loadLocalState = () => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!isPlainObject(saved)) return;
      if (isPlainObject(saved.session) && typeof saved.session.account === "string") {
        state.session = saved.session;
      }
      if (isPlainObject(saved.draft)) state.draft = { ...DEFAULT_DRAFT, ...saved.draft };
      if (isPlainObject(saved.analysis)) {
        const history = Array.isArray(saved.analysis.history) ? saved.analysis.history.slice(-8) : [];
        state.analysis = { ...DEFAULT_ANALYSIS, ...saved.analysis, history };
      }
      if (Array.isArray(saved.requirements)) {
        state.requirements = saved.requirements.filter(isStoredRequirement);
      }
      if (typeof saved.clarificationAnswer === "string") state.clarificationAnswer = saved.clarificationAnswer;
    } catch (error) {
      console.warn("读取本地需求状态失败", error);
    }
  };

  const saveLocalState = () => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          session: state.mode === "server" ? null : state.session,
          draft: state.draft,
          analysis: state.analysis,
          requirements: state.requirements,
          clarificationAnswer: state.clarificationAnswer,
        })
      );
    } catch (error) {
      console.warn("保存本地需求状态失败", error);
    }
  };

  const apiRequest = async (path, options = {}) => {
    const { timeoutMs = 6000, ...fetchOptions } = options;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers = { ...(fetchOptions.headers || {}) };
      if (fetchOptions.body) headers["Content-Type"] = "application/json";
      const response = await fetch(path, {
        credentials: "same-origin",
        ...fetchOptions,
        headers,
        signal: controller.signal,
      });
      const contentType = response.headers.get("content-type") || "";
      const payload = contentType.includes("application/json")
        ? await response.json()
        : await response.text();
      if (!response.ok) {
        const message =
          isPlainObject(payload) && typeof payload.error === "string"
            ? payload.error
            : `请求失败（${response.status}）`;
        const error = new Error(message);
        error.status = response.status;
        throw error;
      }
      return payload;
    } finally {
      window.clearTimeout(timer);
    }
  };

  const hydrateSession = async () => {
    try {
      const result = await apiRequest("/api/session", { timeoutMs: 2500 });
      state.session = result?.authenticated ? result.user : null;
    } catch (error) {
      state.session = null;
    }
  };

  const loadServerRequirements = async () => {
    if (state.mode !== "server" || !state.session) return;
    try {
      const result = await apiRequest("/api/requirements");
      if (Array.isArray(result?.requirements)) {
        state.requirements = result.requirements.filter(isStoredRequirement);
        renderRequests();
      }
    } catch (error) {
      showToast(error.message || "需求列表加载失败");
    }
  };

  const detectRuntimeMode = async () => {
    const configuredMode =
      document.querySelector('meta[name="portal-runtime"]')?.getAttribute("content") || "auto";
    if (configuredMode === "server") {
      state.mode = "server";
      await hydrateSession();
      if (state.session) {
        await loadServerRequirements();
      }
    } else if (configuredMode === "static") {
      state.mode = "static";
    } else {
      try {
        const health = await apiRequest("/api/health", { timeoutMs: 1200 });
        if (!health || health.ok !== true) throw new Error("not-server");
        state.mode = "server";
        await hydrateSession();
        if (state.session) {
          await loadServerRequirements();
        }
      } catch (error) {
        state.mode = "static";
      }
    }
    renderRuntimeMode();
    if (state.pendingRequirementId) {
      await resolvePendingRequirement();
    }
  };

  const renderRuntimeMode = () => {
    const isServer = state.mode === "server";
    const topBadge = $("#runtime-mode-badge");
    const appBadge = $("#app-mode-badge");
    const hint = $("#runtime-mode-hint");
    if (topBadge) {
      topBadge.textContent = isServer ? "本地全栈模式" : "Shanhs Docs 静态模式";
      topBadge.classList.toggle("server", isServer);
      topBadge.classList.toggle("static", !isServer);
    }
    if (appBadge) {
      appBadge.textContent = isServer ? "SQLite 持久化" : "浏览器持久化";
      appBadge.classList.toggle("server", isServer);
    }
    if (hint) {
      hint.textContent = isServer
        ? "Node API 已连接：登录会话、幂等提交与 SQLite 持久化已启用。"
        : "Shanhs Docs 公司授权访问：提交记录保存在当前浏览器，可复制分享链接回放。";
    }
    const dialogNote = $("#analysis-dialog-mode-note");
    if (dialogNote) {
      dialogNote.textContent = isServer
        ? "提交后写入本地全栈服务，外部系统未接入。"
        : "静态发布模式：提交记录保存在当前浏览器，外部系统未接入。";
    }
    setSyncState(isServer ? "本地 API 已连接 · SQLite" : "静态授权模式 · 浏览器持久化");
  };

  const renderNotes = (scene) => {
    const meta = sceneMeta[scene];
    if (!meta) return;
    const mappings = [
      ["#stage-kicker", meta.kicker],
      ["#stage-title", meta.title],
      ["#stage-subtitle", meta.subtitle],
      ["#viewport-label", meta.viewport],
      ["#note-title", meta.noteTitle],
      ["#review-focus", meta.focus],
    ];
    for (const [selector, value] of mappings) {
      const node = $(selector);
      if (node) node.textContent = value;
    }
    const list = $("#note-list");
    if (!list) return;
    list.replaceChildren(
      ...meta.notes.map((note) => {
        const item = document.createElement("li");
        item.textContent = note;
        return item;
      })
    );
  };

  const navTargetForScene = (scene) => {
    if (["requests", "progress"].includes(scene)) return "requests";
    if (["create", "clarify", "analysis"].includes(scene)) return "create";
    if (scene === "approval") return "approval";
    if (["pool", "handover"].includes(scene)) return "pool";
    if (scene === "accounts") return "accounts";
    if (scene === "notifications") return "notifications";
    if (scene === "import") return "import";
    return "";
  };

  const showScene = (scene, shouldScroll = true) => {
    if (!sceneMeta[scene]) return;
    $$(".scene-button").forEach((button) => button.classList.toggle("active", button.dataset.scene === scene));
    $$("[data-panel]").forEach((panel) => panel.classList.toggle("active", panel.dataset.panel === scene));

    const appShell = $("#app-shell");
    if (appShell) appShell.hidden = scene === "login";
    const loginPanel = $("[data-panel='login']");
    if (loginPanel) loginPanel.classList.toggle("active", scene === "login");

    if (scene !== "login") {
      const profile = profileByScene[scene] || profileByScene.requests;
      const isBusinessScene = ["requests", "create", "clarify", "analysis", "progress"].includes(scene);
      const useSessionProfile = Boolean(state.session && isBusinessScene);
      const sessionAvatar = useSessionProfile ? state.session.avatar || profile[0] : profile[0];
      const sessionName = useSessionProfile ? state.session.name || profile[1] : profile[1];
      const sessionRole = useSessionProfile ? state.session.role || profile[2] : profile[2];
      const mappings = [
        ["#profile-avatar", sessionAvatar],
        ["#profile-name", sessionName],
        ["#profile-role", sessionRole],
        ["#app-context-label", profile[3]],
      ];
      for (const [selector, value] of mappings) {
        const node = $(selector);
        if (node) node.textContent = value;
      }
      const navTarget = navTargetForScene(scene);
      $$("[data-app-target]").forEach((button) => button.classList.toggle("active", button.dataset.appTarget === navTarget));
    }

    if (scene === "create") hydrateDraftFields();
    if (scene === "clarify") renderClarifyConversation();
    if (scene === "analysis") applyAnalysisToUI();
    if (scene === "progress") renderProgress(getSelectedRequirement());
    if (scene === "requests") renderRequests();
    if (scene === "login") updateLoginView();

    renderNotes(scene);
    const nextPath = `${window.location.pathname}${window.location.search}#${scene}`;
    window.history.replaceState(null, "", nextPath);
    if (shouldScroll) {
      const main = $("#prototype-main");
      if (main) main.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    iconRefresh();
  };

  const updateLoginView = () => {
    const message = $("#login-message");
    if (!message) return;
    if (state.session) {
      message.textContent = `当前已登录：${state.session.name}（${state.session.role}），可直接进入业务工作台。`;
    } else if (!message.textContent) {
      message.textContent = state.mode === "server" ? "本地全栈会话未登录。" : "演示账号已预填，点击登录建立业务会话。";
    }
  };

  const hydrateDraftFields = () => {
    const title = $("#requirement-title");
    const background = $("#requirement-background");
    const change = $("#requirement-change");
    const manager = $("#related-product-manager");
    if (title) title.value = state.draft.title;
    if (background) background.value = state.draft.background;
    if (change) change.value = state.draft.expectedChange;
    if (manager && state.draft.productManager) manager.value = state.draft.productManager;
    const count = $("#title-count");
    if (count && title) count.textContent = String(title.value.length);
    syncProductManagerDisplay();
    hydrateAnalysisHeadings();
  };

  const hydrateAnalysisHeadings = () => {
    const title = state.draft.title || "当前需求";
    const clarifyTitle = $("#clarify-title");
    const clarifyEyebrow = $("#clarify-eyebrow");
    const analysisTitle = $("#analysis-title");
    const analysisEyebrow = $("#analysis-eyebrow");
    if (clarifyTitle) clarifyTitle.textContent = title;
    if (clarifyEyebrow) clarifyEyebrow.textContent = `${state.draft.id || "本次需求"} · 流程演示会话`;
    if (analysisTitle) analysisTitle.textContent = `确认“${title}”的四层需求分析`;
    if (analysisEyebrow) {
      analysisEyebrow.textContent = `${state.draft.id || "本次需求"} · ${state.analysis.dirty ? "待重新分析" : "待确认分析"}`;
    }
  };

  const syncProductManagerDisplay = () => {
    const manager = state.draft.productManager || $("#related-product-manager")?.value;
    if (!manager) return;
    const targets = [
      "#analysis-product-manager",
      "#analysis-dialog-product-manager",
      "#route-selected-product-manager",
    ];
    for (const selector of targets) {
      const node = $(selector);
      if (node) node.textContent = manager;
    }
    const routeOwner = $("#route-owner");
    if (routeOwner && [...routeOwner.options].some((option) => option.value === manager)) {
      routeOwner.value = manager;
    }
  };

  const collectDraftFromUI = () => {
    const title = $("#requirement-title");
    const background = $("#requirement-background");
    const change = $("#requirement-change");
    const manager = $("#related-product-manager");
    if (title) state.draft.title = title.value.trim();
    if (background) state.draft.background = background.value.trim();
    if (change) state.draft.expectedChange = change.value.trim();
    if (manager) state.draft.productManager = manager.value;
    saveLocalState();
    hydrateAnalysisHeadings();
  };

  const collectAnalysisFromUI = () => {
    const result = {};
    for (const node of $$("[data-analysis-key]")) {
      const field = ANALYSIS_FIELD_MAP[node.dataset.analysisKey];
      if (field) result[field] = node.textContent.trim();
    }
    return result;
  };

  const snapshotCurrentAnalysis = () => ({
    version: Number(state.analysis.version) || 1,
    completeness: Number(state.analysis.completeness) || 0,
    business: state.analysis.business,
    user: state.analysis.user,
    functional: state.analysis.functional,
    quality: state.analysis.quality,
    updatedAt: state.analysis.updatedAt || new Date().toISOString(),
  });

  const buildVersionOptions = (preferredVersion = null) => {
    const select = $("#analysis-version");
    if (!select) return;
    const versions = new Map();
    for (const item of state.analysis.history || []) {
      if (item && Number.isFinite(Number(item.version))) versions.set(Number(item.version), item);
    }
    versions.set(Number(state.analysis.version) || 1, snapshotCurrentAnalysis());
    const sorted = [...versions.keys()].sort((left, right) => right - left);
    const selectedVersion = preferredVersion ?? Number(state.analysis.version) ?? 1;
    select.replaceChildren(
      ...sorted.map((version) => {
        const option = document.createElement("option");
        option.value = String(version);
        option.textContent = `v${version}${version === Number(state.analysis.version) ? " · 当前" : " · 历史"}`;
        option.selected = version === selectedVersion;
        return option;
      })
    );
  };

  const syncAnalysisStatusUI = () => {
    const dirty = Boolean(state.analysis.dirty);
    const completeness = Math.max(0, Math.min(100, Number(state.analysis.completeness) || 94));
    const alert = $("#analysis-alert");
    const saveState = $("#analysis-save-state");
    const confirmButton = $("#confirm-analysis");
    const score = $("#completeness-score");
    if (score) score.textContent = `${completeness}%`;
    if (alert) {
      if (dirty) {
        alert.innerHTML =
          '<span><i data-lucide="triangle-alert"></i><b>内容已修改</b> · 需要基于最新版本重新分析</span><small>旧确认已失效</small>';
        alert.style.background = "#fff4df";
        alert.style.borderLeftColor = "#a76004";
      } else {
        alert.innerHTML = `<span><i data-lucide="badge-check"></i><b>信息完整度 ${completeness}%</b> · 当前分析可进入确认提交</span><small id="analysis-engine-note">流程演示分析 · 未接入真实模型</small>`;
        alert.style.background = "";
        alert.style.borderLeftColor = "";
      }
    }
    if (saveState) {
      saveState.textContent = dirty
        ? "修改已保存 · 旧确认已失效"
        : `所有内容已保存 · 当前 v${state.analysis.version}`;
    }
    if (confirmButton) {
      confirmButton.innerHTML = dirty
        ? '<i data-lucide="sparkles" aria-hidden="true"></i>重新分析后确认'
        : '<i data-lucide="check" aria-hidden="true"></i>确认分析并提交';
    }
    hydrateAnalysisHeadings();
    updateMetrics();
    iconRefresh();
  };

  const applyAnalysisToUI = (preferredVersion = null) => {
    for (const node of $$("[data-analysis-key]")) {
      const field = ANALYSIS_FIELD_MAP[node.dataset.analysisKey];
      if (field) node.textContent = state.analysis[field] || "";
    }
    buildVersionOptions(preferredVersion);
    syncAnalysisStatusUI();
  };

  const bumpAnalysisVersion = () => {
    const previous = snapshotCurrentAnalysis();
    const history = [
      ...(state.analysis.history || []).filter((item) => Number(item.version) !== Number(previous.version)),
      previous,
    ].slice(-8);
    state.analysis.history = history;
    state.analysis.version = Math.max(1, Number(state.analysis.version || 0) + 1);
    state.analysis.updatedAt = new Date().toISOString();
    state.analysis.dirty = false;
    saveLocalState();
  };

  const deriveAnalysisFromDraft = (answer = "") => {
    const title = state.draft.title || "当前业务需求";
    const background = state.draft.background || "尚未补充需求背景";
    const expectedChange = state.draft.expectedChange || "尚未补充预期变化";
    const supplement = answer.trim() ? `已确认补充信息：${answer.trim()}` : "仍需在后续澄清中补齐权限、异常和验收边界。";
    bumpAnalysisVersion();
    state.analysis.business = `围绕“${title}”，当前业务问题为：${background} 期望改变：${expectedChange}`;
    state.analysis.user = `业务人员需要在提交“${title}”相关诉求后，及时了解分析结论、处理阶段和下一步动作，避免反复线下追问。`;
    state.analysis.functional = `系统围绕“${title}”支持需求录入、澄清补充、四层分析确认、正式提交回执与进度查询。${supplement}`;
    state.analysis.quality =
      "正式提交必须校验登录态、必填项和最新分析版本；修改分析内容后旧确认失效；重复提交使用幂等键避免重复创建。当前演示环境不连接云效、钉钉或真实模型。";
    state.analysis.completeness = answer.trim() ? 96 : 94;
    saveLocalState();
    applyAnalysisToUI();
  };

  const markAnalysisDirty = () => {
    const collected = collectAnalysisFromUI();
    Object.assign(state.analysis, collected);
    state.analysis.dirty = true;
    state.analysis.updatedAt = new Date().toISOString();
    saveLocalState();
    syncAnalysisStatusUI();
  };

  const rerunAnalysis = () => {
    const collected = collectAnalysisFromUI();
    if (Object.values(collected).some((value) => !value || value.length < 8)) {
      showToast("四层分析内容均需填写完整后再重新分析");
      return;
    }
    Object.assign(state.analysis, collected);
    const previous = snapshotCurrentAnalysis();
    state.analysis.history = [
      ...(state.analysis.history || []).filter((item) => Number(item.version) !== Number(previous.version)),
      previous,
    ].slice(-8);
    state.analysis.version = Math.max(1, Number(state.analysis.version || 0) + 1);
    state.analysis.completeness = Math.min(99, Math.max(95, Number(state.analysis.completeness) || 94));
    state.analysis.dirty = false;
    state.analysis.updatedAt = new Date().toISOString();
    saveLocalState();
    applyAnalysisToUI();
    showToast(`已基于最新内容生成分析版本 v${state.analysis.version}`);
  };

  const renderClarifyConversation = () => {
    const conversation = $("#conversation");
    if (!conversation) return;
    const title = state.draft.title || "当前业务诉求";
    const expectedChange = state.draft.expectedChange || "请补充期望发生的业务变化。";
    const userMessage = make("div", "message user-message");
    userMessage.append(make("span", "avatar", state.session?.avatar || "李"));
    const userBody = make("div");
    userBody.append(make("small", "", "你 · 刚刚"), make("p", "", expectedChange));
    userMessage.append(userBody);

    const aiMessage = make("div", "message ai-message");
    aiMessage.append(make("span", "ai-avatar"));
    aiMessage.querySelector(".ai-avatar").append(icon("sparkles"));
    const aiBody = make("div");
    aiBody.append(make("small", "", "流程演示分析 · 非真实模型"));
    aiBody.append(
      make(
        "p",
        "",
        `我已理解“${title}”的主要诉求。为了补齐四层分析，还需要确认以下关键信息：`
      )
    );
    const list = make("ol");
    for (const question of [
      "哪些业务规则、权限或数据边界必须明确？",
      "涉及哪些使用角色、业务场景和影响范围？",
      "期望达到什么可观察的结果或验收标准？",
    ]) {
      list.append(make("li", "", question));
    }
    aiBody.append(list);
    const chips = make("div", "source-chips");
    for (const [name, label] of [
      ["book-open", "原始需求"],
      ["users", "岗位背景"],
    ]) {
      const chip = make("span");
      chip.append(icon(name), document.createTextNode(label));
      chips.append(chip);
    }
    aiBody.append(chips);
    aiMessage.append(aiBody);
    conversation.replaceChildren(userMessage, aiMessage);

    const score = $("#completeness-score");
    if (score) score.textContent = state.clarificationAnswer ? "96%" : "72%";
    hydrateAnalysisHeadings();
    iconRefresh();
  };

  const buildPayload = () => {
    const analysisFromUI = collectAnalysisFromUI();
    Object.assign(state.analysis, analysisFromUI);
    return {
      title: state.draft.title.trim(),
      background: state.draft.background.trim(),
      expectedChange: state.draft.expectedChange.trim(),
      productManager: state.draft.productManager,
      analysis: {
        ...analysisFromUI,
        version: Number(state.analysis.version) || 1,
        completeness: Number(state.analysis.completeness) || 94,
      },
      consent: Boolean($("#confirm-understanding")?.checked),
    };
  };

  const validatePayload = (payload) => {
    if (!payload.title) return "请填写需求标题";
    if (payload.title.length > 60) return "需求标题不能超过 60 个字符";
    if (payload.background.length < 10) return "需求背景至少填写 10 个字符";
    if (payload.background.length > 2000) return "需求背景不能超过 2000 个字符";
    if (payload.expectedChange.length < 10) return "预期变化至少填写 10 个字符";
    if (payload.expectedChange.length > 2000) return "预期变化不能超过 2000 个字符";
    if (!ALLOWED_PRODUCT_MANAGERS.has(payload.productManager)) return "请选择有效的关联产品经理";
    for (const [label, value] of [
      ["业务需求", payload.analysis.business],
      ["用户需求", payload.analysis.user],
      ["功能需求", payload.analysis.functional],
      ["非功能需求", payload.analysis.quality],
    ]) {
      if (!value || value.length < 8) return `${label}至少填写 8 个字符`;
      if (value.length > 2000) return `${label}不能超过 2000 个字符`;
    }
    if (state.analysis.dirty) return "分析内容已修改，请先重新分析最新版本";
    return null;
  };

  const buildIdempotencyKey = (payload) => {
    const canonical = JSON.stringify({
      title: payload.title,
      background: payload.background,
      expectedChange: payload.expectedChange,
      productManager: payload.productManager,
      analysis: payload.analysis,
    });
    return `portal-${hashString(canonical)}-v${payload.analysis.version}`;
  };

  const generateLocalRequirementId = () => {
    const now = new Date();
    const prefix = `REQ-${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-`;
    const used = state.requirements
      .filter((item) => typeof item.id === "string" && item.id.startsWith(prefix))
      .map((item) => Number.parseInt(item.id.slice(prefix.length), 10) || 0);
    const next = Math.max(0, ...used) + 1;
    return `${prefix}${String(next).padStart(3, "0")}`;
  };

  const createStaticRequirement = (payload, idempotencyKey) => {
    const now = new Date().toISOString();
    const submitterName = state.session?.name || "李娜";
    return {
      id: generateLocalRequirementId(),
      idempotencyKey,
      title: payload.title,
      background: payload.background,
      expectedChange: payload.expectedChange,
      productManager: payload.productManager,
      analysis: payload.analysis,
      submitter: {
        account: state.session?.account || "li.na",
        name: submitterName,
        department: state.session?.department || "销售运营部",
      },
      status: "已提交",
      syncStatus: "未接入外部系统",
      sourceMode: "static",
      createdAt: now,
      updatedAt: now,
      timeline: [
        {
          title: "业务需求已提交",
          detail: `四层分析由${submitterName}确认，版本 v${payload.analysis.version}`,
          time: now,
          state: "done",
        },
        {
          title: "客户诉求创建",
          detail: "当前版本未接入云效，演示环境不创建真实工作项",
          time: "",
          state: "active",
        },
        {
          title: "产品人员路由",
          detail: `关联产品经理：${payload.productManager}`,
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

  const updateMetrics = () => {
    const count = state.session ? state.requirements.length : 0;
    const processing = $("#metric-processing");
    const submitted = $("#metric-submitted");
    const attention = $("#metric-attention");
    if (processing) processing.textContent = String(6 + count);
    if (submitted) submitted.textContent = String(9 + count);
    if (attention) attention.textContent = String(2 + (state.analysis.dirty ? 1 : 0));
  };

  const renderRequests = () => {
    const tbody = $("#requests-table-body");
    if (!tbody) return;
    $$("tr[data-submitted='true']", tbody).forEach((row) => row.remove());
    const visibleRequirements = state.session ? state.requirements : [];
    const sorted = [...visibleRequirements].sort(
      (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
    );
    for (const record of sorted) {
      const row = document.createElement("tr");
      row.dataset.submitted = "true";
      row.dataset.requirementId = record.id;
      row.classList.add("submitted-row");

      const titleCell = document.createElement("td");
      titleCell.append(make("b", "", record.title), make("small", "", `${record.id} · 本次提交`));

      const stageCell = document.createElement("td");
      stageCell.append(make("span", "status info", record.status || "已提交"));

      const managerCell = make("td", "", record.productManager || "未指定");
      const timeCell = make("td", "", formatShortTime(record.createdAt));
      const nextCell = make("td", "next-action", "查看提交进度");
      const actionCell = document.createElement("td");
      const actionButton = make("button", "icon-button");
      actionButton.type = "button";
      actionButton.title = "查看进度";
      actionButton.setAttribute("aria-label", "查看提交进度");
      actionButton.append(icon("chevron-right"));
      actionCell.append(actionButton);

      row.append(titleCell, stageCell, managerCell, timeCell, nextCell, actionCell);
      tbody.insertBefore(row, tbody.firstChild);
    }
    updateMetrics();
    iconRefresh();
  };

  const getSelectedRequirement = () => {
    if (state.selectedRequirementId && state.selectedRequirementId !== SAMPLE_REQUIREMENT_ID) {
      const selected = state.requirements.find((item) => item.id === state.selectedRequirementId) || null;
      if (selected?.sourceMode === "share") return selected;
      return state.session ? selected : null;
    }
    return state.session
      ? state.requirements.find((item) => item.id === SAMPLE_REQUIREMENT_ID) || null
      : null;
  };

  const renderSampleProgress = () => {
    const container = $("#progress-content");
    if (!container) return;
    container.innerHTML = `
      <div class="page-heading split-heading compact-heading">
        <div><p class="eyebrow">REQ-20260901-016</p><h2>回收订单审批增加超时提醒</h2><p>从业务提交、产品输出关联到上线通知的完整进度（Gate 2 演示记录）。</p></div>
        <span class="status success large-status">已上线</span>
      </div>
      <div class="progress-summary">
        <div><span>产品负责人</span><strong>周远</strong></div>
        <div><span>上线时间</span><strong>今天 10:00</strong></div>
        <div><span>最近同步</span><strong>今天 10:02</strong></div>
        <button class="secondary-button" id="refresh-progress" type="button"><i data-lucide="refresh-cw"></i>同步云效进度</button>
      </div>
      <div class="progress-layout">
        <section class="timeline-panel">
          <h3>处理进度</h3>
          <ol class="timeline">
            <li class="done"><span><i data-lucide="check"></i></span><div><b>业务需求已提交</b><p>四层分析由李娜确认</p><small>09-01 10:22</small></div></li>
            <li class="done"><span><i data-lucide="check"></i></span><div><b>客户诉求已创建</b><p>YF-BR-2841 · 关联产品经理：周远</p><small>09-01 10:23</small></div></li>
            <li class="done"><span><i data-lucide="check"></i></span><div><b>产品人员路由完成</b><p>周远 · CRM 产品线</p><small>09-01 14:08</small></div></li>
            <li class="done"><span><i data-lucide="check"></i></span><div><b>产品类型需求已输出并关联</b><p>YF-DEV-1938 · 已通知提交人李娜</p><small>09-02 11:30</small></div></li>
            <li class="done"><span><i data-lucide="check"></i></span><div><b>评审开发与测试完成</b><p>执行状态来自云效</p><small>09-06 18:20</small></div></li>
            <li class="done"><span><i data-lucide="rocket"></i></span><div><b>需求已上线</b><p>产品协同机器人已通知提交人李娜</p><small>今天 10:01</small></div></li>
          </ol>
        </section>
        <aside class="integration-panel">
          <h3>关联信息</h3>
          <div class="integration-item"><span class="system-logo yunxiao">云</span><div><small>云效 · 客户诉求</small><b>YF-BR-2841</b><span class="link-disabled">演示记录，未连接真实云效</span></div><span class="status success">正常</span></div>
          <div class="relation-line"><i data-lucide="link-2"></i><span>钉钉需求收集表已更新（演示）</span></div>
          <div class="integration-item"><span class="system-logo dev">研</span><div><small>云效 · 产品类型需求</small><b>YF-DEV-1938</b><span class="link-disabled">演示记录，未连接真实云效</span></div><span class="status success">正常</span></div>
          <div class="notice-history"><h4>机器人通知</h4><p><i data-lucide="circle-check"></i><span><b>上线通知已送达提交人</b><small>今天 10:01 · 李娜</small></span></p><p><i data-lucide="circle-check"></i><span><b>关联通知已送达提交人</b><small>09-02 11:31 · 李娜</small></span></p></div>
        </aside>
      </div>`;
    iconRefresh();
  };

  const renderProgress = (record) => {
    if (!record || record.id === SAMPLE_REQUIREMENT_ID) {
      renderSampleProgress();
      return;
    }
    const container = $("#progress-content");
    if (!container) return;

    const header = make("div", "page-heading split-heading compact-heading");
    const headingCopy = make("div");
    headingCopy.append(
      make("p", "eyebrow", record.id),
      make("h2", "", record.title),
      make("p", "", `提交于 ${formatDateTime(record.createdAt)} · 状态来源：${record.sourceMode === "server" ? "本地 SQLite" : record.sourceMode === "share" ? "分享回执" : "浏览器本地"}`)
    );
    header.append(headingCopy, make("span", "status info large-status", record.status || "已提交"));

    const summary = make("div", "progress-summary");
    for (const [label, value] of [
      ["关联产品经理", record.productManager || "未指定"],
      ["分析版本", `v${record.analysis?.version || 1} · 完整度 ${record.analysis?.completeness || 0}%`],
      ["最近同步", record.syncStatus || "未接入外部系统"],
    ]) {
      const item = make("div");
      item.append(make("span", "", label), make("strong", "", value));
      summary.append(item);
    }
    const refreshButton = make("button", "secondary-button");
    refreshButton.type = "button";
    refreshButton.id = "refresh-progress";
    refreshButton.append(icon("refresh-cw"), document.createTextNode("检查外部同步"));
    summary.append(refreshButton);

    const layout = make("div", "progress-layout");
    const timelinePanel = make("section", "timeline-panel");
    timelinePanel.append(make("h3", "", "处理进度"));
    const timeline = make("ol", "timeline");
    const timelineItems = Array.isArray(record.timeline) && record.timeline.length
      ? record.timeline
      : [
          { title: "业务需求已提交", detail: `四层分析由${record.submitter?.name || "李娜"}确认`, time: record.createdAt, state: "done" },
          { title: "客户诉求创建", detail: "当前版本未接入云效", time: "", state: "active" },
        ];
    for (const item of timelineItems) {
      const row = make("li", item.state || "");
      const marker = make("span");
      marker.append(icon(item.state === "done" ? "check" : item.state === "active" ? "clock-3" : "circle"));
      const body = make("div");
      body.append(make("b", "", item.title || "处理节点"), make("p", "", item.detail || ""), make("small", "", item.time ? formatShortTime(item.time) : "待处理"));
      row.append(marker, body);
      timeline.append(row);
    }
    timelinePanel.append(timeline);

    const integrationPanel = make("aside", "integration-panel");
    integrationPanel.append(make("h3", "", "关联信息"));
    const systems = [
      { logo: "云", logoClass: "yunxiao", label: "云效 · 客户诉求", value: "未接入", hint: "不创建真实工作项", status: "未接入", statusClass: "neutral" },
      { logo: "研", logoClass: "dev", label: "云效 · 产品类型需求", value: "未接入", hint: "由后续集成与产品经理处理", status: "待接入", statusClass: "neutral" },
    ];
    for (const system of systems) {
      const item = make("div", "integration-item");
      item.append(make("span", `system-logo ${system.logoClass}`, system.logo));
      const copy = make("div");
      copy.append(make("small", "", system.label), make("b", "", system.value), make("span", "link-disabled", system.hint));
      item.append(copy, make("span", `status ${system.statusClass}`, system.status));
      integrationPanel.append(item);
    }
    const relationLine = make("div", "relation-line");
    relationLine.append(icon("link-2"), make("span", "", "钉钉需求收集表 · 未接入"));
    integrationPanel.append(relationLine);
    const noticeHistory = make("div", "notice-history");
    noticeHistory.append(make("h4", "", "机器人通知"));
    const notice = make("p", "notice-pending");
    notice.append(icon("clock-3"));
    const noticeCopy = make("span");
    noticeCopy.append(make("b", "", "未发送真实通知"), make("small", "", "当前版本保留通知事件，不连接机器人"));
    notice.append(noticeCopy);
    noticeHistory.append(notice);
    integrationPanel.append(noticeHistory);

    layout.append(timelinePanel, integrationPanel);
    container.replaceChildren(header, summary, layout);
    iconRefresh();
  };

  const showReceipt = (record) => {
    state.lastReceipt = record;
    const values = [
      ["#receipt-id", record.id],
      ["#receipt-time", formatDateTime(record.createdAt)],
      ["#receipt-manager", record.productManager || "未指定"],
      ["#receipt-status", `${record.status || "已提交"} · ${record.syncStatus || "未接入外部系统"}`],
      ["#receipt-title", record.title],
    ];
    for (const [selector, value] of values) {
      const node = $(selector);
      if (node) node.textContent = value;
    }
    const noticeText =
      state.mode === "server"
        ? "提交记录已写入本地 SQLite，并使用幂等键避免重复创建；云效、钉钉和真实通知尚未接入。"
        : "当前为 Shanhs Docs 静态运行模式：提交记录保存在本浏览器，复制分享链接后可在其他浏览器回放该回执。";
    const notice = $("#receipt-notice span");
    if (notice) notice.textContent = noticeText;
    const message = $("#receipt-message");
    if (message) message.textContent = "";
    const dialog = $("#receipt-dialog");
    if (dialog && !dialog.open) dialog.showModal();
    iconRefresh();
  };

  const compactReceiptForUrl = (record) => ({
    id: record.id,
    title: record.title,
    productManager: record.productManager,
    analysis: {
      version: Number(record.analysis?.version) || 1,
      completeness: Math.max(0, Math.min(100, Number(record.analysis?.completeness) || 0)),
    },
    submitter: {
      name: record.submitter?.name || "李娜",
    },
    status: record.status,
    syncStatus: record.syncStatus,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt || record.createdAt,
    sourceMode: state.mode === "server" ? "server" : "static",
    timeline: (record.timeline || []).slice(0, 12),
  });

  const buildShareUrl = (record) => {
    const url = new URL(window.location.href);
    url.hash = "progress";
    url.searchParams.delete("requirement");
    url.searchParams.delete("receipt");
    if (state.mode === "server") {
      url.searchParams.set("requirement", record.id);
    } else {
      url.searchParams.set("receipt", encodeBase64Url(JSON.stringify(compactReceiptForUrl(record))));
    }
    return url.toString();
  };

  const loadSharedReceiptFromUrl = () => {
    const raw = new URLSearchParams(window.location.search).get("receipt");
    if (!raw || raw.length > 30000) return null;
    try {
      const decoded = JSON.parse(decodeBase64Url(raw));
      const record = sanitizeSharedRequirement(decoded);
      if (!record) return null;
      if (!state.requirements.some((item) => item.id === record.id)) {
        state.requirements.unshift(record);
        if (state.mode !== "server") saveLocalState();
      }
      state.selectedRequirementId = record.id;
      return record;
    } catch (error) {
      console.warn("分享回执解析失败", error);
      return null;
    }
  };

  const resolvePendingRequirement = async () => {
    if (!state.pendingRequirementId) return null;
    const requirementId = state.pendingRequirementId;
    state.pendingRequirementId = null;
    const existing = state.requirements.find((item) => item.id === requirementId);
    if (existing) {
      state.selectedRequirementId = existing.id;
      renderProgress(existing);
      showScene("progress", false);
      return existing;
    }
    if (state.mode === "server" && state.session) {
      try {
        const result = await apiRequest(`/api/requirements/${encodeURIComponent(requirementId)}`);
        if (isStoredRequirement(result?.requirement)) {
          state.requirements.unshift(result.requirement);
          state.selectedRequirementId = result.requirement.id;
          renderRequests();
          renderProgress(result.requirement);
          showScene("progress", false);
          return result.requirement;
        }
      } catch (error) {
        showToast(error.message || "需求详情加载失败");
      }
    } else if (!state.session) {
      state.pendingRequirementId = requirementId;
      showToast("请先登录后查看该需求");
    }
    return null;
  };

  const handleRequirementQueryParam = async () => {
    const requirementId = new URLSearchParams(window.location.search).get("requirement");
    if (!requirementId) return;
    state.pendingRequirementId = requirementId;
    if (state.mode === "server" && state.session) {
      await resolvePendingRequirement();
    } else if (state.mode === "server" && !state.session) {
      showScene("login", false);
      const message = $("#login-message");
      if (message) message.textContent = "请先登录后查看需求提交回执。";
    }
  };

  const handleLoginSubmit = async (event) => {
    event.preventDefault();
    const accountInput = $("#login-account");
    const passwordInput = $("#login-password");
    const message = $("#login-message");
    const account = accountInput?.value.trim() || "";
    const password = passwordInput?.value || "";
    if (!account || !password) {
      if (message) message.textContent = "请输入账号和密码。";
      return;
    }
    const submitButton = $("#login-form button[type='submit']");
    if (submitButton) submitButton.disabled = true;
    if (message) message.textContent = "正在校验身份...";
    try {
      if (state.mode === "server") {
        const result = await apiRequest("/api/login", {
          method: "POST",
          body: JSON.stringify({ account, password }),
        });
        state.session = result.user;
        await loadServerRequirements();
      } else {
        const user = DEMO_USERS[account];
        if (!user || user.password !== password) {
          throw new Error("账号或密码错误");
        }
        state.session = {
          account: user.account,
          name: user.name,
          role: user.role,
          department: user.department,
          avatar: user.avatar,
        };
        saveLocalState();
      }
      if (message) message.textContent = "身份校验成功，正在加载用户背景...";
      window.setTimeout(async () => {
        const targetScene = state.pendingScene || "requests";
        state.pendingScene = null;
        showScene(targetScene, false);
        showToast(`${state.session?.name || "用户"}，登录成功`);
        if (state.pendingRequirementId) await resolvePendingRequirement();
      }, 280);
    } catch (error) {
      if (message) message.textContent = error.message || "登录失败，请检查账号密码";
    } finally {
      if (submitButton) submitButton.disabled = false;
    }
  };

  const handleLogout = async () => {
    if (state.mode === "server") {
      try {
        await apiRequest("/api/logout", { method: "POST" });
      } catch (error) {
        // 即使服务端会话已过期，也清除前端状态。
      }
    }
    state.session = null;
    state.pendingScene = null;
    if (state.mode === "server") {
      state.requirements = [];
      state.selectedRequirementId = SAMPLE_REQUIREMENT_ID;
    }
    if (state.mode !== "server") saveLocalState();
    const message = $("#login-message");
    if (message) message.textContent = "已退出登录，请重新登录后提交需求。";
    showScene("login", false);
    showToast("已退出登录");
  };

  const handleConfirmAnalysisClick = () => {
    collectDraftFromUI();
    if (state.analysis.dirty) {
      rerunAnalysis();
      return;
    }
    if (!state.session) {
      state.pendingScene = "analysis";
      showScene("login", false);
      const message = $("#login-message");
      if (message) message.textContent = "请先登录后再确认并正式提交需求。";
      return;
    }
    const dialog = $("#analysis-dialog");
    if (!dialog) return;
    const version = $("#analysis-dialog-version");
    const manager = $("#analysis-dialog-product-manager");
    const checkbox = $("#confirm-understanding");
    const submit = $("#submit-analysis");
    const message = $("#analysis-dialog-message");
    if (version) version.textContent = `v${state.analysis.version}`;
    if (manager) manager.textContent = state.draft.productManager || "未选择";
    if (checkbox) checkbox.checked = false;
    if (submit) submit.disabled = true;
    if (message) message.textContent = "";
    if (!dialog.open) dialog.showModal();
  };

  const submitRequirement = async (event) => {
    if (state.submitting) return;
    const submitButton = event?.currentTarget || $("#submit-analysis");
    const message = $("#analysis-dialog-message");
    if (!state.session) {
      const dialog = $("#analysis-dialog");
      if (dialog?.open) dialog.close();
      state.pendingScene = "analysis";
      showScene("login", false);
      const loginMessage = $("#login-message");
      if (loginMessage) loginMessage.textContent = "会话已失效，请重新登录后提交需求。";
      return;
    }
    collectDraftFromUI();
    const payload = buildPayload();
    const validationError = validatePayload(payload);
    if (validationError) {
      if (message) message.textContent = validationError;
      showToast(validationError);
      return;
    }
    const idempotencyKey = buildIdempotencyKey(payload);
    state.submitting = true;
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.innerHTML = '<i data-lucide="loader-circle" aria-hidden="true"></i>正在提交';
    }
    if (message) message.textContent = "";
    iconRefresh();
    try {
      let record;
      let created = false;
      if (state.mode === "server") {
        const result = await apiRequest("/api/requirements", {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body: JSON.stringify(payload),
        });
        record = result.requirement;
        created = Boolean(result.created);
        if (!isStoredRequirement(record)) throw new Error("服务端返回的需求记录无效");
        state.requirements = [record, ...state.requirements.filter((item) => item.id !== record.id)];
        saveLocalState();
      } else {
        const existing = state.requirements.find((item) => item.idempotencyKey === idempotencyKey);
        if (existing) {
          record = existing;
        } else {
          record = createStaticRequirement(payload, idempotencyKey);
          state.requirements.unshift(record);
          saveLocalState();
          created = true;
        }
      }
      state.selectedRequirementId = record.id;
      renderRequests();
      renderProgress(record);
      const dialog = $("#analysis-dialog");
      if (dialog?.open) dialog.close();
      showReceipt(record);
      showToast(created ? `需求 ${record.id} 已提交` : `该版本已提交，已返回 ${record.id}`);
    } catch (error) {
      const errorMessage = error.message || "提交失败，请稍后重试";
      if (message) message.textContent = errorMessage;
      showToast(errorMessage);
    } finally {
      state.submitting = false;
      if (submitButton) {
        submitButton.disabled = !$("#confirm-understanding")?.checked;
        submitButton.innerHTML = '<i data-lucide="check" aria-hidden="true"></i>确认并正式提交';
      }
      iconRefresh();
    }
  };

  const openProductOutput = () => {
    const dialog = $("#product-output-dialog");
    if (dialog && !dialog.open) dialog.showModal();
  };

  const confirmProductOutput = () => {
    const demandSummary = $("#product-demand-summary")?.value.trim() || "";
    const workItem = $("#product-work-item")?.value.trim() || "";
    const message = $("#product-output-message");
    if (!demandSummary || !workItem) {
      if (message) message.textContent = "请填写产品需求说明和产品类型需求编号或链接。";
      return;
    }
    const statusCell = $("#link-status-cell");
    if (statusCell) {
      const link = document.createElement("a");
      link.className = "system-link";
      link.href = "#";
      link.textContent = `${workItem} `;
      const linkIcon = icon("external-link");
      link.append(linkIcon);
      const syncState = make("small", "", "已关联 · 已通知李娜（演示）");
      statusCell.replaceChildren(link, syncState);
    }
    const progressCell = $("#product-progress-cell");
    if (progressCell) progressCell.textContent = "方案评审中";
    const outputButton = $("#open-product-output");
    if (outputButton) {
      outputButton.className = "secondary-button compact";
      outputButton.textContent = "查看";
    }
    const dialog = $("#product-output-dialog");
    if (dialog?.open) dialog.close();
    showToast("产品需求已关联，演示通知已记录");
    iconRefresh();
  };

  const addUploadedFile = (name, detail = "1.1 MB · 正在安全检查") => {
    const fileList = $("#file-list");
    if (!fileList) return;
    const item = document.createElement("div");
    item.className = "file-item";
    const extension = (name.split(".").pop() || "FILE").slice(0, 4).toUpperCase();
    const typeClass = /png|jpg|jpeg/i.test(extension) ? "img" : /xls|csv/i.test(extension) ? "xls" : "pdf";
    const badge = make("span", `file-icon ${typeClass}`, extension);
    const copy = document.createElement("span");
    copy.append(make("b", "", name), make("small", "", detail));
    const stateSpan = make("span", "file-state success");
    stateSpan.append(icon("loader-circle"), document.createTextNode("解析中"));
    const removeButton = make("button", "icon-button");
    removeButton.type = "button";
    removeButton.title = "删除文件";
    removeButton.setAttribute("aria-label", "删除文件");
    removeButton.append(icon("trash-2"));
    removeButton.addEventListener("click", () => item.remove());
    item.append(badge, copy, stateSpan, removeButton);
    fileList.append(item);
    iconRefresh();
    window.setTimeout(() => {
      stateSpan.replaceChildren(icon("circle-check"), document.createTextNode("可用于分析"));
      copy.querySelector("small").textContent = "已通过安全检查 · 已解析";
      iconRefresh();
    }, 700);
  };

  const handleDraftSave = () => {
    collectDraftFromUI();
    const message = $("#draft-message");
    if (message) message.textContent = `草稿已保存 · ${formatShortTime(new Date())}`;
    showToast("草稿已保存到当前浏览器");
  };

  const handleRequirementSubmit = (event) => {
    event.preventDefault();
    collectDraftFromUI();
    const message = $("#draft-message");
    const manager = $("#related-product-manager");
    if (!state.draft.title) {
      if (message) message.textContent = "请填写需求标题。";
      return;
    }
    if (state.draft.background.length < 10) {
      if (message) message.textContent = "请补充至少 10 个字符的需求背景。";
      return;
    }
    if (state.draft.expectedChange.length < 10) {
      if (message) message.textContent = "请补充至少 10 个字符的预期变化。";
      return;
    }
    if (!manager?.value || !ALLOWED_PRODUCT_MANAGERS.has(manager.value)) {
      if (message) message.textContent = "请选择关联产品经理后再开始分析。";
      manager?.focus();
      return;
    }
    const fileList = $("#file-list");
    const consent = $("#ai-consent");
    if (consent && !consent.checked && fileList?.children.length) {
      if (message) message.textContent = "请确认文件 AI 处理授权，或删除附件后继续。";
      return;
    }
    state.clarificationAnswer = "";
    deriveAnalysisFromDraft();
    const score = $("#completeness-score");
    if (score) score.textContent = "72%";
    renderClarifyConversation();
    if (message) message.textContent = `正在创建流程演示会话，关联产品经理：${state.draft.productManager}...`;
    window.setTimeout(() => showScene("clarify"), 320);
  };

  const handleAnswerSubmit = (event) => {
    event.preventDefault();
    const answerInput = $("#answer-text");
    const answer = answerInput?.value.trim() || "";
    if (!answer) return;
    const conversation = $("#conversation");
    if (conversation) {
      const userMessage = make("div", "message user-message");
      userMessage.append(make("span", "avatar", state.session?.avatar || "李"));
      const userBody = make("div");
      userBody.append(make("small", "", "你 · 刚刚"), make("p", "", answer));
      userMessage.append(userBody);

      const aiMessage = make("div", "message ai-message");
      const aiAvatar = make("span", "ai-avatar");
      aiAvatar.append(icon("sparkles"));
      aiMessage.append(aiAvatar);
      const aiBody = make("div");
      aiBody.append(
        make("small", "", "流程演示分析 · 刚刚"),
        make("p", "", "已收到补充信息。关键内容已纳入四层分析，正在生成待确认版本。")
      );
      aiMessage.append(aiBody);
      conversation.append(userMessage, aiMessage);
      conversation.scrollTop = conversation.scrollHeight;
    }
    state.clarificationAnswer = answer;
    if (answerInput) answerInput.value = "";
    const score = $("#completeness-score");
    if (score) score.textContent = "96%";
    deriveAnalysisFromDraft(answer);
    iconRefresh();
    window.setTimeout(() => showScene("analysis"), 360);
  };

  const bindCommonSceneEvents = () => {
    $$(".scene-button").forEach((button) =>
      button.addEventListener("click", () => showScene(button.dataset.scene))
    );
    $$("[data-app-target], [data-go]").forEach((button) =>
      button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        showScene(button.dataset.appTarget || button.dataset.go);
      })
    );
    const requestsBody = $("#requests-table-body");
    if (requestsBody) {
      requestsBody.addEventListener("click", (event) => {
        const requirementRow = event.target.closest("tr[data-requirement-id]");
        if (requirementRow) {
          const record = state.requirements.find((item) => item.id === requirementRow.dataset.requirementId);
          if (record) {
            state.selectedRequirementId = record.id;
            renderProgress(record);
            showScene("progress");
          }
          return;
        }
        const sceneRow = event.target.closest("tr[data-go]");
        if (sceneRow) showScene(sceneRow.dataset.go);
      });
    }
    $$(".segmented button").forEach((button) =>
      button.addEventListener("click", () => {
        button.parentElement?.querySelectorAll("button").forEach((item) => item.classList.remove("active"));
        button.classList.add("active");
      })
    );
    $$("[data-close-dialog]").forEach((button) =>
      button.addEventListener("click", () => {
        const dialog = document.getElementById(button.dataset.closeDialog);
        if (dialog?.open) dialog.close();
      })
    );
  };

  const bindPortalEvents = () => {
    $("#toggle-password")?.addEventListener("click", () => {
      const password = $("#login-password");
      if (!password) return;
      password.type = password.type === "password" ? "text" : "password";
    });
    $("#forgot-password")?.addEventListener("click", () => {
      const message = $("#login-message");
      if (message) message.textContent = "当前为演示环境，请使用页面提供的演示账号登录。";
    });
    $("#login-form")?.addEventListener("submit", handleLoginSubmit);
    $("#logout-button")?.addEventListener("click", handleLogout);
    $("#open-guide")?.addEventListener("click", () => {
      const dialog = $("#guide-dialog");
      if (dialog && !dialog.open) dialog.showModal();
    });

    const relatedManager = $("#related-product-manager");
    relatedManager?.addEventListener("change", () => {
      state.draft.productManager = relatedManager.value;
      saveLocalState();
      syncProductManagerDisplay();
    });

    const titleInput = $("#requirement-title");
    const titleCount = $("#title-count");
    titleInput?.addEventListener("input", () => {
      state.draft.title = titleInput.value.trim();
      if (titleCount) titleCount.textContent = String(titleInput.value.length);
      saveLocalState();
      hydrateAnalysisHeadings();
    });
    $("#requirement-background")?.addEventListener("input", (event) => {
      state.draft.background = event.currentTarget.value.trim();
      saveLocalState();
    });
    $("#requirement-change")?.addEventListener("input", (event) => {
      state.draft.expectedChange = event.currentTarget.value.trim();
      saveLocalState();
    });
    $("#save-draft")?.addEventListener("click", handleDraftSave);
    $("#requirement-form")?.addEventListener("submit", handleRequirementSubmit);

    const fileInput = $("#file-input");
    $("#choose-file")?.addEventListener("click", () => fileInput?.click());
    fileInput?.addEventListener("change", () => {
      [...fileInput.files].forEach((file) =>
        addUploadedFile(file.name, `${Math.max(0.1, file.size / 1024 / 1024).toFixed(1)} MB · 正在安全检查`)
      );
    });
    $$("#file-list .file-item button").forEach((button) =>
      button.addEventListener("click", () => button.closest(".file-item")?.remove())
    );
    const dropzone = $("#dropzone");
    ["dragenter", "dragover"].forEach((name) =>
      dropzone?.addEventListener(name, (event) => {
        event.preventDefault();
        dropzone.style.borderColor = "#1769e0";
      })
    );
    ["dragleave", "drop"].forEach((name) =>
      dropzone?.addEventListener(name, (event) => {
        event.preventDefault();
        dropzone.style.borderColor = "";
      })
    );
    dropzone?.addEventListener("drop", (event) =>
      [...event.dataTransfer.files].forEach((file) => addUploadedFile(file.name))
    );
    dropzone?.addEventListener("keydown", (event) => {
      if (["Enter", " "].includes(event.key)) fileInput?.click();
    });

    $("#answer-form")?.addEventListener("submit", handleAnswerSubmit);

    $$(".edit-analysis").forEach((button) =>
      button.addEventListener("click", () => {
        const content = button.closest(".analysis-block")?.querySelector("[data-analysis-content]");
        if (!content) return;
        const editing = content.contentEditable === "true";
        content.contentEditable = editing ? "false" : "true";
        if (!editing) {
          content.focus();
          markAnalysisDirty();
        } else {
          const collected = collectAnalysisFromUI();
          Object.assign(state.analysis, collected);
          saveLocalState();
          syncAnalysisStatusUI();
        }
        iconRefresh();
      })
    );
    $$("[data-analysis-content]").forEach((node) =>
      node.addEventListener("input", () => {
        if (node.contentEditable === "true") markAnalysisDirty();
      })
    );

    $("#analysis-version")?.addEventListener("change", (event) => {
      const selectedVersion = Number(event.currentTarget.value);
      if (selectedVersion === Number(state.analysis.version)) {
        applyAnalysisToUI();
        return;
      }
      const snapshot = (state.analysis.history || []).find(
        (item) => Number(item.version) === selectedVersion
      );
      if (!snapshot) {
        applyAnalysisToUI();
        return;
      }
      state.analysis.business = snapshot.business;
      state.analysis.user = snapshot.user;
      state.analysis.functional = snapshot.functional;
      state.analysis.quality = snapshot.quality;
      state.analysis.completeness = snapshot.completeness;
      state.analysis.dirty = true;
      saveLocalState();
      applyAnalysisToUI(selectedVersion);
      showToast(`正在查看 v${selectedVersion}，确认提交前需重新分析`);
    });

    $("#confirm-analysis")?.addEventListener("click", handleConfirmAnalysisClick);
    $("#confirm-understanding")?.addEventListener("change", (event) => {
      const submit = $("#submit-analysis");
      if (submit) submit.disabled = !event.currentTarget.checked;
    });
    $("#submit-analysis")?.addEventListener("click", submitRequirement);
    $("#copy-receipt")?.addEventListener("click", async () => {
      const record = state.lastReceipt;
      if (!record) return;
      const summary = [
        `【需求已提交】${record.id}`,
        `需求标题：${record.title}`,
        `关联产品经理：${record.productManager}`,
        `提交时间：${formatDateTime(record.createdAt)}`,
        `当前状态：${record.status} · ${record.syncStatus}`,
      ].join("\n");
      try {
        await copyText(summary);
        const message = $("#receipt-message");
        if (message) message.textContent = "提交摘要已复制。";
      } catch (error) {
        const message = $("#receipt-message");
        if (message) message.textContent = error.message || "复制失败";
      }
    });
    $("#copy-receipt-link")?.addEventListener("click", async () => {
      const record = state.lastReceipt;
      if (!record) return;
      const message = $("#receipt-message");
      try {
        const url = buildShareUrl(record);
        await copyText(url);
        if (message) message.textContent = "分享链接已复制，可在新浏览器窗口回放该提交回执。";
      } catch (error) {
        if (message) message.textContent = error.message || "生成分享链接失败";
      }
    });
    $("#view-submitted-progress")?.addEventListener("click", () => {
      const record = state.lastReceipt;
      const dialog = $("#receipt-dialog");
      if (dialog?.open) dialog.close();
      if (record) {
        state.selectedRequirementId = record.id;
        renderProgress(record);
      }
      showScene("progress");
    });

    const progressContent = $("#progress-content");
    progressContent?.addEventListener("click", (event) => {
      const button = event.target.closest("#refresh-progress");
      if (!button) return;
      button.disabled = true;
      button.innerHTML = '<i data-lucide="loader-circle"></i>检查中';
      iconRefresh();
      window.setTimeout(() => {
        button.disabled = false;
        button.innerHTML = '<i data-lucide="refresh-cw"></i>检查外部同步';
        setSyncState(state.mode === "server" ? "本地记录已加载 · 外部系统未接入" : "静态记录已加载 · 外部系统未接入");
        showToast("当前版本未接入云效，已保留本地提交记录");
        iconRefresh();
      }, 550);
    });

    $("#toggle-full-analysis")?.addEventListener("click", () => {
      const content = $("#full-analysis");
      if (content) content.hidden = !content.hidden;
    });
    $("#assign-request")?.addEventListener("click", () => {
      const owner = $("#route-owner")?.value || "周远";
      const product = $("#route-product")?.value || "CRM 产品线";
      const message = $("#route-message");
      if (message) message.textContent = `已分派给 ${owner} · ${product}，钉钉表单跟进人已更新（演示）。`;
      showToast("人员路由完成，钉钉表单已更新（演示）");
    });

    $("#open-product-output")?.addEventListener("click", openProductOutput);
    $("#confirm-product-output")?.addEventListener("click", confirmProductOutput);

    $("#open-account-dialog")?.addEventListener("click", () => {
      const dialog = $("#account-dialog");
      if (dialog && !dialog.open) dialog.showModal();
    });
    $("#confirm-account")?.addEventListener("click", () => {
      const accountName = $("#new-account-name")?.value.trim();
      if (!accountName) {
        showToast("请填写登录账号");
        return;
      }
      const dialog = $("#account-dialog");
      if (dialog?.open) dialog.close();
      const message = $("#account-message");
      if (message) message.textContent = `账户 ${accountName} 已创建，首次登录需修改临时密码（演示）。`;
      showToast("账户已创建并绑定钉钉身份（演示）");
    });
    $("#import-accounts")?.addEventListener("click", () => {
      const dialog = $("#account-import-dialog");
      if (dialog && !dialog.open) dialog.showModal();
    });
    $("#confirm-account-import")?.addEventListener("click", () => {
      const dialog = $("#account-import-dialog");
      if (dialog?.open) dialog.close();
      const message = $("#account-message");
      if (message) message.textContent = "批量导入完成：成功 22 个，跳过冲突 2 个；失败明细已保留（演示）。";
      showToast("账户批量导入完成（演示）");
    });
    $$(".reset-account").forEach((button) =>
      button.addEventListener("click", () => showToast("临时密码已生成，将通过受控渠道交付（演示）"))
    );
    $$(".toggle-account").forEach((button) =>
      button.addEventListener("click", () => {
        const row = button.closest("tr");
        const statusCell = row?.querySelector("[data-account-status]");
        if (!row || !statusCell) return;
        const accountName = row.querySelector("td b")?.textContent || "账户";
        const isEnabled = row.dataset.accountState === "enabled";
        row.dataset.accountState = isEnabled ? "disabled" : "enabled";
        statusCell.replaceChildren(make("span", `status ${isEnabled ? "neutral" : "success"}`, isEnabled ? "已停用" : "已启用"));
        button.textContent = isEnabled ? "启用" : "停用";
        showToast(`账户 ${accountName} 已${isEnabled ? "停用" : "启用"}`);
      })
    );

    [$("#open-robot-dialog"), $("#edit-robot")].forEach((button) =>
      button?.addEventListener("click", () => {
        const dialog = $("#robot-dialog");
        if (dialog && !dialog.open) dialog.showModal();
      })
    );
    $("#test-robot")?.addEventListener("click", () => {
      const message = $("#robot-message");
      if (message) message.textContent = "测试消息发送成功 · 产品需求协同群 · 刚刚（演示）";
      showToast("机器人连通正常（演示）");
    });
    $("#confirm-robot")?.addEventListener("click", () => {
      const robotName = $("#robot-name")?.value.trim();
      if (!robotName) {
        showToast("请填写机器人名称");
        return;
      }
      const dialog = $("#robot-dialog");
      if (dialog?.open) dialog.close();
      const message = $("#robot-message");
      if (message) message.textContent = `机器人“${robotName}”配置已保存（演示）。`;
      showToast("机器人配置已保存（演示）");
    });

    $("#complete-handover")?.addEventListener("click", () => {
      const message = $("#handover-message");
      if (message) message.textContent = "人工接管已确认，四层分析已保存并进入后续流程（演示）。";
      showToast("人工接管记录已保存（演示）");
    });
    $("#retry-ai")?.addEventListener("click", (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      button.innerHTML = '<i data-lucide="loader-circle"></i>调用中';
      iconRefresh();
      window.setTimeout(() => {
        button.disabled = false;
        button.innerHTML = '<i data-lucide="refresh-cw"></i>重新调用';
        showToast("当前版本未接入真实模型，可继续人工接管");
        iconRefresh();
      }, 700);
    });

    $("#preview-import")?.addEventListener("click", () => {
      const preview = $("#import-preview");
      if (preview) preview.hidden = false;
      showToast("演示文件预校验完成");
    });
    $("#confirm-import")?.addEventListener("click", () => {
      const message = $("#import-message");
      if (message) message.textContent = "导入完成：成功 268 条，跳过重复 7 条，失败 11 条可下载修正（演示）。";
      showToast("历史需求导入完成（演示）");
    });
    $("#request-access")?.addEventListener("click", () => {
      const message = $("#access-message");
      if (message) message.textContent = "访问申请已提交，处理结果将通过钉钉通知（演示）。";
    });
  };

  const resolveInitialScene = (sharedRecord) => {
    const hash = window.location.hash.slice(1);
    if (sharedRecord) return "progress";
    if (sceneMeta[hash]) return hash;
    const requirementId = new URLSearchParams(window.location.search).get("requirement");
    if (requirementId) return "progress";
    return "login";
  };

  const init = async () => {
    loadLocalState();
    hydrateDraftFields();
    renderRequests();
    renderSampleProgress();
    renderClarifyConversation();
    bindCommonSceneEvents();
    bindPortalEvents();
    applyAnalysisToUI();

    const sharedRecord = loadSharedReceiptFromUrl();
    const initialScene = resolveInitialScene(sharedRecord);
    showScene(initialScene, false);
    if (sharedRecord) {
      renderProgress(sharedRecord);
      showScene("progress", false);
    }

    await detectRuntimeMode();
    if (sharedRecord && !state.requirements.some((item) => item.id === sharedRecord.id)) {
      state.requirements.unshift(sharedRecord);
    }
    renderRequests();
    if (sharedRecord) {
      renderProgress(sharedRecord);
      showScene("progress", false);
    }
    await handleRequirementQueryParam();
    updateLoginView();
    iconRefresh();
  };

  document.addEventListener("DOMContentLoaded", init);
})();
