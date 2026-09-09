const sceneMeta = {
  login: {
    kicker: "公共场景 · 身份认证",
    title: "账号登录与钉钉身份绑定",
    subtitle: "独立账号密码登录，成功后加载钉钉通讯录中的部门、岗位和授权业务背景。",
    viewport: "访客视角",
    noteTitle: "账号登录",
    focus: "确认独立登录与钉钉身份上下文的边界。",
    notes: [
      "登录页仅使用本地账号密码，不提供钉钉单点登录或自助注册。",
      "账号由管理员创建或批量导入，并与唯一钉钉用户绑定；绑定信息来自通讯录同步。",
      "登录成功后才加载部门、岗位和授权知识范围，前端不保存钉钉或 OpenAI 密钥。",
      "忘记密码进入管理员或受控重置流程；重置后现有登录会话失效。",
      "连续登录失败需限流或临时锁定，具体阈值在规格阶段确定。"
    ]
  },
  requests: {
    kicker: "业务人员 · 默认状态",
    title: "工作台集中展示待办与需求进度",
    subtitle: "业务人员优先看到需要自己继续处理的 AI 补充和分析确认事项。",
    viewport: "业务人员 · 李娜",
    noteTitle: "我的需求",
    focus: "确认业务人员是否能快速找到下一步动作。",
    notes: [
      "顶部指标只统计当前登录人有权查看的需求，数据来自本站需求与状态记录。",
      "“待我处理”包含 AI 补充和分析确认，点击状态可直接进入对应节点。",
      "列表状态使用业务语言，不直接照搬云效研发状态；原始状态在详情中保留。",
      "点击“提交新需求”进入轻量需求录入并选择关联产品经理；点击行或末列箭头进入对应详情。",
      "没有需求时展示空状态和提交入口，不展示其他同事的数据。"
    ]
  },
  create: {
    kicker: "业务人员 · 需求录入",
    title: "轻量提交与关联产品经理选择",
    subtitle: "用户描述标题、背景和预期变化，并选择一名关联产品经理接收客户诉求创建通知。",
    viewport: "业务人员 · 李娜",
    noteTitle: "提交需求",
    focus: "确认信息采集是否足够轻量，文件授权是否清楚。",
    notes: [
      "标题、背景、预期变化和关联产品经理为首次分析必填项；产品大师后续通过 5W2H 补齐缺口。",
      "关联产品经理从已同步且有效的产品经理账户中选择，客户诉求创建成功后只通知该人员。",
      "正式提交前可修改关联产品经理且不触发四层分析重跑；正式提交时锁定选择快照，之后通过人员路由调整。",
      "右侧用户背景来自钉钉通讯录与授权知识库，只读展示，业务人员不能在此修改身份。",
      "文件先完成类型、大小、安全与权限检查，再解析；解析状态和失败原因必须可见。",
      "勾选授权后，系统只向 OpenAI 发送本次分析必要的文件内容；取消授权时文件仍可保存但不参与 AI 分析。",
      "保存草稿不触发审批；“开始 AI 分析”真实调用产品大师并创建可恢复的会话。"
    ]
  },
  clarify: {
    kicker: "业务人员 · 产品大师会话",
    title: "一次集中追问 3 至 5 个关键问题",
    subtitle: "产品大师根据提交人角色、业务知识和已回答内容动态判断下一轮问题。",
    viewport: "业务人员 · 李娜",
    noteTitle: "AI 澄清",
    focus: "确认追问节奏、信息来源和中途退出规则。",
    notes: [
      "对话区明确标识“产品大师”及 Skill 版本，不能使用普通模型静默替代。",
      "每轮优先询问会改变范围、数据、权限、安全或验收的 3 至 5 个问题。",
      "知识引用与岗位背景作为来源标签展示；AI 推断不得伪装成已确认事实。",
      "右侧完整度按 5W2H 展示缺口，关键缺口未补齐时不能进入正式提交。",
      "问答实时保存，用户可以离开页面后继续；重复点击提交不得创建重复分析任务。"
    ]
  },
  analysis: {
    kicker: "业务人员 · 分析确认",
    title: "四层需求分析实时修订与版本确认",
    subtitle: "业务需求、用户需求、功能需求和非功能需求分别展示来源，可修改并触发新版本。",
    viewport: "业务人员 · 李娜",
    noteTitle: "四层分析",
    focus: "确认编辑、重新分析与正式提交门禁。",
    notes: [
      "四层分析是面向业务人员的最终 AI 产物，一期不自动扩展成 PRD、排期或优先级结论。",
      "每层显示信息来源和事实性质；用户点击铅笔可编辑，修改后旧确认立即失效。",
      "重新分析只接受与当前输入版本匹配的结果，旧任务完成后不得覆盖最新内容。",
      "点击“确认分析并提交”前需再次确认四层内容和关联产品经理；正式提交后创建云效“客户诉求”，成功后由配置的钉钉机器人通知所选人员。",
      "未完成产品大师分析且未由产品经理人工接管时，正式提交按钮必须禁用。"
    ]
  },
  progress: {
    kicker: "业务人员 · 需求详情",
    title: "业务视角查看云效关联与通知进度",
    subtitle: "同一时间线串联业务提交、客户诉求创建、产品需求关联、上线及机器人通知结果。",
    viewport: "业务人员 · 李娜",
    noteTitle: "进度查询",
    focus: "确认状态来源、更新时间和异常是否足够透明。",
    notes: [
      "时间线优先展示业务可理解的阶段，并在云效来源节点标明同步时间。",
      "正式提交后自动创建云效“客户诉求”，创建成功后通过配置的钉钉机器人通知业务选择的关联产品经理。",
      "产品经理输出并关联“产品类型需求”后，网站更新钉钉“需求收集”表并通知原提交人。",
      "需求上线后再次通过配置的钉钉机器人通知原提交人。",
      "手动同步需防重复请求；失败时保留上次成功时间并明确显示“同步异常”。",
      "通知失败保留记录和重试入口，不回滚云效创建、关联或上线状态。"
    ]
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
      "产品经理可查看四层分析和知识引用，仅用于判断应由谁跟进。",
      "业务选择的关联产品经理作为默认跟进人；产品经理可根据实际分工调整跟进产品经理和所属产品线，并记录路由说明。",
      "确认分派后更新产品需求池跟进人，并同步钉钉表单中的“跟进人”字段。",
      "人员路由不单独发送消息；业务选择的关联产品经理已在客户诉求创建成功节点收到机器人通知。"
    ]
  },
  pool: {
    kicker: "产品经理 · 输出与关联",
    title: "产品经理输出并关联产品类型需求",
    subtitle: "产品经理在云效输出“产品类型需求”，回填本站完成关联并通知原提交人。",
    viewport: "产品经理 · 周远",
    noteTitle: "产品需求池",
    focus: "确认云效两类工作项的职责边界与异常处理。",
    notes: [
      "待输出列表展示四层分析完整度、云效“客户诉求”创建结果和当前关联状态。",
      "系统自动创建云效“客户诉求”，但不自动创建“产品类型需求”，后者由产品经理在云效输出。",
      "产品经理补充产品需求说明并录入“产品类型需求”编号或链接，不设置审核通过或拒绝动作。",
      "网站校验工作项并更新钉钉“需求收集”表，成功后通过配置的机器人通知原提交人。",
      "表单回写或通知失败时保留异常记录，向有权限的产品经理提供重试入口。"
    ]
  },
  handover: {
    kicker: "产品经理 · AI 异常兜底",
    title: "产品大师连续失败后的人工接管",
    subtitle: "业务数据不丢失、不静默降级，产品经理补齐四层分析后可继续流程。",
    viewport: "产品经理 · 周远",
    noteTitle: "AI 异常接管",
    focus: "确认强制调用与业务可用性之间的兜底边界。",
    notes: [
      "系统必须先真实调用产品大师并达到配置失败上限，才开放人工接管入口。",
      "失败页保留原始需求、全部问答、附件解析和知识引用，产品经理无需重新收集。",
      "人工四层分析必须全部填写，并显式标记“人工接管”，不能冒充 AI 结果。",
      "接管记录包含接管人、原因、时间、内容差异和后续提交结果，供审计追溯。",
      "“重新调用”与“人工接管”互斥执行，重复操作必须通过任务幂等控制。"
    ]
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
      "系统角色支持业务人员、产品经理和系统管理员；一期没有部门负责人审核角色。",
      "停用账号后禁止新登录，历史需求、路由和操作记录继续保留。",
      "密码重置生成临时凭证，首次登录强制修改；凭证不得显示在审计日志中。"
    ]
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
      "发送前根据需求快照读取关联产品经理，并校验其钉钉身份、在职状态和产品经理角色。",
      "机器人实例、事件规则、接收对象和消息模板均由系统管理员配置并记录变更。",
      "一期只启用钉钉群机器人；通知引擎通过统一适配接口支持后续扩展其他机器人。",
      "通知使用业务事件幂等键防重复发送；失败不改变业务状态，并进入可重试记录。"
    ]
  },
  import: {
    kicker: "系统管理员 · 历史数据",
    title: "批量导入先校验、再落库",
    subtitle: "历史需求在导入前完成字段映射、提交人匹配、去重和状态转换检查。",
    viewport: "系统管理员 · 孙琦",
    noteTitle: "批量导入",
    focus: "确认错误隔离、去重和导入结果是否可审计。",
    notes: [
      "导入模板和可选来源在规格阶段确定；原型展示 Excel/CSV 的通用处理方式。",
      "预校验不写主数据，逐行展示提交人未匹配、必填缺失和重复记录等结果。",
      "默认只导入通过校验的记录，失败行可下载修正后再次导入。",
      "去重优先使用稳定外部标识；没有标识时的组合规则仍需在 Gate 3 前确认。",
      "导入任务记录操作者、原文件、处理统计、失败原因和每行结果。"
    ]
  },
  forbidden: {
    kicker: "公共异常 · 权限拦截",
    title: "无权访问时不泄露需求摘要",
    subtitle: "权限校验失败只展示通用说明，不返回需求标题、AI 会话或附件信息。",
    viewport: "业务人员 · 李娜",
    noteTitle: "无权限",
    focus: "确认越权时的展示边界和申请访问路径。",
    notes: [
      "后端必须在返回需求内容前完成权限校验，不能只依靠前端隐藏。",
      "无权限页面不透露需求标题、提交人、部门、AI 对话和附件元数据。",
      "点击“返回工作台”回到当前用户有权访问的列表。",
      "申请访问只创建权限申请，不自动授予权限；结果通过钉钉通知申请人。",
      "页面打开后权限被撤回时，下一次读取立即失效并清除当前内容。"
    ]
  }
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
  forbidden: ["李", "李娜", "业务人员", "权限提示"]
};

