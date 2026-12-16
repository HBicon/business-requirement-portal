import assert from "node:assert/strict";
import test from "node:test";

import { startPortalServer } from "../server.mjs";

const validPayload = {
  title: "业务需求智能提交平台接入授权登录与提交闭环",
  background:
    "当前原型页面只能演示分析确认，登录会话与正式提交状态无法持久化，业务人员无法在一次访问中完成可核验的需求提交。",
  expectedChange:
    "补齐登录校验、四层分析确认、正式提交回执和进度查询，并支持公司授权访问与分享回执回放。",
  productManager: "周远",
  analysis: {
    business: "让业务人员能够从分析确认走到正式提交，并获得可追溯的需求编号和提交回执。",
    user: "业务人员需要登录后确认当前分析版本，提交后能立即查看状态与后续进度。",
    functional: "支持会话登录、分析版本持久化、幂等正式提交、提交回执、我的需求列表和进度查询。",
    quality: "服务端必须校验会话和字段，重复提交保持幂等，页面与日志不得暴露任何凭证。",
    version: 4,
    completeness: 96,
  },
  consent: true,
};

const login = async (baseUrl, account = "li.na", password = "prototype") => {
  const response = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ account, password }),
  });
  const cookie = response.headers.get("set-cookie")?.split(";")[0] || "";
  return { response, cookie };
};

test("静态入口与前端资源可按相对路径加载", async () => {
  const app = await startPortalServer({ port: 0, dbPath: ":memory:" });
  try {
    const baseUrl = `http://127.0.0.1:${app.port}`;
    const indexResponse = await fetch(`${baseUrl}/`);
    assert.equal(indexResponse.status, 200);
    const html = await indexResponse.text();
    assert.match(html, /<meta name="portal-runtime" content="server">/);
    assert.match(html, /\.\.\/assets\/prototype\.css/);
    assert.match(html, /\.\.\/assets\/lucide\.min\.js/);
    assert.doesNotMatch(html, /unpkg\.com/);

    const scriptResponse = await fetch(`${baseUrl}/assets/prototype.js`);
    assert.equal(scriptResponse.status, 200);
    assert.match(scriptResponse.headers.get("content-type") || "", /javascript/);
    const assetBody = await scriptResponse.text();
    assert.match(assetBody, /requirement-portal:v2/);

    const missingResponse = await fetch(`${baseUrl}/assets/not-found.js`);
    assert.equal(missingResponse.status, 404);

    const health = await fetch(`${baseUrl}/api/health`).then((response) => response.json());
    assert.equal(health.ok, true);
    assert.equal(health.mode, "server");
  } finally {
    await app.close();
  }
});

test("登录会话、错误密码和受保护接口按预期工作", async () => {
  const app = await startPortalServer({ port: 0, dbPath: ":memory:" });
  try {
    const baseUrl = `http://127.0.0.1:${app.port}`;
    const anonymous = await fetch(`${baseUrl}/api/session`).then((response) => response.json());
    assert.equal(anonymous.authenticated, false);

    const wrong = await login(baseUrl, "li.na", "wrong-password");
    assert.equal(wrong.response.status, 401);

    const unauthenticatedSubmit = await fetch(`${baseUrl}/api/requirements`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": "unauth-test-0001" },
      body: JSON.stringify(validPayload),
    });
    assert.equal(unauthenticatedSubmit.status, 401);

    const success = await login(baseUrl);
    assert.equal(success.response.status, 200);
    const user = (await success.response.json()).user;
    assert.equal(user.name, "李娜");

    const authenticated = await fetch(`${baseUrl}/api/session`, {
      headers: { Cookie: success.cookie },
    }).then((response) => response.json());
    assert.equal(authenticated.authenticated, true);
    assert.equal(authenticated.user.account, "li.na");

    const logout = await fetch(`${baseUrl}/api/logout`, {
      method: "POST",
      headers: { Cookie: success.cookie },
    });
    assert.equal(logout.status, 200);

    const afterLogout = await fetch(`${baseUrl}/api/requirements`, {
      headers: { Cookie: success.cookie },
    });
    assert.equal(afterLogout.status, 401);
  } finally {
    await app.close();
  }
});

