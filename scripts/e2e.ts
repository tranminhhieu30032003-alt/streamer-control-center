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
import puppeteer, { type Browser, type Page } from "puppeteer-core";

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
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"],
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
    const png = await ov.screenshot({ omitBackground: true, encoding: "base64", clip: { x: 0, y: 0, width: 20, height: 20 } });
    const alpha = await ov.evaluate(async (b64) => {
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
      for (let i = 3; i < d.length; i += 4) max = Math.max(max, d[i]);
      return max;
    }, png);
    assert(alpha === 0, `pixel alpha ${alpha}`);
    return "200 không cần đăng nhập, html/body transparent, margin 0, không scrollbar, pixel alpha = 0";
  });

  // TEST 3
  await test("TEST 3", "Đổi background trong Dashboard → Overlay cập nhật", async () => {
    const before = await ov.$eval(".ov-root", (e) => Number((e as HTMLElement).dataset.version));
    const t0 = Date.now();
    const r = await me.req("PATCH", `/api/overlays/${overlayId}`, { config: { background: { effect: "neon-grid", color: "#FF3CAC" } } });
    assert(r.status === 200, `PATCH ${r.status}`);
    await waitFor(ov, `document.querySelector('.ov-root')?.dataset.bg === "neon-grid" && !!document.querySelector('.bg-grid')`);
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
        const cards = document.querySelectorAll(".gift-card");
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

  // TEST 9 – hard server outage
  await test("TEST 9", "Mất kết nối và tự reconnect", async () => {
    await stopServer();
    await waitFor(ov, `document.querySelector('.ov-root')?.dataset.socket === "reconnecting"`, 10000);
    await sleep(2000);
    await startServer();
    const t0 = Date.now();
    // Change config immediately after restart – the overlay must pick it up even if it was missed.
    await me.req("PATCH", `/api/overlays/${overlayId}`, { config: { background: { effect: "starfield" } } });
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
    const list = await device2.req<{ overlays: { id: string; config: { background: { effect: string } } }[] }>("GET", "/api/overlays");
    const acc = await device2.req<{ prefs: { performanceMode?: boolean } }>("GET", "/api/account");
    const o = list.data.overlays.find((x) => x.id === overlayId);
    assert(o?.config.background.effect === "starfield", "overlay config not restored");
    assert(acc.data.prefs.performanceMode === true, "prefs not restored");
    return "Phạm vi M1: overlay, cấu hình background, tùy chọn cá nhân được khôi phục từ PostgreSQL. Preset/Scene/Music/Media sẽ đồng bộ khi các module đó ra mắt";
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
    assert(missing.every((n) => n === 8), `chat lines per overlay: ${missing.join(",")} (expected last 8 of 20)`);
    assert(health.realtime.overlays >= 5, `expected ≥5 overlay sockets, got ${health.realtime.overlays}`);
    return `5 overlay (starfield + chat + gift) cùng chạy, 20 chat trong burst: CPU main-thread ~${(Math.max(...cpu) * 100).toFixed(1)}%/overlay, JS heap ${Math.max(...heap).toFixed(1)} MB/overlay (headless, chưa có game/LIVE Studio chạy song song)`;
  });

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
    assert(navCount === 13, `sidebar items ${navCount}`);
    const tiktokCard = text.match(/TikTok LIVE[\s\S]{0,80}/i)?.[0] ?? "";
    assert(/Disconnected/i.test(tiktokCard) && !/\bConnected\b/.test(tiktokCard.replace(/Disconnected/gi, "")), `TikTok card: ${tiktokCard}`);
    await sleep(800);
    await shot(d, "dashboard-overview");
    for (const [path, name] of [
      ["/dashboard/overlays", "dashboard-overlay-studio"],
      ["/dashboard/background", "dashboard-background"],
      ["/dashboard/simulator", "dashboard-simulator"],
      ["/dashboard/connections", "dashboard-connections"],
    ] as const) {
      await d.goto(BASE + path, { waitUntil: "networkidle2" });
      await sleep(1200);
      await shot(d, name);
    }
    await ctx.close();
    return "Form login hoạt động, 13 mục sidebar, WebSocket Connected, TikTok LIVE hiển thị Disconnected (không giả Connected)";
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