const iconRefresh = () => {
  if (window.lucide) window.lucide.createIcons();
};

const renderNotes = (scene) => {
  const meta = sceneMeta[scene];
  document.querySelector("#stage-kicker").textContent = meta.kicker;
  document.querySelector("#stage-title").textContent = meta.title;
  document.querySelector("#stage-subtitle").textContent = meta.subtitle;
  document.querySelector("#viewport-label").textContent = meta.viewport;
  document.querySelector("#note-title").textContent = meta.noteTitle;
  document.querySelector("#review-focus").textContent = meta.focus;
  const list = document.querySelector("#note-list");
  list.replaceChildren(...meta.notes.map((note) => {
    const item = document.createElement("li");
    item.textContent = note;
    return item;
  }));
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
  document.querySelectorAll(".scene-button").forEach((button) => button.classList.toggle("active", button.dataset.scene === scene));
  document.querySelectorAll("[data-panel]").forEach((panel) => panel.classList.toggle("active", panel.dataset.panel === scene));

  const appShell = document.querySelector("#app-shell");
  appShell.hidden = scene === "login";
  document.querySelector("[data-panel='login']").classList.toggle("active", scene === "login");

  if (scene !== "login") {
    const profile = profileByScene[scene];
    document.querySelector("#profile-avatar").textContent = profile[0];
    document.querySelector("#profile-name").textContent = profile[1];
    document.querySelector("#profile-role").textContent = profile[2];
    document.querySelector("#app-context-label").textContent = profile[3];
    const navTarget = navTargetForScene(scene);
    document.querySelectorAll("[data-app-target]").forEach((button) => button.classList.toggle("active", button.dataset.appTarget === navTarget));
  }

  renderNotes(scene);
  window.history.replaceState(null, "", `#${scene}`);
  if (shouldScroll) document.querySelector("#prototype-main").scrollIntoView({ behavior: "smooth", block: "start" });
  iconRefresh();
};