test("正式提交支持服务端校验、幂等、持久化查询与越权来源拦截", async () => {
  const app = await startPortalServer({ port: 0, dbPath: ":memory:" });
  try {
    const baseUrl = `http://127.0.0.1:${app.port}`;
    const { cookie } = await login(baseUrl);

    const invalidResponse = await fetch(`${baseUrl}/api/requirements`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
        "Idempotency-Key": "validation-test-0001",
      },
      body: JSON.stringify({ ...validPayload, title: "" }),
    });
    assert.equal(invalidResponse.status, 400);
    const invalidBody = await invalidResponse.json();
    assert.match(invalidBody.error, /需求标题/);

    const missingKey = await fetch(`${baseUrl}/api/requirements`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify(validPayload),
    });
    assert.equal(missingKey.status, 400);

    const crossOrigin = await fetch(`${baseUrl}/api/requirements`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
        "Idempotency-Key": "origin-test-0001",
        Origin: "https://evil.example",
      },
      body: JSON.stringify(validPayload),
    });
    assert.equal(crossOrigin.status, 403);

    const first = await fetch(`${baseUrl}/api/requirements`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
        "Idempotency-Key": "idempotency-test-0001",
      },
      body: JSON.stringify(validPayload),
    });
    assert.equal(first.status, 201);
    const firstResult = await first.json();
    assert.equal(firstResult.created, true);
    assert.match(firstResult.requirement.id, /^REQ-\d{8}-001$/);
    assert.equal(firstResult.requirement.productManager, "周远");
    assert.equal(firstResult.requirement.syncStatus, "未接入外部系统");
    assert.equal(firstResult.requirement.timeline[0].state, "done");

    const repeat = await fetch(`${baseUrl}/api/requirements`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
        "Idempotency-Key": "idempotency-test-0001",
      },
      body: JSON.stringify(validPayload),
    });
    assert.equal(repeat.status, 200);
    const repeatResult = await repeat.json();
    assert.equal(repeatResult.created, false);
    assert.equal(repeatResult.requirement.id, firstResult.requirement.id);

    const second = await fetch(`${baseUrl}/api/requirements`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
        "Idempotency-Key": "idempotency-test-0002",
      },
      body: JSON.stringify({ ...validPayload, title: `${validPayload.title}（第二版）` }),
    });
    assert.equal(second.status, 201);
    const secondResult = await second.json();
    assert.notEqual(secondResult.requirement.id, firstResult.requirement.id);

    const listResponse = await fetch(`${baseUrl}/api/requirements`, {
      headers: { Cookie: cookie },
    });
    assert.equal(listResponse.status, 200);
    const listBody = await listResponse.json();
    assert.equal(listBody.requirements.length, 2);

    const detail = await fetch(`${baseUrl}/api/requirements/${firstResult.requirement.id}`, {
      headers: { Cookie: cookie },
    });
    assert.equal(detail.status, 200);
    const detailBody = await detail.json();
    assert.equal(detailBody.requirement.title, validPayload.title);
  } finally {
    await app.close();
  }
});

test("需求查询按业务人员、产品经理和系统管理员角色限制访问范围", async () => {
  const app = await startPortalServer({ port: 0, dbPath: ":memory:" });
  try {
    const baseUrl = `http://127.0.0.1:${app.port}`;
    const business = await login(baseUrl, "li.na");
    const productManager = await login(baseUrl, "zhou.yuan");
    const admin = await login(baseUrl, "sun.qi");

    const assignedToZhou = await fetch(`${baseUrl}/api/requirements`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: business.cookie,
        "Idempotency-Key": "role-access-zhou-0001",
      },
      body: JSON.stringify(validPayload),
    });
    assert.equal(assignedToZhou.status, 201);
    const assignedToZhouBody = await assignedToZhou.json();
    const assignedToZhouId = assignedToZhouBody.requirement.id;

    const managerList = await fetch(`${baseUrl}/api/requirements`, {
      headers: { Cookie: productManager.cookie },
    }).then((response) => response.json());
    assert.ok(managerList.requirements.some((item) => item.id === assignedToZhouId));

    const managerDetail = await fetch(`${baseUrl}/api/requirements/${assignedToZhouId}`, {
      headers: { Cookie: productManager.cookie },
    });
    assert.equal(managerDetail.status, 200);

    const adminList = await fetch(`${baseUrl}/api/requirements`, {
      headers: { Cookie: admin.cookie },
    }).then((response) => response.json());
    assert.ok(adminList.requirements.some((item) => item.id === assignedToZhouId));

    const adminSubmitted = await fetch(`${baseUrl}/api/requirements`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: admin.cookie,
        "Idempotency-Key": "role-access-admin-0001",
      },
      body: JSON.stringify({ ...validPayload, productManager: "陈晨" }),
    });
    assert.equal(adminSubmitted.status, 201);
    const adminSubmittedBody = await adminSubmitted.json();
    const adminSubmittedId = adminSubmittedBody.requirement.id;

    const businessDetail = await fetch(`${baseUrl}/api/requirements/${adminSubmittedId}`, {
      headers: { Cookie: business.cookie },
    });
    assert.equal(businessDetail.status, 403);
    assert.equal((await businessDetail.json()).error, "无权访问该需求");

    const businessList = await fetch(`${baseUrl}/api/requirements`, {
      headers: { Cookie: business.cookie },
    }).then((response) => response.json());
    assert.ok(!businessList.requirements.some((item) => item.id === adminSubmittedId));

    const managerListAfterAdminSubmit = await fetch(`${baseUrl}/api/requirements`, {
      headers: { Cookie: productManager.cookie },
    }).then((response) => response.json());
    assert.ok(!managerListAfterAdminSubmit.requirements.some((item) => item.id === adminSubmittedId));

    const anonymousDetail = await fetch(`${baseUrl}/api/requirements/${assignedToZhouId}`);
    assert.equal(anonymousDetail.status, 401);
  } finally {
    await app.close();
  }
});

test("连续登录失败触发临时限流", async () => {
  const app = await startPortalServer({ port: 0, dbPath: ":memory:" });
  try {
    const baseUrl = `http://127.0.0.1:${app.port}`;
    for (let index = 0; index < 5; index += 1) {
      const attempt = await login(baseUrl, "li.na", `wrong-${index}`);
      assert.equal(attempt.response.status, 401);
    }
    const blocked = await login(baseUrl, "li.na", "wrong-6");
    assert.equal(blocked.response.status, 429);
  } finally {
    await app.close();
  }
});
