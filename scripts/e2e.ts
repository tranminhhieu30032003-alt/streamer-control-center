/**
 * End-to-end acceptance tests against a real production server, real PostgreSQL and a real
 * headless Chrome. Prints PASS / FAIL / NOT IMPLEMENTED per acceptance test (Part 18).
 *
 *   npm run build && npm run test:e2e
 *
 * Env: E2E_PORT (default 3100), CHROME_PATH (default /usr/bin/google-chrome),
 *      E2E_SCREENSHOTS (optional directory for screenshots).
 */
import "dotenv/config";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import puppeteer, { type Browser, type Page } from "puppeteer-core";
import { WebSocketServer } from "ws";
import { EFFECT_IDS, newEffectLayer, type EffectId } from "../src/lib/overlay/effects";
import { OVERLAY_PRESETS } from "../src/lib/overlay/templates";
import type { FrameConfig } from "../src/lib/overlay/frame";

const bg = (...effects: EffectId[]) => ({ background: { enabled: true, layers: effects.map((e, i) => newEffectLayer(e, `fx_e2e_${i}_${e}`)) } });

const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE = `http://localhost:${PORT}`;
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
const SHOTS = process.env.E2E_SCREENSHOTS;

type Result = "PASS" | "FAIL" | "NOT IMPLEMENTED";
const results: { id: string; name: string; result: Result; note: string }[] = [];
function record(id: string, name: string, result: Result, note: string) {
  results.push({ id, name, result, note });
  console.log(`${result === "PASS" ? "✔" : result === "FAIL" ? "✘" : "○"} ${id} ${name}: ${result} – ${note}`);
}
async function test(id: string, name: string, fn: () => Promise<string>) {
  try {
    record(id, name, "PASS", await fn());
  } catch (err) {
    record(id, name, "FAIL", err instanceof Error ? err.message : String(err));
  }
}
function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Minimal valid RGB PNG (gradient) – used to test real uploads. */
function makePng(w: number, h: number): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Buffer) => {
    let c = 0xffffffff;
    for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = y * (w * 3 + 1) + 1 + x * 3;
      raw[o] = (x * 255) / w;
      raw[o + 1] = 40;
      raw[o + 2] = (y * 255) / h;
    }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