const showToast = (message) => {
  const toast = document.querySelector("#toast");
  toast.querySelector("span").textContent = message;
  toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove("show"), 2600);
};

const addUploadedFile = (name, detail = "1.1 MB · 正在安全检查") => {
  const fileList = document.querySelector("#file-list");
  const item = document.createElement("div");
  const extension = (name.split(".").pop() || "FILE").slice(0, 4).toUpperCase();
  const typeClass = /png|jpg|jpeg/i.test(extension) ? "img" : /xls|csv/i.test(extension) ? "xls" : "pdf";
  item.className = "file-item";
  item.innerHTML = `<span class="file-icon ${typeClass}">${extension}</span><span><b></b><small></small></span><span class="file-state success"><i data-lucide="loader-circle"></i>解析中</span><button class="icon-button" type="button" title="删除文件" aria-label="删除文件"><i data-lucide="trash-2"></i></button>`;
  item.querySelector("b").textContent = name;
  item.querySelector("small").textContent = detail;
  item.querySelector("button").addEventListener("click", () => item.remove());
  fileList.append(item);
  iconRefresh();
  window.setTimeout(() => {
    const state = item.querySelector(".file-state");
    state.innerHTML = '<i data-lucide="circle-check"></i>可用于分析';
    item.querySelector("small").textContent = "已通过安全检查 · 已解析";
    iconRefresh();
  }, 900);
};

