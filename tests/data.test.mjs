import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), "utf8"));
}

test("mountains100.json: 100건, id 중복 없음, 높이 100~2000 숫자, 필수 필드 존재", () => {
  const data = readJson("data/mountains100.json");
  assert.ok(Array.isArray(data.items), "items는 배열이어야 합니다");
  assert.equal(data.items.length, 100, "산림청 100대 명산은 정확히 100건이어야 합니다");

  const ids = new Set();
  const nameAddrs = new Set();

  for (const item of data.items) {
    assert.ok(typeof item.id === "string" && item.id.trim().length > 0, `유효한 id 필요: ${item.name}`);
    assert.ok(!ids.has(item.id), `id 중복 발견: ${item.id}`);
    ids.add(item.id);

    assert.ok(typeof item.name === "string" && item.name.trim().length > 0, "name이 비어 있습니다");
    assert.ok(typeof item.region === "string" && item.region.trim().length > 0, `region 누락: ${item.name}`);
    assert.ok(typeof item.address === "string" && item.address.trim().length > 0, `address 누락: ${item.name}`);

    const key = `${item.name}|${item.address}`;
    assert.ok(!nameAddrs.has(key), `이름+소재지 중복: ${key}`);
    nameAddrs.add(key);

    assert.equal(typeof item.elev, "number", `elev는 숫자여야 합니다: ${item.name}`);
    assert.ok(Number.isFinite(item.elev), `elev는 유한 숫자여야 합니다: ${item.name}`);
    assert.ok(item.elev >= 100 && item.elev <= 2000, `elev 범위(100~2000) 이탈: ${item.name}=${item.elev}`);
  }
});

test("courses.json: 보강 표 14곳 모두 mountains100.json에 이름으로 존재", () => {
  const mountains = readJson("data/mountains100.json").items;
  const courses = readJson("data/courses.json").items;
  assert.equal(courses.length, 14, "보강 데이터는 정확히 14곳이어야 합니다");

  const exactNames = new Set(mountains.map((m) => m.name));
  const baseNames = new Set(mountains.map((m) => m.name.split("(")[0].trim()));

  for (const c of courses) {
    const matched = exactNames.has(c.name) || baseNames.has(c.name);
    assert.ok(matched, `보강 표 산이 mountains100.json에 없습니다: ${c.name}`);
  }
});

test("images.json: null이 아닌 모든 항목은 실제 파일과 저작자·라이선스·링크가 존재", () => {
  const mountains = readJson("data/mountains100.json").items;
  const images = readJson("data/images.json");

  for (const m of mountains) {
    assert.ok(Object.prototype.hasOwnProperty.call(images, m.id), `images.json 키 누락: ${m.id}`);
    const entry = images[m.id];
    if (entry === null) continue;

    assert.ok(typeof entry.file === "string" && entry.file.trim().length > 0, `file 누락: ${m.id}`);
    const fullPath = path.join(ROOT, entry.file);
    assert.ok(fs.existsSync(fullPath), `이미지 파일이 존재하지 않습니다: ${entry.file}`);
    assert.ok(fs.statSync(fullPath).size > 0, `이미지 파일이 비어 있습니다: ${entry.file}`);

    for (const field of ["artist", "license", "licenseUrl", "page"]) {
      assert.ok(
        typeof entry[field] === "string" && entry[field].trim().length > 0,
        `${m.id}의 ${field} 필드가 비어 있습니다`
      );
    }
  }
});

test("저장소 전체에 source.unsplash.com / images.unsplash.com 문자열 0건", () => {
  const forbidden = ["source.unsplash.com", "images.unsplash.com"];
  const skipDirs = new Set([".git", "node_modules", "assets", ".agents"]);
  const skipFiles = new Set(["data.test.mjs", "mountain-app.md", "task_prompt.md"]);
  const hits = [];

  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.isDirectory()) {
        if (!skipDirs.has(ent.name)) walk(path.join(dir, ent.name));
      } else {
        if (skipFiles.has(ent.name)) continue;
        const ext = path.extname(ent.name).toLowerCase();
        if ([".jpg", ".jpeg", ".png", ".webp", ".gif", ".ico", ".woff2"].includes(ext)) continue;
        const full = path.join(dir, ent.name);
        const content = fs.readFileSync(full, "utf8");
        for (const word of forbidden) {
          if (content.includes(word)) {
            hits.push(`${path.relative(ROOT, full)} (${word})`);
          }
        }
      }
    }
  }

  walk(ROOT);
  assert.deepEqual(hits, [], `금지된 Unsplash URL 발견: ${hits.join(", ")}`);
});