// ── server lifecycle ──
let server: ChildProcess | null = null;
async function startServer() {
  server = spawn("node", ["dist/server.mjs"], {
    env: { ...process.env, NODE_ENV: "production", PORT: String(PORT), APP_URL: BASE },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stderr?.on("data", (d) => process.env.E2E_VERBOSE && process.stderr.write(d));
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${BASE}/healthz`)).ok) return;
    } catch {
      /* not up yet */
    }
    await sleep(200);
  }
  throw new Error("server did not start");
}
async function stopServer() {
  if (!server) return;
  const s = server;
  server = null;
  await new Promise<void>((resolve) => {
    s.once("exit", () => resolve());
    s.kill("SIGKILL"); // simulate a hard outage
  });
}

// ── HTTP helpers ──
class Session {
  cookie = "";
  async req<T = Record<string, unknown>>(method: string, path: string, body?: unknown): Promise<{ status: number; data: T }> {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        Origin: BASE,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(this.cookie ? { Cookie: this.cookie } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      redirect: "manual",
    });
    const set = res.headers.getSetCookie?.() ?? [];
    for (const c of set) if (c.includes("scc_session=")) this.cookie = c.split(";")[0];
    const data = (await res.json().catch(() => ({}))) as T;
    return { status: res.status, data };
  }
}

async function waitFor(page: Page, fn: string, timeout = 8000) {
  await page.waitForFunction(fn, { timeout, polling: 100 });
}
/** Fraction of non-transparent pixels and max alpha in a screenshot region (transparent page background). */
async function alphaStats(page: Page, clip: { x: number; y: number; width: number; height: number }) {
  const png = await page.screenshot({ omitBackground: true, encoding: "base64", clip });
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let max = 0;
    let lit = 0;
    for (let i = 3; i < d.length; i += 4) {
      max = Math.max(max, d[i]);
      if (d[i] > 8) lit++;
    }
    return { max, coverage: lit / (d.length / 4) };
  }, png);
}

async function shot(page: Page, name: string, omitBackground = false) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) as `${string}.png`, omitBackground });
}

async function main() {
  await startServer();
  const browser: Browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    // fake media: Chrome's test microphone (a real audio stream) with permission auto-granted (Audio Reaction test)
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  });

  const email = `e2e_${Date.now()}@example.com`;
  const password = "e2e-password-123";
  const me = new Session();
  const reg = await me.req("POST", "/api/auth/register", { email, password, displayName: "E2E Streamer" });
  assert(reg.status === 201, `register failed ${reg.status}`);

  // Security sanity checks
  await test("SEC", "API từ chối truy cập trái phép / sai Origin", async () => {
    const anon = await new Session().req("GET", "/api/overlays");
    assert(anon.status === 401, `anon GET → ${anon.status}`);
    const res = await fetch(`${BASE}/api/overlays`, {
      method: "POST",
      headers: { Cookie: me.cookie, Origin: "https://evil.example", "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "GIFT", name: "x", width: 1080, height: 1920 }),
    });
    assert(res.status === 403, `cross-origin POST → ${res.status}`);
    const bad = await me.req("POST", "/api/simulator", { type: "GIFT", quantity: -5 });
    assert(bad.status === 400, `invalid input → ${bad.status}`);
    return "401 khi chưa đăng nhập, 403 khi sai Origin (CSRF), 400 khi dữ liệu sai";
  });

  // TEST 1
  let overlayId = "";
  let overlayPath = "";
  await test("TEST 1", "Tạo Overlay mới và lấy URL", async () => {
    const r = await me.req<{ overlay: { id: string; urlPath: string } }>("POST", "/api/overlays", {
      kind: "ALL_IN_ONE",
      name: "E2E All-in-One",
      width: 1080,
      height: 1920,
    });
    assert(r.status === 201, `status ${r.status}`);
    overlayId = r.data.overlay.id;
    overlayPath = r.data.overlay.urlPath;
    assert(/^\/overlay\/all\/[A-Za-z0-9_-]{32}$/.test(overlayPath), `bad url ${overlayPath}`);
    assert(!overlayPath.includes(email) && !overlayPath.includes(overlayId), "URL leaks account data");
    return `URL ${overlayPath.replace(/[A-Za-z0-9_-]{32}$/, "<token 192-bit>")}`;
  });

  // TEST 2 – private (incognito) context, no login
  const incognito = await browser.createBrowserContext();
  const ov = await incognito.newPage();
  await ov.setViewport({ width: 540, height: 960 });
  await test("TEST 2", "Mở URL ở trình duyệt riêng tư, nền trong suốt", async () => {
    const resp = await ov.goto(BASE + overlayPath, { waitUntil: "networkidle2" });
    assert(resp?.status() === 200, `status ${resp?.status()}`);
    assert(ov.url() === BASE + overlayPath, "redirected (login required?)");
    await waitFor(ov, `document.querySelector('[data-overlay-state="ready"]')?.dataset.socket === "open"`);
    const css = await ov.evaluate(() => {
      const h = getComputedStyle(document.documentElement);
      const b = getComputedStyle(document.body);
      return {
        html: h.backgroundColor,
        body: b.backgroundColor,
        margin: b.margin,
        overflow: b.overflow,
        scroll: document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth,
        nav: document.querySelectorAll("nav, header, aside").length,
      };
    });
    assert(css.html === "rgba(0, 0, 0, 0)" && css.body === "rgba(0, 0, 0, 0)", `background ${css.html} / ${css.body}`);
    assert(css.margin === "0px", `margin ${css.margin}`);
    assert(css.overflow === "hidden" && css.scroll, "scrollbars present");
    assert(css.nav === 0, "navigation elements present");
    // Pixel check: screenshot without default white background must be fully transparent.
    const { max: alpha } = await alphaStats(ov, { x: 0, y: 0, width: 20, height: 20 });
    assert(alpha === 0, `pixel alpha ${alpha}`);
    return "200 không cần đăng nhập, html/body transparent, margin 0, không scrollbar, pixel alpha = 0";
  });

  // TEST 3
  await test("TEST 3", "Đổi background trong Dashboard → Overlay cập nhật", async () => {
    const before = await ov.$eval(".ov-root", (e) => Number((e as HTMLElement).dataset.version));
    const t0 = Date.now();
    const r = await me.req("PATCH", `/api/overlays/${overlayId}`, { config: bg("neon-grid") });
    assert(r.status === 200, `PATCH ${r.status}`);
    await waitFor(ov, `document.querySelector('.ov-root')?.dataset.bg === "neon-grid" && Number(document.querySelector('canvas[data-effect="neon-grid"]')?.dataset.frames) > 0`);
    const ms = Date.now() - t0;
    const after = await ov.$eval(".ov-root", (e) => Number((e as HTMLElement).dataset.version));
    assert(after > before, "version did not increase");
    await shot(ov, "overlay-neon-grid", true);
    return `Overlay đổi sang neon-grid sau ${ms}ms (v${before} → v${after}), không reload trang`;
  });

  // TEST 4
  await test("TEST 4", "Test Gift → hiệu ứng xuất hiện", async () => {
    const r = await me.req("POST", "/api/simulator", { type: "GIFT", giftName: "Rose", quantity: 10 });
    assert(r.status === 200, `simulator ${r.status}`);
    await waitFor(ov, `document.querySelector('[data-testid="gift-alert"]')?.textContent?.includes("Rose")`);
    const text = await ov.$eval('[data-testid="gift-alert"]', (e) => e.textContent);
    assert(text?.includes("x10") && text.includes("DEMO"), `alert text ${text}`);
    await shot(ov, "overlay-gift-alert", true);
    return "Alert cơ bản hiện username, Rose, x10, nhãn DEMO (thư viện hiệu ứng đầy đủ: Milestone 3)";
  });

  // TEST 5
  await test("TEST 5", "Test Chat → bình luận xuất hiện", async () => {
    const msg = `Xin chào e2e ${Date.now()} <img src=x onerror=alert(1)>`;
    const r = await me.req("POST", "/api/simulator", { type: "CHAT", message: msg });
    assert(r.status === 200, `simulator ${r.status}`);
    await waitFor(ov, `document.querySelector('[data-testid="chat-feed"]')?.textContent?.includes(${JSON.stringify(msg)})`);
    const injected = await ov.$$eval('[data-testid="chat-feed"] img', (els) => els.length);
    assert(injected === 0, "HTML was injected (XSS)");
    await shot(ov, "overlay-chat", true);
    return "Bình luận hiện realtime; nội dung HTML được hiển thị dạng text (chống XSS)";
  });

  record("TEST 6", "Tạo Gift Goal và kiểm tra thanh tiến độ", "NOT IMPLEMENTED", "Goal System thuộc Milestone 3");
  record("TEST 7", "Music Visualizer với âm thanh được cấp quyền", "NOT IMPLEMENTED", "Audio System thuộc Milestone 4");

  // TEST 8
  await test("TEST 8", "Event Queue khi nhiều Gift liên tục", async () => {
    await me.req("POST", `/api/overlays/${overlayId}`, undefined).catch(() => {});
    await me.req("PATCH", `/api/overlays/${overlayId}`, { config: { alerts: { durationMs: 1000 } } });
    await waitFor(ov, `Number(document.querySelector('.ov-root')?.dataset.version) >= 3`);
    await ov.evaluate(() => {
      const w = window as unknown as { __maxCards: number; __seen: Set<string> };
      w.__maxCards = 0;
      w.__seen = new Set();
      const obs = new MutationObserver(() => {
        const cards = document.querySelectorAll(".ov-gift-card");
        w.__maxCards = Math.max(w.__maxCards, cards.length);
        cards.forEach((c) => {
          const card = c as HTMLElement;
          if (card.textContent?.includes("Heart")) w.__seen.add(card.dataset.eventId ?? "");
        });
      });
      obs.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    });
    const statsBefore = await me.req<{ demo: { gifts: number } }>("GET", "/api/stats");
    const r = await me.req<{ results: string[] }>("POST", "/api/simulator", { type: "GIFT", giftName: "Heart", quantity: 1, repeat: 6 });
    assert(r.data.results.every((x) => x === "accepted"), `results ${r.data.results}`);
    const t0 = Date.now();
    await waitFor(ov, `(window.__seen?.size ?? 0) >= 6`, 20000).catch(() => {});
    const drainMs = Date.now() - t0;
    const { maxCards, seen } = await ov.evaluate(() => {
      const w = window as unknown as { __maxCards: number; __seen: Set<string> };
      return { maxCards: w.__maxCards, seen: w.__seen.size };
    });
    const statsAfter = await me.req<{ demo: { gifts: number }; real: { gifts: number } }>("GET", "/api/stats");
    assert(maxCards <= 1, `overlapping alerts: ${maxCards}`);
    assert(seen === 6, `only ${seen}/6 alerts were displayed`);
    assert(statsAfter.data.demo.gifts - statsBefore.data.demo.gifts === 6, "gift count mismatch");
    assert(statsAfter.data.real.gifts === 0, "demo gifts leaked into real stats");
    return `6 gift liên tiếp hiển thị lần lượt (${seen}/6 alert hiển thị lần lượt trong ${(drainMs / 1000).toFixed(1)}s, tối đa ${maxCards} alert cùng lúc), đếm đúng 6, thống kê LIVE thật vẫn = 0`;
  });

  await test("DEDUPE", "Chống trùng sự kiện theo event ID", async () => {
    // The processor is exercised directly through the DB unique key: replay the same externalId twice.
    const { ingestEvent } = await import("../src/server/events/processor");
    const users = await me.req<{ user: { id: string } }>("GET", "/api/auth/me");
    const raw = { type: "GIFT" as const, externalId: `dup-${Date.now()}`, occurredAt: new Date(), viewer: { username: "dup_user" }, data: { giftName: "Rose", quantity: 1 } };
    const a = await ingestEvent(users.data.user.id, "e2e", raw, { isDemo: true });
    const g = globalThis as unknown as { __sccDedupe?: { delete: (k: string) => void } };
    g.__sccDedupe?.delete(`${users.data.user.id}:e2e:${raw.externalId}`); // bypass memory cache → hit DB constraint
    const b = await ingestEvent(users.data.user.id, "e2e", raw, { isDemo: true });
    const c = await ingestEvent(users.data.user.id, "e2e", raw, { isDemo: true });
    assert(a.status === "accepted" && b.status === "duplicate" && c.status === "duplicate", `${a.status}/${b.status}/${c.status}`);
    return "Cùng externalId gửi 3 lần → 1 accepted, 2 duplicate (cache bộ nhớ + unique key DB)";
  });

  // Revocation
  await test("REVOKE", "Thu hồi token Overlay", async () => {
    const extra = await me.req<{ overlay: { id: string; urlPath: string } }>("POST", "/api/overlays", { kind: "GIFT", name: "Revoke me", width: 1080, height: 1920 });
    const p = await incognito.newPage();
    await p.goto(BASE + extra.data.overlay.urlPath, { waitUntil: "networkidle2" });
    await waitFor(p, `document.querySelector('.ov-root')?.dataset.socket === "open"`);
    const t0 = Date.now();
    await me.req("DELETE", `/api/overlays/${extra.data.overlay.id}/token`);
    await waitFor(p, `!!document.querySelector('[data-overlay-state="revoked"]')`);
    const ms = Date.now() - t0;
    const token = extra.data.overlay.urlPath.split("/").pop();
    const pub = await fetch(`${BASE}/api/public/overlay/${token}`);
    await p.goto(BASE + extra.data.overlay.urlPath, { waitUntil: "networkidle2" });
    const state = await p.$eval(".ov-root", (e) => (e as HTMLElement).dataset.overlayState);
    await p.close();
    assert(pub.status === 404 && state === "invalid", `public ${pub.status}, state ${state}`);
    return `Overlay đang mở tắt sau ${ms}ms; URL cũ trả trang trống, API public 404`;
  });

  // ---------------- Milestone 2 ----------------
  await test("FX15", "15 hiệu ứng Gaming Background render thật, không lỗi", async () => {
    const bgo = await me.req<{ overlay: { id: string; urlPath: string } }>("POST", "/api/overlays", { kind: "BACKGROUND", name: "E2E FX", width: 1080, height: 1920 });
    const p = await incognito.newPage();
    const errors: string[] = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await p.setViewport({ width: 540, height: 960 });
    await p.goto(BASE + bgo.data.overlay.urlPath, { waitUntil: "networkidle2" });
    await waitFor(p, `document.querySelector('.ov-root')?.dataset.socket === "open"`);
    const rows: string[] = [];
    for (const fx of EFFECT_IDS) {
      await me.req("PATCH", `/api/overlays/${bgo.data.overlay.id}`, { config: bg(fx) });
      await waitFor(p, `Number(document.querySelector('canvas[data-effect="${fx}"]')?.dataset.frames) >= 31`, 10000);
      await sleep(300);
      const engine = await p.$eval(`canvas[data-effect="${fx}"]`, (c) => (c as HTMLCanvasElement).dataset.engine);
      // Some effects are intermittent (lightning flashes): sample a few frames and keep the best.
      let coverage = 0;
      for (let i = 0; i < 8 && coverage <= 0.002; i++) {
        if (i) await sleep(350);
        coverage = Math.max(coverage, (await alphaStats(p, { x: 0, y: 0, width: 540, height: 960 })).coverage);
      }
      await shot(p, `fx-${fx}`, true);
      assert(engine !== "none", `${fx}: no rendering context`);
      assert(coverage > 0.002, `${fx}: canvas is empty (coverage ${coverage})`);
      rows.push(`${fx}:${engine}`);
          }
    // Combo: 3 layers at once
    await me.req("PATCH", `/api/overlays/${bgo.data.overlay.id}`, { config: bg("galaxy", "energy-particles", "lightning") });
    await waitFor(p, `document.querySelectorAll('canvas[data-effect]').length === 3 && Number(document.querySelector('canvas[data-effect="lightning"]')?.dataset.frames) >= 31`, 10000);
    await p.close();
    assert(errors.length === 0, `console errors: ${errors.slice(0, 3).join(" | ")}`);
    const gl = rows.filter((r) => r.endsWith("webgl")).length;
    return `15/15 hiệu ứng vẽ ra pixel thật (${15 - gl} Canvas2D, ${gl} WebGL) + combo 3 lớp, 0 lỗi console`;
  });

  await test("PRESET", "Áp dụng preset & lưu/áp template → Overlay đổi ngay", async () => {
    const effectsOf = (id: string) => OVERLAY_PRESETS.find((x) => x.id === id)!.background.map((b) => b.effect).join(",");
    const t0 = Date.now();
    const a = await me.req("POST", `/api/overlays/${overlayId}/apply`, { source: "preset", id: "cyber-arena" });
    assert(a.status === 200, `apply ${a.status}`);
    await waitFor(ov, `document.querySelector('.ov-root')?.dataset.bg === ${JSON.stringify(effectsOf("cyber-arena"))}`);
    const ms = Date.now() - t0;
    await shot(ov, "overlay-preset-cyber-arena", true);
    const saved = await me.req<{ template: { id: string } }>("POST", "/api/templates", { name: "E2E Template", overlayId });
    assert(saved.status === 201, `save template ${saved.status}`);
    await me.req("POST", `/api/overlays/${overlayId}/apply`, { source: "preset", id: "purple-galaxy" });
    await waitFor(ov, `document.querySelector('.ov-root')?.dataset.bg === ${JSON.stringify(effectsOf("purple-galaxy"))}`);
    await me.req("POST", `/api/overlays/${overlayId}/apply`, { source: "template", id: saved.data.template.id });
    await waitFor(ov, `document.querySelector('.ov-root')?.dataset.bg === ${JSON.stringify(effectsOf("cyber-arena"))}`);
    // Gift/Chat widgets of the preset still work on the live overlay.
    await me.req("POST", "/api/simulator", { type: "CHAT", message: "after-preset" });
    await waitFor(ov, `document.querySelector('[data-testid="chat-feed"]')?.textContent?.includes("after-preset")`);
    return `Preset Cyber Arena hiện trên overlay đang mở sau ${ms}ms; lưu template → đổi preset khác → áp lại template khôi phục đúng; chat vẫn realtime`;
  });

  await test("SCENE", "Scene Manager: 7 scene mẫu, chuyển scene → Overlay đổi ngay", async () => {
    const list = await me.req<{ scenes: { id: string; templateId: string | null; name: string }[] }>("GET", "/api/scenes");
    const ids = list.data.scenes.map((x) => x.templateId);
    for (const t of ["starting-soon", "main-gaming", "full-gameplay", "just-chatting", "gift-celebration", "break-time", "ending"]) assert(ids.includes(t), `missing ${t}`);
    const byT = (t: string) => list.data.scenes.find((x) => x.templateId === t)!;
    const t0 = Date.now();
    await me.req("POST", `/api/scenes/${byT("starting-soon").id}/activate`, { overlayId });
    await waitFor(ov, `!!document.querySelector('[data-testid="countdown"]')`);
    const ms = Date.now() - t0;
    await shot(ov, "overlay-scene-starting-soon", true);
    await me.req("POST", `/api/scenes/${byT("just-chatting").id}/activate`, { overlayId });
    await waitFor(ov, `!document.querySelector('[data-testid="countdown"]') && !!document.querySelector('[data-testid="chat-feed"]')`);
    const ovs = await me.req<{ overlays: { id: string; activeSceneId: string | null }[] }>("GET", "/api/overlays");
    assert(ovs.data.overlays.find((o) => o.id === overlayId)?.activeSceneId === byT("just-chatting").id, "active scene not recorded");
    const created = await me.req("POST", "/api/scenes", { name: "E2E Scene", overlayId });
    assert(created.status === 201, `create scene ${created.status}`);
    // Back to the main gaming scene for the remaining tests.
    await me.req("POST", `/api/scenes/${byT("main-gaming").id}/activate`, { overlayId });
    await waitFor(ov, `document.querySelector('.ov-root')?.dataset.bg === "none" && !!document.querySelector('[data-testid="chat-feed"]')`);
    await sleep(500);
    return `7 scene mẫu có sẵn; chuyển Starting Soon hiện trên overlay sau ${ms}ms, Just Chatting → Main Gaming đổi ngay, scene đang chạy được ghi nhận; tạo scene từ overlay OK. (Không tự đổi scene của chính TikTok LIVE Studio – chưa có API)`;
  });

  await test("STUDIO", "Overlay Studio: thêm, kéo, đổi cỡ, undo bằng chuột → lưu & Overlay cập nhật", async () => {
    const ctx = await browser.createBrowserContext();
    const d = await ctx.newPage();
    const errors: string[] = [];
    d.on("pageerror", (e) => errors.push(String(e)));
    await d.setViewport({ width: 1440, height: 900 });
    await d.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
    await d.type('input[name="email"]', email);
    await d.type('input[name="password"]', password);
    await d.click('button[type="submit"]');
    await d.waitForFunction(`location.pathname === "/dashboard"`, { timeout: 10000 });
    await d.goto(`${BASE}/dashboard/overlays/${overlayId}/studio`, { waitUntil: "networkidle2" });
    await d.waitForSelector('[data-testid="studio-canvas"]', { timeout: 10000 });
    const getEls = async () =>
      (await me.req<{ overlay: { config: { layout: { elements: { id: string; type: string; x: number; y: number; w: number; h: number }[] } } } }>("GET", `/api/overlays/${overlayId}`)).data.overlay.config.layout.elements;
    const waitSaved = () => d.waitForFunction(`document.querySelector('[data-testid="save-state"]')?.dataset.state === "saved"`, { timeout: 10000 });
    const before = await getEls();
    const box = (await (await d.$('[data-testid="studio-canvas"]'))!.boundingBox())!;
    // 1) Text tool → click on canvas
    await d.click('[data-tool="text"]');
    await d.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.3);
    await d.waitForSelector('[data-testid="selection"]');
    await sleep(100);
    await waitSaved();
    const afterAdd = await getEls();
    assert(afterAdd.length === before.length + 1, `element not added (${before.length} → ${afterAdd.length})`);
    const added = afterAdd.find((e) => !before.some((b) => b.id === e.id))!;
    assert(added.type === "text", `added ${added.type}`);
    await waitFor(ov, `document.querySelector('.ov-stage')?.textContent?.includes("NEW TEXT")`);
    // 2) Drag (Alt disables snapping for an exact check)
    const scaleNow = (await (await d.$('[data-testid="studio-canvas"]'))!.boundingBox())!.width / 1080;
    const hit = (await (await d.$(`[data-hit="${added.id}"]`))!.boundingBox())!;
    const sx = hit.x + hit.width / 2;
    const sy = hit.y + hit.height / 2;
    await d.keyboard.down("Alt");
    await d.mouse.move(sx, sy);
    await d.mouse.down();
    await d.mouse.move(sx + 30, sy + 20, { steps: 5 });
    await d.mouse.move(sx + 60, sy + 40, { steps: 5 });
    await d.mouse.up();
    await d.keyboard.up("Alt");
    await sleep(100);
    await waitSaved();
    const moved = (await getEls()).find((e) => e.id === added.id)!;
    const dx = moved.x - added.x;
    const dy = moved.y - added.y;
    assert(Math.abs(dx - 60 / scaleNow) <= 3 && Math.abs(dy - 40 / scaleNow) <= 3, `moved by ${dx},${dy}, expected ${(60 / scaleNow).toFixed(0)},${(40 / scaleNow).toFixed(0)}`);
    // 3) Resize via the south-east handle
    const h = (await (await d.$('[data-handle="se"]'))!.boundingBox())!;
    await d.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await d.mouse.down();
    await d.mouse.move(h.x + 40, h.y + 30, { steps: 6 });
    await d.mouse.up();
    await sleep(100);
    await waitSaved();
    const resized = (await getEls()).find((e) => e.id === added.id)!;
    assert(resized.w > moved.w + 20 && resized.h > moved.h + 20, `resize ${moved.w}x${moved.h} → ${resized.w}x${resized.h}`);
    await shot(d, "dashboard-studio");
    // 4) Undo (Ctrl+Z) restores the size, Delete removes the element
    await d.mouse.click(box.x + 2, box.y + box.height - 2).catch(() => {});
    await d.click(`[data-layer="${added.id}"]`);
    await d.keyboard.down("Control");
    await d.keyboard.press("z");
    await d.keyboard.up("Control");
    await sleep(100);
    await waitSaved();
    const undone = (await getEls()).find((e) => e.id === added.id)!;
    assert(Math.abs(undone.w - moved.w) < 1 && Math.abs(undone.h - moved.h) < 1, `undo → ${undone.w}x${undone.h}`);
    await d.keyboard.press("Delete");
    await sleep(100);
    await waitSaved();
    const final = await getEls();
    assert(!final.some((e) => e.id === added.id), "delete failed");
    await waitFor(ov, `!document.querySelector('.ov-stage')?.textContent?.includes("NEW TEXT")`);
    // 5) Scene Manager page renders the scenes
    await d.goto(`${BASE}/dashboard/scenes`, { waitUntil: "networkidle2" });
    await d.waitForFunction(`document.querySelectorAll('[data-scene]').length >= 8`, { timeout: 10000 });
    await sleep(800);
    await shot(d, "dashboard-scenes");
    await ctx.close();
    assert(errors.length === 0, `page errors: ${errors.join(" | ")}`);
    return `Bằng chuột thật: Text tool thêm layer → kéo ${dx.toFixed(0)},${dy.toFixed(0)}px → kéo góc đổi cỡ → Ctrl+Z hoàn tác → Delete; mỗi bước tự lưu DB và overlay đang mở cập nhật realtime`;
  });

  // TEST 9 – hard server outage
  await test("TEST 9", "Mất kết nối và tự reconnect", async () => {
    await stopServer();
    await waitFor(ov, `document.querySelector('.ov-root')?.dataset.socket === "reconnecting"`, 10000);
    await sleep(2000);
    await startServer();
    const t0 = Date.now();
    // Change config immediately after restart – the overlay must pick it up even if it was missed.
    await me.req("PATCH", `/api/overlays/${overlayId}`, { config: bg("starfield") });
    await waitFor(ov, `document.querySelector('.ov-root')?.dataset.socket === "open"`, 20000);
    await waitFor(ov, `document.querySelector('.ov-root')?.dataset.bg === "starfield"`, 8000);
    const ms = Date.now() - t0;
    await me.req("POST", "/api/simulator", { type: "CHAT", message: "after-reconnect" });
    await waitFor(ov, `document.querySelector('[data-testid="chat-feed"]')?.textContent?.includes("after-reconnect")`);
    return `Server bị kill → overlay báo reconnecting → tự kết nối lại sau ${ms}ms, nhận cấu hình bị lỡ và sự kiện mới`;
  });

  // TEST 10 – second device
  await test("TEST 10", "Đăng nhập thiết bị khác → Cloud Sync", async () => {
    await me.req("PATCH", "/api/account", { prefs: { performanceMode: true } });
    const device2 = new Session();
    const login = await device2.req("POST", "/api/auth/login", { email, password });
    assert(login.status === 200, `login ${login.status}`);
    const list = await device2.req<{ overlays: { id: string; config: { background: { layers: { effect: string }[] } } }[] }>("GET", "/api/overlays");
    const acc = await device2.req<{ prefs: { performanceMode?: boolean } }>("GET", "/api/account");
    const o = list.data.overlays.find((x) => x.id === overlayId);
    const layers = o?.config.background.layers.map((l) => l.effect).join(",");
    const scenes = await device2.req<{ scenes: { id: string; name: string }[] }>("GET", "/api/scenes");
    const tpls = await device2.req<{ templates: { id: string; name: string }[] }>("GET", "/api/templates");
    assert(scenes.data.scenes.some((x) => x.name === "E2E Scene"), "scenes not restored");
    assert(tpls.data.templates.some((x) => x.name === "E2E Template"), "templates not restored");
    assert(layers === "starfield", `overlay config not restored (${layers})`);
    assert(acc.data.prefs.performanceMode === true, "prefs not restored");
    return "Overlay (layout + background), template, scene và tùy chọn cá nhân được khôi phục từ PostgreSQL trên thiết bị thứ hai. Music/Media đồng bộ khi các module đó ra mắt";
  });

  await test("DEMO", "Demo Provider: trạng thái Demo Mode, không bao giờ Connected", async () => {
    const c = await me.req("POST", "/api/connections", { provider: "demo", action: "connect" });
    assert(c.status === 200, `connect ${c.status}`);
    await sleep(6000);
    const list = await me.req<{ providers: { id: string; status: string }[] }>("GET", "/api/connections");
    const demo = list.data.providers.find((p) => p.id === "demo");
    const tiktok = list.data.providers.find((p) => p.id === "tiktok");
    const ev = await me.req<{ events: { provider: string; isDemo: boolean }[] }>("GET", "/api/events?limit=50");
    const fromDemo = ev.data.events.filter((e) => e.provider === "demo");
    const tk = await me.req("POST", "/api/connections", { provider: "tiktok", action: "connect" });
    await me.req("POST", "/api/connections", { provider: "demo", action: "disconnect" });
    const stats = await me.req<{ real: { comments: number; gifts: number } }>("GET", "/api/stats");
    assert(demo?.status === "DEMO", `demo status ${demo?.status}`);
    assert(tiktok?.status === "DISCONNECTED", `tiktok status ${tiktok?.status}`);
    assert(fromDemo.length > 0 && fromDemo.every((e) => e.isDemo), "demo events missing or not flagged");
    assert(tk.status === 409, `tiktok connect should be refused, got ${tk.status}`);
    assert(stats.data.real.comments === 0 && stats.data.real.gifts === 0, "demo data leaked into real stats");
    return `Demo Mode phát ${fromDemo.length} sự kiện/6s (đều isDemo), TikTok vẫn Disconnected và từ chối kết nối giả (409), thống kê LIVE thật = 0`;
  });

  record("TEST 11", "Deploy HTTPS và thêm URL vào TikTok LIVE Studio", "NOT IMPLEMENTED", "Cần domain + hosting HTTPS (Milestone 6); không thể kiểm thử TikTok LIVE Studio từ môi trường này");

  // TEST 12 – several overlays at once
  await test("TEST 12", "Performance khi nhiều Overlay cùng chạy", async () => {
    // Heavy-ish setup: 2 animated background layers on top of the Main Gaming scene widgets.
    await me.req("PATCH", `/api/overlays/${overlayId}`, { config: bg("starfield", "energy-particles") });
    await waitFor(ov, `document.querySelector('.ov-root')?.dataset.bg === "starfield,energy-particles"`);
    const cfg = await me.req<{ overlay: { config: { layout: { elements: { type: string; props: { maxLines?: number } }[] }; background: { layers: { effect: string }[] } } } }>("GET", `/api/overlays/${overlayId}`);
    const chatLines = Math.min(20, cfg.data.overlay.config.layout.elements.find((e) => e.type === "chat")?.props.maxLines ?? 8);
    const fxNames = cfg.data.overlay.config.background.layers.map((l) => l.effect).join(" + ");
    const pages: Page[] = [];
    for (let i = 0; i < 4; i++) {
      const p = await incognito.newPage();
      await p.setViewport({ width: 540, height: 960 });
      await p.goto(BASE + overlayPath, { waitUntil: "networkidle2" });
      await waitFor(p, `document.querySelector('.ov-root')?.dataset.socket === "open"`);
      pages.push(p);
    }
    const health = (await (await fetch(`${BASE}/healthz`)).json()) as { realtime: { overlays: number } };
    const m0 = await Promise.all(pages.map((p) => p.metrics()));
    for (let i = 0; i < 20; i++) void me.req("POST", "/api/simulator", { type: "CHAT", message: `load ${i}` });
    await sleep(5000);
    const m1 = await Promise.all(pages.map((p) => p.metrics()));
    const got = await Promise.all(pages.map((p) => p.$eval('[data-testid="chat-feed"]', (e) => e.textContent ?? "")));
    const cpu = m1.map((m, i) => ((m.TaskDuration ?? 0) - (m0[i].TaskDuration ?? 0)) / 5);
    const heap = m1.map((m) => (m.JSHeapUsedSize ?? 0) / 1024 / 1024);
    for (const p of pages) await p.close();
    const missing = got.map((t) => (t.match(/load \d+/g) ?? []).length);
    assert(missing.every((n) => n === chatLines), `chat lines per overlay: ${missing.join(",")} (expected last ${chatLines} of 20)`);
    assert(health.realtime.overlays >= 5, `expected ≥5 overlay sockets, got ${health.realtime.overlays}`);
    return `5 overlay (scene Main Gaming: ${fxNames} + chat + gift + webcam frame) cùng chạy, 20 chat trong burst: CPU main-thread ~${(Math.max(...cpu) * 100).toFixed(1)}%/overlay, JS heap ${Math.max(...heap).toFixed(1)} MB/overlay (headless, chưa có game/LIVE Studio chạy song song)`;
  });

  // ───────────────────────── Gaming Animated Frame (14 acceptance tests) ─────────────────────────
  {
    const created = await me.req<{ overlay: { id: string; urlPath: string; config: { frame: { game: { x: number; y: number; w: number; h: number } } } } }>("POST", "/api/overlays", {
      kind: "GAMING_FRAME",
      name: "E2E Gaming Frame",
      width: 1080,
      height: 1920,
    });
    assert(created.status === 201, `create frame overlay ${created.status}`);
    const fId = created.data.overlay.id;
    const fPath = created.data.overlay.urlPath;
    const game = created.data.overlay.config.frame.game;
    const getFrame = async () => (await me.req<{ overlay: { config: { frame: FrameConfig } } }>("GET", `/api/overlays/${fId}`)).data.overlay.config.frame;
    const patchFrame = async (fn: (f: FrameConfig) => FrameConfig) => {
      const r = await me.req("PATCH", `/api/overlays/${fId}`, { config: { frame: fn(await getFrame()) } });
      assert(r.status === 200, `PATCH frame ${r.status} ${JSON.stringify(r.data).slice(0, 200)}`);
    };
    const fctx = await browser.createBrowserContext();
    const fp = await fctx.newPage();
    const ferrors: string[] = [];
    fp.on("pageerror", (e) => ferrors.push(String(e)));
    fp.on("console", (m) => m.type() === "error" && ferrors.push(m.text()));
    await fp.setViewport({ width: 1080, height: 1920 });
    await fp.goto(BASE + fPath, { waitUntil: "networkidle2" });
    await waitFor(fp, `document.querySelector('.ov-root')?.dataset.socket === "open" && !!document.querySelector('[data-frame]')`, 10000);
    await fp.evaluate(() => ((window as unknown as { __e2eMarker: number }).__e2eMarker = 42));
    await sleep(1500);
    const topRect = { x: 0, y: 0, width: 1080, height: game.y };
    const gameRect = { x: game.x, y: game.y, width: game.w, height: game.h };
    const botRect = { x: 0, y: game.y + game.h, width: 1080, height: 1920 - game.y - game.h };

    await test("GF1", "Frame: tỉ lệ 9:16 (1080×1920)", async () => {
      const r = await fp.$eval(".ov-stage", (e) => {
        const b = e.getBoundingClientRect();
        return { w: b.width, h: b.height, x: b.x, y: b.y };
      });
      assert(r.w === 1080 && r.h === 1920, `stage ${r.w}×${r.h}`);
      return `Stage ${r.w}×${r.h} (tỉ lệ ${(r.w / r.h).toFixed(4)} = 9/16)`;
    });
    await test("GF2", "Frame: artwork phía trên hiển thị", async () => {
      await waitFor(fp, `[...document.querySelectorAll('[data-frame] .gf-layer img')].every((i) => i.complete && i.naturalWidth > 0)`);
      const s = await alphaStats(fp, topRect);
      assert(s.coverage > 0.98, `coverage ${s.coverage}`);
      return `Phủ ${(s.coverage * 100).toFixed(1)}% vùng trên (${topRect.height}px), artwork ${await fp.$eval("[data-frame]", (e) => (e as HTMLElement).dataset.frameArtwork)}`;
    });
    await test("GF3", "Frame: artwork phía dưới hiển thị", async () => {
      const s = await alphaStats(fp, botRect);
      assert(s.coverage > 0.98, `coverage ${s.coverage}`);
      return `Phủ ${(s.coverage * 100).toFixed(1)}% vùng dưới (${botRect.height}px)`;
    });
    await test("GF4", "Frame: vùng gameplay ở giữa trong suốt tuyệt đối", async () => {
      const s = await alphaStats(fp, gameRect);
      assert(s.max === 0, `max alpha ${s.max}, coverage ${s.coverage}`);
      return `Vùng ${game.w}×${game.h} tại y=${game.y}: alpha lớn nhất = 0 (mọi pixel trong suốt)`;
    });
    await test("GF5", "Frame: hiệu ứng không che gameplay (kể cả khi có quà Legendary)", async () => {
      await patchFrame((f) => ({ ...f, top: { ...f.top, magic: ["rays", "aura", "lightning"] }, bottom: { ...f.bottom, magic: ["waves", "fire", "ring"], lightSweep: true }, particles: { ...f.particles, count: 300 } }));
      await waitFor(fp, `document.querySelectorAll('[data-magic]').length >= 6`);
      await me.req("POST", "/api/simulator", { type: "GIFT", giftName: "Galaxy" });
      await me.req("POST", "/api/simulator", { type: "GIFT", giftName: "Rose" });
      await waitFor(fp, `!!document.querySelector('[data-reaction="legendary"]') && !!document.querySelector('.gf-rose')`);
      let max = 0;
      for (let i = 0; i < 4; i++) {
        max = Math.max(max, (await alphaStats(fp, gameRect)).max);
        await sleep(300);
      }
      assert(max === 0, `gameplay pixels painted (alpha ${max})`);
      return "6 hiệu ứng phép + 300 hạt + Legendary + Rose cùng lúc: vùng gameplay vẫn alpha = 0 (4 lần chụp)";
    });
    await test("GF6", "Frame: không scrollbar, không margin/padding", async () => {
      const c = await fp.evaluate(() => ({
        sh: document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth,
        ov: getComputedStyle(document.body).overflow,
        m: getComputedStyle(document.body).margin,
        p: getComputedStyle(document.body).padding,
        bg: getComputedStyle(document.body).backgroundColor,
      }));
      assert(c.sh && c.ov === "hidden" && c.m === "0px" && c.p === "0px", JSON.stringify(c));
      assert(c.bg === "rgba(0, 0, 0, 0)", `body bg ${c.bg}`);
      return "overflow hidden, margin 0, padding 0, nền body trong suốt";
    });
    await test("GF7", "Frame: không có viền đen / letterbox", async () => {
      const r = await fp.$eval(".ov-stage", (e) => e.getBoundingClientRect().toJSON());
      assert(r.x === 0 && r.y === 0 && r.width === 1080 && r.height === 1920, `stage ${JSON.stringify(r)}`);
      const corners = await Promise.all([
        alphaStats(fp, { x: 0, y: 0, width: 8, height: 8 }),
        alphaStats(fp, { x: 1072, y: 1912, width: 8, height: 8 }),
      ]);
      assert(corners.every((c) => c.coverage === 1), "corners not covered by artwork");
      const img = await fp.$eval('[data-frame] .gf-layer img', (i) => getComputedStyle(i).objectFit);
      assert(img === "cover", `object-fit ${img}`);
      return "Stage khớp đúng 0,0–1080×1920, góc phủ artwork, ảnh object-fit: cover (không méo, không dải đen)";
    });
    await test("GF8", "Frame: animation chạy (artwork, hạt, phép)", async () => {
      const f0 = await fp.$$eval("canvas[data-frame-particles]", (cs) => cs.map((c) => Number((c as HTMLElement).dataset.frames ?? 0)));
      const anims = await fp.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);
      await sleep(1500);
      const f1 = await fp.$$eval("canvas[data-frame-particles]", (cs) => cs.map((c) => Number((c as HTMLElement).dataset.frames ?? 0)));
      const moving = await fp.$eval("[data-frame] .gf-layer", (e) => getComputedStyle(e).animationName);
      assert(f1.length === 2 && f1.every((v, i) => v > f0[i]), `particle frames ${f0} → ${f1}`);
      assert(anims > 3 && moving !== "none", `animations ${anims} / ${moving}`);
      return `${anims} CSS animation đang chạy (artwork: ${moving}), 2 lớp hạt vẽ liên tục (${f0.join("/")} → ${f1.join("/")} khung)`;
    });
    await test("GF9", "Frame: đổi artwork (có sẵn + ảnh tải lên) không đổi URL, cập nhật realtime", async () => {
      const url0 = fp.url();
      await patchFrame((f) => ({ ...f, artwork: { kind: "builtin", id: "ice-kingdom" } }));
      await waitFor(fp, `document.querySelector('[data-frame]')?.dataset.frameArtwork === "builtin:ice-kingdom"`);
      // upload a real PNG through the media API, then use it
      const fd = new FormData();
      fd.append("file", new Blob([new Uint8Array(makePng(90, 160))], { type: "image/png" }), "e2e-art.png");
      fd.append("category", "galaxy");
      const up = await fetch(`${BASE}/api/media`, { method: "POST", headers: { Origin: BASE, Cookie: me.cookie }, body: fd });
      const upBody = (await up.json()) as { media: { id: string; width: number; height: number } };
      assert(up.status === 201 && upBody.media.width === 90 && upBody.media.height === 160, `upload ${up.status} ${JSON.stringify(upBody)}`);
      const bad = await fetch(`${BASE}/api/media`, { method: "POST", headers: { Origin: BASE, Cookie: me.cookie }, body: (() => { const b = new FormData(); b.append("file", new Blob(["<svg onload=alert(1)>"], { type: "image/png" }), "x.png"); return b; })() });
      assert(bad.status === 400, `fake image accepted (${bad.status})`);
      await patchFrame((f) => ({ ...f, artwork: { kind: "media", id: upBody.media.id } }));
      await waitFor(fp, `(() => { const i = document.querySelector('[data-frame] .gf-layer img'); return i && i.src.includes("/media/") && i.complete && i.naturalWidth === 90; })()`);
      const marker = await fp.evaluate(() => (window as unknown as { __e2eMarker?: number }).__e2eMarker);
      assert(fp.url() === url0 && marker === 42, "page URL changed or reloaded");
      const other = await new Session().req("GET", `/api/media/${upBody.media.id}`);
      assert(other.status === 401, `media readable without login (${other.status})`);
      return "Built-in → Ice Kingdom → ảnh PNG tải lên (qua link token): URL giữ nguyên, không reload; file giả bị từ chối; ảnh không xem được khi chưa đăng nhập";
    });
    await test("GF10", "Frame: phản ứng quà trong Demo Mode (tự tắt sau vài giây)", async () => {
      await waitFor(fp, `document.querySelector('[data-frame]')?.dataset.giftReaction === "none"`, 10000);
      await me.req("POST", "/api/simulator", { type: "GIFT", giftName: "Rose" });
      await waitFor(fp, `document.querySelector('[data-frame]')?.dataset.giftReaction === "rose" && document.querySelectorAll('.gf-rose').length > 5 && !!document.querySelector('.gf-demo-tag')`);
      await me.req("POST", "/api/simulator", { type: "GIFT", giftName: "Diamond" });
      await waitFor(fp, `!!document.querySelector('[data-reaction="special"]')`);
      await me.req("POST", "/api/simulator", { type: "GIFT", giftName: "Legendary" });
      await waitFor(fp, `!!document.querySelector('[data-reaction="legendary"]')`);
      const sound = await fp.$eval("[data-frame]", (e) => (e as HTMLElement).dataset.reactionSound);
      await waitFor(fp, `document.querySelector('[data-frame]')?.dataset.giftReaction === "none"`, 8000);
      // DEMO hidden → no reaction
      await me.req("PATCH", `/api/overlays/${fId}`, { config: { alerts: { showDemo: false } } });
      await sleep(800);
      await me.req("POST", "/api/simulator", { type: "GIFT", giftName: "Galaxy" });
      await sleep(1200);
      const none = await fp.$eval("[data-frame]", (e) => (e as HTMLElement).dataset.giftReaction);
      await me.req("PATCH", `/api/overlays/${fId}`, { config: { alerts: { showDemo: true } } });
      assert(none === "none", `reacted to demo gift while DEMO hidden (${none})`);
      return `Rose → hoa hồng bay (nhãn DEMO), Diamond → special, Legendary → ánh sáng toàn khung, âm thanh: ${sound}; tự tắt; tắt DEMO thì không phản ứng`;
    });
    await test("GF11", "Frame: audio reaction khi có quyền âm thanh", async () => {
      await patchFrame((f) => ({ ...f, audio: { ...f.audio, enabled: true }, bottom: { ...f.bottom, visualizer: true } }));
      await waitFor(fp, `document.querySelector('[data-frame]')?.dataset.audio === "active"`, 10000);
      await waitFor(fp, `document.querySelector('[data-frame-visualizer]')?.dataset.active === "1"`, 8000);
      // the level must come from the real signal (Chrome's fake microphone beeps periodically)
      await waitFor(fp, `Number(getComputedStyle(document.querySelector('[data-frame]')).getPropertyValue('--gf-audio')) > 0.01`, 8000);
      const lvl = await fp.$eval("[data-frame]", (e) => getComputedStyle(e).getPropertyValue("--gf-audio"));
      await patchFrame((f) => ({ ...f, audio: { ...f.audio, enabled: false } }));
      await waitFor(fp, `document.querySelector('[data-frame]')?.dataset.audio === "off" && !document.querySelector('[data-frame-visualizer]')`);
      return `Micro (thiết bị giả lập của Chrome, đã cấp quyền) → trạng thái active, visualizer vẽ từ tín hiệu thật, mức âm đo được ${Number(lvl).toFixed(2)} (> 0); tắt thì visualizer biến mất`;
    });
    await test("GF12", "Frame: hoạt động qua HTTPS (không phụ thuộc localhost)", async () => {
      const html = await (await fetch(BASE + fPath)).text();
      assert(!/localhost|127\.0\.0\.1/.test(html.replace(new RegExp(BASE, "g"), "")), "hard-coded localhost in overlay HTML");
      const srcs = await fp.$$eval("img", (is) => is.map((i) => i.getAttribute("src") ?? ""));
      assert(srcs.every((s) => s.startsWith("/") || s.startsWith("data:")), `absolute asset URLs: ${srcs.filter((s) => !s.startsWith("/") && !s.startsWith("data:")).join(",")}`);
      return "Mọi tài nguyên dùng đường dẫn tương đối / data URI, không có localhost → chạy được trên domain HTTPS (Railway). Kiểm tra trực tiếp trên domain Railway cần làm sau khi deploy";
    });
    record("GF13", "Frame: thêm vào TikTok LIVE Studio", "NOT IMPLEMENTED", "Không thể chạy TikTok LIVE Studio trong môi trường kiểm thử – cần bạn thử theo hướng dẫn (nguồn Liên kết đã chứng minh hỗ trợ trong suốt ở lần trước)");
    await test("GF14", "Frame: hiệu suất ổn định + chế độ máy yếu", async () => {
      await patchFrame((f) => ({ ...f, particles: { ...f.particles, count: 120 }, top: { ...f.top, magic: ["rays", "aura"] }, bottom: { ...f.bottom, magic: ["ring"] } }));
      await sleep(1500);
      const m0 = await fp.metrics();
      await sleep(5000);
      const m1 = await fp.metrics();
      const cpu = ((m1.TaskDuration ?? 0) - (m0.TaskDuration ?? 0)) / 5;
      const heap = (m1.JSHeapUsedSize ?? 0) / 1024 / 1024;
      const countOf = () => fp.$$eval("canvas[data-frame-particles]", (cs) => cs.reduce((s, c) => s + Number((c as HTMLElement).dataset.count ?? 0), 0));
      const nQuality = await countOf();
      await me.req("PATCH", `/api/overlays/${fId}`, { config: { performance: { mode: "low-power" } } });
      await sleep(2500);
      const nLow = await countOf();
      await me.req("PATCH", `/api/overlays/${fId}`, { config: { performance: { mode: "balanced" } } });
      assert(cpu < 0.6, `CPU ${cpu}`);
      assert(nLow < nQuality, `low-power particles ${nLow} !< ${nQuality}`);
      assert(ferrors.length === 0, `console errors: ${ferrors.slice(0, 3).join(" | ")}`);
      return `CPU main-thread ~${(cpu * 100).toFixed(1)}%, heap ${heap.toFixed(1)} MB (1080×1920, 3 phép + 120 hạt); máy yếu: ${nQuality} → ${nLow} hạt @30FPS; 0 lỗi console`;
    });
    await shot(fp, "overlay-gaming-frame", true);

    await test("GF-DASH", "Dashboard Gaming Animated Frame: preset, kéo khung game → Overlay cập nhật realtime", async () => {
      const ctx = await browser.createBrowserContext();
      const d = await ctx.newPage();
      const errs: string[] = [];
      d.on("pageerror", (e) => errs.push(String(e)));
      await d.setViewport({ width: 1500, height: 1000 });
      await d.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
      await d.type('input[name="email"]', email);
      await d.type('input[name="password"]', password);
      await d.click('button[type="submit"]');
      await d.waitForFunction(`location.pathname === "/dashboard"`, { timeout: 10000 });
      await d.goto(`${BASE}/dashboard/gaming-frame?id=${fId}`, { waitUntil: "networkidle2" });
      await d.waitForSelector('[data-testid="frame-preset-fire-dragon"]', { timeout: 10000 });
      await d.click('[data-testid="frame-preset-fire-dragon"]');
      await waitFor(fp, `document.querySelector('[data-frame]')?.dataset.framePreset === "fire-dragon"`, 10000);
      await shot(d, "dashboard-gaming-frame");
      // drag the gameplay window down by 40 canvas px
      const before = (await getFrame()).game;
      const rect = (await (await d.$('[data-testid="game-rect"]'))!.boundingBox())!;
      const scale = rect.width / before.w;
      await d.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
      await d.mouse.down();
      await d.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2 + 20 * scale, { steps: 4 });
      await d.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2 + 40 * scale, { steps: 4 });
      await d.mouse.up();
      await d.waitForFunction(`document.querySelector('[data-testid="frame-save-state"]')?.textContent?.includes("Đã lưu")`, { timeout: 10000 });
      await sleep(400);
      const after = (await getFrame()).game;
      assert(Math.abs(after.y - (before.y + 40)) <= 2, `game y ${before.y} → ${after.y}`);
      await waitFor(fp, `(() => { const b = document.querySelector('[data-frame-border]'); return b && Math.abs(parseFloat(b.style.top) - (${after.y} - parseFloat(b.style.borderWidth))) < 1; })()`);
      for (const t of ["top", "bottom", "game", "animation", "particle", "gift", "audio", "export"]) {
        await d.click(`[data-testid="tab-${t}"]`);
        await sleep(150);
      }
      await d.click('[data-testid="tab-library"]');
      // restore position for later tests
      await patchFrame((f) => ({ ...f, game: before }));
      assert(errs.length === 0, errs.join(" | "));
      await ctx.close();
      return `Bấm preset FIRE DRAGON → overlay đổi ngay; kéo khung game xuống 40px (y ${before.y} → ${after.y}) → lưu & overlay cập nhật; 9 tab mở không lỗi`;
    });
    await fctx.close();
  }

  // Comment reader. The speech engine is stubbed (headless Chrome has no voices) and TikFinity is
  // played by a local WebSocket server; everything between them is the real app.
  {
    const vctx = await browser.createBrowserContext();
    const v = await vctx.newPage();
    const verrs: string[] = [];
    v.on("pageerror", (e) => verrs.push(String(e)));
    await v.setViewport({ width: 1500, height: 1000 });
    // A string, not a function: tsx rewrites named classes/functions with a helper the page lacks.
    await v.evaluateOnNewDocument(`(() => {
      window.__spoken = [];
      window.__overlap = 0;
      let active = 0;
      const voices = [
        { voiceURI: "en-test", name: "Test English", lang: "en-US" },
        { voiceURI: "vi-test", name: "Test Vietnamese", lang: "vi-VN" },
      ];
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
      Object.defineProperty(window, "speechSynthesis", {
        value: {
          getVoices: () => voices,
          addEventListener() {},
          removeEventListener() {},
          cancel() {},
          speak(u) {
            if (active++) window.__overlap++;
            window.__spoken.push(u.voice.lang + "|" + u.text);
            setTimeout(() => { active--; u.onend(); }, 120);
          },
        },
      });
    })()`);
    const spoken = () => v.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken);
    const chat = (message: string) => me.req("POST", "/api/simulator", { type: "CHAT", username: "ban_test", message });

    await test("VOICE1", "Giọng đọc: đọc bình luận Demo, lọc từ cấm, giữ khi chuyển trang", async () => {
      await v.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
      await v.type('input[name="email"]', email);
      await v.type('input[name="password"]', password);
      await v.click('button[type="submit"]');
      await v.waitForFunction(`location.pathname === "/dashboard"`, { timeout: 10000 });
      await v.goto(`${BASE}/dashboard/chat-voice`, { waitUntil: "networkidle2" });
      await chat("trước khi bật");
      await v.waitForSelector('[data-testid="voice-toggle"]:not([disabled])');
      await v.click('[data-testid="voice-toggle"]');
      await sleep(300);
      await chat("Hay quáaaa 🔥 ko tin đc");
      await chat("vcl luôn");
      await chat("câu thứ hai");
      await waitFor(v, `window.__spoken.length >= 2 && document.querySelector('[data-testid="voice-log"]').innerText.includes("từ bị chặn")`);
      await shot(v, "dashboard-chat-voice");
      // client-side navigation must not stop the voice
      await v.click('aside a[href="/dashboard/simulator"]');
      await v.waitForFunction(`location.pathname === "/dashboard/simulator"`);
      await chat("sau khi chuyển trang");
      await waitFor(v, `window.__spoken.length >= 3`);
      const list = await spoken();
      const want = ["Hay quá không tin được", "câu thứ hai", "sau khi chuyển trang"].map((t) => `vi-VN|ban test nói: ${t}`);
      assert(JSON.stringify(list) === JSON.stringify(want), `spoken ${JSON.stringify(list)}`);
      return `Đọc đúng thứ tự ${list.length} câu bằng giọng vi-VN (bộ phát âm giả lập), bỏ câu có từ cấm, vẫn đọc khi sang trang khác`;
    });

    await test("VOICE2", "Giọng đọc: bình luận qua TikFinity (giả lập) → sự kiện thật → đọc, chống trùng, kết nối lại", async () => {
      const port = PORT + 57;
      let wss = new WebSocketServer({ port, host: "127.0.0.1" });
      const send = (event: string, data: object) => wss.clients.forEach((c) => c.send(JSON.stringify({ event, data })));
      const status = (t: string) => waitFor(v, `document.querySelector('[data-testid="bridge-status"]')?.innerText.includes(${JSON.stringify(t)})`, 15000);
      try {
        await v.click('aside a[href="/dashboard/chat-voice"]');
        await v.waitForSelector('[data-testid="bridge-port"]:not([disabled])');
        await v.click('[data-testid="bridge-port"]', { count: 3 });
        await v.keyboard.type(String(port));
        await v.keyboard.press("Tab");
        await waitFor(v, `document.querySelector('[data-testid="voice-save"]')?.innerText === "Đã lưu"`);
        await v.click('[data-testid="bridge-toggle"]');
        await status("chờ LIVE"); // an open socket alone must not look like a LIVE connection
        const before = (await me.req<{ real: { comments: number } }>("GET", "/api/stats")).data.real.comments;
        const msg = { comment: "chào từ LIVE", uniqueId: "nguoixem", nickname: "Người Xem", msgId: `m-${Date.now()}` };
        send("chat", msg);
        send("chat", msg);
        await status("Đang nhận LIVE");
        await waitFor(v, `window.__spoken.at(-1) === "vi-VN|Người Xem nói: chào từ LIVE"`);
        wss.clients.forEach((c) => c.terminate());
        await new Promise((r) => wss.close(r));
        await status("thử lại");
        wss = new WebSocketServer({ port, host: "127.0.0.1" });
        await status("chờ LIVE");
        send("chat", { ...msg, comment: "đã kết nối lại", msgId: `n-${Date.now()}` });
        await waitFor(v, `window.__spoken.at(-1) === "vi-VN|Người Xem nói: đã kết nối lại"`);
        await sleep(500);
        const after = (await me.req<{ real: { comments: number } }>("GET", "/api/stats")).data.real.comments;
        assert(after - before === 2, `real comments +${after - before}`);
        assert((await spoken()).length === 5, `spoken ${(await spoken()).length}`);
        assert((await v.evaluate(() => (window as unknown as { __overlap: number }).__overlap)) === 0, "voices overlapped");
        const acc = await me.req<{ prefs: { chatVoice?: { tikfinityPort: number } } }>("GET", "/api/account");
        assert(acc.data.prefs.chatVoice?.tikfinityPort === port, "settings not synced");
        await v.click('[data-testid="voice-toggle"]');
        await chat("sau khi dừng");
        await sleep(500);
        assert((await spoken()).length === 5, "kept reading after stop");
        assert(verrs.length === 0, verrs.join(" | "));
        return "Mở cổng chưa có LIVE → không báo đã nhận LIVE; gửi trùng 2 lần chỉ đọc và đếm 1; tự kết nối lại; cài đặt lưu trên tài khoản; dừng thì im";
      } finally {
        wss.clients.forEach((c) => c.terminate());
        wss.close();
      }
    });
    record("VOICE3", "Giọng đọc: TikFinity Desktop + phiên LIVE thật", "NOT IMPLEMENTED", "Không chạy được TikFinity (Windows) trong môi trường kiểm thử – cần thử trên máy live");
    await vctx.close();
  }

  // Dashboard UI smoke test with screenshots
  await test("UI", "Dashboard: đăng nhập bằng form, sidebar, trạng thái realtime", async () => {
    const ctx = await browser.createBrowserContext();
    const d = await ctx.newPage();
    await d.setViewport({ width: 1440, height: 900 });
    await d.goto(`${BASE}/dashboard`, { waitUntil: "networkidle2" });
    assert(d.url().includes("/login"), "dashboard not protected");
    await shot(d, "login");
    await d.type('input[name="email"]', email);
    await d.type('input[name="password"]', password);
    await d.click('button[type="submit"]');
    await d.waitForFunction(`location.pathname === "/dashboard"`, { timeout: 10000 });
    await d.waitForFunction(`document.body.innerText.includes("Connected") && document.body.innerText.includes("Event Connections")`, { timeout: 10000 });
    const navCount = await d.$$eval("aside nav a", (a) => a.length);
    const text = await d.evaluate(() => document.body.innerText);
    assert(navCount === 15, `sidebar items ${navCount}`);
    const tiktokCard = text.match(/TikTok LIVE[\s\S]{0,80}/i)?.[0] ?? "";
    assert(/Disconnected/i.test(tiktokCard) && !/\bConnected\b/.test(tiktokCard.replace(/Disconnected/gi, "")), `TikTok card: ${tiktokCard}`);
    await sleep(800);
    await shot(d, "dashboard-overview");
    for (const [path, name] of [
      ["/dashboard/overlays", "dashboard-overlay-studio"],
      ["/dashboard/background", "dashboard-background"],
      ["/dashboard/scenes", "dashboard-scenes-ui"],
      ["/dashboard/simulator", "dashboard-simulator"],
      ["/dashboard/connections", "dashboard-connections"],
    ] as const) {
      await d.goto(BASE + path, { waitUntil: "networkidle2" });
      await sleep(1200);
      await shot(d, name);
    }
    await ctx.close();
    return "Form login hoạt động, 15 mục sidebar, WebSocket Connected, TikTok LIVE hiển thị Disconnected (không giả Connected)";
  });

  await browser.close();
  await stopServer();

  console.log("\n| Test | Kết quả | Ghi chú |\n|---|---|---|");
  for (const r of results) console.log(`| ${r.id} ${r.name} | ${r.result} | ${r.note} |`);
  process.exit(results.some((r) => r.result === "FAIL") ? 1 : 0);
}

main().catch(async (err) => {
  console.error(err);
  await stopServer();
  process.exit(1);
});
