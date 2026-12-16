import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE_INDEX = path.join(PROJECT_ROOT, "prototype", "index.html");
const SOURCE_ASSETS = path.join(PROJECT_ROOT, "assets");
const WORK_DIR = path.join(PROJECT_ROOT, "work");
const SITE_DIR = path.join(WORK_DIR, "shanhs-site");
const ZIP_PATH = path.join(WORK_DIR, "requirement-portal-shanhs.zip");
const MAX_ZIP_BYTES = 20 * 1024 * 1024;

const fail = (message) => {
  throw new Error(`Shanhs Docs 发布包构建失败：${message}`);
};

const contentHash = (filePath) =>
  crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex").slice(0, 8);

const readSourceIndex = () => {
  if (!fs.existsSync(SOURCE_INDEX)) fail(`缺少入口文件 ${SOURCE_INDEX}`);
  return fs.readFileSync(SOURCE_INDEX, "utf8");
};

const collectAssetReferences = (html) => {
  const references = new Set();
  for (const match of html.matchAll(/(?:href|src)="\.\.\/assets\/([^"]+)"/g)) {
    references.add(match[1]);
  }
  if (!references.size) fail("index.html 中未找到 ../assets/ 静态资源引用");
  for (const reference of references) {
    if (
      reference.startsWith("/") ||
      reference.includes("..") ||
      reference.includes("\\") ||
      reference.includes("?") ||
      reference.includes("#")
    ) {
      fail(`静态资源引用不安全：${reference}`);
    }
    const sourcePath = path.resolve(SOURCE_ASSETS, reference);
    const rootWithSeparator = `${path.resolve(SOURCE_ASSETS)}${path.sep}`;
    if (!sourcePath.startsWith(rootWithSeparator)) fail(`静态资源越界：${reference}`);
    if (!fs.existsSync(sourcePath) || !fs.statSync(sourcePath).isFile()) {
      fail(`静态资源不存在：${reference}`);
    }
  }
  return references;
};

const assertCssResourceReferences = (cssPath) => {
  const css = fs.readFileSync(cssPath, "utf8");
  const localReferences = [];
  for (const match of css.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi)) {
    const target = match[2].trim();
    if (!target || /^(data:|https?:\/\/)/i.test(target)) continue;
    localReferences.push(target);
  }
  if (localReferences.length) {
    fail(`CSS 中存在尚未纳入发布包的本地资源引用：${localReferences.join("、")}`);
  }
};

const rewriteHtml = (html, assetMap, sourceByPublishedName) => {
  const rewritten = html.replace(/\.\.\/assets\/([^"']+)/g, (match, reference) => {
    const publishedName = assetMap.get(reference);
    if (!publishedName) fail(`未生成资源映射：${reference}`);
    return `assets/${publishedName}`;
  });

  if (
    !/<meta\s+name="portal-runtime"\s+content="static">/i.test(rewritten)
  ) {
    fail("入口文件缺少静态运行模式标记");
  }
  if (/\.\.\/assets\//.test(rewritten)) fail("入口文件仍包含未改写的 ../assets/ 引用");
  if (/(?:src|href)=["']\/(?!\/)/i.test(rewritten)) fail("入口文件包含站点根路径资源引用");
  if (/unpkg\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com/i.test(rewritten)) {
    fail("入口文件仍包含外部 CDN 资源引用");
  }

  for (const publishedName of assetMap.values()) {
    const source = sourceByPublishedName.get(publishedName);
    if (/\.css$/i.test(publishedName)) assertCssResourceReferences(source);
  }
  return rewritten;
};

const buildSite = () => {
  fs.rmSync(SITE_DIR, { recursive: true, force: true });
  fs.rmSync(ZIP_PATH, { force: true });
  fs.mkdirSync(path.join(SITE_DIR, "assets"), { recursive: true });

  const html = readSourceIndex();
  const assetReferences = collectAssetReferences(html);
  const assetMap = new Map();
  const sourceByPublishedName = new Map();

  for (const reference of assetReferences) {
    const sourcePath = path.resolve(SOURCE_ASSETS, reference);
    const extension = path.extname(reference);
    const stem = extension ? reference.slice(0, -extension.length) : reference;
    const normalizedStem = stem.replace(/\.min$/i, "");
    const publishedName = `${normalizedStem}.${contentHash(sourcePath)}${extension}`;
    if (assetMap.has(reference)) continue;
    if ([...assetMap.values()].includes(publishedName)) {
      fail(`资源内容哈希冲突：${reference}`);
    }
    assetMap.set(reference, publishedName);
    sourceByPublishedName.set(publishedName, sourcePath);
    fs.copyFileSync(sourcePath, path.join(SITE_DIR, "assets", publishedName));
  }

  const rewrittenHtml = rewriteHtml(html, assetMap, sourceByPublishedName);
  fs.writeFileSync(path.join(SITE_DIR, "index.html"), rewrittenHtml, "utf8");

  execFileSync("zip", ["-q", "-r", ZIP_PATH, "index.html", "assets"], {
    cwd: SITE_DIR,
    stdio: "pipe",
  });

  const zipSize = fs.statSync(ZIP_PATH).size;
  if (zipSize > MAX_ZIP_BYTES) {
    fail(`压缩包大小 ${(zipSize / 1024 / 1024).toFixed(2)} MiB 超过 20 MiB 限制`);
  }

  const entries = execFileSync("unzip", ["-Z1", ZIP_PATH], { encoding: "utf8" })
    .split(/\r?\n/)
    .filter(Boolean);
  if (entries[0] !== "index.html") fail("压缩包根目录缺少 index.html");
  for (const entry of entries) {
    if (entry.startsWith("/") || entry.includes("..") || entry.includes("\\")) {
      fail(`压缩包包含不安全路径：${entry}`);
    }
  }

  return { assetMap, entries, zipSize };
};

const result = buildSite();
console.log("Shanhs Docs 静态发布包构建完成");
console.log(`入口文件：${path.relative(PROJECT_ROOT, path.join(SITE_DIR, "index.html"))}`);
for (const [source, published] of result.assetMap) {
  console.log(`资源映射：assets/${source} -> assets/${published}`);
}
console.log(`发布包：${path.relative(PROJECT_ROOT, ZIP_PATH)}（${(result.zipSize / 1024).toFixed(1)} KiB）`);
console.log(`压缩包条目：${result.entries.length} 个，根目录 index.html 校验通过`);