document.addEventListener("DOMContentLoaded", () => {
  iconRefresh();
  let analysisDirty = false;
  const relatedProductManagerSelect = document.querySelector("#related-product-manager");

  const syncRelatedProductManager = () => {
    const manager = relatedProductManagerSelect.value;
    if (!manager) return;
    ["#analysis-product-manager", "#analysis-dialog-product-manager", "#progress-notified-manager", "#route-selected-product-manager"].forEach((selector) => {
      document.querySelector(selector).textContent = manager;
    });
    const routeOwner = document.querySelector("#route-owner");
    if ([...routeOwner.options].some((option) => option.value === manager)) routeOwner.value = manager;
  };
  relatedProductManagerSelect.addEventListener("change", syncRelatedProductManager);
  syncRelatedProductManager();

  document.querySelectorAll(".scene-button").forEach((button) => button.addEventListener("click", () => showScene(button.dataset.scene)));
  document.querySelectorAll("[data-app-target], [data-go]").forEach((button) => button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    showScene(button.dataset.appTarget || button.dataset.go);
  }));
  document.querySelectorAll("tr[data-go]").forEach((row) => row.addEventListener("click", () => showScene(row.dataset.go)));

  const initialScene = window.location.hash.slice(1);
  showScene(sceneMeta[initialScene] ? initialScene : "login", false);

  document.querySelector("#toggle-password").addEventListener("click", () => {
    const password = document.querySelector("#login-password");
    password.type = password.type === "password" ? "text" : "password";
  });
  document.querySelector("#forgot-password").addEventListener("click", () => {
    document.querySelector("#login-message").textContent = "已提交密码重置申请，管理员将通过钉钉联系你。";
  });
  document.querySelector("#login-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const message = document.querySelector("#login-message");
    message.textContent = "身份校验成功，正在加载钉钉用户背景...";
    window.setTimeout(() => showScene("requests"), 650);
  });

  document.querySelectorAll(".segmented button").forEach((button) => button.addEventListener("click", () => {
    button.parentElement.querySelectorAll("button").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
  }));

  const fileInput = document.querySelector("#file-input");
  document.querySelector("#choose-file").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => [...fileInput.files].forEach((file) => addUploadedFile(file.name, `${Math.max(0.1, file.size / 1024 / 1024).toFixed(1)} MB · 正在安全检查`)));
  document.querySelectorAll("#file-list .file-item button").forEach((button) => button.addEventListener("click", () => button.closest(".file-item").remove()));
  const dropzone = document.querySelector("#dropzone");
  ["dragenter", "dragover"].forEach((name) => dropzone.addEventListener(name, (event) => {
    event.preventDefault();
    dropzone.style.borderColor = "#1769e0";
  }));
  ["dragleave", "drop"].forEach((name) => dropzone.addEventListener(name, (event) => {
    event.preventDefault();
    dropzone.style.borderColor = "";
  }));
  dropzone.addEventListener("drop", (event) => [...event.dataTransfer.files].forEach((file) => addUploadedFile(file.name)));
  dropzone.addEventListener("keydown", (event) => {
    if (["Enter", " "].includes(event.key)) fileInput.click();
  });

  const title = document.querySelector("#requirement-title");
  const titleCount = document.querySelector("#title-count");
  titleCount.textContent = title.value.length;
  title.addEventListener("input", () => { titleCount.textContent = title.value.length; });
  document.querySelector("#save-draft").addEventListener("click", () => {
    document.querySelector("#draft-message").textContent = "草稿已保存 · 10:26";
    showToast("草稿已保存");
  });
  document.querySelector("#requirement-form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!relatedProductManagerSelect.value) {
      document.querySelector("#draft-message").textContent = "请选择关联产品经理后再开始 AI 分析。";
      relatedProductManagerSelect.focus();
      return;
    }
    if (!document.querySelector("#ai-consent").checked && document.querySelector("#file-list").children.length) {
      document.querySelector("#draft-message").textContent = "请确认文件 AI 处理授权，或删除附件后继续。";
      return;
    }
    syncRelatedProductManager();
    document.querySelector("#draft-message").textContent = `正在创建产品大师会话，关联产品经理：${relatedProductManagerSelect.value}...`;
    window.setTimeout(() => showScene("clarify"), 650);
  });

  document.querySelector("#answer-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const answer = document.querySelector("#answer-text");
    if (!answer.value.trim()) return;
    const conversation = document.querySelector("#conversation");
    const userMessage = document.createElement("div");
    userMessage.className = "message user-message";
    userMessage.innerHTML = '<span class="avatar">李</span><div><small>你 · 刚刚</small><p></p></div>';
    userMessage.querySelector("p").textContent = answer.value.trim();
    conversation.append(userMessage);
    answer.value = "";
    const aiMessage = document.createElement("div");
    aiMessage.className = "message ai-message";
    aiMessage.innerHTML = '<span class="ai-avatar"><i data-lucide="sparkles"></i></span><div><small>产品大师 · 正在分析</small><p>已收到。关键信息已经齐备，正在结合 3 条授权知识生成四层需求分析...</p></div>';
    conversation.append(aiMessage);
    document.querySelector("#completeness-score").textContent = "94%";
    conversation.scrollTop = conversation.scrollHeight;
    iconRefresh();
    window.setTimeout(() => showScene("analysis"), 1100);
  });

  document.querySelectorAll(".edit-analysis").forEach((button) => button.addEventListener("click", () => {
    const content = button.closest(".analysis-block").querySelector("[data-analysis-content]");
    const editing = content.contentEditable === "true";
    content.contentEditable = editing ? "false" : "true";
    if (!editing) {
      content.focus();
      analysisDirty = true;
      document.querySelector("#analysis-save-state").textContent = "正在编辑 · 旧确认已失效";
      document.querySelector("#confirm-analysis").innerHTML = '<i data-lucide="sparkles"></i>重新分析后确认';
      document.querySelector("#analysis-alert").innerHTML = '<span><i data-lucide="triangle-alert"></i><b>内容已修改</b> · 需要基于最新版本重新分析</span><small>旧版本仍可追溯</small>';
      document.querySelector("#analysis-alert").style.background = "#fff4df";
      document.querySelector("#analysis-alert").style.borderLeftColor = "#a76004";
    } else {
      document.querySelector("#analysis-save-state").textContent = "修改已保存为草稿 · 等待重新分析";
    }
    iconRefresh();
  }));

  const analysisDialog = document.querySelector("#analysis-dialog");
  document.querySelector("#confirm-analysis").addEventListener("click", () => {
    if (!analysisDirty) {
      analysisDialog.showModal();
      return;
    }
    const button = document.querySelector("#confirm-analysis");
    button.disabled = true;
    button.innerHTML = '<i data-lucide="loader-circle"></i>产品大师重新分析中';
    iconRefresh();
    window.setTimeout(() => {
      analysisDirty = false;
      button.disabled = false;
      button.innerHTML = '<i data-lucide="check"></i>确认分析并提交';
      document.querySelector("#analysis-save-state").textContent = "已基于最新内容生成 v4 · 所有内容已保存";
      document.querySelector("#analysis-version").insertAdjacentHTML("afterbegin", "<option>v4 · 当前</option>");
      document.querySelector("#analysis-version").selectedIndex = 0;
      document.querySelector("#analysis-alert").innerHTML = '<span><i data-lucide="badge-check"></i><b>信息完整度 95%</b> · 产品大师已基于最新内容完成分析</span><small>新版本 v4 · 刚刚更新</small>';
      document.querySelector("#analysis-alert").style.background = "";
      document.querySelector("#analysis-alert").style.borderLeftColor = "";
      showToast("产品大师已生成分析版本 v4");
      iconRefresh();
    }, 900);
  });
  const analysisConsent = document.querySelector("#analysis-dialog input[type='checkbox']");
  analysisConsent.addEventListener("change", () => { document.querySelector("#analysis-dialog .primary-button").disabled = !analysisConsent.checked; });
  document.querySelector("#analysis-dialog .primary-button").addEventListener("click", () => {
    analysisDialog.close();
    showToast(`需求已提交，客户诉求创建后将通知${relatedProductManagerSelect.value || "关联产品经理"}`);
  });

  document.querySelector("#refresh-progress").addEventListener("click", (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    button.innerHTML = '<i data-lucide="loader-circle"></i>同步中';
    iconRefresh();
    window.setTimeout(() => {
      button.disabled = false;
      button.innerHTML = '<i data-lucide="refresh-cw"></i>同步云效进度';
      document.querySelector("#sync-state").innerHTML = '<i data-lucide="refresh-cw"></i>云效已同步 · 刚刚';
      showToast("云效进度已更新");
      iconRefresh();
    }, 850);
  });

  document.querySelector("#toggle-full-analysis").addEventListener("click", () => {
    const content = document.querySelector("#full-analysis");
    content.hidden = !content.hidden;
  });
  document.querySelector("#assign-request").addEventListener("click", () => {
    const owner = document.querySelector("#route-owner").value;
    const product = document.querySelector("#route-product").value;
    document.querySelector("#route-message").textContent = `已分派给 ${owner} · ${product}，钉钉表单跟进人已更新。`;
    showToast("人员路由完成，钉钉表单已更新");
  });

  const productOutputDialog = document.querySelector("#product-output-dialog");
  const accountDialog = document.querySelector("#account-dialog");
  const accountImportDialog = document.querySelector("#account-import-dialog");
  const robotDialog = document.querySelector("#robot-dialog");
  document.querySelector("#open-product-output").addEventListener("click", () => productOutputDialog.showModal());
  document.querySelector("#confirm-product-output").addEventListener("click", () => {
    const demandSummary = document.querySelector("#product-demand-summary").value.trim();
    const workItem = document.querySelector("#product-work-item").value.trim();
    if (!demandSummary || !workItem) {
      document.querySelector("#product-output-message").textContent = "请填写产品需求说明和产品类型需求编号或链接。";
      return;
    }
    const statusCell = document.querySelector("#link-status-cell");
    const link = document.createElement("a");
    const linkIcon = document.createElement("i");
    const syncState = document.createElement("small");
    link.className = "system-link";
    link.href = "#";
    link.textContent = `${workItem} `;
    linkIcon.dataset.lucide = "external-link";
    syncState.textContent = "已关联 · 已通知李娜";
    link.append(linkIcon);
    statusCell.replaceChildren(link, syncState);
    document.querySelector("#product-progress-cell").textContent = "方案评审中";
    const outputButton = document.querySelector("#open-product-output");
    outputButton.className = "secondary-button compact";
    outputButton.textContent = "查看";
    productOutputDialog.close();
    showToast("产品需求已关联，机器人已通知李娜");
    iconRefresh();
  });
  document.querySelector("#open-account-dialog").addEventListener("click", () => accountDialog.showModal());
  document.querySelector("#confirm-account").addEventListener("click", () => {
    const accountName = document.querySelector("#new-account-name").value.trim();
    if (!accountName) {
      showToast("请填写登录账号");
      return;
    }
    accountDialog.close();
    document.querySelector("#account-message").textContent = `账户 ${accountName} 已创建，首次登录需修改临时密码。`;
    showToast("账户已创建并绑定钉钉身份");
  });
  document.querySelector("#import-accounts").addEventListener("click", () => accountImportDialog.showModal());
  document.querySelector("#confirm-account-import").addEventListener("click", () => {
    accountImportDialog.close();
    document.querySelector("#account-message").textContent = "批量导入完成：成功 22 个，跳过冲突 2 个；失败明细已保留。";
    showToast("账户批量导入完成");
  });
  document.querySelectorAll(".reset-account").forEach((button) => button.addEventListener("click", () => showToast("临时密码已生成，将通过受控渠道交付")));
  document.querySelectorAll(".toggle-account").forEach((button) => button.addEventListener("click", () => {
    const row = button.closest("tr");
    const statusCell = row.querySelector("[data-account-status]");
    const accountName = row.querySelector("td b").textContent;
    const isEnabled = row.dataset.accountState === "enabled";
    const status = document.createElement("span");
    row.dataset.accountState = isEnabled ? "disabled" : "enabled";
    status.className = `status ${isEnabled ? "neutral" : "success"}`;
    status.textContent = isEnabled ? "已停用" : "已启用";
    statusCell.replaceChildren(status);
    button.textContent = isEnabled ? "启用" : "停用";
    showToast(`账户 ${accountName} 已${isEnabled ? "停用" : "启用"}`);
  }));
  document.querySelectorAll("#open-robot-dialog, #edit-robot").forEach((button) => button.addEventListener("click", () => robotDialog.showModal()));
  document.querySelector("#test-robot").addEventListener("click", () => {
    document.querySelector("#robot-message").textContent = "测试消息发送成功 · 产品需求协同群 · 刚刚";
    showToast("机器人连通正常");
  });
  document.querySelector("#confirm-robot").addEventListener("click", () => {
    const robotName = document.querySelector("#robot-name").value.trim();
    if (!robotName) {
      showToast("请填写机器人名称");
      return;
    }
    robotDialog.close();
    document.querySelector("#robot-message").textContent = `机器人“${robotName}”配置已保存。`;
    showToast("机器人配置已保存");
  });
  document.querySelector("#complete-handover").addEventListener("click", () => {
    document.querySelector("#handover-message").textContent = "人工接管已确认，四层分析已保存并进入后续流程。";
    showToast("人工接管记录已保存");
  });
  document.querySelector("#retry-ai").addEventListener("click", (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    button.innerHTML = '<i data-lucide="loader-circle"></i>调用中';
    iconRefresh();
    window.setTimeout(() => {
      button.disabled = false;
      button.innerHTML = '<i data-lucide="refresh-cw"></i>重新调用';
      showToast("调用仍超时，可继续人工接管");
      iconRefresh();
    }, 900);
  });

  document.querySelector("#preview-import").addEventListener("click", () => {
    document.querySelector("#import-preview").hidden = false;
    showToast("演示文件预校验完成");
  });
  document.querySelector("#confirm-import").addEventListener("click", () => {
    document.querySelector("#import-message").textContent = "导入完成：成功 268 条，跳过重复 7 条，失败 11 条可下载修正。";
    showToast("历史需求导入完成");
  });
  document.querySelector("#request-access").addEventListener("click", () => {
    document.querySelector("#access-message").textContent = "访问申请已提交，处理结果将通过钉钉通知。";
  });

  document.querySelectorAll("[data-close-dialog]").forEach((button) => button.addEventListener("click", () => document.querySelector(`#${button.dataset.closeDialog}`).close()));
});
