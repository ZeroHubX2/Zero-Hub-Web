const http = require("http");
const crypto = require("crypto");

const env = (name, fallback = "") => (process.env[name] || fallback).trim();

const PORT = Number(process.env.PORT) || 3000;
const WEBHOOK_URL = env("DISCORD_WEBHOOK_URL");
const SALES_WEBHOOK_URL = env("SALES_WEBHOOK_URL");
const ALLOWED_ORIGINS = env("ALLOWED_ORIGINS", "https://zerohub-shop.pages.dev,http://localhost:5510,http://127.0.0.1:5510")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const SUPABASE_URL = env("SUPABASE_URL").replace(/\/+$/, "");
const SUPABASE_KEY = env("SUPABASE_SERVICE_ROLE_KEY");
const GITHUB_TOKEN = env("GITHUB_TOKEN");
const GITHUB_REPO = env("GITHUB_REPO");
const GITHUB_BRANCH = env("GITHUB_BRANCH", "main");
const GITHUB_API = env("GITHUB_API", "https://api.github.com").replace(/\/+$/, "");
const HIDDEN_GAMES = new Set([]);
const SCRIPT_FILES = (() => {
  const defaults = {
    loader: "loader.lua",
    egg: "egg.lua",
    animezero: "animezero.lua",
    astd: "astd.lua",
    sta: "sta.lua",
    animeeyes: "animeeyes.lua",
    aotr: "aotr.lua",
    venom: "venom.lua",
    throwfood: "throwfood.lua",
    mahanakhon: "mahanakhon.lua",
    acx: "acx.lua",
    zday: "zday.lua",
    thepran: "thepran.lua",
    khontai: "khontai.lua",
  };
  try {
    return { ...defaults, ...JSON.parse(env("SCRIPT_FILES", "{}")) };
  } catch {
    return defaults;
  }
})();
const TRUEMONEY_PHONE = env("TRUEMONEY_PHONE").replace(/\D/g, "");
const ADMIN_TOKEN = env("ADMIN_TOKEN");
const SHOP_URL = env("SHOP_URL", "https://zerohub-shop.pages.dev");
// Cloudflare Worker ที่ส่งไฟล์สคริปต์ (ไม่ตั้ง = ส่งผ่าน Render แบบเดิม)
const CDN_URL = env("CDN_URL").replace(/\/+$/, "");
const CDN_SECRET = env("CDN_SECRET");
// ลิงก์สำรอง (Cloudflare Worker ส่งต่อมาที่นี่): Worker แนบ token นี้ + IP จริงของผู้ใช้ + โดเมนของ Worker
const PROXY_TOKEN = env("PROXY_TOKEN") || (CDN_SECRET ? crypto.createHmac("sha256", CDN_SECRET).update("zh-api-proxy").digest("base64url") : "");
// ลายเซ็นคำตอบเช็คคีย์: สคริปต์ที่ obf แล้วฝังคีย์ของเกมตัวเองไว้ (guardKey) และยอมรับเฉพาะคำตอบที่เซ็นถูก
// ห้ามเปลี่ยน PROXY_TOKEN/CDN_SECRET โดยไม่ตั้ง GUARD_SECRET เป็นค่าเดิมก่อน ไม่งั้นทุกเกมที่ obf แล้วเช็คคีย์ไม่ผ่าน
const GUARD_ROOT = env("GUARD_SECRET") || (PROXY_TOKEN ? crypto.createHmac("sha256", PROXY_TOKEN).update("zh-guard-root").digest("hex") : "");
function guardKey(game) {
  return crypto.createHmac("sha256", GUARD_ROOT).update(`zh-guard:${game}`).digest("hex").slice(0, 48);
}
// ข้อความแจ้งเตือนในเกม (ตั้งใน Render env ได้เลย ไม่ต้อง obf ใหม่) เช่น แจ้งปิดปรับปรุง
const GUARD_NOTICE = env("GUARD_NOTICE").slice(0, 200);
// รูปแบนเนอร์บอทเก็บบน Cloudflare Pages (bandwidth ฟรี)
const ASSET_BASE = env("ASSET_BASE", `${SHOP_URL}/assets`).replace(/\/+$/, "");
const TRUEMONEY_BASE = env("TRUEMONEY_BASE", "https://gift.truemoney.com").replace(/\/+$/, "");
const TRUEMONEY_PROXY_SECRET = env("TRUEMONEY_PROXY_SECRET");
const SESSION_SECRET = env("SESSION_SECRET") || crypto.createHash("sha256").update(`zh-session:${SUPABASE_KEY}`).digest("hex");
const DISCORD_PUBLIC_KEY = env("DISCORD_PUBLIC_KEY");
const DISCORD_APP_ID = env("DISCORD_APP_ID");
const DISCORD_BOT_TOKEN = env("DISCORD_BOT_TOKEN");
const DISCORD_GUILD_ID = env("DISCORD_GUILD_ID");
const DISCORD_BUYER_ROLE_ID = env("DISCORD_BUYER_ROLE_ID");
const DISCORD_FREE_ROLE_ID = env("DISCORD_FREE_ROLE_ID");
const DISCORD_ADMIN_ROLE_IDS = env("DISCORD_ADMIN_ROLE_IDS").split(",").map((s) => s.trim()).filter(Boolean);
const DISCORD_ADMIN_IDS = env("DISCORD_ADMIN_IDS").split(",").map((s) => s.trim()).filter(Boolean);

const TOPICS = ["สคริปต์ใช้งานไม่ได้", "เสนอแมพใหม่", "เสนอฟีเจอร์", "อื่นๆ"];
const KEY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const DISCORD_API = "https://discord.com/api/v10";
const DISCORD_PROXY_URL = env("DISCORD_PROXY_URL").replace(/\/+$/, "");
const DISCORD_PROXY_SECRET = env("DISCORD_PROXY_SECRET");

function discordFetch(url, init = {}) {
  if (DISCORD_PROXY_URL && String(url).startsWith("https://discord.com/api/")) {
    url = DISCORD_PROXY_URL + String(url).slice("https://discord.com".length);
    init = { ...init, headers: { ...(init.headers || {}), "x-zh-secret": DISCORD_PROXY_SECRET } };
  }
  return fetch(url, init);
}

const limiters = [];
function limiter(limit, windowMs) {
  const hits = new Map();
  limiters.push({ hits, windowMs });
  return (id) => {
    const now = Date.now();
    const list = (hits.get(id) || []).filter((t) => now - t < windowMs);
    if (list.length >= limit) {
      hits.set(id, list);
      return true;
    }
    list.push(now);
    hits.set(id, list);
    return false;
  };
}
setInterval(() => {
  const now = Date.now();
  for (const { hits, windowMs } of limiters) {
    for (const [id, list] of hits) {
      if (list.every((t) => now - t >= windowMs)) hits.delete(id);
    }
  }
}, 5 * 60 * 1000).unref();

const contactLimited = limiter(3, 10 * 60 * 1000);
const loaderLimited = limiter(60, 10 * 60 * 1000);
const webKeyLimited = limiter(30, 10 * 60 * 1000);
const redeemLimited = limiter(6, 10 * 60 * 1000);
const sessionLimited = limiter(120, 10 * 60 * 1000);
const coreLimited = limiter(30, 10 * 60 * 1000);
const userLimited = limiter(60, 10 * 60 * 1000);
const adminFailLimited = limiter(10, 15 * 60 * 1000);

function corsHeaders(origin) {
  if (!ALLOWED_ORIGINS.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers });
  res.end(JSON.stringify(body));
}

function sendText(res, status, text, headers = {}) {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...headers });
  res.end(text);
}

function isBrowser(req) {
  const h = req.headers;
  if (!/Mozilla\//.test(String(h["user-agent"] || ""))) return false;
  if (h["sec-fetch-dest"] || h["sec-fetch-mode"] || h["sec-ch-ua"]) return true;
  return /text\/html/i.test(String(h.accept || ""));
}

const DENIED_PAGE = `<!doctype html>
<html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Zero Hub | Access Denied</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Kanit:wght@300;400;600;700&display=swap">
<style>
*{box-sizing:border-box}html,body{margin:0;height:100%}
body{font-family:Kanit,system-ui,sans-serif;color:#fff;display:grid;place-items:center;padding:16px;
background:radial-gradient(ellipse 60% 45% at 50% 40%,rgba(200,15,45,.28),transparent 70%),#070707}
.box{width:100%;max-width:440px;text-align:center;padding:36px 28px;border-radius:20px;background:#121212;
border:1px solid #2a2a2a;box-shadow:0 20px 60px rgba(0,0,0,.6),0 0 0 1px rgba(255,42,75,.08)}
img{width:96px;height:96px;border-radius:50%;box-shadow:0 0 34px rgba(255,42,75,.35)}
h1{margin:18px 0 2px;font-size:30px;letter-spacing:4px;font-weight:700}h1 b{color:#ff2a4b}
.sub{color:#8f8f8f;font-size:12px;letter-spacing:4px}
.tag{display:inline-block;margin:22px 0 12px;padding:5px 14px;border-radius:999px;font-size:12px;letter-spacing:2px;
color:#ff6b80;border:1px solid rgba(255,42,75,.45);background:rgba(255,42,75,.08)}
h2{margin:0 0 8px;font-size:22px}p{margin:0;color:#b5b5b5;font-size:14.5px;line-height:1.6}
a.btn{display:inline-block;margin-top:22px;padding:11px 22px;border-radius:12px;color:#fff;text-decoration:none;
background:linear-gradient(135deg,#ff2a4b,#a50d27);box-shadow:0 6px 26px rgba(255,42,75,.35)}
.foot{margin-top:26px;padding-top:16px;border-top:1px solid #2a2a2a;color:#5f5f5f;font-size:11px;letter-spacing:3px}
</style></head><body><div class="box">
<img src="https://zerohub-shop.pages.dev/logo.webp" alt="Zero Hub">
<h1>ZERO <b>HUB</b></h1><div class="sub">SCRIPT PROTECTION SYSTEM</div>
<div class="tag">403 · ACCESS RESTRICTED</div>
<h2>ไม่อนุญาตให้ดูโค้ด</h2>
<p>ลิงก์นี้ใช้รันใน executor เท่านั้น เปิดดูผ่านเบราว์เซอร์ไม่ได้<br>รับสคริปต์และคีย์ได้ที่ร้าน Zero Hub</p>
<a class="btn" href="https://zerohub-shop.pages.dev/howto">ไปที่ร้าน Zero Hub</a>
<div class="foot">ZERO HUB © 2026 · ALL RIGHTS RESERVED</div>
</div></body></html>`;

function denyBrowser(req, res) {
  if (!isBrowser(req)) return false;
  res.writeHead(403, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" });
  res.end(DENIED_PAGE);
  return true;
}

function viaProxy(req) {
  const t = req.headers["x-zh-proxy"];
  return !!PROXY_TOKEN && typeof t === "string" && safeEqual(t, PROXY_TOKEN);
}

function clientIp(req) {
  if (viaProxy(req)) {
    const ip = String(req.headers["x-zh-ip"] || "").trim();
    if (ip) return ip;
  }
  const fwd = req.headers["x-forwarded-for"];
  return (typeof fwd === "string" ? fwd.split(",")[0] : req.socket.remoteAddress || "").trim();
}

function readRaw(req, maxBytes = 8 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > maxBytes) {
        reject(new Error("too_large"));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function readJson(req, maxBytes) {
  const raw = await readRaw(req, maxBytes);
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error("bad_json");
  }
}

function clean(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function normKey(value) {
  return clean(value, 40).toUpperCase();
}

function normHwid(value) {
  return clean(value, 128);
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function signSession(keyId, hwid) {
  return crypto.createHmac("sha256", SESSION_SECRET).update(`${keyId}.${hwid}`).digest("base64url");
}

function newKey(prefix = "ZH") {
  let s = "";
  for (let i = 0; i < 16; i++) {
    if (i && i % 4 === 0) s += "-";
    s += KEY_ALPHABET[crypto.randomInt(KEY_ALPHABET.length)];
  }
  return `${prefix}-${s}`;
}

class DbError extends Error {}

async function db(path, { method = "GET", body, prefer } = {}) {
  if (!SUPABASE_URL || !SUPABASE_KEY) throw new DbError("database not configured");
  const headers = SUPABASE_KEY.startsWith("sb_") ? { apikey: SUPABASE_KEY } : { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (prefer) headers.Prefer = prefer;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const text = await r.text();
  const data = text ? JSON.parse(text) : null;
  if (!r.ok) {
    const err = new DbError((data && (data.message || data.hint)) || `db ${r.status}`);
    err.status = r.status;
    err.code = data && data.code;
    throw err;
  }
  return data;
}

const q = encodeURIComponent;

async function dbPage(path, size, page) {
  const headers = SUPABASE_KEY.startsWith("sb_") ? { apikey: SUPABASE_KEY } : { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` };
  headers.Prefer = "count=exact";
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}&limit=${size}&offset=${(page - 1) * size}`, { headers, signal: AbortSignal.timeout(15000) });
  const text = await r.text();
  const data = text ? JSON.parse(text) : null;
  if (!r.ok && r.status !== 416) {
    const err = new DbError((data && (data.message || data.hint)) || `db ${r.status}`);
    err.status = r.status;
    err.code = data && data.code;
    throw err;
  }
  const m = String(r.headers.get("content-range") || "").match(/\/(\d+)$/);
  const rows = r.ok ? data : [];
  return { rows, total: m ? Number(m[1]) : (page - 1) * size + rows.length };
}

const pageArgs = (url) => {
  const size = [20, 50, 100].includes(Number(url.searchParams.get("size"))) ? Number(url.searchParams.get("size")) : 20;
  const page = Math.min(100000, Math.max(1, Math.floor(Number(url.searchParams.get("page")) || 1)));
  return { size, page };
};

async function getTiers(all = false) {
  return db(`key_tiers?select=*&order=sort_order.asc${all ? "" : "&is_active=eq.true"}`);
}

function onSale(t) {
  return t.sale_price !== null && t.sale_price !== undefined && Number(t.sale_price) < Number(t.price) && (!t.sale_until || new Date(t.sale_until).getTime() > Date.now());
}

function unitPrice(t) {
  return onSale(t) ? Number(t.sale_price) : Number(t.price);
}

function tierPublic(t) {
  const sale = onSale(t);
  return {
    id: t.id,
    name: t.name,
    price: unitPrice(t),
    base_price: Number(t.price),
    on_sale: sale,
    sale_until: sale ? t.sale_until || null : null,
    hours: t.hours,
    description: t.description || "",
  };
}

async function getTier(id) {
  const rows = await db(`key_tiers?select=*&id=eq.${q(id)}&is_active=eq.true`);
  return rows[0] || null;
}

const GIFT_TIERS = new Set(["boost17"]);

async function getGiveTier(id) {
  const rows = await db(`key_tiers?select=*&id=eq.${q(id)}`);
  const t = rows[0];
  return t && (t.is_active || GIFT_TIERS.has(t.id)) ? t : null;
}

async function getKey(key) {
  const rows = await db(`keys?select=*&key=eq.${q(key)}`);
  return rows[0] || null;
}

async function createKeys(tier, count, fields = {}) {
  const rows = Array.from({ length: count }, () => ({ key: newKey(), tier: tier.id, hours: tier.hours, ...fields }));
  return db("keys", { method: "POST", body: rows, prefer: "return=representation" });
}

async function updateKey(key, patch) {
  const rows = await db(`keys?key=eq.${q(key)}`, { method: "PATCH", body: patch, prefer: "return=representation" });
  return rows[0] || null;
}

async function useKey(key, hwid) {
  const rows = await db("rpc/key_use", { method: "POST", body: { p_key: key, p_hwid: hwid } });
  return rows[0] || { status: "invalid" };
}

async function resetHwid(key, force = false) {
  const rows = await db("rpc/key_reset_hwid", { method: "POST", body: { p_key: key, p_force: force } });
  return rows[0] || { status: "invalid" };
}

async function extendKey(k, hours) {
  const ms = hours * 3600 * 1000;
  if (k.hours === null && !k.expires_at) return k;
  if (!k.activated_at) return updateKey(k.key, { hours: Math.max(1, Math.round((k.hours || 0) + hours)) });
  const base = Math.max(Date.now(), new Date(k.expires_at).getTime());
  return updateKey(k.key, { expires_at: new Date(base + ms).toISOString() });
}

const KEY_STATUS_TEXT = {
  invalid: "คีย์ไม่ถูกต้อง",
  revoked: "คีย์นี้ถูกระงับแล้ว",
  hwid: "คีย์นี้ผูกกับเครื่องอื่นอยู่ รีเซ็ต HWID ได้ที่หน้า คีย์ของฉัน บนเว็บ หรือ /resethwid ใน Discord",
  expired: "คีย์หมดอายุแล้ว",
  cooldown: "รีเซ็ต HWID ได้วันละครั้ง",
};

function keyView(k, tierName) {
  const now = Date.now();
  const expired = !!k.expires_at && new Date(k.expires_at).getTime() <= now;
  const resetAt = k.hwid_reset_at ? new Date(k.hwid_reset_at).getTime() + 24 * 3600 * 1000 : 0;
  return {
    key: k.key,
    tier: k.tier,
    tier_name: tierName || k.tier,
    lifetime: k.hours === null,
    hours: k.hours,
    activated: !!k.activated_at,
    expires_at: k.expires_at,
    expired,
    revoked: k.revoked,
    hwid_bound: !!k.hwid,
    next_reset_at: resetAt > now ? new Date(resetAt).toISOString() : null,
    discord_linked: !!k.discord_id,
  };
}

const T = (L, th, en) => (L === "en" ? en : th);

const KEY_STATUS_EN = {
  invalid: "Invalid key",
  revoked: "This key has been revoked",
  hwid: "This key is locked to another device. Reset HWID on My Keys on the website or with /resethwid on Discord",
  expired: "This key has expired",
  cooldown: "HWID can be reset once a day",
};
const statusText = (L, s) => (L === "en" ? KEY_STATUS_EN : KEY_STATUS_TEXT)[s] || s;

function formatLeft(k, L) {
  if (k.hours === null) return T(L, "ถาวร", "Lifetime");
  if (!k.activated_at) return T(L, `${fmtHours(k.hours)} (เริ่มนับเมื่อใช้ครั้งแรก)`, `${fmtHours(k.hours, L)} (starts on first use)`);
  const left = new Date(k.expires_at).getTime() - Date.now();
  if (left <= 0) return T(L, "หมดอายุแล้ว", "Expired");
  return T(L, `เหลือ ${fmtHours(left / 3600000)}`, `${fmtHours(left / 3600000, L)} left`);
}

function fmtHours(h, L) {
  if (L === "en") {
    if (h >= 48) return `${Math.floor(h / 24)} days ${Math.floor(h % 24)} h`;
    if (h >= 1) return `${Math.floor(h)} h`;
    return `${Math.max(1, Math.floor(h * 60))} min`;
  }
  if (h >= 48) return `${Math.floor(h / 24)} วัน ${Math.floor(h % 24)} ชม.`;
  if (h >= 1) return `${Math.floor(h)} ชม.`;
  return `${Math.max(1, Math.floor(h * 60))} นาที`;
}

const scriptCache = new Map();
function fetchRepoFile(path) {
  const hit = scriptCache.get(path);
  if (hit && Date.now() - hit.at < 60 * 1000) return hit.promise;
  const promise = (async () => {
    if (!GITHUB_TOKEN || !GITHUB_REPO) throw new Error("script storage not configured");
    const url = `${GITHUB_API}/repos/${GITHUB_REPO}/contents/${path.split("/").map(q).join("/")}?ref=${q(GITHUB_BRANCH)}`;
    const r = await fetch(url, {
      headers: {
        Authorization: `Bearer ${GITHUB_TOKEN}`,
        Accept: "application/vnd.github.raw",
        "User-Agent": "zerohub-api",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) throw new Error(`github ${r.status}`);
    return r.text();
  })();
  scriptCache.set(path, { at: Date.now(), promise });
  promise.catch(() => scriptCache.delete(path));
  return promise;
}

async function postWebhook(url, payload) {
  if (!url) return;
  try {
    await discordFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ allowed_mentions: { parse: [] }, ...payload }),
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    console.error("webhook failed:", err.message);
  }
}

async function handleContact(req, res, cors) {
  if (!WEBHOOK_URL) return send(res, 503, { ok: false, error: "ยังไม่ได้ตั้งค่า webhook" }, cors);
  let body;
  try {
    body = await readJson(req);
  } catch {
    return send(res, 400, { ok: false, error: "ข้อมูลไม่ถูกต้อง" }, cors);
  }
  if (clean(body.website, 100)) return send(res, 200, { ok: true }, cors);

  const name = clean(body.name, 50);
  const topic = TOPICS.includes(body.topic) ? body.topic : "อื่นๆ";
  const message = clean(body.message, 1000);
  if (!name || message.length < 5) {
    return send(res, 400, { ok: false, error: "กรอกชื่อและข้อความอย่างน้อย 5 ตัวอักษร" }, cors);
  }
  if (contactLimited(clientIp(req))) {
    return send(res, 429, { ok: false, error: "ส่งบ่อยเกินไป ลองใหม่ในอีก 10 นาที" }, cors);
  }

  const payload = {
    username: "ZeroHub Website",
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: `ข้อความใหม่จากเว็บ: ${topic}`,
        color: 0xff1e1e,
        fields: [
          { name: "ชื่อ", value: name, inline: true },
          { name: "หัวข้อ", value: topic, inline: true },
          { name: "ข้อความ", value: message },
        ],
        timestamp: new Date().toISOString(),
      },
    ],
  };

  try {
    const r = await fetch(WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!r.ok) throw new Error(`discord ${r.status}`);
  } catch (err) {
    console.error("webhook failed:", err.message);
    return send(res, 502, { ok: false, error: "ส่งไม่สำเร็จ ลองใหม่ภายหลัง" }, cors);
  }
  send(res, 200, { ok: true }, cors);
}

async function handleKeyCheck(req, res, url) {
  if (loaderLimited(clientIp(req))) return send(res, 200, { ok: false, status: "rate", error: "เรียกบ่อยเกินไป รอสักครู่" });
  const key = normKey(url.searchParams.get("key"));
  const hwid = normHwid(url.searchParams.get("hwid"));
  if (!key || hwid.length < 4) return send(res, 200, { ok: false, status: "invalid", error: KEY_STATUS_TEXT.invalid });
  const r = await useKey(key, hwid);
  if (r.status !== "ok") return send(res, 200, { ok: false, status: r.status, error: KEY_STATUS_TEXT[r.status] || r.status });
  send(res, 200, { ok: true, status: "ok", tier: r.tier, expires_at: r.expires_at, lifetime: !r.expires_at });
}

async function handleKeyScript(req, res, url) {
  if (denyBrowser(req, res)) return;
  if (loaderLimited(clientIp(req))) return sendText(res, 200, "ZHERR:เรียกบ่อยเกินไป รอสักครู่");
  const key = normKey(url.searchParams.get("key"));
  const hwid = normHwid(url.searchParams.get("hwid"));
  const game = clean(url.searchParams.get("game"), 40).toLowerCase();
  const file = game !== "loader" && Object.prototype.hasOwnProperty.call(SCRIPT_FILES, game) ? SCRIPT_FILES[game] : null;
  if (!file) return sendText(res, 200, "ZHERR:ไม่รองรับเกมนี้");
  if (!key || hwid.length < 4) return sendText(res, 200, `ZHERR:${KEY_STATUS_TEXT.invalid}`);
  const r = await useKey(key, hwid);
  if (r.status !== "ok") return sendText(res, 200, `ZHERR:${KEY_STATUS_TEXT[r.status] || r.status}`);
  try {
    // โหลดผ่าน CDN (Cloudflare Worker) เพื่อไม่ให้ไฟล์ใหญ่กิน bandwidth ของ Render
    if (CDN_URL && CDN_SECRET && url.searchParams.get("cdn") === "1") {
      const k = await getKey(key);
      const exp = Math.floor(Date.now() / 1000) + 60;
      const sig = crypto.createHmac("sha256", CDN_SECRET).update(`${file}|${exp}`).digest("base64url");
      return sendText(res, 200, `ZHCDN:${CDN_URL}/s?f=${q(file)}&e=${exp}&s=${sig}\n--ZHS:${k.id}.${signSession(k.id, hwid)}`);
    }
    const src = await fetchRepoFile(file);
    const k = await getKey(key);
    sendText(res, 200, `--ZHS:${k.id}.${signSession(k.id, hwid)}\n${src}`);
  } catch (err) {
    console.error("script fetch failed:", game, err.message);
    sendText(res, 200, "ZHERR:โหลดสคริปต์ไม่สำเร็จ ลองใหม่อีกครั้ง");
  }
}

async function handleKeySession(req, res, url) {
  if (sessionLimited(clientIp(req))) return send(res, 200, { ok: null, status: "rate" });
  const token = clean(url.searchParams.get("t"), 200);
  const hwid = normHwid(url.searchParams.get("hwid"));
  const m = token.match(/^(\d{1,15})\.([A-Za-z0-9_-]{43})$/);
  if (!m || hwid.length < 4 || !safeEqual(m[2], signSession(m[1], hwid))) {
    return send(res, 200, { ok: false, status: "session", error: "ต้องรันผ่าน Zero Hub Loader พร้อมคีย์ของตัวเองเท่านั้น" });
  }
  const [k] = await db(`keys?select=*&id=eq.${m[1]}`);
  let status = "ok";
  if (!k) status = "invalid";
  else if (k.revoked) status = "revoked";
  else if (k.hwid !== hwid) status = "hwid";
  else if (k.expires_at && new Date(k.expires_at).getTime() <= Date.now()) status = "expired";
  if (status !== "ok") return send(res, 200, { ok: false, status, error: KEY_STATUS_TEXT[status] });
  const out = { ok: true, status, expires_at: k.expires_at, lifetime: k.hours === null };
  const game = clean(url.searchParams.get("g"), 40).toLowerCase();
  const nonce = String(url.searchParams.get("n") || "");
  if (GUARD_ROOT && /^[a-z0-9_-]{1,40}$/.test(game) && /^[A-Za-z0-9]{8,120}$/.test(nonce)) {
    out.sig = crypto.createHmac("sha256", guardKey(game)).update(`ok|${nonce}`).digest("hex");
  }
  if (GUARD_NOTICE) out.notice = GUARD_NOTICE;
  send(res, 200, out);
}

// ---- Fast compute cores: plain Luau parts of a script that must run outside the obfuscator's VM
// (Anime Crusaders X auto play maths). Served only for a valid key session (same signed token +
// HWID + key status as /api/key/session), from the private scripts repo, so a core can be updated
// without a new obfuscated build.
const CORE_FILES = { acx: "acx_core.lua" };

async function handleCore(req, res, url) {
  if (denyBrowser(req, res)) return;
  if (coreLimited(clientIp(req))) return sendText(res, 429, "");
  const token = clean(url.searchParams.get("t"), 200);
  const hwid = normHwid(url.searchParams.get("hwid"));
  const game = clean(url.searchParams.get("game"), 40).toLowerCase();
  const file = Object.prototype.hasOwnProperty.call(CORE_FILES, game) ? CORE_FILES[game] : null;
  const m = token.match(/^(\d{1,15})\.([A-Za-z0-9_-]{43})$/);
  if (!file || !m || hwid.length < 4 || !safeEqual(m[2], signSession(m[1], hwid))) return sendText(res, 403, "");
  const [k] = await db(`keys?select=*&id=eq.${m[1]}`);
  if (!k || k.revoked || k.hwid !== hwid || (k.expires_at && new Date(k.expires_at).getTime() <= Date.now())) {
    return sendText(res, 403, "");
  }
  try {
    sendText(res, 200, await fetchRepoFile(file));
  } catch (err) {
    console.error("core fetch failed:", err.message);
    sendText(res, 503, "");
  }
}

async function handleLoader(req, res) {
  if (denyBrowser(req, res)) return;
  try {
    let src = await fetchRepoFile(SCRIPT_FILES.loader);
    // โหลดผ่านลิงก์สำรอง: ให้ loader เรียกทุกอย่างผ่านโดเมนของลิงก์สำรองด้วย
    const origin = viaProxy(req) ? String(req.headers["x-zh-origin"] || "") : "";
    if (/^https?:\/\/[a-z0-9.-]+$/i.test(origin)) {
      src = src.replace(/(local API = ")https:\/\/zerohub-contact\.onrender\.com(")/, (_, a, b) => a + origin + b);
    }
    sendText(res, 200, src);
  } catch (err) {
    console.error("loader fetch failed:", err.message);
    sendText(res, 200, 'warn("[Zero Hub] loader unavailable, try again later")');
  }
}

async function handleTiers(req, res, cors) {
  const tiers = await getTiers();
  send(res, 200, { ok: true, tiers: tiers.map(tierPublic) }, cors);
}

async function handleKeyInfo(req, res, cors) {
  if (webKeyLimited(clientIp(req))) return send(res, 429, { ok: false, error: "ลองบ่อยเกินไป รอสักครู่" }, cors);
  const body = await readJson(req);
  const k = await getKey(normKey(body.key));
  if (!k) return send(res, 404, { ok: false, error: KEY_STATUS_TEXT.invalid }, cors);
  const tier = (await getTiers(true)).find((t) => t.id === k.tier);
  send(res, 200, { ok: true, key: keyView(k, tier && tier.name) }, cors);
}

async function handleKeyReset(req, res, cors) {
  if (webKeyLimited(clientIp(req))) return send(res, 429, { ok: false, error: "ลองบ่อยเกินไป รอสักครู่" }, cors);
  const body = await readJson(req);
  const r = await resetHwid(normKey(body.key));
  if (r.status !== "ok") {
    return send(res, 400, { ok: false, status: r.status, error: KEY_STATUS_TEXT[r.status] || r.status, next_reset_at: r.next_reset_at }, cors);
  }
  send(res, 200, { ok: true, next_reset_at: r.next_reset_at }, cors);
}

// ---- Free keys: Lootlabs checkpoints on the shop's /getkey page ----
// Each checkpoint gets a one-time nonce in its return URL. The URL is encrypted with the
// Lootlabs Redirect API (anti-bypass), so the visitor only learns it by finishing the link.
const LOOTLABS_TOKEN = env("LOOTLABS_TOKEN");
// Linkvertise (preferred when its anti-bypass token is set): one fixed target link whose target is SHOP_URL/getkey.
// After the ad step Linkvertise appends ?hash=<64 hex>, valid 10 s and single use, checked with the token.
const LINKVERTISE_TOKEN = env("LINKVERTISE_TOKEN");
const LINKVERTISE_LINK = env("LINKVERTISE_LINK", "https://link-hub.net/10788006/bCHGOd0BQ2Cq");
const LINKVERTISE_API = env("LINKVERTISE_API", "https://publisher.linkvertise.com/api/v1/anti_bypassing");
// Back on Lootlabs (Linkvertise only offered a 60-min wait to Thai visitors). Set FREE_PROVIDER=linkvertise to switch.
const FREE_PROVIDER = env("FREE_PROVIDER", "lootlabs") === "linkvertise" ? "linkvertise" : "lootlabs";
const FREE_TOKEN = FREE_PROVIDER === "linkvertise" ? LINKVERTISE_TOKEN : LOOTLABS_TOKEN;
const LOOTLABS_API = env("LOOTLABS_API", "https://creators.lootlabs.gg/api/public").replace(/\/+$/, "");
const FREE_STEPS = Math.max(1, Math.min(5, Number(env("FREE_STEPS", "2")) || 2));
const FREE_HOURS = Math.max(1, Number(env("FREE_HOURS", "6")) || 6);
const FREE_MIN_SECONDS = Math.max(0, Number(env("FREE_MIN_SECONDS", "15")));
const FREE_TIER = env("FREE_TIER", "free");
const FREE_SESSION_MS = 30 * 60 * 1000;
const freeSessions = new Map();
const freeStartLimited = limiter(20, 10 * 60 * 1000);
const freeStepLimited = limiter(40, 10 * 60 * 1000);
// loot-link.com is on common ad-block lists; lootdest.org (what Lootlabs returns for this account) is not.
const LOOTLABS_DOMAIN = env("LOOTLABS_DOMAIN", "https://lootdest.org").replace(/\/+$/, "");
const lootDomain = (u) => String(u).replace(/^https:\/\/(?:www\.)?loot-link\.com(?=\/)/i, LOOTLABS_DOMAIN);
let lootLinks = env("LOOTLABS_LINKS").split(",").map((s) => s.trim()).filter(Boolean);
let lootLinksPending = null;

setInterval(() => {
  const now = Date.now();
  for (const [sid, s] of freeSessions) if (now - s.created > FREE_SESSION_MS) freeSessions.delete(sid);
}, 5 * 60 * 1000).unref();

function freeIpTag(req) {
  return crypto.createHmac("sha256", SESSION_SECRET).update(`free-ip:${clientIp(req)}`).digest("hex").slice(0, 16);
}

async function lootlabs(path, body) {
  const r = await fetch(`${LOOTLABS_API}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${LOOTLABS_TOKEN}` },
    body: JSON.stringify({ ...body, api_token: LOOTLABS_TOKEN }),
    signal: AbortSignal.timeout(15000),
  });
  const text = await r.text();
  let d;
  try {
    d = JSON.parse(text);
  } catch {
    throw new Error(`lootlabs ${path} http ${r.status}`);
  }
  if (!r.ok || d.type === "error") throw new Error(`lootlabs ${path}: ${typeof d.message === "string" ? d.message : r.status}`);
  return d.message;
}

// The docs show one object, but the live API may wrap it in an array or nest it.
function lootUrlOf(m) {
  if (typeof m === "string") {
    try {
      m = JSON.parse(m);
    } catch {
      return /^https?:\/\//.test(m) ? m : null;
    }
  }
  if (Array.isArray(m)) {
    for (const x of m) {
      const u = lootUrlOf(x);
      if (u) return u;
    }
    return null;
  }
  if (!m || typeof m !== "object") return null;
  if (typeof m.loot_url === "string" && /^https?:\/\//.test(m.loot_url)) return m.loot_url;
  if (typeof m.short === "string" && m.short) return `${LOOTLABS_DOMAIN}/s?${m.short}`;
  for (const k of ["message", "data", "link", "result"]) {
    if (m[k] && typeof m[k] === "object") {
      const u = lootUrlOf(m[k]);
      if (u) return u;
    }
  }
  return null;
}

async function createLootLink(i) {
  const m = await lootlabs("content_locker", {
    title: `Zero Hub Key ${i + 1}/${FREE_STEPS}`,
    url: `${SHOP_URL}/getkey?cp=${i + 1}`,
    tier_id: Number(env("LOOTLABS_TIER", "3")) || 3,
    number_of_tasks: Number(env("LOOTLABS_TASKS", "1")) || 1,
    theme: Number(env("LOOTLABS_THEME", "1")) || 1,
  });
  const url = lootUrlOf(m);
  if (!url) throw new Error(`lootlabs content_locker: no loot_url in ${JSON.stringify(m).slice(0, 300)}`);
  return url;
}

async function getLootLinks() {
  if (lootLinks.length >= FREE_STEPS) return lootLinks.map(lootDomain);
  if (!lootLinksPending) {
    lootLinksPending = (async () => {
      const [meta] = await db("shop_meta?select=v&k=eq.lootlabs_links");
      let links = [];
      try {
        links = JSON.parse(meta ? meta.v : "[]");
      } catch {}
      links = Array.isArray(links) ? links.filter((s) => typeof s === "string" && /^https?:\/\//.test(s)) : [];
      while (links.length < FREE_STEPS) {
        links.push(await createLootLink(links.length));
        await db("shop_meta", { method: "POST", body: { k: "lootlabs_links", v: JSON.stringify(links) }, prefer: "resolution=merge-duplicates" });
      }
      lootLinks = links.map(lootDomain);
      return lootLinks;
    })().finally(() => {
      lootLinksPending = null;
    });
  }
  return lootLinksPending;
}

// Lootlabs sometimes kills a link (it then serves an empty 200 page and visitors get stuck on a white screen).
// Every few minutes each checkpoint link is probed; a dead one is skipped for a working link right away and
// replaced with a freshly created link, so a dead checkpoint fixes itself without anyone touching it.
const LOOT_PROBE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const LOOT_HEAL_GAP_MS = 60 * 60 * 1000;
const lootHealth = new Map();
const lootHealAt = [];
const lootHealHist = [];
const lootCapNotified = [];
const lootHealLog = [];
let lootCheckPending = null;
let lootAllDownAt = 0;
const freeStats = { since: new Date().toISOString(), start: 0, link: [], ok: [], fast: [], bad: [], fallback: 0, keys: 0 };
const bump = (arr, i) => (arr[i] = (arr[i] || 0) + 1);
const lootState = (u) => (lootHealth.get(u) || {}).state;

async function lootProbe(url) {
  const at = Date.now();
  try {
    const r = await fetch(url, { redirect: "follow", headers: { "User-Agent": LOOT_PROBE_UA, Accept: "text/html" }, signal: AbortSignal.timeout(10000) });
    const text = await r.text();
    const dead = r.status === 404 || r.status === 410 || (r.ok && !text.trim());
    return { state: dead ? "dead" : r.ok && /<title/i.test(text) ? "alive" : "unknown", status: r.status, bytes: text.length, at };
  } catch (err) {
    return { state: "unknown", status: 0, bytes: 0, at, error: String(err.message).slice(0, 80) };
  }
}

function lootShort(u) {
  return String(u || "").replace(/^https?:\/\/[^/]+\//, "");
}

function lootNotify(content) {
  if (!FREE_LOG_CHANNEL_ID || !DISCORD_BOT_TOKEN) return;
  discordApi(`/channels/${FREE_LOG_CHANNEL_ID}/messages`, "POST", { allowed_mentions: { parse: [] }, content }).catch((err) =>
    console.error("loot notify failed:", err.message)
  );
}

async function healLootLinks(links) {
  if (!links.some((u) => lootState(u) === "alive")) {
    if (links.some((u) => lootState(u) === "dead") && Date.now() - lootAllDownAt > 2 * 3600e3) {
      lootAllDownAt = Date.now();
      lootNotify("⚠️ ลิงก์ Lootlabs ของคีย์ฟรีเปิดไม่ได้ทุกอัน น่าจะเป็นที่ฝั่ง Lootlabs ระบบจะเช็คใหม่ทุก 3 นาที");
    }
    return;
  }
  for (let i = 0; i < links.length; i++) {
    if (lootState(links[i]) !== "dead" || Date.now() - (lootHealAt[i] || 0) < LOOT_HEAL_GAP_MS) continue;
    lootHealHist[i] = (lootHealHist[i] || []).filter((t) => Date.now() - t < 24 * 3600e3);
    if (lootHealHist[i].length >= 4) {
      if (Date.now() - (lootCapNotified[i] || 0) > 12 * 3600e3) {
        lootCapNotified[i] = Date.now();
        lootNotify(
          `⚠️ ลิงก์ Lootlabs checkpoint ${i + 1}/${FREE_STEPS} เสียซ้ำ ${lootHealHist[i].length} ครั้งใน 24 ชม. ระบบหยุดสร้างลิงก์ใหม่อัตโนมัติไว้ก่อน และพาคนไปลิงก์ที่ยังใช้ได้แทน (คีย์ฟรียังรับได้ปกติ) ควรถาม Lootlabs ว่าทำไมลิงก์โดนปิด`
        );
      }
      continue;
    }
    lootHealAt[i] = Date.now();
    lootHealHist[i].push(Date.now());
    const old = links[i];
    let fresh = null;
    let error = null;
    try {
      fresh = lootDomain(await createLootLink(i));
      await new Promise((r) => setTimeout(r, 3000));
      lootHealth.set(fresh, await lootProbe(fresh));
      lootLinks = links.slice();
      lootLinks[i] = fresh;
      links[i] = fresh;
      if (!env("LOOTLABS_LINKS")) await db("shop_meta", { method: "POST", body: { k: "lootlabs_links", v: JSON.stringify(lootLinks) }, prefer: "resolution=merge-duplicates" });
    } catch (err) {
      error = String(err.message).slice(0, 200);
      console.error("loot heal:", error);
    }
    lootHealLog.unshift({ at: new Date().toISOString(), step: i + 1, old, fresh, fresh_state: fresh ? lootState(fresh) : null, error });
    lootHealLog.length = Math.min(lootHealLog.length, 20);
    lootNotify(
      fresh
        ? `♻️ ลิงก์ Lootlabs checkpoint ${i + 1}/${FREE_STEPS} เสีย (\`${lootShort(old)}\`) ระบบสร้างลิงก์ใหม่แทนให้แล้ว: \`${lootShort(fresh)}\` ไม่ต้องทำอะไร`
        : `⚠️ ลิงก์ Lootlabs checkpoint ${i + 1}/${FREE_STEPS} เสีย และสร้างลิงก์ใหม่ไม่สำเร็จ (${error}) ระหว่างนี้ระบบพาคนไปลิงก์ที่ยังใช้ได้แทน จะลองสร้างใหม่อีกครั้งใน 1 ชม.`
    );
  }
}

async function checkLootLinks(heal = true) {
  if (FREE_ENDED || FREE_PROVIDER !== "lootlabs" || !LOOTLABS_TOKEN) return null;
  if (!lootCheckPending) {
    lootCheckPending = (async () => {
      const links = await getLootLinks();
      for (const u of new Set(links)) lootHealth.set(u, await lootProbe(u));
      if (heal) await healLootLinks(links);
      return links.map((u) => ({ url: u, ...(lootHealth.get(u) || {}) }));
    })().finally(() => {
      lootCheckPending = null;
    });
  }
  return lootCheckPending;
}

async function lootLinkFor(links, s) {
  const want = links[s.step];
  const retry = s.lastLinkStep === s.step && Date.now() - (s.lastLinkAt || 0) < 20 * 60 * 1000;
  const h = lootHealth.get(want);
  if (retry && (!h || Date.now() - h.at > 10 * 1000)) {
    lootHealth.set(want, await lootProbe(want));
    if (lootState(want) === "dead") checkLootLinks().catch((err) => console.error("loot check:", err.message));
  }
  s.lastLinkStep = s.step;
  s.lastLinkAt = Date.now();
  if (lootState(want) !== "dead") return want;
  const alt = links.find((u) => u !== want && lootState(u) === "alive") || links.find((u) => u !== want && lootState(u) !== "dead");
  if (!alt) return want;
  freeStats.fallback++;
  return alt;
}

// Only a logged-in Discord account gets its running key back. Matching by IP handed one person's
// HWID-locked key to everyone behind the same mobile-carrier or home IP. The IP tag stays in `note` for admins.
async function activeFreeKey(tag, did) {
  if (!did) return null;
  const rows = await db(
    `keys?select=key,expires_at,discord_id&source=eq.free&discord_id=eq.${q(did)}&revoked=is.false&expires_at=gt.${q(new Date().toISOString())}&order=expires_at.desc&limit=1`
  );
  return rows[0] || null;
}

async function freeUser(req) {
  try {
    const u = await authUser(req);
    return u ? { uid: u.id, did: discordIdOf(u) } : {};
  } catch {
    return {};
  }
}

async function linkFreeKey(k, who) {
  if (!who.did) return;
  if (!k.discord_id) await updateKey(k.key, { discord_id: who.did, user_id: who.uid || null }).catch(() => {});
  grantFreeRole(who.did).catch(() => {});
}

const FREE_LOG_CHANNEL_ID = env("FREE_LOG_CHANNEL_ID", "1572549286367854682");

async function freeLog(k, who, tag, test = false) {
  if (!FREE_LOG_CHANNEL_ID || !DISCORD_BOT_TOKEN) return null;
  let today = null;
  try {
    const start = ymdStart(bkkYmd()).toISOString();
    today = (await dbPage(`keys?select=id&source=eq.free&created_at=gte.${q(start)}`, 1, 1)).total;
  } catch {}
  const exp = Math.floor(new Date(k.expires_at).getTime() / 1000);
  return discordApi(`/channels/${FREE_LOG_CHANNEL_ID}/messages`, "POST", {
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: test ? "🧪 ทดสอบ: มีคนรับคีย์ฟรี" : "🎁 มีคนรับคีย์ฟรี",
        color: 0x2ecc71,
        fields: [
          { name: "ผู้ใช้", value: who.did ? `<@${who.did}>` : "ไม่ได้ล็อกอิน Discord" },
          { name: "คีย์", value: `||${k.key}||`, inline: true },
          { name: "หมดอายุ", value: `<t:${exp}:R>`, inline: true },
          { name: "วันนี้แจกไปแล้ว", value: today === null ? "-" : `${today} คีย์`, inline: true },
        ],
        footer: { text: `IP ${String(tag || "-").slice(0, 8)} · ${FREE_HOURS} ชม.` },
        timestamp: new Date().toISOString(),
      },
    ],
  });
}

async function issueFreeKey(tag, who = {}) {
  const old = await activeFreeKey(tag, who.did);
  if (old) {
    await linkFreeKey(old, who);
    return old;
  }
  const now = new Date();
  // Clock starts now (not at first use), so free keys cannot be stockpiled.
  const [k] = await db("keys", {
    method: "POST",
    prefer: "return=representation",
    body: {
      key: newKey("ZHFREE"),
      tier: FREE_TIER,
      hours: FREE_HOURS,
      activated_at: now.toISOString(),
      expires_at: new Date(now.getTime() + FREE_HOURS * 3600 * 1000).toISOString(),
      source: "free",
      note: `ip:${tag}`,
      discord_id: who.did || null,
      user_id: who.uid || null,
    },
  });
  if (who.did) grantFreeRole(who.did).catch(() => {});
  freeLog(k, who, tag).catch((err) => console.error("free log failed:", err.message));
  return { key: k.key, expires_at: k.expires_at };
}

// Admin switch (shop_meta.free_open = "0" closes the free key page) so it can be paused without a deploy.
const FREE_CLOSED_TEXT = "ตอนนี้กำลังปรับปรุงระบบคีย์ฟรี จะกลับมาเปิดอีกครั้ง รอประกาศใน Discord นะครับ";
let freeOpenCache = { v: true, at: 0 };
async function freeIsOpen() {
  if (Date.now() - freeOpenCache.at < 30 * 1000) return freeOpenCache.v;
  try {
    const [meta] = await db("shop_meta?select=v&k=eq.free_open");
    freeOpenCache = { v: !(meta && meta.v === "0"), at: Date.now() };
  } catch {
    freeOpenCache.at = Date.now();
  }
  return freeOpenCache.v;
}
// 2026-11-22: ปิดคีย์ฟรีถาวร (ไม่แจกคีย์ใหม่) — คีย์ที่แจกไปแล้วยังใช้ได้จนหมดอายุ
const FREE_ENDED = true;
const FREE_ENDED_TEXT = "ปิดระบบคีย์ฟรีแล้ว ซื้อคีย์ที่ร้านได้เลยครับ";
async function freeGate(res, cors) {
  if (FREE_ENDED) return send(res, 410, { ok: false, closed: true, error: FREE_ENDED_TEXT }, cors);
  if (!FREE_TOKEN) return freeOff(res, cors);
  if (!(await freeIsOpen())) return send(res, 503, { ok: false, maintenance: true, error: FREE_CLOSED_TEXT }, cors);
  return null;
}

function freeOff(res, cors) {
  return send(res, 503, { ok: false, error: "ระบบคีย์ฟรียังไม่เปิด ซื้อคีย์ที่ร้านได้เลย" }, cors);
}

async function handleFreeStart(req, res, cors) {
  if (await freeGate(res, cors)) return;
  if (freeStartLimited(clientIp(req))) return send(res, 429, { ok: false, error: "ลองบ่อยเกินไป รอสักครู่" }, cors);
  const body = await readJson(req);
  const tag = freeIpTag(req);
  const who = await freeUser(req);
  const have = await activeFreeKey(tag, who.did);
  if (have) {
    await linkFreeKey(have, who);
    return send(res, 200, { ok: true, done: true, key: have.key, expires_at: have.expires_at, hours: FREE_HOURS, linked: !!who.did }, cors);
  }
  const sid = clean(body.sid, 64);
  const old = sid && freeSessions.get(sid);
  if (old && Date.now() - old.created < FREE_SESSION_MS) {
    return send(res, 200, { ok: true, sid, step: old.step, steps: FREE_STEPS, hours: FREE_HOURS, provider: FREE_PROVIDER }, cors);
  }
  const fresh = crypto.randomBytes(18).toString("base64url");
  freeSessions.set(fresh, { tag, step: 0, nonce: null, issuedAt: 0, created: Date.now() });
  freeStats.start++;
  send(res, 200, { ok: true, sid: fresh, step: 0, steps: FREE_STEPS, hours: FREE_HOURS, provider: FREE_PROVIDER }, cors);
}

async function handleFreeLink(req, res, cors) {
  if (await freeGate(res, cors)) return;
  if (freeStepLimited(clientIp(req))) return send(res, 429, { ok: false, error: "ลองบ่อยเกินไป รอสักครู่" }, cors);
  const body = await readJson(req);
  const sid = clean(body.sid, 64);
  const s = sid && freeSessions.get(sid);
  if (!s) return send(res, 400, { ok: false, error: "เซสชันหมดอายุ กดเริ่มใหม่", restart: true }, cors);
  if (FREE_PROVIDER === "linkvertise") {
    s.nonce = null;
    s.armed = true;
    s.issuedAt = Date.now();
    return send(res, 200, { ok: true, url: LINKVERTISE_LINK, step: s.step, steps: FREE_STEPS, provider: FREE_PROVIDER }, cors);
  }
  const nonce = crypto.randomBytes(18).toString("base64url");
  const dest = `${SHOP_URL}/getkey?s=${encodeURIComponent(sid)}&c=${encodeURIComponent(nonce)}`;
  let links, enc;
  try {
    links = await getLootLinks();
    let m = await lootlabs("url_encryptor", { destination_url: dest });
    if (Array.isArray(m)) m = m[0];
    if (m && typeof m === "object") m = m.data || m.encrypted || m.message || m.url || "";
    enc = typeof m === "string" ? m.trim() : "";
    if (!enc) throw new Error("lootlabs url_encryptor: empty");
  } catch (err) {
    console.error("free link:", err.message);
    return send(res, 502, { ok: false, error: "ระบบลิงก์ Lootlabs มีปัญหาชั่วคราว ลองใหม่อีกครั้ง" }, cors);
  }
  // Lootlabs returns the token partly URL-encoded (e.g. %2B next to a raw "/"): decode fully, then encode once.
  try {
    enc = decodeURIComponent(enc);
  } catch {}
  enc = encodeURIComponent(enc);
  const base = await lootLinkFor(links, s);
  bump(freeStats.link, s.step);
  s.nonce = nonce;
  s.issuedAt = Date.now();
  send(res, 200, { ok: true, url: `${base}${base.includes("?") ? "&" : "?"}data=${enc}`, step: s.step, steps: FREE_STEPS }, cors);
}

async function handleFreeVerify(req, res, cors) {
  if (await freeGate(res, cors)) return;
  if (freeStepLimited(clientIp(req))) return send(res, 429, { ok: false, error: "ลองบ่อยเกินไป รอสักครู่" }, cors);
  const body = await readJson(req);
  const sid = clean(body.sid, 64);
  const s = sid && freeSessions.get(sid);
  if (!s) return send(res, 400, { ok: false, error: "เซสชันหมดอายุ กดเริ่มใหม่", restart: true }, cors);
  if (FREE_PROVIDER === "linkvertise") {
    const hash = clean(body.hash, 128);
    if (!s.armed || !/^[a-f0-9]{64}$/i.test(hash)) {
      return send(res, 400, { ok: false, error: "ลิงก์นี้ใช้ไม่ได้ ทำ checkpoint ใหม่อีกครั้ง", step: s.step, steps: FREE_STEPS }, cors);
    }
    s.armed = false;
    let good = false;
    try {
      const r = await fetch(`${LINKVERTISE_API}?token=${encodeURIComponent(LINKVERTISE_TOKEN)}&hash=${encodeURIComponent(hash)}`, {
        method: "POST",
        signal: AbortSignal.timeout(8000),
      });
      const t = (await r.text()).trim().replace(/^"|"$/g, "").toLowerCase();
      good = t === "true";
      if (!good && t !== "false") console.error("linkvertise verify:", r.status, t.slice(0, 80));
    } catch (err) {
      console.error("linkvertise verify:", err.message);
      return send(res, 502, { ok: false, error: "ตรวจกับ Linkvertise ไม่สำเร็จ ทำ checkpoint นี้ใหม่อีกครั้ง", step: s.step, steps: FREE_STEPS }, cors);
    }
    if (!good) return send(res, 400, { ok: false, error: "Linkvertise ไม่ยืนยันว่าผ่านจริง (ห้ามใช้ตัวข้ามลิงก์) ทำ checkpoint นี้ใหม่อีกครั้ง", step: s.step, steps: FREE_STEPS }, cors);
  } else {
    if (!s.nonce || !safeEqual(clean(body.c, 64), s.nonce)) {
      bump(freeStats.bad, s.step);
      return send(res, 400, { ok: false, error: "ลิงก์นี้ใช้ไม่ได้ ทำ checkpoint ใหม่อีกครั้ง", step: s.step, steps: FREE_STEPS }, cors);
    }
    s.nonce = null;
  }
  if (Date.now() - s.issuedAt < FREE_MIN_SECONDS * 1000) {
    bump(freeStats.fast, s.step);
    return send(res, 400, { ok: false, error: "ผ่านเร็วผิดปกติ ทำ checkpoint นี้ใหม่อีกครั้ง", step: s.step, steps: FREE_STEPS }, cors);
  }
  bump(freeStats.ok, s.step);
  s.step += 1;
  if (s.step < FREE_STEPS) return send(res, 200, { ok: true, step: s.step, steps: FREE_STEPS }, cors);
  freeSessions.delete(sid);
  freeStats.keys++;
  const who = await freeUser(req);
  const k = await issueFreeKey(s.tag, who);
  send(res, 200, { ok: true, done: true, key: k.key, expires_at: k.expires_at, hours: FREE_HOURS, linked: !!who.did }, cors);
}

// Expired free keys pile up fast; drop the ones that ended over two days ago.
setInterval(() => {
  if (!FREE_TOKEN || !SUPABASE_URL) return;
  const cut = new Date(Date.now() - 2 * 86400 * 1000).toISOString();
  db(`keys?source=eq.free&expires_at=lt.${q(cut)}`, { method: "DELETE" }).catch((e) => console.error("free key cleanup", e.message));
}, 6 * 3600 * 1000).unref();

const VOUCHER_ERRORS = {
  VOUCHER_OUT_OF_STOCK: "ซองนี้ถูกรับไปหมดแล้ว",
  VOUCHER_NOT_FOUND: "ไม่พบซองนี้ ตรวจลิงก์อีกครั้ง",
  VOUCHER_EXPIRED: "ซองหมดอายุแล้ว",
  TARGET_USER_REDEEMED: "ซองนี้ถูกใช้ไปแล้ว",
  CANNOT_GET_OWN_VOUCHER: "ไม่สามารถรับซองของตัวเองได้",
  TARGET_USER_NOT_FOUND: "เบอร์รับเงินของร้านไม่ถูกต้อง แจ้งแอดมิน",
};

function parseVoucher(input) {
  const s = clean(input, 300);
  const m = s.match(/[?&]v=([0-9A-Za-z]+)/);
  const code = m ? m[1] : s;
  return /^[0-9A-Za-z]{10,64}$/.test(code) ? code : "";
}

let browserClient = null;
function browserFetch() {
  if (browserClient === null) {
    try {
      const { Impit } = require("impit");
      const client = new Impit({ browser: "chrome", timeout: 20000 });
      browserClient = (url, opts) => client.fetch(url, opts);
    } catch (err) {
      console.error("impit unavailable, using plain fetch:", err.message);
      browserClient = (url, opts) => fetch(url, { ...opts, signal: AbortSignal.timeout(20000) });
    }
  }
  return browserClient;
}

async function truemoney(code, action) {
  const base = `${TRUEMONEY_BASE}/campaign/vouchers/${q(code)}`;
  const headers = {
    Accept: "application/json, text/plain, */*",
    "Accept-Language": "th-TH,th;q=0.9,en;q=0.8",
    Origin: "https://gift.truemoney.com",
    Referer: `https://gift.truemoney.com/campaign/?v=${code}`,
  };
  if (TRUEMONEY_PROXY_SECRET) headers["x-zh-secret"] = TRUEMONEY_PROXY_SECRET;
  const go = browserFetch();
  const r =
    action === "verify"
      ? await go(`${base}/verify?mobile=${TRUEMONEY_PHONE}`, { headers })
      : await go(`${base}/redeem`, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ mobile: TRUEMONEY_PHONE, voucher_hash: code }),
        });
  const text = await r.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`truemoney ${action} http ${r.status} via ${TRUEMONEY_BASE.replace(/^https?:\/\//, "")}: ${text.replace(/\s+/g, " ").slice(0, 80)}`);
  }
  const status = (data.status && data.status.code) || "UNKNOWN";
  return { status, data: data.data || {} };
}

async function claimVoucher(code, uid, ip) {
  try {
    await db("vouchers", { method: "POST", body: { hash: code, user_id: uid, ip }, prefer: "return=minimal" });
    return { ok: true };
  } catch (err) {
    if (err.code !== "23505") throw err;
  }
  const rows = await db(`vouchers?hash=eq.${q(code)}&status=eq.failed`, {
    method: "PATCH",
    body: { status: "pending", user_id: uid, ip, error: "" },
    prefer: "return=representation",
  });
  if (rows.length) return { ok: true };
  const [v] = await db(`vouchers?select=status&hash=eq.${q(code)}`);
  return { ok: false, error: v && v.status === "redeemed" ? "ซองนี้ถูกใช้เติมเงินไปแล้ว" : "ซองนี้กำลังดำเนินการอยู่ รอสักครู่" };
}

async function authUser(req) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  if (!token || token.length > 4096 || !SUPABASE_URL || !SUPABASE_KEY) return null;
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) return null;
    const u = await r.json();
    return u && u.id ? u : null;
  } catch {
    return null;
  }
}

function userName(u) {
  const m = u.user_metadata || {};
  return clean(m.username || m.full_name || m.name || (u.email || "").split("@")[0], 40);
}

function discordIdOf(u) {
  const ident = (u.identities || []).find((i) => i.provider === "discord");
  const id = String((ident && (ident.id || (ident.identity_data && ident.identity_data.sub))) || "");
  return /^\d{15,25}$/.test(id) ? id : null;
}

async function walletAdd(uid, amount, kind, note, ref) {
  const rows = await db("rpc/wallet_add", { method: "POST", body: { p_user: uid, p_amount: amount, p_kind: kind, p_note: note, p_ref: ref } });
  return rows[0] || { status: "error" };
}

async function getBalance(uid) {
  const [w] = await db(`wallets?select=balance,total_topup&user_id=eq.${q(uid)}`);
  return { balance: w ? Number(w.balance) : 0, total_topup: w ? Number(w.total_topup) : 0 };
}

async function withUser(req, res, cors) {
  if (userLimited(clientIp(req))) {
    send(res, 429, { ok: false, error: "ลองบ่อยเกินไป รอสักครู่" }, cors);
    return null;
  }
  const u = await authUser(req);
  if (!u) send(res, 401, { ok: false, error: "กรุณาเข้าสู่ระบบใหม่อีกครั้ง" }, cors);
  return u;
}

async function handleMe(req, res, cors) {
  const u = await withUser(req, res, cors);
  if (!u) return;
  const did = discordIdOf(u);
  if (did) {
    await db(`keys?discord_id=eq.${q(did)}&user_id=is.null`, { method: "PATCH", body: { user_id: u.id }, prefer: "return=minimal" }).catch(() => null);
  }
  const [wallet, keys, tx, tiers] = await Promise.all([
    getBalance(u.id),
    db(`keys?select=*&user_id=eq.${q(u.id)}&order=created_at.desc&limit=100`),
    db(`wallet_tx?select=amount,balance_after,kind,note,created_at&user_id=eq.${q(u.id)}&order=created_at.desc&limit=30`),
    getTiers(true),
  ]);
  const tierName = (id) => (tiers.find((t) => t.id === id) || {}).name;
  send(
    res,
    200,
    {
      ok: true,
      user: { id: u.id, email: u.email, username: userName(u) },
      ...wallet,
      keys: keys.map((k) => keyView(k, tierName(k.tier))),
      tx: tx.map((t) => ({ ...t, amount: Number(t.amount), balance_after: Number(t.balance_after) })),
    },
    cors
  );
}

async function handleTopup(req, res, cors) {
  const u = await withUser(req, res, cors);
  if (!u) return;
  const ip = clientIp(req);
  if (redeemLimited(ip)) return send(res, 429, { ok: false, error: "ลองบ่อยเกินไป รอ 10 นาทีแล้วลองใหม่" }, cors);
  if (!TRUEMONEY_PHONE) return send(res, 503, { ok: false, error: "ระบบเติมเงินอัตโนมัติยังไม่เปิด ติดต่อแอดมินใน Discord" }, cors);
  const body = await readJson(req);
  const code = parseVoucher(body.voucher);
  if (!code) return send(res, 400, { ok: false, error: "ลิงก์ซองอั่งเปาไม่ถูกต้อง" }, cors);

  const claim = await claimVoucher(code, u.id, ip);
  if (!claim.ok) return send(res, 409, { ok: false, error: claim.error }, cors);
  const fail = async (error, status = 400, note = error) => {
    await db(`vouchers?hash=eq.${q(code)}`, { method: "PATCH", body: { status: "failed", error: note.slice(0, 300) } }).catch(() => {});
    return send(res, status, { ok: false, error }, cors);
  };

  let verify;
  try {
    verify = await truemoney(code, "verify");
  } catch (err) {
    console.error("truemoney verify:", err.message);
    return fail("ระบบอั่งเปาไม่ตอบสนอง ลองใหม่อีกครั้ง หรือติดต่อแอดมิน", 502, err.message);
  }
  if (verify.status !== "SUCCESS") return fail(VOUCHER_ERRORS[verify.status] || `ใช้ซองไม่ได้ (${verify.status})`, 400, verify.status);
  const v = verify.data.voucher || {};
  const amount = Number(v.amount_baht);
  if (Number(v.member) !== 1) return fail("ต้องสร้างซองแบบผู้รับ 1 คนเท่านั้น", 400, `member ${v.member}`);
  if (!(amount > 0)) return fail("ยอดในซองไม่ถูกต้อง", 400, `amount ${amount}`);

  let redeem;
  try {
    redeem = await truemoney(code, "redeem");
  } catch (err) {
    console.error("truemoney redeem:", err.message);
    return fail("รับซองไม่สำเร็จ ลองใหม่อีกครั้ง หรือติดต่อแอดมิน", 502, err.message);
  }
  if (redeem.status !== "SUCCESS") return fail(VOUCHER_ERRORS[redeem.status] || `รับซองไม่สำเร็จ (${redeem.status})`, 400, redeem.status);
  const got = Number((redeem.data.my_ticket && redeem.data.my_ticket.amount_baht) || (redeem.data.voucher && redeem.data.voucher.amount_baht) || amount);

  let w;
  try {
    w = await walletAdd(u.id, got, "topup", `TrueMoney อั่งเปา ${got} บาท`, code);
    if (w.status !== "ok") throw new Error(w.status);
    await db(`vouchers?hash=eq.${q(code)}`, { method: "PATCH", body: { status: "redeemed", amount: got, redeemed_at: new Date().toISOString() } });
  } catch (err) {
    console.error("wallet credit after redeem failed:", code, err.message);
    await db(`vouchers?hash=eq.${q(code)}`, { method: "PATCH", body: { status: "redeemed", amount: got, error: "credit_failed" } }).catch(() => {});
    postWebhook(SALES_WEBHOOK_URL, { content: `⚠️ รับเงิน ${got} บาทแล้วแต่เติมพอยต์ไม่สำเร็จ ซอง \`${code}\` ผู้ใช้ ${u.email}` });
    return send(res, 500, { ok: false, error: `รับเงินแล้วแต่เติมพอยต์ไม่สำเร็จ แจ้งแอดมินพร้อมรหัสซอง ${code}` }, cors);
  }

  postWebhook(SALES_WEBHOOK_URL, {
    username: "ZeroHub Shop",
    embeds: [
      {
        title: "เติมพอยต์ (TrueMoney)",
        color: 0xf5b82e,
        fields: [
          { name: "ผู้ใช้", value: `${userName(u)} (${u.email})` },
          { name: "ยอด", value: `${got} บาท`, inline: true },
          { name: "คงเหลือ", value: `${Number(w.balance)} พอยต์`, inline: true },
        ],
        timestamp: new Date().toISOString(),
      },
    ],
  });
  send(res, 200, { ok: true, amount: got, balance: Number(w.balance) }, cors);
}

const PROMO_TEXT = {
  invalid: "ไม่พบโค้ดนี้",
  inactive: "โค้ดนี้ปิดใช้งานแล้ว",
  expired: "โค้ดนี้หมดอายุแล้ว",
  used_up: "โค้ดนี้ถูกใช้ครบจำนวนแล้ว",
  already: "คุณใช้โค้ดนี้ไปแล้ว",
};
const normCode = (v) => String(v || "").trim().toUpperCase().replace(/\s+/g, "");
const validCode = (c) => /^[A-Z0-9_-]{3,32}$/.test(c);

async function handlePromoRedeem(req, res, cors) {
  const u = await withUser(req, res, cors);
  if (!u) return;
  if (webKeyLimited(clientIp(req))) return send(res, 429, { ok: false, error: "ลองบ่อยเกินไป รอสักครู่" }, cors);
  const body = await readJson(req);
  const code = normCode(body.code);
  if (!validCode(code)) return send(res, 400, { ok: false, error: PROMO_TEXT.invalid }, cors);
  const promoDiscord = discordIdOf(u);
  if (!promoDiscord) return send(res, 403, { ok: false, status: "discord", error: "โค้ดใช้ได้เฉพาะบัญชีที่ล็อกอินด้วย Discord" }, cors);
  if (DISCORD_BOT_TOKEN && DISCORD_GUILD_ID) {
    try {
      await discordApi(`/guilds/${DISCORD_GUILD_ID}/members/${promoDiscord}`, "GET");
    } catch (err) {
      if (/discord 404/.test(err.message)) return send(res, 403, { ok: false, status: "guild", error: "ต้องเข้าเซิร์ฟ Discord Zero Hub ก่อนถึงจะใช้โค้ดได้" }, cors);
      console.error("promo guild check failed:", err.message);
    }
  }
  let r;
  for (let i = 0; i < 3; i++) {
    try {
      [r] = await db("rpc/promo_redeem", { method: "POST", body: { p_code: code, p_user: u.id, p_key: newKey() } });
      break;
    } catch (err) {
      if (err.code !== "23505" || i === 2) throw err;
    }
  }
  if (!r || r.status !== "ok") return send(res, 400, { ok: false, status: r && r.status, error: PROMO_TEXT[r && r.status] || PROMO_TEXT.invalid }, cors);
  const who = `${userName(u)} (${u.email})`;
  if (r.kind === "points") {
    postWebhook(SALES_WEBHOOK_URL, {
      username: "ZeroHub Shop",
      embeds: [{ title: "🎁 ใช้โค้ดรับพอยต์", color: 0xff2a4b, fields: [{ name: "ผู้ใช้", value: who }, { name: "โค้ด", value: code, inline: true }, { name: "พอยต์", value: String(Number(r.points)), inline: true }], timestamp: new Date().toISOString() }],
    });
    return send(res, 200, { ok: true, kind: "points", points: Number(r.points), balance: Number(r.balance) }, cors);
  }
  let [k] = await db(`keys?select=*&id=eq.${r.key_id}`);
  const discordId = discordIdOf(u);
  if (discordId) {
    k = (await updateKey(k.key, { discord_id: discordId }).catch(() => null)) || k;
    grantBuyerRole(discordId).catch(() => {});
  }
  const tier = await getGiveTier(k.tier);
  postWebhook(SALES_WEBHOOK_URL, {
    username: "ZeroHub Shop",
    embeds: [{ title: r.kind === "random" ? "🎲 สุ่มคีย์จากโค้ด" : "🎁 ใช้โค้ดรับคีย์ฟรี", color: 0xff2a4b, fields: [{ name: "ผู้ใช้", value: who }, { name: "โค้ด", value: code, inline: true }, { name: "แพ็กเกจ", value: tier ? tier.name : k.tier, inline: true }, { name: "คีย์", value: `||${k.key}||`, inline: true }], timestamp: new Date().toISOString() }],
  });
  return send(res, 200, { ok: true, kind: "key", random: r.kind === "random", key: keyView(k, tier && tier.name) }, cors);
}

// ---------- โอนพร้อมเพย์ + สลิป ----------
const PROMPTPAY_ID = env("PROMPTPAY_ID").replace(/[^0-9]/g, "");
const PROMPTPAY_NAME = env("PROMPTPAY_NAME");
const BANK_ACCOUNT = env("BANK_ACCOUNT");
const SLIP_ENABLED = !!(BANK_ACCOUNT || PROMPTPAY_ID);
const EASYSLIP_KEY = env("EASYSLIP_KEY");
const EASYSLIP_URL = env("EASYSLIP_URL", "https://api.easyslip.com/v2").replace(/\/+$/, "");
const SLIP_MIN = 10;
const SLIP_MAX_AGE_H = 72;
const slipLimited = limiter(8, 10 * 60 * 1000);

const missingTable = (err) => err && (err.code === "42P01" || err.code === "PGRST205" || err.status === 404);

async function handleBankInfo(req, res, cors) {
  // มี BANK_ACCOUNT = โหมดโอนเข้าบัญชีธนาคารอย่างเดียว (ไม่โชว์ QR พร้อมเพย์)
  const mode = BANK_ACCOUNT ? "bank" : "promptpay";
  send(res, 200, { ok: true, enabled: SLIP_ENABLED, mode, promptpay: mode === "promptpay" ? PROMPTPAY_ID : "", name: PROMPTPAY_NAME, bank: BANK_ACCOUNT, min: SLIP_MIN, auto: !!EASYSLIP_KEY }, cors);
}

async function verifySlip(base64) {
  if (!EASYSLIP_KEY) return { kind: "manual", reason: "ยังไม่ได้ตั้งระบบเช็กสลิปอัตโนมัติ" };
  let r, d;
  try {
    r = await fetch(`${EASYSLIP_URL}/verify/bank`, {
      method: "POST",
      headers: { Authorization: `Bearer ${EASYSLIP_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ base64, checkDuplicate: true, matchAccount: true }),
      signal: AbortSignal.timeout(20000),
    });
    d = await r.json().catch(() => ({}));
  } catch (err) {
    return { kind: "manual", reason: `เช็กสลิปอัตโนมัติไม่ได้ (${err.name === "TimeoutError" ? "timeout" : "network"})` };
  }
  if (!d || d.success !== true) {
    const code = (d && d.error && d.error.code) || `HTTP_${r.status}`;
    const msg = clean(String((d && d.error && d.error.message) || ""), 120);
    console.error("easyslip error:", code, msg);
    // อ่านไม่ได้/ระบบเช็กมีปัญหา → ให้แอดมินตรวจแทน (ไม่ตีกลับลูกค้าที่โอนจริง)
    if (code === "SLIP_NOT_FOUND") return { kind: "manual", reason: "ระบบอ่าน QR ในสลิปไม่ได้ (SLIP_NOT_FOUND)" };
    return { kind: "manual", reason: `เช็กสลิปอัตโนมัติไม่ได้ (${code}${msg ? `: ${msg}` : ""})` };
  }
  const data = d.data || {};
  const raw = data.rawSlip || {};
  const amount = money(raw.amount && raw.amount.amount);
  const nameOf = (side) => {
    const a = (raw[side] && raw[side].account) || {};
    const n = (a.name && (a.name.th || a.name.en)) || "";
    const b = (raw[side] && raw[side].bank && raw[side].bank.short) || "";
    return [n, b].filter(Boolean).join(" · ").slice(0, 120);
  };
  return {
    kind: "read",
    transRef: clean(String(raw.transRef || ""), 80),
    amount,
    date: raw.date ? new Date(raw.date) : null,
    duplicate: data.isDuplicate === true,
    matched: !!data.matchedAccount,
    sender: nameOf("sender"),
    receiver: nameOf("receiver"),
  };
}

async function slipCredit(slip, amount, how) {
  return walletAdd(slip.user_id, amount, "topup", `โอนธนาคาร ${amount} บาท (${how})`, `slip:${slip.trans_ref || slip.id}`);
}

function slipWebhook(u, title, color, fields) {
  postWebhook(SALES_WEBHOOK_URL, {
    username: "ZeroHub Shop",
    embeds: [{ title, color, fields: [{ name: "ผู้ใช้", value: `${userName(u)} (${u.email})` }, ...fields], timestamp: new Date().toISOString() }],
  });
}

async function handleSlip(req, res, cors) {
  const u = await withUser(req, res, cors);
  if (!u) return;
  if (!SLIP_ENABLED) return send(res, 503, { ok: false, error: "ยังไม่เปิดรับโอนเงิน ติดต่อแอดมินใน Discord" }, cors);
  const body = await readJson(req, 2 * 1024 * 1024);
  const claimed = money(body.amount);
  if (claimed && !(claimed >= SLIP_MIN && claimed <= 100000)) return send(res, 400, { ok: false, error: `ยอดโอนขั้นต่ำ ${SLIP_MIN} บาท` }, cors);
  const image = typeof body.image === "string" ? body.image : "";
  const imgType = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image);
  if (!imgType || image.length > 1800000) {
    console.error("slip image rejected:", image.slice(0, 30), image.length);
    return send(res, 400, { ok: false, error: `ไฟล์สลิปไม่ถูกต้อง ใช้รูป JPG/PNG (${!image ? "ไม่มีรูป" : !imgType ? "ชนิดไฟล์" : "ไฟล์ใหญ่เกิน"})` }, cors);
  }
  if (slipLimited(u.id) || slipLimited(clientIp(req))) return send(res, 429, { ok: false, error: "ส่งสลิปบ่อยเกินไป รอ 10 นาทีแล้วลองใหม่" }, cors);
  const v = await verifySlip(image);

  if (v.kind === "read") {
    if (v.duplicate) return send(res, 409, { ok: false, error: "สลิปนี้ถูกใช้ไปแล้ว" }, cors);
    if (v.transRef) {
      let used = [];
      try {
        used = await db(`bank_slips?select=id,status&trans_ref=eq.${q(v.transRef)}`);
      } catch (err) {
        if (missingTable(err)) return send(res, 503, { ok: false, error: "ระบบโอนเงินยังไม่พร้อม ติดต่อแอดมิน" }, cors);
        throw err;
      }
      if (used.length) return send(res, 409, { ok: false, error: used[0].status === "pending" ? "สลิปนี้ส่งแล้ว รอแอดมินตรวจ" : "สลิปนี้ถูกใช้ไปแล้ว" }, cors);
    }
    if (v.amount > 0 && v.amount < SLIP_MIN) return send(res, 400, { ok: false, error: `ยอดโอนขั้นต่ำ ${SLIP_MIN} บาท` }, cors);
  }

  // ผ่านครบ = เติมทันที, ไม่งั้นเข้าคิวให้แอดมินตรวจ
  const reasons = [];
  if (v.kind === "manual") reasons.push(v.reason);
  if (v.kind === "read") {
    if (!v.transRef || !(v.amount > 0)) reasons.push("อ่านเลขอ้างอิง/ยอดเงินไม่ได้");
    if (!v.matched) reasons.push("บัญชีปลายทางไม่ตรงกับบัญชีร้าน");
    if (!v.date || isNaN(v.date) || Date.now() - v.date.getTime() > SLIP_MAX_AGE_H * 3600e3) reasons.push(`สลิปเก่าเกิน ${SLIP_MAX_AGE_H / 24} วัน`);
  }
  const row = {
    user_id: u.id,
    trans_ref: v.transRef || null,
    claimed: claimed > 0 ? claimed : 0,
    amount: v.kind === "read" && v.amount > 0 ? v.amount : null,
    sender: v.sender || "",
    receiver: v.receiver || "",
    slip_at: v.date && !isNaN(v.date) ? v.date.toISOString() : null,
  };
  if (!reasons.length) {
    let slip;
    try {
      [slip] = await db("bank_slips", { method: "POST", body: { ...row, status: "approved", decided_by: "auto", decided_at: new Date().toISOString() }, prefer: "return=representation" });
    } catch (err) {
      if (err.code === "23505" || err.status === 409) return send(res, 409, { ok: false, error: "สลิปนี้ถูกใช้ไปแล้ว" }, cors);
      if (missingTable(err)) return send(res, 503, { ok: false, error: "ระบบโอนเงินยังไม่พร้อม ติดต่อแอดมิน" }, cors);
      throw err;
    }
    const w = await slipCredit(slip, v.amount, "อัตโนมัติ");
    slipWebhook(u, "💸 เติมเงินโอนธนาคาร (อัตโนมัติ)", 0x3ee08f, [
      { name: "ยอด", value: `${v.amount} บาท`, inline: true },
      { name: "ผู้โอน", value: v.sender || "-", inline: true },
      { name: "เลขอ้างอิง", value: v.transRef, inline: true },
    ]);
    return send(res, 200, { ok: true, status: "approved", amount: v.amount, balance: Number(w.balance) }, cors);
  }
  let slip;
  try {
    [slip] = await db("bank_slips", { method: "POST", body: { ...row, status: "pending", reason: reasons.join(" · ").slice(0, 300), image }, prefer: "return=representation" });
  } catch (err) {
    if (err.code === "23505" || err.status === 409) return send(res, 409, { ok: false, error: "สลิปนี้ส่งแล้ว" }, cors);
    if (missingTable(err)) return send(res, 503, { ok: false, error: "ระบบโอนเงินยังไม่พร้อม ติดต่อแอดมิน" }, cors);
    throw err;
  }
  slipWebhook(u, "📥 สลิปรอแอดมินตรวจ", 0xffb020, [
    { name: "ยอด", value: `${row.amount ?? "?"} บาท (ลูกค้าแจ้ง ${row.claimed})`, inline: true },
    { name: "เหตุผล", value: slip.reason || "-", inline: true },
    { name: "ตรวจที่", value: "หน้า /admin แท็บ สลิป" },
  ]);
  send(res, 200, { ok: true, status: "pending", id: slip.id }, cors);
}

async function handleMySlips(req, res, cors) {
  const u = await withUser(req, res, cors);
  if (!u) return;
  try {
    const slips = await db(`bank_slips?select=id,amount,claimed,status,reason,created_at&user_id=eq.${q(u.id)}&order=created_at.desc&limit=10`);
    send(res, 200, { ok: true, slips }, cors);
  } catch (err) {
    if (missingTable(err)) return send(res, 200, { ok: true, slips: [] }, cors);
    throw err;
  }
}

const DISCOUNT_TEXT = {
  code_invalid: "ไม่พบโค้ดส่วนลดนี้",
  code_inactive: "โค้ดส่วนลดนี้ถูกปิดแล้ว",
  code_expired: "โค้ดส่วนลดนี้หมดอายุแล้ว",
  code_used_up: "โค้ดส่วนลดนี้ถูกใช้ครบแล้ว",
  code_tier: "โค้ดนี้ใช้กับแพ็กเกจนี้ไม่ได้",
  code_already: "บัญชีนี้ใช้โค้ดนี้ครบแล้ว",
  code_min: "ยอดซื้อยังไม่ถึงขั้นต่ำของโค้ดนี้",
};

const buyQty = (v) => Math.min(20, Math.max(1, Math.floor(Number(v) || 1)));

// คำนวณราคา + เช็กโค้ดส่วนลด (ใช้ตอนกด "ใช้โค้ด" ก่อนซื้อ ตัวจริงเช็กซ้ำใน shop_buy2)
async function quote(u, tier, qty, code) {
  const unit = unitPrice(tier);
  const subtotal = unit * qty;
  const out = { unit_price: unit, base_price: Number(tier.price), qty, subtotal, discount: 0, total: subtotal, code: "" };
  if (!code) return out;
  if (!validCode(code)) return { ...out, status: "code_invalid" };
  let c;
  try {
    [c] = await db(`discount_codes?select=*&code=eq.${q(code)}`);
  } catch {
    c = null;
  }
  if (!c) return { ...out, status: "code_invalid" };
  if (!c.active) return { ...out, status: "code_inactive" };
  if (c.expires_at && new Date(c.expires_at).getTime() <= Date.now()) return { ...out, status: "code_expired" };
  if (c.used >= c.max_uses) return { ...out, status: "code_used_up" };
  if (c.tier && c.tier !== tier.id) return { ...out, status: "code_tier" };
  if (subtotal < (c.min_total || 0)) return { ...out, status: "code_min", min_total: c.min_total };
  const mine = await db(`discount_uses?select=id&code=eq.${q(code)}&user_id=eq.${q(u.id)}`);
  if (mine.length >= c.per_user) return { ...out, status: "code_already" };
  const discount = c.percent !== null ? Math.floor((subtotal * Number(c.percent)) / 100) : Math.min(Number(c.amount), subtotal);
  return { ...out, discount, total: subtotal - discount, code, percent: c.percent !== null ? Number(c.percent) : null, amount: c.amount };
}

function discountError(res, cors, status, extra = {}) {
  const msg = status === "code_min" && extra.min_total ? `ยอดซื้อขั้นต่ำของโค้ดนี้ ${extra.min_total} บาท` : DISCOUNT_TEXT[status] || "ใช้โค้ดนี้ไม่ได้";
  return send(res, 400, { ok: false, status, error: msg, ...extra }, cors);
}

async function handleQuote(req, res, cors) {
  const u = await withUser(req, res, cors);
  if (!u) return;
  if (webKeyLimited(clientIp(req))) return send(res, 429, { ok: false, error: "ลองบ่อยเกินไป รอสักครู่" }, cors);
  const body = await readJson(req);
  const tier = await getTier(clean(body.tier, 20));
  if (!tier) return send(res, 400, { ok: false, error: "แพ็กเกจนี้ปิดขายอยู่" }, cors);
  const r = await quote(u, tier, buyQty(body.qty), normCode(body.code));
  if (r.status) return discountError(res, cors, r.status, { min_total: r.min_total });
  send(res, 200, { ok: true, ...r }, cors);
}

async function handleBuy(req, res, cors) {
  const u = await withUser(req, res, cors);
  if (!u) return;
  const body = await readJson(req);
  const tierId = clean(body.tier, 20);
  const qty = buyQty(body.qty);
  const code = normCode(body.code);
  if (code && !validCode(code)) return discountError(res, cors, "code_invalid");
  let r;
  let legacy = false;
  for (let i = 0; i < 3; i++) {
    try {
      const keys = Array.from({ length: qty }, () => newKey());
      try {
        [r] = await db("rpc/shop_buy2", { method: "POST", body: { p_user: u.id, p_tier: tierId, p_keys: keys, p_code: code } });
      } catch (err) {
        // ยังไม่ได้รัน 017_sale_discount.sql → ใช้ตัวเก่า (ซื้อทีละ 1 ไม่มีโค้ด)
        if (!(err.code === "PGRST202" || err.status === 404) || qty > 1 || code) {
          if (err.code === "PGRST202" || err.status === 404) return send(res, 400, { ok: false, error: "ระบบโค้ดส่วนลด/ซื้อหลายชิ้นยังไม่เปิด ติดต่อแอดมิน" }, cors);
          throw err;
        }
        legacy = true;
        const [o] = await db("rpc/shop_buy", { method: "POST", body: { p_user: u.id, p_tier: tierId, p_key: keys[0] } });
        r = o && { status: o.status, balance: o.balance, key_ids: o.key_id ? [o.key_id] : null, discount: 0 };
      }
      break;
    } catch (err) {
      if (err.code !== "23505" || i === 2) throw err;
    }
  }
  if (!r || r.status === "tier") return send(res, 400, { ok: false, error: "แพ็กเกจนี้ปิดขายอยู่" }, cors);
  if (r.status === "qty") return send(res, 400, { ok: false, error: "จำนวนไม่ถูกต้อง (1-20 ชิ้น)" }, cors);
  if (r.status && r.status.startsWith("code_")) return discountError(res, cors, r.status, { min_total: r.discount || undefined });
  if (r.status === "funds") {
    return send(res, 400, { ok: false, status: "funds", error: "พอยต์ไม่พอ เติมเงินก่อนแล้วลองใหม่", balance: Number(r.balance), total: r.total }, cors);
  }
  const ids = (r.key_ids || []).map(Number);
  let ks = await db(`keys?select=*&id=in.(${ids.join(",")})&order=id.asc`);
  const discordId = discordIdOf(u);
  if (discordId) {
    ks = await Promise.all(ks.map((k) => updateKey(k.key, { discord_id: discordId }).catch(() => k).then((x) => x || k)));
    grantBuyerRole(discordId).catch(() => {});
  }
  const tier = (await getTiers(true)).find((t) => t.id === tierId);
  const total = legacy ? (tier ? tier.price : 0) : Number(r.total);
  postWebhook(SALES_WEBHOOK_URL, {
    username: "ZeroHub Shop",
    embeds: [
      {
        title: ks.length > 1 ? `ขายคีย์ใหม่ x${ks.length}` : "ขายคีย์ใหม่",
        color: 0x3ee08f,
        fields: [
          { name: "ผู้ใช้", value: `${userName(u)} (${u.email})` },
          { name: "แพ็กเกจ", value: `${tier ? tier.name : tierId} x${ks.length} = ${total} พอยต์${Number(r.discount) > 0 ? ` (โค้ด ${code} -${r.discount})` : ""}`, inline: true },
          { name: "คีย์", value: ks.map((k) => `||${k.key}||`).join("\n").slice(0, 1000), inline: true },
        ],
        timestamp: new Date().toISOString(),
      },
    ],
  });
  const views = ks.map((k) => keyView(k, tier && tier.name));
  send(res, 200, { ok: true, key: views[0], keys: views, balance: Number(r.balance), total, discount: Number(r.discount) || 0 }, cors);
}

async function handleClaim(req, res, cors) {
  const u = await withUser(req, res, cors);
  if (!u) return;
  const body = await readJson(req);
  const k = await getKey(normKey(body.key));
  if (!k) return send(res, 404, { ok: false, error: KEY_STATUS_TEXT.invalid }, cors);
  if (k.user_id && k.user_id !== u.id) return send(res, 409, { ok: false, error: "คีย์นี้อยู่ในบัญชีอื่นแล้ว" }, cors);
  if (!k.user_id) await updateKey(k.key, { user_id: u.id });
  send(res, 200, { ok: true }, cors);
}

async function handleUserReset(req, res, cors) {
  const u = await withUser(req, res, cors);
  if (!u) return;
  const body = await readJson(req);
  const k = await getKey(normKey(body.key));
  if (!k || k.user_id !== u.id) return send(res, 404, { ok: false, error: "ไม่พบคีย์นี้ในบัญชีของคุณ" }, cors);
  const r = await resetHwid(k.key);
  if (r.status !== "ok") {
    return send(res, 400, { ok: false, status: r.status, error: KEY_STATUS_TEXT[r.status] || r.status, next_reset_at: r.next_reset_at }, cors);
  }
  send(res, 200, { ok: true, next_reset_at: r.next_reset_at }, cors);
}

let statsCache = null;
async function getStats() {
  if (!statsCache || Date.now() - statsCache.at > 60 * 1000) {
    const [r] = await db("rpc/shop_stats", { method: "POST", body: {} });
    statsCache = {
      at: Date.now(),
      data: { members: Number(r.members), sold: Number(r.sold), active: Number(r.active), games: Object.keys(SCRIPT_FILES).filter((g) => g !== "loader" && !HIDDEN_GAMES.has(g)).length },
    };
  }
  return statsCache.data;
}

async function handleStats(req, res, cors) {
  send(res, 200, { ok: true, ...(await getStats()) }, cors);
}

const BKK_MS = 7 * 3600e3;
const DAY_MS = 86400e3;
const SALE_METHODS = { bank: "โอนธนาคาร", truemoney: "TrueMoney (โอนตรง)", other: "อื่น ๆ" };
const isYmd = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) && !isNaN(Date.parse(`${s}T00:00:00+07:00`));
const bkkYmd = (d = new Date()) => new Date(new Date(d).getTime() + BKK_MS).toISOString().slice(0, 10);
const ymdStart = (ymd) => new Date(`${ymd}T00:00:00+07:00`);
const addDays = (ymd, n) => bkkYmd(ymdStart(ymd).getTime() + n * DAY_MS);
const money = (n) => Math.round(Number(n || 0) * 100) / 100;
const baht = (n) => money(n).toLocaleString("en-US", { maximumFractionDigits: 2 });

function salesRange(period, month, from, to) {
  const today = bkkYmd();
  const m = String(month || "").match(/^(\d{4})-(\d{2})$/);
  if (m) {
    const first = `${m[1]}-${m[2]}-01`;
    const next = new Date(Date.UTC(Number(m[1]), Number(m[2]), 1)).toISOString().slice(0, 10);
    return { from: first, to: addDays(next, -1), label: `เดือน ${m[2]}/${m[1]}` };
  }
  if (isYmd(from) || isYmd(to)) {
    let a = isYmd(from) ? from : to;
    let b = isYmd(to) ? to : from;
    if (a > b) [a, b] = [b, a];
    return { from: a, to: b, label: a === b ? `วันที่ ${a}` : `${a} ถึง ${b}` };
  }
  const monthStart = today.slice(0, 8) + "01";
  if (period === "yesterday") return { from: addDays(today, -1), to: addDays(today, -1), label: "เมื่อวาน" };
  if (period === "7d") return { from: addDays(today, -6), to: today, label: "7 วันล่าสุด" };
  if (period === "30d") return { from: addDays(today, -29), to: today, label: "30 วันล่าสุด" };
  if (period === "month") return { from: monthStart, to: today, label: "เดือนนี้" };
  if (period === "lastmonth") {
    const end = addDays(monthStart, -1);
    return { from: end.slice(0, 8) + "01", to: end, label: "เดือนที่แล้ว" };
  }
  if (period === "all") return { from: "2026-01-01", to: today, label: "ทั้งหมด" };
  return { from: today, to: today, label: "วันนี้" };
}

async function dbAll(path) {
  const out = [];
  for (let offset = 0; offset < 100000; offset += 1000) {
    const rows = await db(`${path}&limit=1000&offset=${offset}`);
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

async function salesReport(range) {
  const start = ymdStart(range.from).toISOString();
  const end = ymdStart(addDays(range.to, 1)).toISOString();
  const span = (col) => `and=${q(`(${col}.gte."${start}",${col}.lt."${end}")`)}`;
  const [topups, bills, keys] = await Promise.all([
    dbAll(`wallet_tx?select=amount,ref,created_at&kind=eq.topup&${span("created_at")}&order=created_at.asc`),
    dbAll(`sales?select=*&${span("sold_at")}&order=sold_at.desc`),
    dbAll(`keys?select=tier,source,created_at&${span("created_at")}&order=created_at.asc`),
  ]);
  const days = new Map();
  const dayRow = (ymd) => {
    if (!days.has(ymd)) days.set(ymd, { day: ymd, truemoney: 0, truemoney_n: 0, manual: 0, manual_n: 0, total: 0 });
    return days.get(ymd);
  };
  for (let d = range.from; d <= range.to && days.size < 4000; d = addDays(d, 1)) dayRow(d);
  const r = { ...range, total: 0, truemoney: { sum: 0, n: 0 }, promptpay: { sum: 0, n: 0 }, manual: { sum: 0, n: 0 }, methods: {}, keys: { shop: 0, admin: 0, discord: 0, promo: 0, total: 0, tiers: {} } };
  for (const t of topups) {
    const a = money(t.amount);
    const row = dayRow(bkkYmd(t.created_at));
    row.truemoney += a;
    row.truemoney_n++;
    r.truemoney.sum += a;
    r.truemoney.n++;
    if (String(t.ref || "").startsWith("slip:")) {
      r.promptpay.sum += a;
      r.promptpay.n++;
    }
  }
  for (const b of bills) {
    const a = money(b.amount);
    const row = dayRow(bkkYmd(b.sold_at));
    row.manual += a;
    row.manual_n++;
    r.manual.sum += a;
    r.manual.n++;
    const m = (r.methods[b.method] = r.methods[b.method] || { sum: 0, n: 0 });
    m.sum += a;
    m.n++;
  }
  for (const k of keys) {
    r.keys[k.source] = (r.keys[k.source] || 0) + 1;
    r.keys.total++;
    if (k.source !== "promo" && !GIFT_TIERS.has(k.tier)) r.keys.tiers[k.tier] = (r.keys.tiers[k.tier] || 0) + 1;
  }
  r.days = [...days.values()].sort((a, b) => (a.day < b.day ? -1 : 1)).map((d) => ({ ...d, truemoney: money(d.truemoney), manual: money(d.manual), total: money(d.truemoney + d.manual) }));
  const months = new Map();
  for (const d of r.days) {
    const mk = d.day.slice(0, 7);
    const mo = months.get(mk) || { month: mk, truemoney: 0, manual: 0, total: 0, n: 0 };
    mo.truemoney = money(mo.truemoney + d.truemoney);
    mo.manual = money(mo.manual + d.manual);
    mo.total = money(mo.total + d.total);
    mo.n += d.truemoney_n + d.manual_n;
    months.set(mk, mo);
  }
  r.months = [...months.values()];
  r.truemoney.sum = money(r.truemoney.sum);
  r.promptpay.sum = money(r.promptpay.sum);
  r.manual.sum = money(r.manual.sum);
  for (const m of Object.values(r.methods)) m.sum = money(m.sum);
  r.total = money(r.truemoney.sum + r.manual.sum);
  const best = r.days.reduce((a, d) => (d.total > (a ? a.total : 0) ? d : a), null);
  r.best_day = best;
  r.bills = bills.slice(0, 300);
  return r;
}

async function addSale(fields) {
  const amount = money(fields.amount);
  if (!(amount > 0 && amount <= 1000000)) throw Object.assign(new Error("ยอดเงินไม่ถูกต้อง"), { user: true });
  const row = {
    amount,
    method: SALE_METHODS[fields.method] ? fields.method : "bank",
    buyer: clean(fields.buyer, 100),
    discord_id: clean(fields.discord_id, 25).replace(/\D/g, "") || null,
    note: clean(fields.note, 200),
    created_by: clean(fields.created_by, 60),
  };
  if (fields.date) {
    if (!isYmd(fields.date)) throw Object.assign(new Error("วันที่ต้องเป็นแบบ ปปปป-ดด-วว เช่น 2026-11-09"), { user: true });
    if (fields.date > bkkYmd()) throw Object.assign(new Error("ลงบิลวันในอนาคตไม่ได้"), { user: true });
    row.sold_at = fields.date === bkkYmd() ? new Date().toISOString() : new Date(ymdStart(fields.date).getTime() + 12 * 3600e3).toISOString();
  }
  const [made] = await db("sales", { method: "POST", body: row, prefer: "return=representation" });
  return made;
}

function salesText(r, { daily = true } = {}) {
  const lines = [`📊 **ยอดขาย ${r.label}**  (${r.from === r.to ? r.from : `${r.from} → ${r.to}`})`, `💰 รวม **${baht(r.total)} บาท**`];
  const pp = r.promptpay || { sum: 0, n: 0 };
  lines.push(`• TrueMoney อั่งเปา (เว็บ): ${baht(money(r.truemoney.sum - pp.sum))} บาท (${r.truemoney.n - pp.n} ครั้ง)`);
  if (pp.n) lines.push(`• โอนธนาคาร + สลิป (เว็บ): ${baht(pp.sum)} บาท (${pp.n} ครั้ง)`);
  for (const [k, label] of Object.entries(SALE_METHODS)) {
    const m = r.methods[k];
    if (m) lines.push(`• ${label} (ลงบิล): ${baht(m.sum)} บาท (${m.n} บิล)`);
  }
  if (!r.manual.n) lines.push("• ลงบิลโอนเอง: 0 บาท");
  const k = r.keys;
  lines.push(`🔑 คีย์ออก ${k.total} คีย์ · ซื้อบนเว็บ ${k.shop || 0} · แอดมิน ${k.admin || 0} · บอท ${k.discord || 0} · โค้ดฟรี ${k.promo || 0}`);
  if (r.days.length > 1 && r.best_day && r.best_day.total > 0) lines.push(`🏆 วันที่ขายดีสุด ${r.best_day.day} · ${baht(r.best_day.total)} บาท`);
  if (daily && r.days.length > 1) {
    const many = r.days.length > 31;
    lines.push("", many ? "**รายเดือน**" : "**รายวัน**");
    const rows = many
      ? r.months.map((m) => `\`${m.month}\` ${baht(m.total)} บาท`)
      : r.days.filter((d) => d.total > 0 || r.days.length <= 7).map((d) => `\`${d.day.slice(8)}/${d.day.slice(5, 7)}\` ${baht(d.total)} บาท${d.manual ? ` (บิล ${baht(d.manual)})` : ""}`);
    lines.push(...(rows.length ? rows : ["ยังไม่มียอด"]));
  }
  let out = lines.join("\n");
  if (out.length > 1950) out = out.slice(0, 1940) + "\n…";
  return out;
}

async function dailySummaryTick() {
  if (!SALES_WEBHOOK_URL) return;
  const nowBkk = new Date(Date.now() + BKK_MS);
  if (nowBkk.getUTCHours() !== 0) return;
  const day = addDays(bkkYmd(), -1);
  const [meta] = await db("shop_meta?select=v&k=eq.daily_summary");
  if (meta && meta.v >= day) return;
  await db("shop_meta", { method: "POST", body: { k: "daily_summary", v: day }, prefer: "resolution=merge-duplicates" });
  const [d, mtd] = await Promise.all([salesReport({ from: day, to: day, label: `วันที่ ${day}` }), salesReport({ from: day.slice(0, 8) + "01", to: day, label: `เดือน ${day.slice(5, 7)}/${day.slice(0, 4)} ถึงวันที่ ${day.slice(8)}` })]);
  await postWebhook(SALES_WEBHOOK_URL, {
    username: "ZeroHub Shop",
    embeds: [
      { title: "🌙 สรุปยอดประจำวัน", color: 0xff2a4b, description: salesText(d, { daily: false }) },
      { color: 0xf5b82e, description: salesText(mtd, { daily: false }) },
    ],
  });
}

function isAdmin(req) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  return !!ADMIN_TOKEN && ADMIN_TOKEN.length >= 16 && safeEqual(token, ADMIN_TOKEN);
}

async function handleAdmin(req, res, cors, path, url) {
  const ip = clientIp(req);
  if (!isAdmin(req)) {
    if (adminFailLimited(ip)) return send(res, 429, { ok: false, error: "ลองบ่อยเกินไป" }, cors);
    return send(res, 401, { ok: false, error: "รหัสแอดมินไม่ถูกต้อง" }, cors);
  }
  // Free key page switch: GET shows it, POST {open:true|false} opens or closes it.
  if (path === "/api/admin/free") {
    if (req.method === "POST") {
      const body = await readJson(req);
      const open = body.open !== false;
      await db("shop_meta", { method: "POST", body: { k: "free_open", v: open ? "1" : "0" }, prefer: "resolution=merge-duplicates" });
      freeOpenCache = { v: open, at: Date.now() };
      return send(res, 200, { ok: true, open }, cors);
    }
    freeOpenCache.at = 0;
    return send(res, 200, { ok: true, open: await freeIsOpen(), token: !!FREE_TOKEN, provider: FREE_PROVIDER }, cors);
  }
  // Lootlabs checkpoint links: GET shows what is saved, DELETE forgets them so they are created again.
  if (path === "/api/admin/lootlabs") {
    if (req.method === "DELETE") {
      await db("shop_meta?k=eq.lootlabs_links", { method: "DELETE" });
      lootLinks = env("LOOTLABS_LINKS").split(",").map((s) => s.trim()).filter(Boolean);
      return send(res, 200, { ok: true, cleared: true }, cors);
    }
    const checked = url.searchParams.get("check") ? await checkLootLinks(url.searchParams.get("heal") !== "0") : null;
    const [meta] = await db("shop_meta?select=v&k=eq.lootlabs_links");
    return send(
      res,
      200,
      {
        ok: true,
        saved: meta ? meta.v : null,
        memory: lootLinks,
        env: !!env("LOOTLABS_LINKS"),
        checked,
        health: Object.fromEntries([...lootHealth].map(([u, h]) => [lootShort(u), { ...h, at: new Date(h.at).toISOString() }])),
        heal_log: lootHealLog,
        stats: freeStats,
      },
      cors
    );
  }
  if (req.method === "GET" && path === "/api/admin/keys") {
    const term = clean(url.searchParams.get("q"), 60);
    const filter = url.searchParams.get("filter") || "all";
    const { size, page } = pageArgs(url);
    const conds = [];
    const t = term.replace(/[^0-9A-Za-z\-]/g, "");
    if (t) conds.push(`or(key.ilike.*${t}*,discord_id.eq.${t},note.ilike.*${t}*)`);
    const now = `"${new Date().toISOString()}"`;
    if (filter === "active") conds.push("revoked.is.false", `or(expires_at.is.null,expires_at.gt.${now})`);
    if (filter === "expired") conds.push(`expires_at.lt.${now}`);
    if (filter === "revoked") conds.push("revoked.is.true");
    if (filter === "unused") conds.push("activated_at.is.null");
    let qs = `keys?select=*&order=created_at.desc,id.desc`;
    if (conds.length) qs += `&and=${q(`(${conds.join(",")})`)}`;
    const [{ rows: keys, total }, tiers] = await Promise.all([dbPage(qs, size, page), getTiers(true)]);
    return send(res, 200, { ok: true, keys, tiers, total, page, size }, cors);
  }
  if (req.method === "GET" && path === "/api/admin/promos") {
    const [promos, prizes] = await Promise.all([
      db("promo_codes?select=*&order=created_at.desc&limit=200"),
      db("promo_prizes?select=*&limit=2000"),
    ]);
    for (const pr of promos) pr.prizes = prizes.filter((z) => z.code === pr.code);
    return send(res, 200, { ok: true, promos }, cors);
  }
  if (req.method === "GET" && path === "/api/admin/slips") {
    const st = ["pending", "approved", "rejected"].includes(url.searchParams.get("status")) ? url.searchParams.get("status") : "pending";
    try {
      const cols = st === "pending" ? "*" : "id,user_id,trans_ref,claimed,amount,status,reason,sender,receiver,slip_at,decided_by,decided_at,created_at";
      const slips = await db(`bank_slips?select=${cols}&status=eq.${st}&order=created_at.desc&limit=100`);
      const ids = [...new Set(slips.map((x) => x.user_id))];
      const users = {};
      await Promise.all(
        ids.map(async (id) => {
          const [usr] = await db("rpc/shop_find_users", { method: "POST", body: { p_q: id } }).catch(() => []);
          users[id] = usr ? `${usr.username || "-"} (${usr.email || "-"})` : id;
        })
      );
      for (const x of slips) x.user = users[x.user_id];
      return send(res, 200, { ok: true, slips, promptpay: SLIP_ENABLED, auto: !!EASYSLIP_KEY }, cors);
    } catch (err) {
      if (missingTable(err)) return send(res, 200, { ok: true, slips: [], missing: true }, cors);
      throw err;
    }
  }
  if (req.method === "GET" && path === "/api/admin/discounts") {
    try {
      return send(res, 200, { ok: true, discounts: await db("discount_codes?select=*&order=created_at.desc&limit=300") }, cors);
    } catch (err) {
      if (err.code === "42P01" || err.code === "PGRST205" || err.status === 404) return send(res, 200, { ok: true, discounts: [], missing: true }, cors);
      throw err;
    }
  }
  if (req.method === "GET" && path === "/api/admin/tiers") {
    return send(res, 200, { ok: true, tiers: await getTiers(true) }, cors);
  }
  if (req.method === "GET" && path === "/api/admin/status") {
    await loadStatus();
    return send(res, 200, { ok: true, state: stState, posts: await getStPosts(), core: await probeCore() }, cors);
  }
  if (req.method === "POST" && path === "/api/admin/status/setup") {
    const b = await readJson(req);
    if (!/^\d+$/.test(String(b.guild || ""))) return send(res, 400, { ok: false, error: "guild?" }, cors);
    try {
      return send(res, 200, { ok: true, ...(await setupStatusChannel(String(b.guild), { name: b.name, category: b.category, channel: b.channel, after: b.after, sync: b.sync })) }, cors);
    } catch (err) {
      return send(res, 200, { ok: false, error: String(err.message).slice(0, 300) }, cors);
    }
  }
  if (req.method === "POST" && path === "/api/admin/status/set") {
    const b = await readJson(req);
    try {
      return send(res, 200, { ok: true, game: await setGameStatus(String(b.game || ""), String(b.state || ""), b.note) }, cors);
    } catch (err) {
      return send(res, 400, { ok: false, error: err.message }, cors);
    }
  }
  if (req.method === "GET" && path === "/api/admin/diag") {
    const t0 = Date.now();
    try {
      const r = await discordFetch(`${DISCORD_API}/users/@me`, { headers: { Authorization: `Bot ${DISCORD_BOT_TOKEN}` }, signal: AbortSignal.timeout(10000) });
      const text = (await r.text()).slice(0, 300);
      return send(res, 200, { ok: true, status: r.status, ms: Date.now() - t0, retry_after: r.headers.get("retry-after"), global: r.headers.get("x-ratelimit-global"), scope: r.headers.get("x-ratelimit-scope"), cf: r.headers.get("cf-ray"), body: r.status === 200 ? "ok" : text }, cors);
    } catch (err) {
      return send(res, 200, { ok: false, ms: Date.now() - t0, error: err.message }, cors);
    }
  }
  if (req.method === "GET" && path === "/api/admin/topups") {
    const hours = Math.min(24 * 31, Math.max(1, Number(url.searchParams.get("hours")) || 24));
    const since = new Date(Date.now() - hours * 3600e3).toISOString();
    const rows = await db(`wallet_tx?select=user_id,amount,balance_after,note,created_at&kind=eq.topup&created_at=gte.${q(since)}&order=created_at.desc&limit=200`);
    const who = {};
    for (const id of [...new Set(rows.map((r) => r.user_id))]) {
      const [u] = await db("rpc/shop_find_users", { method: "POST", body: { p_q: id } }).catch(() => []);
      who[id] = u ? { email: u.email, username: u.username } : null;
    }
    return send(res, 200, { ok: true, topups: rows.map((r) => ({ ...r, user: who[r.user_id] })) }, cors);
  }
  if (req.method === "POST" && path === "/api/admin/test-free-log") {
    try {
      await freeLog({ key: "ZHFREE-TEST-0000-0000", expires_at: new Date(Date.now() + FREE_HOURS * 3600e3).toISOString() }, {}, "test", true);
      return send(res, 200, { ok: true }, cors);
    } catch (err) {
      return send(res, 200, { ok: false, error: err.message.slice(0, 200) }, cors);
    }
  }
  if (req.method === "POST" && path === "/api/admin/test-webhook") {
    if (!SALES_WEBHOOK_URL) return send(res, 400, { ok: false, error: "SALES_WEBHOOK_URL not set" }, cors);
    const r = await discordFetch(`${SALES_WEBHOOK_URL}${SALES_WEBHOOK_URL.includes("?") ? "&" : "?"}wait=true`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "ZeroHub Shop",
        allowed_mentions: { parse: [] },
        embeds: [
          {
            title: "🧪 ทดสอบ: เติมพอยต์ (TrueMoney)",
            color: 0xf5b82e,
            description: "ข้อความทดสอบจากเซิร์ฟเวอร์ ส่งผ่าน Worker ถ้าเห็นข้อความนี้แปลว่าแจ้งเตือนเติมเงินใช้งานได้",
            fields: [
              { name: "ผู้ใช้", value: "ทดสอบ (test@zerohub)" },
              { name: "ยอด", value: "0 บาท", inline: true },
              { name: "คงเหลือ", value: "0 พอยต์", inline: true },
            ],
            timestamp: new Date().toISOString(),
          },
        ],
      }),
      signal: AbortSignal.timeout(10000),
    });
    return send(res, 200, { ok: r.ok, status: r.status, via_proxy: !!DISCORD_PROXY_URL }, cors);
  }
  if (req.method === "GET" && path === "/api/admin/sales") {
    const p = url.searchParams;
    const range = salesRange(p.get("period"), p.get("month"), p.get("from"), p.get("to"));
    return send(res, 200, { ok: true, report: await salesReport(range), methods: SALE_METHODS }, cors);
  }
  if (req.method !== "POST") return send(res, 404, { ok: false, error: "not found" }, cors);
  const body = await readJson(req);
  if (path === "/api/admin/keys") {
    const tier = await getGiveTier(clean(body.tier, 20));
    if (!tier) return send(res, 400, { ok: false, error: "ไม่พบแพ็กเกจ" }, cors);
    const count = Math.min(50, Math.max(1, Number(body.count) || 1));
    const discordId = clean(body.discord_id, 25).replace(/\D/g, "") || null;
    const keys = await createKeys(tier, count, { source: "admin", note: clean(body.note, 200), discord_id: discordId });
    if (discordId) grantBuyerRole(discordId).catch(() => {});
    return send(res, 200, { ok: true, keys }, cors);
  }
  if (path === "/api/admin/sales") {
    try {
      const sale = await addSale({ ...body, created_by: "เว็บแอดมิน" });
      return send(res, 200, { ok: true, sale }, cors);
    } catch (err) {
      if (err.user) return send(res, 400, { ok: false, error: err.message }, cors);
      throw err;
    }
  }
  if (path === "/api/admin/sales/delete") {
    const id = Math.floor(Number(body.id));
    if (!(id > 0)) return send(res, 400, { ok: false, error: "ไม่พบบิล" }, cors);
    const rows = await db(`sales?id=eq.${id}`, { method: "DELETE", prefer: "return=representation" });
    return send(res, rows.length ? 200 : 404, { ok: !!rows.length, error: rows.length ? undefined : "ไม่พบบิล" }, cors);
  }
  if (path === "/api/admin/users") {
    const size = [20, 50, 100].includes(Number(body.size)) ? Number(body.size) : 20;
    const page = Math.min(100000, Math.max(1, Math.floor(Number(body.page)) || 1));
    const p_q = clean(body.q, 80);
    try {
      const rows = await db("rpc/shop_find_users_page", { method: "POST", body: { p_q, p_limit: size, p_offset: (page - 1) * size } });
      const total = rows.length ? Number(rows[0].total) : (page - 1) * size;
      return send(res, 200, { ok: true, users: rows, total, page, size }, cors);
    } catch (err) {
      if (err.code !== "PGRST202" && err.status !== 404) throw err;
      const all = await db("rpc/shop_find_users", { method: "POST", body: { p_q } });
      return send(res, 200, { ok: true, users: all.slice((page - 1) * size, page * size), total: all.length, page, size }, cors);
    }
  }
  if (path === "/api/admin/wallet") {
    const uid = clean(body.user_id, 40);
    const amount = Math.round(Number(body.amount) * 100) / 100;
    if (!/^[0-9a-f-]{36}$/i.test(uid)) return send(res, 400, { ok: false, error: "ไม่พบผู้ใช้" }, cors);
    if (!amount || Math.abs(amount) > 100000) return send(res, 400, { ok: false, error: "จำนวนพอยต์ไม่ถูกต้อง" }, cors);
    const r = await walletAdd(uid, amount, "admin", clean(body.note, 200) || "แอดมินปรับพอยต์", "");
    if (r.status === "funds") return send(res, 400, { ok: false, error: "พอยต์คงเหลือไม่พอให้หัก" }, cors);
    return send(res, 200, { ok: true, balance: Number(r.balance) }, cors);
  }
  if (path === "/api/admin/tiers") {
    const id = clean(body.id, 20);
    const patch = {};
    if (body.price !== undefined) patch.price = Math.max(0, Math.round(Number(body.price) || 0));
    if (body.is_active !== undefined) patch.is_active = !!body.is_active;
    if (body.name !== undefined) patch.name = clean(body.name, 40);
    if (body.description !== undefined) patch.description = typeof body.description === "string" ? body.description.slice(0, 4000) : "";
    if (body.sale_price !== undefined) {
      const sp = body.sale_price === null || body.sale_price === "" ? null : Math.max(0, Math.round(Number(body.sale_price)));
      patch.sale_price = sp === null || isNaN(sp) ? null : sp;
    }
    if (body.sale_until !== undefined) {
      const until = body.sale_until ? new Date(body.sale_until) : null;
      if (until && isNaN(until)) return send(res, 400, { ok: false, error: "เวลาสิ้นสุดไม่ถูกต้อง" }, cors);
      if (until && until.getTime() <= Date.now() && patch.sale_price !== null) return send(res, 400, { ok: false, error: "เวลาสิ้นสุดลดราคาต้องอยู่ในอนาคต" }, cors);
      patch.sale_until = until ? until.toISOString() : null;
    }
    if (patch.sale_price === null) patch.sale_until = null;
    if (GIFT_TIERS.has(id) || id === FREE_TIER) {
      patch.is_active = false;
      delete patch.price;
      delete patch.sale_price;
      delete patch.sale_until;
    }
    const rows = await db(`key_tiers?id=eq.${q(id)}`, { method: "PATCH", body: patch, prefer: "return=representation" });
    if (rows.length) refreshPanels(true).catch((err) => console.error("panel refresh:", err.message));
    return send(res, rows.length ? 200 : 404, { ok: !!rows.length, tier: rows[0] }, cors);
  }
  if (path === "/api/admin/promos") {
    let code = normCode(body.code);
    if (!code) code = "ZH" + crypto.randomBytes(4).toString("hex").toUpperCase();
    if (!validCode(code)) return send(res, 400, { ok: false, error: "โค้ดใช้ได้เฉพาะ A-Z 0-9 - _ ยาว 3-32 ตัว" }, cors);
    const kind = ["key", "random"].includes(body.kind) ? body.kind : "points";
    const row = { code, kind, max_uses: Math.min(100000, Math.max(1, Math.floor(Number(body.max_uses) || 1))), note: clean(body.note, 200) };
    let prizes = [];
    if (kind === "random") {
      const all = await getTiers(true);
      for (const z of Array.isArray(body.prizes) ? body.prizes : []) {
        const tier = all.find((t) => t.id === z.tier);
        const qty = Math.floor(Number(z.qty));
        const weight = Math.round(Number(z.weight) * 1000) / 1000;
        if (tier && weight > 0) prizes.push({ code, tier: tier.id, qty: qty > 0 ? Math.min(qty, 100000) : null, weight: Math.min(weight, 100000) });
      }
      if (!prizes.length) return send(res, 400, { ok: false, error: "ใส่โอกาส % มากกว่า 0 อย่างน้อย 1 แพ็ก" }, cors);
      row.max_uses = prizes.some((z) => z.qty === null) ? 1000000 : prizes.reduce((a, z) => a + z.qty, 0);
    } else if (kind === "points") {
      const pts = Math.round(Number(body.points) * 100) / 100;
      if (!(pts > 0 && pts <= 100000)) return send(res, 400, { ok: false, error: "จำนวนพอยต์ไม่ถูกต้อง" }, cors);
      row.points = pts;
    } else {
      const tier = await getGiveTier(clean(body.tier, 20));
      if (!tier) return send(res, 400, { ok: false, error: "ไม่พบแพ็กเกจ" }, cors);
      row.tier = tier.id;
    }
    const until = body.expires_at ? new Date(body.expires_at) : null;
    const days = Number(body.expires_days);
    if (until && !isNaN(until)) {
      if (until.getTime() <= Date.now()) return send(res, 400, { ok: false, error: "เวลาหมดอายุต้องอยู่ในอนาคต" }, cors);
      row.expires_at = until.toISOString();
    } else if (days > 0) row.expires_at = new Date(Date.now() + Math.min(days, 3650) * 86400000).toISOString();
    try {
      const [made] = await db("promo_codes", { method: "POST", body: row, prefer: "return=representation" });
      if (prizes.length) {
        try {
          made.prizes = await db("promo_prizes", { method: "POST", body: prizes, prefer: "return=representation" });
        } catch (err) {
          await db(`promo_codes?code=eq.${q(code)}`, { method: "DELETE" }).catch(() => {});
          throw err;
        }
      }
      return send(res, 200, { ok: true, promo: made }, cors);
    } catch (err) {
      if (err.code === "23505" || err.status === 409) return send(res, 409, { ok: false, error: "โค้ดนี้มีอยู่แล้ว" }, cors);
      throw err;
    }
  }
  if (path === "/api/admin/discounts") {
    let code = normCode(body.code);
    if (!code) code = "SALE" + crypto.randomBytes(3).toString("hex").toUpperCase();
    if (!validCode(code)) return send(res, 400, { ok: false, error: "โค้ดใช้ได้เฉพาะ A-Z 0-9 - _ ยาว 3-32 ตัว" }, cors);
    const row = {
      code,
      max_uses: Math.min(1000000, Math.max(1, Math.floor(Number(body.max_uses) || 1))),
      per_user: Math.min(1000, Math.max(1, Math.floor(Number(body.per_user) || 1))),
      min_total: Math.max(0, Math.floor(Number(body.min_total) || 0)),
      note: clean(body.note, 200),
    };
    const val = Number(body.value);
    if (body.type === "amount") {
      if (!(val >= 1 && val <= 100000)) return send(res, 400, { ok: false, error: "จำนวนบาทที่ลดไม่ถูกต้อง" }, cors);
      row.amount = Math.round(val);
    } else {
      if (!(val > 0 && val <= 100)) return send(res, 400, { ok: false, error: "เปอร์เซ็นต์ต้องอยู่ระหว่าง 1-100" }, cors);
      row.percent = Math.round(val * 100) / 100;
    }
    if (body.tier) {
      const tier = (await getTiers(true)).find((t) => t.id === clean(body.tier, 20));
      if (!tier) return send(res, 400, { ok: false, error: "ไม่พบแพ็กเกจ" }, cors);
      row.tier = tier.id;
    }
    const until = body.expires_at ? new Date(body.expires_at) : null;
    if (until && !isNaN(until)) {
      if (until.getTime() <= Date.now()) return send(res, 400, { ok: false, error: "เวลาหมดอายุต้องอยู่ในอนาคต" }, cors);
      row.expires_at = until.toISOString();
    }
    try {
      const [made] = await db("discount_codes", { method: "POST", body: row, prefer: "return=representation" });
      return send(res, 200, { ok: true, discount: made }, cors);
    } catch (err) {
      if (err.code === "23505" || err.status === 409) return send(res, 409, { ok: false, error: "โค้ดนี้มีอยู่แล้ว" }, cors);
      if (err.code === "42P01" || err.code === "PGRST205" || err.status === 404) return send(res, 400, { ok: false, error: "ยังไม่ได้รัน 017_sale_discount.sql ใน Supabase" }, cors);
      throw err;
    }
  }
  if (path === "/api/admin/slips/approve" || path === "/api/admin/slips/reject") {
    const id = Math.floor(Number(body.id));
    if (!(id > 0)) return send(res, 400, { ok: false, error: "ไม่พบสลิป" }, cors);
    const approve = path.endsWith("approve");
    const amount = money(body.amount);
    if (approve && !(amount > 0 && amount <= 100000)) return send(res, 400, { ok: false, error: "ใส่ยอดเงินที่จะเติม" }, cors);
    const patch = { status: approve ? "approved" : "rejected", decided_by: "admin", decided_at: new Date().toISOString(), image: null };
    if (approve) patch.amount = amount;
    else patch.reason = clean(body.reason, 300) || "แอดมินปฏิเสธ";
    const rows = await db(`bank_slips?id=eq.${id}&status=eq.pending`, { method: "PATCH", body: patch, prefer: "return=representation" });
    if (!rows.length) return send(res, 409, { ok: false, error: "สลิปนี้ถูกตรวจไปแล้ว" }, cors);
    if (!approve) return send(res, 200, { ok: true }, cors);
    const w = await slipCredit(rows[0], amount, "แอดมินตรวจ");
    return send(res, 200, { ok: true, balance: Number(w.balance) }, cors);
  }
  if (path === "/api/admin/discounts/toggle") {
    const rows = await db(`discount_codes?code=eq.${q(normCode(body.code))}`, { method: "PATCH", body: { active: !!body.active }, prefer: "return=representation" });
    return send(res, rows.length ? 200 : 404, { ok: !!rows.length, discount: rows[0] }, cors);
  }
  if (path === "/api/admin/discounts/delete") {
    await db(`discount_codes?code=eq.${q(normCode(body.code))}`, { method: "DELETE" });
    return send(res, 200, { ok: true }, cors);
  }
  if (path === "/api/admin/promos/toggle") {
    const rows = await db(`promo_codes?code=eq.${q(normCode(body.code))}`, { method: "PATCH", body: { active: !!body.active }, prefer: "return=representation" });
    return send(res, rows.length ? 200 : 404, { ok: !!rows.length, promo: rows[0] }, cors);
  }
  if (path === "/api/admin/promos/delete") {
    await db(`promo_codes?code=eq.${q(normCode(body.code))}`, { method: "DELETE" });
    return send(res, 200, { ok: true }, cors);
  }
  const key = normKey(body.key);
  const k = await getKey(key);
  if (!k) return send(res, 404, { ok: false, error: "ไม่พบคีย์" }, cors);
  if (path === "/api/admin/keys/revoke") {
    const updated = await updateKey(key, { revoked: body.revoked !== false });
    if (k.discord_id) await syncBuyerRole(k.discord_id).catch(() => null);
    return send(res, 200, { ok: true, key: updated }, cors);
  }
  if (path === "/api/admin/keys/extend") {
    const hours = Number(body.hours);
    if (!(hours > 0 && hours <= 24 * 3650)) return send(res, 400, { ok: false, error: "จำนวนชั่วโมงไม่ถูกต้อง" }, cors);
    return send(res, 200, { ok: true, key: await extendKey(k, hours) }, cors);
  }
  if (path === "/api/admin/keys/resethwid") {
    await resetHwid(key, true);
    return send(res, 200, { ok: true, key: await getKey(key) }, cors);
  }
  if (path === "/api/admin/keys/link") {
    const discordId = clean(body.discord_id, 25).replace(/\D/g, "") || null;
    const updated = await updateKey(key, { discord_id: discordId });
    if (discordId) grantBuyerRole(discordId).catch(() => {});
    return send(res, 200, { ok: true, key: updated }, cors);
  }
  if (path === "/api/admin/keys/note") return send(res, 200, { ok: true, key: await updateKey(key, { note: clean(body.note, 200) }) }, cors);
  if (path === "/api/admin/keys/delete") {
    await db(`keys?key=eq.${q(key)}`, { method: "DELETE" });
    const role = k.discord_id ? await syncBuyerRole(k.discord_id).catch(() => null) : null;
    return send(res, 200, { ok: true, role }, cors);
  }
  send(res, 404, { ok: false, error: "not found" }, cors);
}

let discordKeyObject = null;
function verifyDiscord(req, raw) {
  if (!DISCORD_PUBLIC_KEY) return false;
  const sig = req.headers["x-signature-ed25519"];
  const ts = req.headers["x-signature-timestamp"];
  if (typeof sig !== "string" || typeof ts !== "string" || !/^[0-9a-f]{128}$/i.test(sig)) return false;
  try {
    if (!discordKeyObject) {
      discordKeyObject = crypto.createPublicKey({
        key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), Buffer.from(DISCORD_PUBLIC_KEY, "hex")]),
        format: "der",
        type: "spki",
      });
    }
    return crypto.verify(null, Buffer.from(ts + raw), discordKeyObject, Buffer.from(sig, "hex"));
  } catch {
    return false;
  }
}

async function discordApi(path, method, body) {
  const r = await discordFetch(`${DISCORD_API}${path}`, {
    method,
    headers: {
      Authorization: `Bot ${DISCORD_BOT_TOKEN}`,
      "Content-Type": "application/json",
      "X-Audit-Log-Reason": "ZeroHub key",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error(`discord ${r.status} ${await r.text()}`);
  return r.status === 204 ? null : r.json();
}

async function memberRoles(userId) {
  try {
    const m = await discordApi(`/guilds/${DISCORD_GUILD_ID}/members/${userId}`, "GET");
    return m.roles || [];
  } catch (err) {
    if (/discord 404/.test(err.message)) return null;
    throw err;
  }
}

async function hasBuyerRole(userId) {
  const roles = await memberRoles(userId);
  return !!roles && roles.includes(DISCORD_BUYER_ROLE_ID);
}

async function removeBuyerRole(id) {
  if (!(await hasBuyerRole(id))) return false;
  await discordApi(`/guilds/${DISCORD_GUILD_ID}/members/${id}/roles/${DISCORD_BUYER_ROLE_ID}`, "DELETE");
  postWebhook(SALES_WEBHOOK_URL, { username: "ZeroHub Shop", content: `🔻 ถอดยศ Buyer จาก <@${id}> แล้ว (ไม่มีคีย์ที่ใช้งานได้เหลือ)` });
  if (DISCORD_FREE_ROLE_ID) {
    db(`keys?select=id&discord_id=eq.${q(id)}&source=eq.free&limit=1`)
      .then((rows) => rows.length && setFreeRole(id, true))
      .catch((err) => console.error("restore free role failed:", err.message));
  }
  return true;
}

// Free-key role: kept until the member buys; Buyer replaces it.
async function setFreeRole(userId, on) {
  if (!DISCORD_BOT_TOKEN || !DISCORD_GUILD_ID || !DISCORD_FREE_ROLE_ID || !/^\d{15,25}$/.test(String(userId || ""))) return false;
  try {
    await discordApi(`/guilds/${DISCORD_GUILD_ID}/members/${userId}/roles/${DISCORD_FREE_ROLE_ID}`, on ? "PUT" : "DELETE");
    return true;
  } catch (err) {
    if (!/discord 404/.test(err.message)) console.error("free role failed:", err.message);
    return false;
  }
}

async function grantFreeRole(userId) {
  if (!DISCORD_FREE_ROLE_ID) return false;
  const roles = await memberRoles(userId).catch(() => null);
  if (!roles) return false;
  if (DISCORD_BUYER_ROLE_ID && roles.includes(DISCORD_BUYER_ROLE_ID)) return true;
  if (roles.includes(DISCORD_FREE_ROLE_ID)) return true;
  return setFreeRole(userId, true);
}

async function grantBuyerRole(userId) {
  if (!DISCORD_BOT_TOKEN || !DISCORD_GUILD_ID || !DISCORD_BUYER_ROLE_ID) return false;
  try {
    await discordApi(`/guilds/${DISCORD_GUILD_ID}/members/${userId}/roles/${DISCORD_BUYER_ROLE_ID}`, "PUT");
    if (DISCORD_FREE_ROLE_ID) setFreeRole(userId, false);
    return true;
  } catch (err) {
    console.error("grant role failed:", err.message);
    return false;
  }
}

async function syncBuyerRole(discordId) {
  const id = String(discordId || "");
  if (!/^\d{15,25}$/.test(id) || !DISCORD_BOT_TOKEN || !DISCORD_GUILD_ID || !DISCORD_BUYER_ROLE_ID) return null;
  const rows = await db(`keys?select=revoked,expires_at&discord_id=eq.${q(id)}&source=neq.free`);
  const now = Date.now();
  const hasValid = rows.some((k) => !k.revoked && (!k.expires_at || new Date(k.expires_at).getTime() > now));
  if (hasValid) return (await grantBuyerRole(id)) ? "kept" : null;
  try {
    return (await removeBuyerRole(id)) ? "removed" : "none";
  } catch (err) {
    if (!/discord 404/.test(err.message)) console.error("sync buyer role failed:", id, err.message);
    return null;
  }
}

async function sweepBuyerRoles() {
  if (!DISCORD_BOT_TOKEN || !DISCORD_GUILD_ID || !DISCORD_BUYER_ROLE_ID || !SUPABASE_URL) return;
  let rows;
  try {
    rows = await db("keys?select=discord_id,revoked,expires_at&discord_id=not.is.null&source=neq.free&limit=10000");
  } catch (err) {
    return console.error("buyer sweep: read keys failed:", err.message);
  }
  const now = Date.now();
  const valid = new Set();
  const seen = new Set();
  for (const k of rows) {
    const id = String(k.discord_id);
    seen.add(id);
    if (!k.revoked && (!k.expires_at || new Date(k.expires_at).getTime() > now)) valid.add(id);
  }
  for (const id of seen) {
    if (!/^\d{15,25}$/.test(id)) continue;
    try {
      if (valid.has(id)) {
        const roles = await memberRoles(id);
        if (roles && !roles.includes(DISCORD_BUYER_ROLE_ID)) {
          await discordApi(`/guilds/${DISCORD_GUILD_ID}/members/${id}/roles/${DISCORD_BUYER_ROLE_ID}`, "PUT");
          if (DISCORD_FREE_ROLE_ID && roles.includes(DISCORD_FREE_ROLE_ID)) await setFreeRole(id, false);
          console.log("buyer sweep: granted role to", id);
          postWebhook(SALES_WEBHOOK_URL, { username: "ZeroHub Shop", content: `🔺 ให้ยศ Buyer กับ <@${id}> แล้ว (มีคีย์ที่ใช้งานได้แต่ยศตกหล่น)` });
        }
      } else if (await removeBuyerRole(id)) console.log("buyer sweep: removed role from", id);
    } catch (err) {
      console.error("buyer sweep: sync failed:", id, err.message);
    }
    await new Promise((r) => setTimeout(r, 1200));
  }
}

function discordIsAdmin(member) {
  if (!member) return false;
  const uid = member.user && member.user.id;
  if (uid && DISCORD_ADMIN_IDS.includes(uid)) return true;
  if ((member.roles || []).some((r) => DISCORD_ADMIN_ROLE_IDS.includes(r))) return true;
  try {
    return (BigInt(member.permissions || "0") & 8n) === 8n;
  } catch {
    return false;
  }
}

function optionsOf(data) {
  const out = {};
  for (const o of (data && data.options) || []) out[o.name] = o.value;
  return out;
}

function keyLine(k, L) {
  const state = k.revoked ? T(L, "⛔ ระงับ", "⛔ Revoked") : k.expires_at && new Date(k.expires_at) <= new Date() ? T(L, "⌛ หมดอายุ", "⌛ Expired") : "✅";
  const who = k.discord_id ? ` <@${k.discord_id}>` : "";
  return `${state} \`${k.key}\` · ${k.tier} · ${formatLeft(k, L)} · HWID ${k.hwid ? T(L, "ผูกแล้ว", "locked") : T(L, "ว่าง", "free")}${who}`;
}

const langOf = (body) => (String((body && body.locale) || "").toLowerCase().startsWith("th") ? "th" : "en");

async function runCommand(name, opts, member, user, L = "th") {
  const uid = (member && member.user && member.user.id) || (user && user.id);
  const admin = discordIsAdmin(member);
  const adminOnly = ["genkey", "keys", "revokekey", "extendkey", "deletekey", "sales", "addsale", "delsale", "bills"];
  if (adminOnly.includes(name) && !admin) return { content: T(L, "คำสั่งนี้สำหรับแอดมินเท่านั้น", "This command is for admins only") };

  if (name === "sales") {
    const range = salesRange(opts.period, opts.month, opts.from, opts.to);
    return { content: salesText(await salesReport(range)) };
  }
  if (name === "addsale") {
    let sale;
    try {
      sale = await addSale({ amount: opts.amount, method: opts.method, discord_id: opts.user || "", buyer: opts.name || "", note: opts.note || "", date: opts.date || "", created_by: `discord:${uid}` });
    } catch (err) {
      if (err.user) return { content: err.message };
      throw err;
    }
    const today = await salesReport(salesRange("today"));
    const who = sale.discord_id ? ` จาก <@${sale.discord_id}>` : sale.buyer ? ` จาก ${sale.buyer}` : "";
    return { content: `✅ ลงบิล #${sale.id} แล้ว: **${baht(sale.amount)} บาท** (${SALE_METHODS[sale.method]})${who}\nวันที่ ${bkkYmd(sale.sold_at)}${sale.note ? ` · ${sale.note}` : ""}\n\nยอดรวมวันนี้ตอนนี้ ${baht(today.total)} บาท\nลงผิด? ใช้ /delsale id:${sale.id}` };
  }
  if (name === "delsale") {
    const id = Math.floor(Number(opts.id));
    const rows = id > 0 ? await db(`sales?id=eq.${id}`, { method: "DELETE", prefer: "return=representation" }) : [];
    if (!rows.length) return { content: `ไม่พบบิล #${opts.id}` };
    return { content: `🗑️ ลบบิล #${id} (${baht(rows[0].amount)} บาท) แล้ว` };
  }
  if (name === "bills") {
    const range = salesRange(opts.period || "7d", opts.month);
    const r = await salesReport(range);
    if (!r.bills.length) return { content: `ไม่มีบิลที่ลงเองใน${r.label}` };
    const rows = r.bills.slice(0, 25).map((b) => `#${b.id} · ${bkkYmd(b.sold_at)} · **${baht(b.amount)}** · ${SALE_METHODS[b.method] || b.method}${b.discord_id ? ` · <@${b.discord_id}>` : b.buyer ? ` · ${b.buyer}` : ""}${b.note ? ` · ${b.note}` : ""}`);
    return { content: `🧾 บิลที่ลงเอง ${r.label} (${r.bills.length} บิล รวม ${baht(r.manual.sum)} บาท)\n${rows.join("\n")}`.slice(0, 1950) };
  }

  if (name === "genkey") {
    const tier = await getGiveTier(opts.tier);
    if (!tier) return { content: "ไม่พบแพ็กเกจนี้ หรือแพ็กเกจถูกปิดอยู่" };
    const count = Math.min(20, Math.max(1, Number(opts.count) || 1));
    const target = opts.user || null;
    const keys = await createKeys(tier, count, { source: "discord", note: clean(opts.note || "", 200) || `gen by ${uid}`, discord_id: target });
    let roleText = "";
    if (target) roleText = (await grantBuyerRole(target)) ? `\nให้ยศ Buyer กับ <@${target}> แล้ว` : `\nให้ยศ Buyer กับ <@${target}> ไม่สำเร็จ`;
    return { content: `สร้างคีย์ ${tier.name} ${count} คีย์${target ? ` ให้ <@${target}>` : ""}\n${keys.map((k) => `\`${k.key}\``).join("\n")}${roleText}` };
  }
  if (name === "keys") {
    let qs = "keys?select=*&order=created_at.desc&limit=15";
    if (opts.user) qs += `&discord_id=eq.${q(opts.user)}`;
    if (opts.key) qs += `&key=ilike.*${q(normKey(opts.key).replace(/[^0-9A-Z\-]/g, ""))}*`;
    const keys = await db(qs);
    if (!keys.length) return { content: "ไม่พบคีย์" };
    return { content: keys.map(keyLine).join("\n").slice(0, 1900) };
  }
  if (name === "revokekey") {
    const k = await getKey(normKey(opts.key));
    if (!k) return { content: "ไม่พบคีย์" };
    const revoked = opts.undo !== true;
    await updateKey(k.key, { revoked });
    const role = k.discord_id ? await syncBuyerRole(k.discord_id).catch(() => null) : null;
    const roleText = role === "removed" ? `\nถอดยศ Buyer จาก <@${k.discord_id}> แล้ว` : role === "kept" && !revoked ? `\nให้ยศ Buyer กับ <@${k.discord_id}> แล้ว` : "";
    return { content: `${revoked ? "ระงับ" : "ยกเลิกการระงับ"}คีย์ \`${k.key}\` แล้ว${roleText}` };
  }
  if (name === "deletekey") {
    const k = await getKey(normKey(opts.key));
    if (!k) return { content: "ไม่พบคีย์" };
    await db(`keys?key=eq.${q(k.key)}`, { method: "DELETE" });
    const role = k.discord_id ? await syncBuyerRole(k.discord_id).catch(() => null) : null;
    const roleText = role === "removed" ? `\nถอดยศ Buyer จาก <@${k.discord_id}> แล้ว` : role === "kept" ? `\n<@${k.discord_id}> ยังมีคีย์อื่นที่ใช้ได้ ยศ Buyer ยังอยู่` : "";
    return { content: `ลบคีย์ \`${k.key}\` ถาวรแล้ว${roleText}` };
  }
  if (name === "extendkey") {
    const k = await getKey(normKey(opts.key));
    if (!k) return { content: "ไม่พบคีย์" };
    const days = Number(opts.days);
    if (!(days > 0 && days <= 3650)) return { content: "จำนวนวันไม่ถูกต้อง" };
    if (k.hours === null) return { content: "คีย์นี้เป็นแบบถาวรอยู่แล้ว" };
    const updated = await extendKey(k, days * 24);
    return { content: `ต่อเวลาคีย์ \`${k.key}\` แล้ว: ${formatLeft(updated)}` };
  }
  if (name === "redeem") {
    const k = await getKey(normKey(opts.key));
    if (!k || k.revoked) return { content: statusText(L, k ? "revoked" : "invalid") };
    if (k.discord_id && k.discord_id !== uid) return { content: T(L, "คีย์นี้ผูกกับบัญชี Discord อื่นแล้ว", "This key is already linked to another Discord account") };
    if (!k.discord_id) await updateKey(k.key, { discord_id: uid });
    if (k.source === "free") {
      const got = await grantFreeRole(uid);
      return {
        content: T(
          L,
          `ผูกคีย์ฟรีกับบัญชีของคุณแล้ว (${formatLeft(k)})${got ? "\nได้รับยศคนใช้ฟรีแล้ว" : ""}\nอยากได้คีย์ไม่มีโฆษณา ใช้นานกว่า ซื้อได้ที่ ${SHOP_URL}`,
          `Free key linked to your account (${formatLeft(k, L)})${got ? "\nYou got the free user role" : ""}\nWant no ads and longer keys? Buy one at ${SHOP_URL}`
        ),
      };
    }
    const ok = await grantBuyerRole(uid);
    return {
      content: T(
        L,
        `ผูกคีย์กับบัญชีของคุณแล้ว (${formatLeft(k)})${ok ? "\nได้รับยศ Buyer แล้ว" : "\nให้ยศไม่สำเร็จ แจ้งแอดมิน"}`,
        `Key linked to your account (${formatLeft(k, L)})${ok ? "\nYou got the Buyer role" : "\nCouldn't give the role, please tell an admin"}`
      ),
    };
  }
  if (name === "mykey") {
    const keys = await db(`keys?select=*&discord_id=eq.${q(uid)}&order=created_at.desc&limit=10`);
    if (!keys.length) return { content: T(L, `คุณยังไม่มีคีย์ที่ผูกกับบัญชี ซื้อได้ที่ ${SHOP_URL} แล้วใช้ /redeem`, `You have no key linked yet. Buy one at ${SHOP_URL} then use /redeem`) };
    return { content: keys.map((k) => keyLine(k, L)).join("\n") };
  }
  if (name === "resethwid") {
    let k;
    if (opts.key) {
      k = await getKey(normKey(opts.key));
      if (k && k.discord_id && k.discord_id !== uid && !admin) return { content: T(L, "คีย์นี้ผูกกับบัญชี Discord อื่น", "This key belongs to another Discord account") };
    } else {
      const keys = await db(`keys?select=*&discord_id=eq.${q(uid)}&revoked=eq.false&hwid=not.is.null&order=created_at.desc`);
      if (keys.length > 1) return { content: T(L, "คุณมีหลายคีย์ ระบุคีย์ด้วย /resethwid key:", "You have several keys. Enter the key you want to reset") };
      k = keys[0];
    }
    if (!k) return { content: T(L, "ไม่พบคีย์ที่ต้องรีเซ็ต", "No key to reset") };
    const r = await resetHwid(k.key, admin && !!opts.key && k.discord_id !== uid);
    if (r.status === "cooldown") {
      const ts = Math.floor(new Date(r.next_reset_at).getTime() / 1000);
      return { content: T(L, `รีเซ็ต HWID ได้วันละครั้ง ครั้งถัดไป <t:${ts}:R>`, `HWID can be reset once a day. Next reset <t:${ts}:R>`) };
    }
    if (r.status !== "ok") return { content: statusText(L, r.status) };
    return { content: T(L, `รีเซ็ต HWID คีย์ \`${k.key}\` แล้ว รันสคริปต์บนเครื่องใหม่ได้เลย`, `HWID reset for \`${k.key}\`. Run the script on your new device.`) };
  }
  return { content: T(L, "ไม่รู้จักคำสั่งนี้", "Unknown command") };
}

async function finishInteraction(token, payload) {
  const r = await discordFetch(`${DISCORD_API}/webhooks/${DISCORD_APP_ID}/${token}/messages/@original`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ allowed_mentions: { parse: [] }, ...payload }),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) console.error("interaction followup failed:", r.status, await r.text());
}

async function handleInteraction(req, res) {
  let raw;
  try {
    raw = await readRaw(req, 64 * 1024);
  } catch {
    return send(res, 400, { error: "bad body" });
  }
  if (!verifyDiscord(req, raw)) return sendText(res, 401, "invalid request signature");
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return send(res, 400, { error: "bad json" });
  }
  if (body.type === 1) return send(res, 200, { type: 1 });
  if (body.type === 3) return handlePanelButton(res, body);
  if (body.type === 5) return handlePanelModal(res, body);
  if (body.type !== 2) return send(res, 400, { error: "unsupported" });
  const name = body.data && body.data.name;
  if (name === "panel") return handlePanelCommand(res, body);
  if (name === "update") return handleUpdateCommand(res, body);
  if (name === "website") return handleWebsiteCommand(res, body);
  if (name === "status") return handleStatusCommand(res, body);
  if (name === "giveaway" || name === "drop" || name === "quiz") return handleGaCommand(res, body);
  if (name === "addemoji") {
    if (!discordIsAdmin(body.member)) return send(res, 200, { type: 4, data: { flags: 64, content: "คำสั่งนี้สำหรับแอดมินเท่านั้น" } });
    return deferred(res, body, () => addAppEmoji(optionsOf(body.data), (body.data && body.data.resolved) || {}), "addemoji");
  }
  await deferred(res, body, () => runCommand(name, optionsOf(body.data), body.member, body.user, langOf(body)), name);
}

async function deferred(res, body, work, label) {
  const failText = { content: T(langOf(body), "เกิดข้อผิดพลาด ลองใหม่อีกครั้ง", "Something went wrong, please try again") };
  const job = Promise.resolve()
    .then(work)
    .catch((err) => {
      console.error("interaction failed:", label, err.message);
      return failText;
    });
  let timer;
  const quick = await Promise.race([job, new Promise((r) => (timer = setTimeout(() => r(null), 2300)))]);
  clearTimeout(timer);
  if (quick) return send(res, 200, { type: 4, data: { allowed_mentions: { parse: [] }, ...quick, flags: 64 | (quick.flags || 0) } });
  send(res, 200, { type: 5, data: { flags: 64 } });
  await finishInteraction(body.token, await job).catch((err) => console.error("interaction followup failed:", label, err.message));
}

const PUBLIC_URL = env("SCRIPT_URL", "https://api.zerohubx2.com").replace(/\/+$/, "");
const DISCORD_INVITE = env("DISCORD_INVITE", "https://discord.gg/CYxyhhBNba");
const LOADSTRING = `loadstring(game:HttpGet("${PUBLIC_URL}/api/script/ZeroHub"))()`;
// ลิงก์สำรอง http: สำหรับเครื่องที่เช็คใบรับรองไม่ผ่าน (CRYPT_E_REVOCATION_OFFLINE) ผ่าน Worker เดียวกัน
const BACKUP_URL = env("SCRIPT_URL_BACKUP", "http://api.zerohubx2.com").replace(/\/+$/, "");
const LOADSTRING_BACKUP = `loadstring(game:HttpGet("${BACKUP_URL}/api/script/ZeroHub"))()`;
const PANEL_COLOR = 0xff2a4b;
const PANEL_GAMES = [
  ["🥚", "Break and Steal an Egg"],
  ["⚡", "Anime Zero"],
  ["🏰", "All Star Tower Defense"],
  ["☣️", "Survive the Apocalypse"],
  ["👁️", "Anime Eyes"],
  ["⚔️", "Attack on Titan Revolution"],
  ["🕷️", "Venom Evolution"],
  ["🍖", "Throw Food For Animals"],
  ["🏍️", "Mahanakhon Racing"],
  ["🗡️", "Anime Crusaders X"],
  ["👻", "The Pran"],
  ["🧟", "Operation Z-Day"],
  ["🌴", "คนใต้เนทีฟ"],
];
function btn(label, emoji, style, id) {
  const b = { type: 2, style, label, emoji: { name: emoji } };
  if (style === 5) b.url = id;
  else b.custom_id = id;
  return b;
}

const TIER_ICONS = { "24h": "⚡", "3d": "🔥", "7d": "👑", lifetime: "♾️" };
const TIER_EN = { "24h": "1 Day", "3d": "3 Days", "7d": "7 Days", lifetime: "Lifetime" };
const tierName = (t, L) => (L === "en" ? TIER_EN[t.id] || t.name : t.name);
const text = (content) => ({ type: 10, content });
const line = (big) => ({ type: 14, divider: true, spacing: big ? 2 : 1 });
const row = (...components) => ({ type: 1, components });

async function priceLines(L) {
  try {
    return (await getTiers())
      .map((t) => `${TIER_ICONS[t.id] || "🔑"} **${tierName(t, L)}** — ${onSale(t) ? `~~${t.price}~~ ` : ""}\`${unitPrice(t)} ${T(L, "บาท", "THB")}\`${onSale(t) ? " 🔥" : ""}`)
      .join("\n");
  } catch {
    return T(L, `ดูราคาได้ที่ ${SHOP_URL}`, `See prices at ${SHOP_URL}`);
  }
}

async function panelMessage(given) {
  let tiers = given || [];
  if (!given) {
    try {
      tiers = await Promise.race([getTiers(), new Promise((r) => setTimeout(() => r([]), 1200))]);
    } catch {}
  }
  const priceText = tiers.length
    ? tiers.map((t) => `${TIER_ICONS[t.id] || "🔑"} ${t.name} ${onSale(t) ? `~~${t.price}~~ ` : ""}**\`${unitPrice(t)}฿\`**`).join("  ·  ")
    : `ดูราคาได้ที่ ${SHOP_URL}`;
  const priceTextEn = tiers.length ? tiers.map((t) => `${TIER_EN[t.id] || t.name} ${unitPrice(t)}฿`).join(" · ") : "";
  return {
    flags: 1 << 15,
    components: [
      {
        type: 17,
        accent_color: PANEL_COLOR,
        components: [
          {
            type: 9,
            components: [
              text("# ZERO HUB"),
              text("**Script & Tools** — คีย์เดียว เล่นได้ทุกเกม · One key, every game\n-# ได้คีย์ทันที 24 ชม. · Instant delivery 24/7"),
            ],
            accessory: { type: 11, media: { url: `${ASSET_BASE}/panel-logo.png?v=2` } },
          },
          line(true),
          text(`**💳 แพ็กเกจคีย์ · Key Plans**\n${priceText}${priceTextEn ? `\n-# 🇬🇧 ${priceTextEn}` : ""}\n-# ⏱️ เวลาเริ่มนับตอนใส่คีย์ครั้งแรก · Time starts on first use`),
          row(btn("ซื้อคีย์ · Buy", "🛒", 3, "zh:prices"), btn("แลกคีย์ · Redeem", "🎟️", 1, "zh:redeem"), btn("รับสคริปต์ · Script", "⚙️", 2, "zh:script")),
          line(),
          text("**🧰 จัดการคีย์ของคุณ · Manage your key**"),
          row(btn("คีย์ของฉัน · My Keys", "📋", 2, "zh:info"), btn("ย้ายเครื่อง · HWID", "🔄", 2, "zh:reset"), btn("เกม · Games", "🎮", 2, "zh:games")),
          { type: 12, items: [{ media: { url: `${ASSET_BASE}/panel-banner.gif?v=4` } }] },
          text("-# 🔐 ทุกปุ่มตอบกลับให้เห็นเฉพาะคุณ · Replies are only visible to you\n-# 🌐 ตอบเป็นภาษาไทยหรืออังกฤษตามภาษาที่ตั้งใน Discord · Replies follow your Discord language"),
          row(btn("ซื้อคีย์ · Buy Key", "🛒", 5, `${SHOP_URL}/shop`), btn("เว็บร้าน · Shop", "🌐", 5, SHOP_URL), btn("Discord", "💬", 5, DISCORD_INVITE)),
        ],
      },
    ],
  };
}

function ephemeralEmbed(embed) {
  const parts = [text(`### ${embed.title}`), line(), text(embed.description)];
  if (embed.buttons) parts.push(row(...embed.buttons));
  return { type: 4, data: { flags: 64 | (1 << 15), components: [{ type: 17, accent_color: PANEL_COLOR, components: parts }] } };
}

function keyModal(id, title, required, L) {
  return {
    type: 9,
    data: {
      custom_id: id,
      title,
      components: [
        {
          type: 1,
          components: [
            {
              type: 4,
              custom_id: "key",
              label: required ? T(L, "คีย์ของคุณ", "Your key") : T(L, "คีย์ (เว้นว่างได้ถ้ามีคีย์เดียว)", "Key (leave empty if you have only one)"),
              style: 1,
              min_length: required ? 8 : 0,
              max_length: 40,
              required,
              placeholder: "ZH-XXXX-XXXX-XXXX-XXXX",
            },
          ],
        },
      ],
    },
  };
}

async function handlePanelCommand(res, body) {
  if (!discordIsAdmin(body.member)) return send(res, 200, { type: 4, data: { flags: 64, content: "คำสั่งนี้สำหรับแอดมินเท่านั้น" } });
  const msg = await panelMessage();
  try {
    const posted = await Promise.race([discordApi(`/channels/${body.channel_id}/messages`, "POST", msg), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 2000))]);
    if (posted && posted.id) rememberPanel(posted.channel_id || body.channel_id, posted.id).catch((err) => console.error("remember panel:", err.message));
    return send(res, 200, { type: 4, data: { flags: 64, content: "โพสต์แผงคีย์ในห้องนี้แล้ว ✅ (ราคาบนแผงจะอัปเดตเองเมื่อแก้ราคา)" } });
  } catch (err) {
    console.error("panel post failed:", err.message);
    if (/discord 403/.test(err.message)) return send(res, 200, { type: 4, data: { flags: 64, content: "โพสต์ไม่สำเร็จ ให้บอทมีสิทธิ์ ดูช่อง / ส่งข้อความ / ฝังลิงก์ ในห้องนี้ แล้วลองใหม่" } });
    return send(res, 200, { type: 4, data: msg });
  }
}

// Posted panels are remembered so price changes (edits, sales starting or ending) update them in place.
let panelSig = null;
async function getPanels() {
  const [meta] = await db("shop_meta?select=v&k=eq.panels");
  try {
    const list = JSON.parse(meta ? meta.v : "[]");
    return Array.isArray(list) ? list.filter((x) => x && /^\d+$/.test(x.c) && /^\d+$/.test(x.m)) : [];
  } catch {
    return [];
  }
}
async function savePanels(list) {
  await db("shop_meta", { method: "POST", body: { k: "panels", v: JSON.stringify(list.slice(-10)) }, prefer: "resolution=merge-duplicates" });
}
async function rememberPanel(c, m) {
  const list = (await getPanels()).filter((x) => x.m !== String(m));
  list.push({ c: String(c), m: String(m) });
  await savePanels(list);
  panelSig = null;
}
async function refreshPanels(force) {
  if (!DISCORD_BOT_TOKEN || !SUPABASE_URL) return;
  const tiers = await getTiers();
  const sig = JSON.stringify(tiers.map((t) => [t.id, t.name, t.price, unitPrice(t), onSale(t)]));
  if (!force && sig === panelSig) return;
  const list = await getPanels();
  if (!list.length) {
    panelSig = sig;
    return;
  }
  const msg = await panelMessage(tiers);
  const keep = [];
  for (const p of list) {
    try {
      await discordApi(`/channels/${p.c}/messages/${p.m}`, "PATCH", { components: msg.components, flags: msg.flags });
      keep.push(p);
    } catch (err) {
      if (/discord 404/.test(err.message)) continue; // panel was deleted
      keep.push(p);
      console.error("panel refresh failed:", p.m, err.message);
    }
  }
  if (keep.length !== list.length) await savePanels(keep);
  panelSig = sig;
}

async function handlePanelButton(res, body) {
  const id = body.data && body.data.custom_id;
  const L = langOf(body);
  if (id && id.startsWith("zh:upd:")) return handleUpdateButton(res, body, id);
  if (id && id.startsWith("zh:st:")) return handleStatusButton(res, body, id);
  if (id && id.startsWith("zh:ga:")) return handleGaButton(res, body, id);
  if (id === "zh:redeem") return send(res, 200, keyModal("zh:redeem_modal", T(L, "แลกคีย์", "Redeem Key"), true, L));
  if (id === "zh:reset") return send(res, 200, keyModal("zh:reset_modal", T(L, "ย้ายเครื่อง (รีเซ็ต HWID)", "Reset HWID"), false, L));
  if (id === "zh:script") {
    setTimeout(() => {
      discordFetch(`${DISCORD_API}/webhooks/${DISCORD_APP_ID}/${body.token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ flags: 64, content: LOADSTRING, allowed_mentions: { parse: [] } }),
        signal: AbortSignal.timeout(10000),
      })
        .then(async (r) => r.ok || console.error("script followup failed:", r.status, await r.text()))
        .catch((err) => console.error("script followup failed:", err.message));
    }, 700);
    return send(
      res,
      200,
      ephemeralEmbed({
        title: "📜 Zero Hub Loader",
        description: [
          T(L, "ใช้สคริปต์นี้ตัวเดียวทุกเกม", "One loader for every game"),
          "```lua",
          LOADSTRING,
          "```",
          T(
            L,
            "**วิธีใช้:** เข้าเกมที่รองรับ → รันใน executor → ใส่คีย์ในหน้าต่างโหลดเดอร์ (ใส่ครั้งเดียว ครั้งต่อไปจำให้เอง)",
            "**How to use:** join a supported game → run it in your executor → enter your key in the loader window (only once, it is remembered)"
          ),
          T(
            L,
            "**ลิงก์สำรอง:** ถ้ารันแล้วขึ้น `CRYPT_E_REVOCATION_OFFLINE` หรือ error เรื่องใบรับรอง (certificate) ให้ใช้อันนี้แทน",
            "**Backup link:** if you get `CRYPT_E_REVOCATION_OFFLINE` or a certificate error, use this one instead"
          ),
          "```lua",
          LOADSTRING_BACKUP,
          "```",
          T(
            L,
            `ยังไม่มีคีย์? 🛒 [ซื้อคีย์ที่ร้าน](${SHOP_URL}/shop)`,
            `No key yet? 🛒 [Buy one in the shop](${SHOP_URL}/shop)`
          ),
          T(
            L,
            "-# 📱 มือถือ: กดค้างที่ข้อความสคริปต์ด้านล่าง → คัดลอกข้อความ ได้สคริปต์ล้วนๆ ไม่ต้องลบอะไร",
            "-# 📱 Mobile: long-press the script message below → Copy Text. You get only the script, nothing to delete."
          ),
        ].join("\n"),
      })
    );
  }
  if (id === "zh:prices") {
    return send(
      res,
      200,
      ephemeralEmbed({
        title: T(L, "🛒 ซื้อคีย์", "🛒 Buy a Key"),
        description: [
          await priceLines(L),
          "",
          T(
            L,
            "**วิธีซื้อ:** สมัครที่เว็บ (ล็อกอินด้วย Discord ได้) → เติมพอยต์ด้วยซองอั่งเปา TrueMoney → เลือกแพ็กเกจ → ได้คีย์ทันที",
            "**How to buy:** sign up on the website (Discord login works) → top up points with a TrueMoney gift voucher → pick a plan → get your key instantly"
          ),
          T(
            L,
            "-# 🎮 คีย์เดียวใช้ได้ทุกเกม · ⏱️ เวลาเริ่มนับตอนใช้ครั้งแรก · ซื้อผ่านเว็บด้วยบัญชี Discord ได้ยศ Buyer อัตโนมัติ",
            "-# 🎮 One key, every game · ⏱️ Time starts on first use · Buying with your Discord account gives you the Buyer role automatically"
          ),
        ].join("\n"),
        buttons: [btn(T(L, "ไปที่ร้านค้า", "Open Shop"), "🛒", 5, `${SHOP_URL}/shop`), btn(T(L, "เติมเงิน", "Top up"), "💰", 5, `${SHOP_URL}/topup`)],
      })
    );
  }
  if (id === "zh:games") {
    return send(
      res,
      200,
      ephemeralEmbed({
        title: T(L, "🗺️ เกมที่รองรับ", "🗺️ Supported Games"),
        description:
          PANEL_GAMES.map(([e, n]) => `${e} **${n}**`).join("\n") +
          T(L, "\n\nคีย์เดียวใช้ได้ทุกเกม รวมถึงเกมที่จะเพิ่มในอนาคต", "\n\nOne key works for every game, including games added later"),
      })
    );
  }
  if (id === "zh:info") return deferred(res, body, () => runCommand("mykey", {}, body.member, body.user, L), "panel-info");
  send(res, 200, { type: 4, data: { flags: 64, content: T(L, "ปุ่มนี้หมดอายุแล้ว ลองใหม่อีกครั้ง", "This button has expired, try again") } });
}

function modalValue(body) {
  for (const row of (body.data && body.data.components) || []) {
    for (const c of row.components || []) if (c.custom_id === "key") return String(c.value || "").trim();
  }
  return "";
}

async function handlePanelModal(res, body) {
  const id = body.data && body.data.custom_id;
  if (id && id.startsWith("zh:updm:")) return handleUpdateModal(res, body, id.slice(8));
  if (id && id.startsWith("zh:stm:")) return handleStatusModal(res, body, id.slice(7));
  if (id && id.startsWith("zh:gam:")) return handleGaModal(res, body, id.slice(7));
  if (id && id.startsWith("zh:gaq:")) return handleQuizAnswer(res, body, id.slice(7));
  if (id && id.startsWith("zh:garr:")) return handleGaRerollModal(res, body, id.slice(8));
  const key = modalValue(body);
  const L = langOf(body);
  if (id === "zh:redeem_modal") return deferred(res, body, () => runCommand("redeem", { key }, body.member, body.user, L), "panel-redeem");
  if (id === "zh:reset_modal") {
    return deferred(res, body, () => runCommand("resethwid", key ? { key } : {}, body.member, body.user, L), "panel-reset");
  }
  send(res, 200, { type: 4, data: { flags: 64, content: T(L, "ไม่รู้จักฟอร์มนี้", "Unknown form") } });
}

// ───────────── /update: pretty update announcements (Components V2) ─────────────
// Flow: /update (options) → modal (changelog text) → private preview with Post / Edit / Cancel → post to channel.
// History lives in shop_meta.updates (last 100) for auto version bump and the public "History" button.
const DISCORD_UPDATE_ROLE_ID = env("DISCORD_UPDATE_ROLE_ID");
const UPDATE_GAMES = [
  { id: "all", e: "🌐", n: "Zero Hub (ทุกเกม)" },
  { id: "egg", e: "🥚", n: "Break and Steal an Egg" },
  { id: "animezero", e: "⚡", n: "Anime Zero" },
  { id: "astd", e: "🏰", n: "All Star Tower Defense" },
  { id: "sta", e: "☣️", n: "Survive the Apocalypse" },
  { id: "animeeyes", e: "👁️", n: "Anime Eyes" },
  { id: "aotr", e: "⚔️", n: "Attack on Titan Revolution" },
  { id: "venom", e: "🕷️", n: "Venom Evolution" },
  { id: "throwfood", e: "🍖", n: "Throw Food For Animals" },
  { id: "mahanakhon", e: "🏍️", n: "Mahanakhon Racing" },
  { id: "acx", e: "🗡️", n: "Anime Crusaders X" },
  { id: "thepran", e: "👻", n: "The Pran" },
  { id: "zday", e: "🧟", n: "Operation Z-Day" },
  { id: "khontai", e: "🌴", n: "คนใต้เนทีฟ" },
];
const UPDATE_TYPES = {
  major: { e: "🚀", th: "อัปเดตใหญ่", en: "Major Update", color: 0x8b5cf6 },
  feature: { e: "✨", th: "ฟีเจอร์ใหม่", en: "New Features", color: 0x22c55e },
  fix: { e: "🔧", th: "แก้ไขบัค", en: "Bug Fixes", color: 0xf59e0b },
  hotfix: { e: "🩹", th: "แก้ด่วน", en: "Hotfix", color: 0xef4444 },
  newgame: { e: "🎉", th: "เกมใหม่", en: "New Game", color: 0xff2a4b },
  maint: { e: "🛠️", th: "ปิดปรับปรุง", en: "Maintenance", color: 0x64748b },
};
const UPDATE_STATUS = {
  ok: { e: "🟢", th: "ใช้งานได้ปกติ", en: "Working" },
  partial: { e: "🟡", th: "ใช้ได้บางส่วน", en: "Partial" },
  down: { e: "🔴", th: "ใช้งานไม่ได้ชั่วคราว", en: "Down" },
  test: { e: "🧪", th: "กำลังทดสอบ", en: "Testing" },
};
const UPDATE_FIELDS = [
  { id: "intro", label: "📢 ข้อความเปิด (ไม่ใส่ก็ได้)", ph: "เช่น อัปเดตรอบนี้เน้นฟาร์มเร็วขึ้น 2 เท่า!", style: 2, max: 600 },
  { id: "new", label: "✨ ฟีเจอร์ใหม่ (บรรทัดละ 1 ข้อ)", ph: "Auto Farm Boss\nAuto Join Portal\n  ขึ้นต้นด้วยเว้นวรรค 2 ช่อง = ข้อย่อย", style: 2, max: 1500 },
  { id: "fix", label: "🔧 แก้ไขบัค (บรรทัดละ 1 ข้อ)", ph: "แก้บัค Auto Megumin ไม่ทำงาน\nแก้บัค UI Cursed กดแล้วเมนูไม่ขึ้น", style: 2, max: 1500 },
  { id: "chg", label: "⚙️ ปรับปรุง / เปลี่ยนแปลง", ph: "ปรับความเร็ว Auto Farm\nย้ายปุ่ม Teleport ไปแท็บ Misc", style: 2, max: 1500 },
  { id: "note", label: "📝 หมายเหตุท้ายโพสต์ (ไม่ใส่ก็ได้)", ph: "เช่น ถ้าเจอบัคแจ้งในห้อง #report ได้เลย", style: 2, max: 400 },
];

const updDrafts = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [k, d] of updDrafts) if (now - d.at > 60 * 60 * 1000) updDrafts.delete(k);
}, 10 * 60 * 1000).unref();

let updLog = null;
async function loadUpdLog() {
  if (updLog) return updLog;
  const [meta] = await db("shop_meta?select=v&k=eq.updates");
  try {
    const list = JSON.parse(meta ? meta.v : "[]");
    updLog = Array.isArray(list) ? list : [];
  } catch {
    updLog = [];
  }
  return updLog;
}
async function quickUpdLog() {
  try {
    return await Promise.race([loadUpdLog(), new Promise((r) => setTimeout(() => r(updLog || []), 1500))]);
  } catch {
    return updLog || [];
  }
}
async function saveUpdLog(list) {
  updLog = list.slice(-100);
  await db("shop_meta", { method: "POST", body: { k: "updates", v: JSON.stringify(updLog) }, prefer: "resolution=merge-duplicates" });
}

function bumpVersion(v) {
  const s = String(v || "").trim();
  if (!s) return "v1.0";
  const m = s.match(/^(.*?)(\d+)(\D*)$/);
  return m ? `${m[1]}${Number(m[2]) + 1}${m[3]}` : `${s}.1`;
}

function updBullets(raw, limit = 1400) {
  const out = [];
  let len = 0;
  for (const l of String(raw || "").split(/\r?\n/)) {
    if (!l.trim()) continue;
    const sub = /^(\s{2,}|\t|>)/.test(l);
    const t = l.replace(/^\s*>?\s*(?:[-*•●▪·]|\d+[.)])?\s*/, "").trim();
    if (!t) continue;
    const item = `${sub ? "  - " : "- "}${t}`;
    if (len + item.length > limit) {
      out.push("- …");
      break;
    }
    out.push(item);
    len += item.length + 1;
  }
  return out;
}

// Custom emoji: ":name:" typed anywhere becomes that emoji. Looked up in this server's emojis, then the bot's own
// application emojis (added with /addemoji, usable in every server). Names that are not found are reported in the preview.
const emojiCache = new Map();
async function cachedEmojis(key, load) {
  const c = emojiCache.get(key);
  if (c && Date.now() - c.at < 10 * 60 * 1000) return c.list;
  try {
    const list = await Promise.race([load(), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 2000))]);
    emojiCache.set(key, { at: Date.now(), list: Array.isArray(list) ? list : [] });
  } catch (err) {
    console.error("emojis", key, err.message);
  }
  return (emojiCache.get(key) || {}).list || [];
}
async function guildEmojis(gid) {
  const [g, a] = await Promise.all([
    cachedEmojis(`g:${gid}`, () => discordApi(`/guilds/${gid}/emojis`, "GET")),
    cachedEmojis("app", async () => ((await discordApi(`/applications/${DISCORD_APP_ID}/emojis`, "GET")) || {}).items),
  ]);
  return [...g, ...a];
}
function emojiTag(e) {
  return `<${e.animated ? "a" : ""}:${e.name}:${e.id}>`;
}
function findEmoji(list, name) {
  const low = name.toLowerCase();
  const bare = low.replace(/^a_/, "");
  return list.find((x) => x.name === name) || list.find((x) => x.name.toLowerCase() === low) || list.find((x) => x.name.toLowerCase() === bare);
}
function resolveEmojiText(str, list, missing) {
  if (!str) return "";
  return String(str).replace(/(<a?)?:([\w~]{2,32}):(\d+>)?/g, (m, pre, name, post) => {
    if (pre || post) return m;
    const e = findEmoji(list, name);
    if (!e && missing) missing.add(name);
    return e ? emojiTag(e) : m;
  });
}
const DEFAULT_REACTIONS = ["🔥", "❤️", "👍", "🎉"];
function parseReactions(str, list, missing) {
  const out = [];
  for (const tok of String(str || "").match(/<a?:\w+:\d+>|:[\w~]{2,32}:|[^\s,:<>]+/g) || []) {
    let m = tok.match(/^<a?:(\w+):(\d+)>$/);
    if (m) out.push({ api: `${m[1]}:${m[2]}`, show: tok });
    else if ((m = tok.match(/^:([\w~]+):$/))) {
      const e = findEmoji(list, m[1]);
      if (e) out.push({ api: `${e.name}:${e.id}`, show: emojiTag(e) });
      else if (missing) missing.add(m[1]);
    } else if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u.test(tok)) {
      for (const g of [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(tok)].map((x) => x.segment)) {
        if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u.test(g)) out.push({ api: g, show: g });
      }
    }
  }
  return out.slice(0, 10);
}

function updGame(id) {
  return UPDATE_GAMES.find((g) => g.id === id) || UPDATE_GAMES[0];
}
function updImageUrl(d) {
  if (d.image) return d.image.url;
  if (d.game === "all") return `${ASSET_BASE}/panel-banner.gif?v=4`;
  return `${SHOP_URL}/games/${d.game}.webp`;
}
function updLink(e) {
  return `https://discord.com/channels/${e.gd || DISCORD_GUILD_ID}/${e.c}/${e.m}`;
}

// The announcement itself. `imageRef` overrides the gallery URL (attachment://… when the image is re-uploaded).
function updateMessage(d, imageRef) {
  const g = updGame(d.game);
  const ty = UPDATE_TYPES[d.type] || UPDATE_TYPES.feature;
  const st = UPDATE_STATUS[d.status] || UPDATE_STATUS.ok;
  const f = d.fields || {};
  const lists = [
    ["new", "✨ ฟีเจอร์ใหม่ · New Features"],
    ["fix", "🔧 แก้ไขบัค · Bug Fixes"],
    ["chg", "⚙️ ปรับปรุง · Changes"],
  ]
    .map(([k, title]) => [k, title, updBullets(f[k])])
    .filter(([, , items]) => items.length);
  const counts = { new: 0, fix: 0, chg: 0 };
  for (const [k, , items] of lists) counts[k] = items.filter((x) => x.startsWith("- ")).length;
  const ts = Math.floor((d.postedAt || Date.now()) / 1000);
  const ping = d.silent || !d.role ? "" : d.role === d.guild ? "@everyone" : `<@&${d.role}>`;

  const parts = [
    {
      type: 9,
      components: [
        text(`-# 📢 ZERO HUB · UPDATE LOG${d.no ? ` · #${d.no}` : ""}`),
        text(`## ${d.emoji || g.e} ${g.n} - อัปเดต [${d.version}]`),
        text(`${ty.e} **${ty.th}** · ${st.e} ${st.th}\n-# 📅 <t:${ts}:D> · <t:${ts}:R>${ping ? `\n${ping}` : ""}`),
      ],
      accessory: { type: 11, media: { url: `${ASSET_BASE}/panel-logo.png?v=2` } },
    },
  ];
  if (f.intro && f.intro.trim()) parts.push(text(`>>> ${f.intro.trim().slice(0, 600)}`));
  parts.push(line(true));
  if (!lists.length) parts.push(text("-# (ไม่มีรายการเปลี่ยนแปลง)"));
  lists.forEach(([, title, items], i) => {
    if (i) parts.push(line());
    parts.push(text(`### ${title}\n${items.join("\n")}`));
  });
  parts.push({ type: 12, items: [{ media: { url: imageRef || updImageUrl(d) }, description: `${g.n} ${d.version}` }] });
  const stat = [counts.new && `✨ ${counts.new} ฟีเจอร์`, counts.fix && `🔧 ${counts.fix} แก้บัค`, counts.chg && `⚙️ ${counts.chg} ปรับปรุง`].filter(Boolean);
  const foot = [];
  if (stat.length) foot.push(`📊 ${stat.join(" · ")}`);
  if (f.note && f.note.trim()) foot.push(`📝 ${f.note.trim().slice(0, 400).replace(/\n+/g, " ")}`);
  foot.push(`✍️ โพสต์โดย <@${d.uid}> · 🔑 คีย์เดียวใช้ได้ทุกเกม`);
  parts.push(text(foot.map((x) => `-# ${x}`).join("\n")));
  const buttons = [btn("รับสคริปต์ · Script", "📜", 3, "zh:script"), btn("ประวัติอัปเดต · History", "🗂️", 2, `zh:upd:h:${g.id}`)];
  if (DISCORD_UPDATE_ROLE_ID) buttons.push(btn("รับแจ้งเตือน · Notify", "🔔", 2, "zh:upd:bell"));
  parts.push(row(...buttons));
  parts.push(row(btn("ซื้อคีย์ · Buy", "🛒", 5, `${SHOP_URL}/shop`), btn("เติมเงิน · Top up", "💰", 5, `${SHOP_URL}/topup`)));
  return {
    container: { type: 17, accent_color: ty.color, components: parts },
    ping,
    counts,
  };
}

function updatePreview(id, d, note) {
  const { container } = updateMessage(d);
  const where = `<#${d.channel}>`;
  const who = d.silent || !d.role ? "ไม่แท็กใคร" : d.role === d.guild ? "@everyone" : `<@&${d.role}>`;
  const extras = [d.thread && "💬 เปิดเธรดคุย", d.react && `รีแอค ${(d.reacts && d.reacts.length ? d.reacts : DEFAULT_REACTIONS.map((e) => ({ show: e }))).map((r) => r.show).join(" ")}`, "📣 กด Publish อัตโนมัติ (ถ้าเป็นห้องประกาศ)"].filter(Boolean).join(" · ");
  return {
    flags: 64 | (1 << 15),
    allowed_mentions: { parse: [] },
    components: [
      text(`### 👀 ตัวอย่างโพสต์ (ยังไม่ได้โพสต์)\nจะโพสต์ไปที่ ${where} · แท็ก ${who}\n-# ${extras}${note ? `\n${note}` : ""}`),
      container,
      row(btn("โพสต์เลย", "✅", 3, `zh:upd:post:${id}`), btn("แก้ไขข้อความ", "✏️", 1, `zh:upd:edit:${id}`), btn("ยกเลิก", "✖️", 4, `zh:upd:x:${id}`)),
    ],
  };
}

function updateModal(id, d) {
  const g = updGame(d.game);
  return {
    type: 9,
    data: {
      custom_id: `zh:updm:${id}`,
      title: `${g.e} ${g.n}`.slice(0, 45),
      components: UPDATE_FIELDS.map((f) => {
        const input = { type: 4, custom_id: f.id, label: f.label, style: f.style, required: false, max_length: f.max, placeholder: f.ph.slice(0, 100) };
        const v = (d.rawFields || d.fields || {})[f.id];
        if (v) input.value = String(v).slice(0, f.max);
        return { type: 1, components: [input] };
      }),
    },
  };
}

function modalValues(body) {
  const out = {};
  for (const r of (body.data && body.data.components) || []) for (const c of r.components || []) out[c.custom_id] = String(c.value || "");
  return out;
}

function handleUpdateCommand(res, body) {
  if (!discordIsAdmin(body.member)) return send(res, 200, { type: 4, data: { flags: 64, content: "คำสั่งนี้สำหรับแอดมินเท่านั้น" } });
  const o = optionsOf(body.data);
  const resolved = (body.data && body.data.resolved) || {};
  let image = null;
  if (o.image) {
    const a = resolved.attachments && resolved.attachments[o.image];
    if (!a || !/^image\//.test(a.content_type || "")) return send(res, 200, { type: 4, data: { flags: 64, content: "ไฟล์รูปต้องเป็นรูปภาพ (png / jpg / gif / webp)" } });
    if (a.size > 10 * 1024 * 1024) return send(res, 200, { type: 4, data: { flags: 64, content: "รูปใหญ่เกิน 10 MB" } });
    image = { url: a.url, name: String(a.filename || "update.png").replace(/[^\w.-]/g, "_"), type: a.content_type };
  }
  const chan = o.channel ? resolved.channels && resolved.channels[o.channel] : body.channel;
  const uid = (body.member && body.member.user && body.member.user.id) || "";
  const d = {
    uid,
    at: Date.now(),
    game: o.game || "all",
    type: o.type || "feature",
    status: o.status || "ok",
    version: String(o.version || "").trim().slice(0, 32),
    guild: body.guild_id || DISCORD_GUILD_ID,
    role: o.ping || (!body.guild_id || body.guild_id === DISCORD_GUILD_ID ? DISCORD_UPDATE_ROLE_ID || DISCORD_BUYER_ROLE_ID || "" : ""),
    silent: !!o.silent,
    channel: o.channel || body.channel_id,
    chanType: chan ? chan.type : 0,
    thread: !!o.thread,
    react: o.react !== false,
    emojiRaw: String(o.emoji || "").trim().slice(0, 100),
    reactRaw: String(o.reactions || "").trim().slice(0, 300),
    image,
    fields: {},
  };
  if (o.copy_last) {
    const prev = (updLog || []).filter((e) => (e.gd || DISCORD_GUILD_ID) === d.guild && e.g === d.game && e.f).pop();
    if (prev) d.fields = { ...prev.f };
  }
  const id = crypto.randomBytes(6).toString("hex");
  updDrafts.set(id, d);
  send(res, 200, updateModal(id, d));
}

// /addemoji: uploads an image (file, emoji link or <:name:id>) as an application emoji the bot can use everywhere.
async function addAppEmoji(o, resolved) {
  let src = "";
  let animated = false;
  if (o.image) {
    const a = resolved.attachments && resolved.attachments[o.image];
    if (!a || !/^image\/(png|jpe?g|gif|webp)/.test(a.content_type || "")) return { content: "ไฟล์ต้องเป็นรูป png / jpg / gif / webp" };
    src = a.url;
    animated = /gif/.test(a.content_type);
  } else if (o.link) {
    const raw = String(o.link).trim();
    let m = raw.match(/^<(a?):\w+:(\d+)>$/) || raw.match(/^(?:https?:\/\/)?(?:cdn|media)\.discordapp\.(?:com|net)\/emojis\/(\d+)\.(\w+)/);
    if (m && raw.startsWith("<")) {
      animated = !!m[1];
      src = `https://cdn.discordapp.com/emojis/${m[2]}.${animated ? "gif" : "png"}`;
    } else if (m) {
      animated = /gif/.test(m[2]) || /animated=true/.test(raw);
      src = `https://cdn.discordapp.com/emojis/${m[1]}.${animated ? "gif" : "png"}`;
    } else if ((m = raw.match(/^\d{15,22}$/))) src = `https://cdn.discordapp.com/emojis/${raw}.png`;
    else return { content: "ลิงก์ไม่ถูกต้อง ใช้ลิงก์รูปอีโมจิ เช่น `https://cdn.discordapp.com/emojis/123….webp` หรือ `<:ชื่อ:ไอดี>`" };
  } else return { content: "ใส่ `image` (ไฟล์รูป) หรือ `link` (ลิงก์อีโมจิ) อย่างใดอย่างหนึ่ง" };
  const name = String(o.name || "").trim().replace(/^:|:$/g, "");
  if (!/^\w{2,32}$/.test(name)) return { content: "ชื่ออีโมจิใช้ได้แค่ a-z 0-9 _ ยาว 2-32 ตัว" };
  const r = await fetch(src, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) return { content: `โหลดรูปไม่ได้ (${r.status})` };
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > 256 * 1024) return { content: `รูปใหญ่ ${Math.round(buf.length / 1024)} KB เกิน 256 KB ลองย่อรูปก่อน` };
  const type = animated ? "image/gif" : (r.headers.get("content-type") || "image/png").split(";")[0];
  try {
    const e = await discordApi(`/applications/${DISCORD_APP_ID}/emojis`, "POST", { name, image: `data:${type};base64,${buf.toString("base64")}` });
    emojiCache.delete("app");
    return { content: `✅ เพิ่มอีโมจิ ${emojiTag(e)} แล้ว\nใช้ใน /update ได้เลยด้วย \`:${e.name}:\` (ช่อง emoji, reactions หรือในข้อความฟอร์ม) ใช้ได้ทุกเซิร์ฟที่บอทอยู่` };
  } catch (err) {
    if (/APPLICATION_EMOJI_NAME_ALREADY_TAKEN|already/i.test(err.message)) return { content: `มีอีโมจิชื่อ \`${name}\` อยู่แล้ว ลองชื่ออื่น` };
    return { content: `เพิ่มไม่สำเร็จ: ${String(err.message).slice(0, 200)}` };
  }
}

async function handleUpdateModal(res, body, id) {
  const d = updDrafts.get(id);
  if (!d) return send(res, 200, { type: 4, data: { flags: 64, content: "ฟอร์มหมดเวลาแล้ว ใช้ /update ใหม่อีกครั้ง" } });
  const v = modalValues(body);
  d.fields = { intro: v.intro || "", new: v.new || "", fix: v.fix || "", chg: v.chg || "", note: v.note || "" };
  d.at = Date.now();
  d.rawFields = { ...d.fields };
  const emojis = await guildEmojis(d.guild);
  const missing = new Set();
  for (const k of Object.keys(d.fields)) d.fields[k] = resolveEmojiText(d.fields[k], emojis, missing);
  d.emoji = d.emojiRaw ? resolveEmojiText(d.emojiRaw, emojis, missing) : "";
  if (d.emoji && missing.size && /^:[\w~]+:$/.test(d.emoji)) d.emoji = "";
  d.reacts = d.reactRaw ? parseReactions(d.reactRaw, emojis, missing) : null;
  if (d.reactRaw && !d.reacts.length) d.reacts = null;
  const log = await quickUpdLog();
  let note = missing.size
    ? `-# ⚠️ ไม่เจออีโมจิ ${[...missing].slice(0, 8).map((n) => `\`:${n}:\``).join(" ")} — บอทใช้ได้แค่อีโมจิของเซิร์ฟนี้ หรืออีโมจิที่เพิ่มด้วย /addemoji`
    : "";
  if (!d.version) {
    const prev = log.filter((e) => (e.gd || DISCORD_GUILD_ID) === d.guild && e.g === d.game).pop();
    d.version = bumpVersion(prev && prev.v);
    note = (note ? `${note}\n` : "") + (prev ? `-# 🔢 เวอร์ชันนับต่อให้อัตโนมัติจาก ${prev.v}` : "-# 🔢 ไม่ได้ใส่เวอร์ชัน เลยตั้งเป็น v1.0");
  }
  d.no = (log.length ? Math.max(...log.map((e) => e.n || 0)) : 0) + 1;
  // A modal opened from the preview's Edit button updates that preview in place.
  send(res, 200, { type: body.message ? 7 : 4, data: updatePreview(id, d, note) });
}

async function fetchImage(img) {
  try {
    const r = await fetch(img.url, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    return buf.length ? { buf, name: img.name, type: img.type } : null;
  } catch {
    return null;
  }
}

async function discordPostFile(path, payload, file) {
  const fd = new FormData();
  fd.append("payload_json", JSON.stringify({ ...payload, attachments: [{ id: 0, filename: file.name }] }));
  fd.append("files[0]", new Blob([file.buf], { type: file.type }), file.name);
  const r = await discordFetch(`${DISCORD_API}${path}`, {
    method: "POST",
    headers: { Authorization: `Bot ${DISCORD_BOT_TOKEN}`, "X-Audit-Log-Reason": "ZeroHub update" },
    body: fd,
    signal: AbortSignal.timeout(30000),
  });
  if (!r.ok) throw new Error(`discord ${r.status} ${await r.text()}`);
  return r.json();
}

async function postUpdate(id, d) {
  d.postedAt = Date.now();
  const file = d.image ? await fetchImage(d.image) : null;
  const { container, ping, counts } = updateMessage(d, file ? `attachment://${file.name}` : null);
  const payload = {
    flags: 1 << 15,
    components: [container],
    allowed_mentions: ping === "@everyone" ? { parse: ["everyone"] } : ping ? { roles: [d.role] } : { parse: [] },
  };
  const posted = file ? await discordPostFile(`/channels/${d.channel}/messages`, payload, file) : await discordApi(`/channels/${d.channel}/messages`, "POST", payload);
  const g = updGame(d.game);
  const log = [...(await loadUpdLog().catch(() => updLog || []))];
  log.push({ n: d.no, gd: d.guild, g: d.game, v: d.version, ty: d.type, st: d.status, c: posted.channel_id || d.channel, m: posted.id, t: d.postedAt, by: d.uid, k: counts, f: d.fields });
  await saveUpdLog(log).catch((err) => console.error("update log save:", err.message));
  updDrafts.delete(id);
  // keep the status channel in sync with the status chosen in /update
  if (["ok", "partial", "down", "test"].includes(d.status)) setGameStatus(d.game, d.status).catch((err) => console.error("status from update:", err.message));
  else refreshStatusPosts().catch(() => {});
  // Extras run after the reply; a failure in one never blocks the others.
  (async () => {
    if (d.chanType === 5) await discordApi(`/channels/${d.channel}/messages/${posted.id}/crosspost`, "POST").catch((err) => console.error("update crosspost:", err.message));
    if (d.thread) {
      await discordApi(`/channels/${d.channel}/messages/${posted.id}/threads`, "POST", { name: `💬 ${g.n} ${d.version}`.slice(0, 100), auto_archive_duration: 4320 }).catch((err) =>
        console.error("update thread:", err.message)
      );
    }
    if (d.react) {
      for (const e of d.reacts ? d.reacts.map((r) => r.api) : DEFAULT_REACTIONS) {
        await discordApi(`/channels/${d.channel}/messages/${posted.id}/reactions/${encodeURIComponent(e)}/@me`, "PUT").catch(() => {});
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  })();
  return updLink({ gd: d.guild, c: posted.channel_id || d.channel, m: posted.id });
}

async function handleUpdateButton(res, body, id) {
  const [, , act, arg] = id.split(":");
  if (act === "h") {
    const gid = body.guild_id || DISCORD_GUILD_ID;
    const log = (await quickUpdLog()).filter((e) => (e.gd || DISCORD_GUILD_ID) === gid && (arg === "all" || e.g === arg)).slice(-10).reverse();
    const g = updGame(arg);
    const lines = log.map((e) => {
      const ty = UPDATE_TYPES[e.ty] || UPDATE_TYPES.feature;
      const k = e.k || {};
      const bits = [k.new && `✨${k.new}`, k.fix && `🔧${k.fix}`, k.chg && `⚙️${k.chg}`].filter(Boolean).join(" ");
      const gname = arg === "all" && e.g !== "all" ? ` ${updGame(e.g).e}` : "";
      return `${ty.e}${gname} **${e.v}** · <t:${Math.floor(e.t / 1000)}:R> ${bits ? `· ${bits} ` : ""}· [ดูโพสต์](${updLink(e)})`;
    });
    return send(
      res,
      200,
      ephemeralEmbed({
        title: `🗂️ ประวัติอัปเดต · ${g.e} ${g.n}`,
        description: lines.length ? `${lines.join("\n")}\n-# แสดง ${lines.length} ครั้งล่าสุด` : "ยังไม่มีประวัติอัปเดตของเกมนี้",
      })
    );
  }
  if (act === "bell") {
    return deferred(
      res,
      body,
      async () => {
        const uid = body.member && body.member.user && body.member.user.id;
        if (!uid || !DISCORD_UPDATE_ROLE_ID) return { content: "ปุ่มนี้ยังไม่เปิดใช้" };
        const has = (body.member.roles || []).includes(DISCORD_UPDATE_ROLE_ID);
        await discordApi(`/guilds/${DISCORD_GUILD_ID}/members/${uid}/roles/${DISCORD_UPDATE_ROLE_ID}`, has ? "DELETE" : "PUT");
        return { content: has ? "🔕 ปิดการแจ้งเตือนอัปเดตแล้ว" : `🔔 เปิดการแจ้งเตือนแล้ว! จะได้รับแท็ก <@&${DISCORD_UPDATE_ROLE_ID}> ทุกครั้งที่มีอัปเดต` };
      },
      "update-bell"
    );
  }
  if (!discordIsAdmin(body.member)) return send(res, 200, { type: 4, data: { flags: 64, content: "ปุ่มนี้สำหรับแอดมินเท่านั้น" } });
  const d = updDrafts.get(arg);
  if (!d) return send(res, 200, { type: 7, data: { components: [text("⌛ ตัวอย่างนี้หมดเวลาแล้ว ใช้ /update ใหม่อีกครั้ง")] } });
  if (act === "edit") return send(res, 200, updateModal(arg, d));
  if (act === "x") {
    updDrafts.delete(arg);
    return send(res, 200, { type: 7, data: { components: [text("✖️ ยกเลิกโพสต์อัปเดตแล้ว")] } });
  }
  if (act === "post") {
    if (d.posting) return send(res, 200, { type: 6 });
    d.posting = true;
    send(res, 200, { type: 6 });
    let done;
    try {
      const link = await postUpdate(arg, d);
      done = [text(`### ✅ โพสต์อัปเดตแล้ว!\n${updGame(d.game).e} **${updGame(d.game).n} ${d.version}** → ${link}\n-# บอทกำลังใส่รีแอค / เปิดเธรด / Publish ให้ต่อ`)];
    } catch (err) {
      d.posting = false;
      console.error("update post failed:", err.message);
      const why = /discord 403/.test(err.message)
        ? "บอทไม่มีสิทธิ์ในห้องนั้น (ต้องมี ดูช่อง / ส่งข้อความ / แนบไฟล์ / แท็กทุกคน ถ้าจะแท็กยศ)"
        : `โพสต์ไม่สำเร็จ: ${String(err.message).slice(0, 180)}`;
      done = [text(`### ⚠️ ${why}`), row(btn("ลองอีกครั้ง", "🔁", 3, `zh:upd:post:${arg}`), btn("ยกเลิก", "✖️", 4, `zh:upd:x:${arg}`))];
    }
    return finishInteraction(body.token, { components: done }).catch((err) => console.error("update followup:", err.message));
  }
  send(res, 200, { type: 4, data: { flags: 64, content: "ไม่รู้จักปุ่มนี้" } });
}

// ───────────── /website: website card for the #zero-hub-website channel ─────────────
// Shows every page of the shop as a row with its own button, live prices and shop stats.
// Posted cards are remembered (shop_meta.webposts) and refreshed when prices or stats change.
async function websiteMessage(given) {
  let tiers = (given && given.tiers) || [];
  let stats = (given && given.stats) || null;
  if (!given) {
    const late = (p, v) => Promise.race([p, new Promise((r) => setTimeout(() => r(v), 1200))]).catch(() => v);
    [tiers, stats] = await Promise.all([late(getTiers(), []), late(getStats(), null)]);
  }
  const host = SHOP_URL.replace(/^https?:\/\//, "");
  const page = (emoji, title, desc, label, url) => ({
    type: 9,
    components: [text(`${emoji} **${title}**\n-# ${desc}`)],
    accessory: url.startsWith("zh:") ? btn(label, emoji, 2, url) : btn(label, emoji, 5, url),
  });
  const prices = tiers.length
    ? tiers.map((t) => `${TIER_ICONS[t.id] || "🔑"} ${t.name} ${onSale(t) ? `~~${t.price}~~ ` : ""}**\`${unitPrice(t)}฿\`**${onSale(t) ? " 🔥" : ""}`).join("  ·  ")
    : "ดูราคาได้ที่หน้าร้านค้า";
  const statLine = stats
    ? `👥 สมาชิก **${stats.members.toLocaleString("en-US")}** คน · 🔑 ขายแล้ว **${stats.sold.toLocaleString("en-US")}** คีย์ · ✅ ใช้งานอยู่ **${stats.active.toLocaleString("en-US")}** · 🎮 **${stats.games || PANEL_GAMES.length}** เกม`
    : `🎮 รองรับ **${PANEL_GAMES.length}** เกม · คีย์เดียวใช้ได้ทุกเกม`;
  return {
    flags: 1 << 15,
    components: [
      {
        type: 17,
        accent_color: PANEL_COLOR,
        components: [
          {
            type: 9,
            components: [
              text("-# 🌐 OFFICIAL WEBSITE · เว็บไซต์ทางการ"),
              text("# ZERO HUB SHOP"),
              text(`ร้านคีย์สคริปต์ Roblox ของ Zero Hub · Official key store\n-# ⚡ ได้คีย์ทันที 24 ชม. · 🔐 ล็อกอินด้วย Discord ได้ · 🇹🇭 / 🇬🇧 สองภาษา`),
            ],
            accessory: { type: 11, media: { url: `${ASSET_BASE}/panel-logo.png?v=2` } },
          },
          { type: 12, items: [{ media: { url: `${ASSET_BASE}/panel-banner.gif?v=4` }, description: "Zero Hub Shop" }] },
          line(true),
          text("### 🧭 เมนูในเว็บ · What you can do"),
          page("🛒", "ซื้อคีย์ · Buy Keys", "เลือกแพ็กเกจ ใส่โค้ดส่วนลดได้ ได้คีย์ทันทีหลังจ่าย", "ร้านค้า", `${SHOP_URL}/shop`),
          page("💰", "เติมเงิน · Top up", "ซองอั่งเปา TrueMoney หรือโอนธนาคาร + แนบสลิป ตรวจอัตโนมัติ", "เติมเงิน", `${SHOP_URL}/topup`),
          page("🔑", "คีย์ของฉัน · My Keys", "ดูวันหมดอายุ · รีเซ็ต HWID ย้ายเครื่อง · ประวัติการซื้อ", "คีย์ของฉัน", `${SHOP_URL}/account`),
          page("📖", "วิธีใช้ · How to use", "สอนตั้งแต่สมัคร เติมเงิน ซื้อคีย์ จนรันสคริปต์ในเกม", "วิธีใช้", `${SHOP_URL}/howto`),
          page("📜", "รับสคริปต์ · Get Script", "ตัวโหลดเดียว ใช้ได้ทุกเกม · กดแล้วได้สคริปต์ (เห็นแค่คุณ)", "รับสคริปต์", "zh:script"),
          line(),
          text(`### 💳 ราคาคีย์ · Key Plans\n${prices}\n-# ⏱️ เวลาเริ่มนับตอนใส่คีย์ครั้งแรก · Time starts on first use`),
          line(),
          text(`${statLine}\n-# 📊 ตัวเลขบนการ์ดนี้อัปเดตอัตโนมัติ · Live stats`),
          row(btn("เปิดเว็บไซต์ · Open Website", "🌐", 5, SHOP_URL), btn("สมัคร / เข้าสู่ระบบ", "👤", 5, `${SHOP_URL}/login`)),
          text(`-# 🔗 ${host} · 🇹🇭 / 🇬🇧 สลับภาษาได้ที่มุมบนของเว็บ · Switch language at the top of the site`),
        ],
      },
    ],
  };
}

async function handleWebsiteCommand(res, body) {
  if (!discordIsAdmin(body.member)) return send(res, 200, { type: 4, data: { flags: 64, content: "คำสั่งนี้สำหรับแอดมินเท่านั้น" } });
  const msg = await websiteMessage();
  try {
    const posted = await Promise.race([discordApi(`/channels/${body.channel_id}/messages`, "POST", msg), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 2000))]);
    if (posted && posted.id) rememberWebPost(posted.channel_id || body.channel_id, posted.id).catch((err) => console.error("remember webpost:", err.message));
    return send(res, 200, { type: 4, data: { flags: 64, content: "โพสต์การ์ดเว็บไซต์แล้ว ✅ (ราคา / ยอดสมาชิกบนการ์ดจะอัปเดตเอง)" } });
  } catch (err) {
    console.error("website post failed:", err.message);
    if (/discord 403/.test(err.message)) return send(res, 200, { type: 4, data: { flags: 64, content: "โพสต์ไม่สำเร็จ ให้บอทมีสิทธิ์ ดูช่อง / ส่งข้อความ / ฝังลิงก์ ในห้องนี้ แล้วลองใหม่" } });
    return send(res, 200, { type: 4, data: msg });
  }
}

let webSig = null;
async function getWebPosts() {
  const [meta] = await db("shop_meta?select=v&k=eq.webposts");
  try {
    const list = JSON.parse(meta ? meta.v : "[]");
    return Array.isArray(list) ? list.filter((x) => x && /^\d+$/.test(x.c) && /^\d+$/.test(x.m)) : [];
  } catch {
    return [];
  }
}
async function saveWebPosts(list) {
  await db("shop_meta", { method: "POST", body: { k: "webposts", v: JSON.stringify(list.slice(-10)) }, prefer: "resolution=merge-duplicates" });
}
async function rememberWebPost(c, m) {
  const list = (await getWebPosts()).filter((x) => x.m !== String(m));
  list.push({ c: String(c), m: String(m) });
  await saveWebPosts(list);
  webSig = null;
}
async function refreshWebPosts() {
  if (!DISCORD_BOT_TOKEN || !SUPABASE_URL) return;
  const [tiers, stats] = await Promise.all([getTiers(), getStats()]);
  const sig = JSON.stringify([tiers.map((t) => [t.id, t.name, t.price, unitPrice(t), onSale(t)]), stats]);
  if (sig === webSig) return;
  const list = await getWebPosts();
  if (!list.length) {
    webSig = sig;
    return;
  }
  const msg = await websiteMessage({ tiers, stats });
  const keep = [];
  for (const p of list) {
    try {
      await discordApi(`/channels/${p.c}/messages/${p.m}`, "PATCH", { components: msg.components, flags: msg.flags });
      keep.push(p);
    } catch (err) {
      if (/discord 404/.test(err.message)) continue;
      keep.push(p);
      console.error("webpost refresh failed:", p.m, err.message);
    }
  }
  if (keep.length !== list.length) await saveWebPosts(keep);
  webSig = sig;
}

// ───────────── /status: live script status channel ─────────────
// Per-game state lives in shop_meta.status ({ games: { id: { s, n, t } } }); posted cards in shop_meta.statusposts.
// Cards refresh every 5 min (core service probes + "checked" time) and right after any change.
// The channel name follows the overall state (🟢/🟡/🔴・สถานะสคริปต์) when the bot created the channel.
const ST_STATES = {
  ok: { e: "🟢", tag: "ONLINE", th: "ใช้งานได้ปกติ", b: "ใช้ได้", sq: "🟩" },
  partial: { e: "🟡", tag: "PARTIAL", th: "ใช้ได้บางส่วน", b: "บางส่วน", sq: "🟨" },
  maint: { e: "🛠️", tag: "FIXING", th: "กำลังแก้ไข / ปิดปรับปรุง", b: "กำลังแก้", sq: "🟧" },
  down: { e: "🔴", tag: "DOWN", th: "ใช้งานไม่ได้ชั่วคราว", b: "ใช้ไม่ได้", sq: "🟥" },
  test: { e: "🧪", tag: "BETA", th: "กำลังทดสอบ", b: "ทดสอบ", sq: "🟦" },
  outdated: { e: "⏳", tag: "OUTDATED", th: "ยังไม่ได้อัปเดต (เกมอัปเดต รอสคริปต์อัปเดตตาม)", b: "ยังไม่อัปเดต", sq: "🟪" },
};
const ST_GAMES = UPDATE_GAMES.filter((g) => g.id !== "all");
const ST_LOADER = { id: "all", e: "🌐", n: "ตัวโหลด Zero Hub (ทุกเกม)" };
const ST_BASE_NAME = "script-status";
const ST_OLD_NAMES = ["สถานะสคริปต์"];
const ST_TAG_W = Math.max(...Object.values(ST_STATES).map((s) => s.tag.length));

let stState = null;
async function loadStatus() {
  if (stState) return stState;
  const [meta] = await db("shop_meta?select=v&k=eq.status");
  let v = {};
  try {
    v = JSON.parse(meta ? meta.v : "{}") || {};
  } catch {}
  stState = { games: v.games && typeof v.games === "object" ? v.games : {} };
  return stState;
}
function stOf(id) {
  const g = (stState && stState.games[id]) || {};
  return { s: ST_STATES[g.s] ? g.s : "ok", n: g.n || "", t: g.t || 0 };
}
async function saveStatus() {
  await db("shop_meta", { method: "POST", body: { k: "status", v: JSON.stringify(stState) }, prefer: "resolution=merge-duplicates" });
}
async function setGameStatus(id, s, note) {
  if (!ST_STATES[s] || !stGameOf(id)) throw new Error("bad game/state");
  await loadStatus();
  const prev = stOf(id);
  const n = note === undefined ? (s === "ok" ? "" : prev.n) : String(note || "").replace(/\s+/g, " ").trim().slice(0, 160);
  stState.games[id] = { s, n, t: prev.s !== s || !prev.t ? Date.now() : prev.t };
  await saveStatus();
  refreshStatusPosts().catch((err) => console.error("status refresh:", err.message));
  return stState.games[id];
}

let stCore = { at: 0, db: null, cdn: null, web: null };
async function stProbe(url) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(6000) });
    if (r.body) r.body.cancel().catch(() => {});
    return { ok: r.status < 500, ms: Date.now() - t0 };
  } catch {
    return { ok: false, ms: null };
  }
}
async function probeCore() {
  const t0 = Date.now();
  const dbp = db("shop_meta?select=k&k=eq.status").then(
    () => ({ ok: true, ms: Date.now() - t0 }),
    () => ({ ok: false, ms: null })
  );
  const [d, c, w] = await Promise.all([dbp, CDN_URL ? stProbe(`${CDN_URL}/`) : Promise.resolve(null), stProbe(SHOP_URL)]);
  stCore = { at: Date.now(), db: d, cdn: c, web: w };
  return stCore;
}

function stHead() {
  const all = ST_GAMES.map((g) => stOf(g.id));
  const n = (s) => all.filter((x) => x.s === s).length;
  if (n("down")) return { e: "🔴", color: 0xef4444, th: `มีสคริปต์ใช้งานไม่ได้ ${n("down")} เกม`, en: "Partial outage" };
  if (n("outdated") && !n("maint") && !n("partial")) return { e: "🟡", color: 0xf59e0b, th: `มีสคริปต์ยังไม่ได้อัปเดต ${n("outdated")} เกม`, en: "Waiting for script update" };
  if (n("maint") || n("partial") || n("outdated")) return { e: "🟡", color: 0xf59e0b, th: "บางสคริปต์กำลังปรับปรุง", en: "Degraded performance" };
  return { e: "🟢", color: 0x22c55e, th: "ทุกสคริปต์ใช้งานได้ปกติ", en: "All systems operational" };
}

function stTag(s) {
  const S = ST_STATES[s];
  return `${S.e} \`${S.tag.padEnd(ST_TAG_W, " ")}\``;
}

async function statusMessage() {
  await loadStatus().catch(() => {});
  const log = await quickUpdLog();
  const ver = {};
  for (const u of log) if (u && u.g && u.v) ver[u.g] = { v: u.v, t: u.t };
  const head = stHead();
  const games = ST_GAMES.map((g) => ({ g, st: stOf(g.id) }));
  const usable = games.filter((x) => !["down", "maint", "outdated"].includes(x.st.s)).length;
  const pct = Math.round((usable / games.length) * 100);
  const bar = games.map((x) => ST_STATES[x.st.s].sq).join("");
  const now = Math.floor(Date.now() / 1000);

  const sub = (st) => `-# ┗ ${ST_STATES[st.s].th}${st.n ? ` · ${st.n}` : ""}${st.t ? ` · <t:${Math.floor(st.t / 1000)}:R>` : ""}`;
  const gameLines = games.map(({ g, st }) => {
    let l = `${stTag(st.s)} ${g.e} **${g.n}**${ver[g.id] ? ` · \`${ver[g.id].v}\`` : ""}`;
    if (st.s !== "ok" || st.n) l += `\n${sub(st)}`;
    return l;
  });
  const last = log.length ? log[log.length - 1] : null;
  const lastGame = last ? updGame(last.g) : null;
  return {
    flags: 1 << 15,
    components: [
      {
        type: 17,
        accent_color: head.color,
        components: [
          {
            type: 9,
            components: [
              text("-# 📡 LIVE STATUS · สถานะสคริปต์แบบเรียลไทม์"),
              text("# ZERO HUB STATUS"),
              text(`## ${head.e} ${head.th}\n-# ${head.en} · พร้อมใช้ ${usable}/${games.length} เกม (${pct}%)`),
            ],
            accessory: { type: 11, media: { url: `${ASSET_BASE}/panel-logo.png?v=2` } },
          },
          { type: 12, items: [{ media: { url: `${ASSET_BASE}/panel-banner.gif?v=4` }, description: "Zero Hub Status" }] },
          text(bar),
          line(true),
          text(`### 🎮 สคริปต์เกม · Game Scripts\n${gameLines.join("\n")}`),
          line(),
          text(
            (last && lastGame ? `🆕 **อัปเดตล่าสุด** ${lastGame.e} ${lastGame.n}${last.v ? ` \`${last.v}\`` : ""} · <t:${Math.floor((last.t || Date.now()) / 1000)}:R>\n` : "") +
              `-# ${Object.values(ST_STATES)
                .map((s) => `${s.e} ${s.b}`)
                .join(" · ")}\n-# 🔄 อัปเดตอัตโนมัติทุก 5 นาที · เช็กล่าสุด <t:${now}:R>`
          ),
          row(btn("รับสคริปต์", "📜", 3, "zh:script"), btn("รีเฟรช", "🔄", 2, "zh:st:ref"), btn("เว็บไซต์", "🌐", 5, SHOP_URL)),
        ],
      },
    ],
  };
}

async function getStPosts() {
  const [meta] = await db("shop_meta?select=v&k=eq.statusposts");
  try {
    const list = JSON.parse(meta ? meta.v : "[]");
    return Array.isArray(list) ? list.filter((x) => x && /^\d+$/.test(x.c) && /^\d+$/.test(x.m)) : [];
  } catch {
    return [];
  }
}
async function saveStPosts(list) {
  await db("shop_meta", { method: "POST", body: { k: "statusposts", v: JSON.stringify(list.slice(-10)) }, prefer: "resolution=merge-duplicates" });
}

let stBusy = null;
let stAgain = false;
async function refreshStatusPosts() {
  if (!DISCORD_BOT_TOKEN || !SUPABASE_URL) return;
  if (stBusy) {
    stAgain = true;
    return stBusy;
  }
  stBusy = (async () => {
    do {
      stAgain = false;
      const list = await getStPosts();
      if (!list.length) return;
      const msg = await statusMessage();
      const head = stHead();
      const keep = [];
      let changed = false;
      for (const p of list) {
        try {
          await discordApi(`/channels/${p.c}/messages/${p.m}`, "PATCH", { components: msg.components });
        } catch (err) {
          if (/discord 404/.test(err.message)) {
            changed = true;
            continue;
          }
          console.error("status post refresh failed:", p.m, err.message.slice(0, 200));
        }
        if (ST_OLD_NAMES.includes(p.b)) {
          p.b = ST_BASE_NAME;
          p.e = "";
        }
        if (p.b && p.e !== head.e) {
          try {
            await discordApi(`/channels/${p.c}`, "PATCH", { name: `${head.e}・${p.b}` });
            p.e = head.e;
            changed = true;
          } catch (err) {
            console.error("status channel rename:", err.message.slice(0, 160));
          }
        }
        keep.push(p);
      }
      if (changed) await saveStPosts(keep);
    } while (stAgain);
  })().finally(() => (stBusy = null));
  return stBusy;
}

const PERM = { VIEW: 1n << 10n, SEND: 1n << 11n, REACT: 1n << 6n, EMBED: 1n << 14n, ATTACH: 1n << 15n, HISTORY: 1n << 16n, THREAD_PUB: 1n << 35n, THREAD_PRIV: 1n << 36n, THREAD_SEND: 1n << 38n };
async function setupStatusChannel(guild, o) {
  await loadStatus().catch(() => {});
  const msg = await statusMessage();
  const head = stHead();
  const base = String(o.name || ST_BASE_NAME).trim().slice(0, 80) || ST_BASE_NAME;
  let ch = o.channel || null;
  let warn = "";
  if (!ch) {
    const body = { name: `${head.e}・${base}`, type: 0, topic: "📡 สถานะสคริปต์ Zero Hub แบบเรียลไทม์ · อัปเดตอัตโนมัติทุก 5 นาที" };
    if (o.category) body.parent_id = String(o.category);
    const over = [
      { id: String(guild), type: 0, allow: String(PERM.VIEW | PERM.HISTORY), deny: String(PERM.SEND | PERM.REACT | PERM.THREAD_PUB | PERM.THREAD_PRIV | PERM.THREAD_SEND) },
      { id: DISCORD_APP_ID, type: 1, allow: String(PERM.VIEW | PERM.SEND | PERM.EMBED | PERM.ATTACH | PERM.HISTORY) },
    ];
    // With a category the channel copies the category's permissions exactly (= synced), like the other channels there.
    if (o.category && o.sync !== false) {
      const cat = await discordApi(`/channels/${o.category}`, "GET").catch(() => null);
      if (cat && Array.isArray(cat.permission_overwrites)) over.splice(0, over.length, ...cat.permission_overwrites.map((p) => ({ id: p.id, type: p.type, allow: p.allow, deny: p.deny })));
    }
    let created;
    try {
      created = await discordApi(`/guilds/${guild}/channels`, "POST", { ...body, permission_overwrites: over });
    } catch (err) {
      if (!/discord 403/.test(err.message)) throw err;
      created = await discordApi(`/guilds/${guild}/channels`, "POST", body);
      warn = "\n⚠️ บอทตั้งสิทธิ์ห้องไม่ได้ (ไม่มีสิทธิ์จัดการยศ) เช็กสิทธิ์ห้องนี้เองนะ";
    }
    ch = created.id;
    // Move it right below another channel of the same category (e.g. the update channel).
    if (o.after && body.parent_id) {
      try {
        const all = await discordApi(`/guilds/${guild}/channels`, "GET");
        const sibs = all.filter((c) => c.parent_id === body.parent_id && c.id !== ch && c.type !== 2 && c.type !== 13).sort((a, b) => a.position - b.position);
        const idx = sibs.findIndex((c) => c.id === String(o.after));
        if (idx >= 0) {
          sibs.splice(idx + 1, 0, { id: ch });
          const start = Math.min(...all.filter((c) => c.parent_id === body.parent_id && c.type !== 2 && c.type !== 13).map((c) => c.position));
          await discordApi(`/guilds/${guild}/channels`, "PATCH", sibs.map((c, i) => ({ id: c.id, position: start + i })));
        }
      } catch (err) {
        warn += "\n⚠️ ย้ายตำแหน่งห้องไม่สำเร็จ ลากห้องเองได้เลย";
        console.error("status channel move:", err.message.slice(0, 200));
      }
    }
  }
  const posted = await discordApi(`/channels/${ch}/messages`, "POST", msg);
  const list = (await getStPosts()).filter((x) => x.m !== String(posted.id));
  list.push({ c: String(ch), m: String(posted.id), g: String(guild), b: o.channel ? "" : base, e: head.e });
  await saveStPosts(list);
  return { channel: String(ch), message: String(posted.id), warn };
}

function stGameOf(id) {
  return id === "all" ? ST_LOADER : ST_GAMES.find((g) => g.id === id);
}
function stPanel(components) {
  return { flags: 1 << 15, components: [{ type: 17, accent_color: PANEL_COLOR, components }] };
}
function stMenu(note) {
  const opt = (g) => {
    const st = stOf(g.id);
    return { label: g.n.slice(0, 100), value: g.id, emoji: { name: g.e }, description: `${ST_STATES[st.s].e} ${ST_STATES[st.s].th}${st.n ? ` · ${st.n}` : ""}`.slice(0, 100) };
  };
  return stPanel([
    text(`### ⚙️ จัดการสถานะสคริปต์${note ? `\n${note}` : ""}\n-# 🔒 แผงนี้ใช้ได้เฉพาะแอดมิน · เลือกเกมด้านล่าง แล้วกดสถานะ การ์ดในห้อง script-status จะเปลี่ยนทันที`),
    row({ type: 3, custom_id: "zh:st:pick", placeholder: "🎮 เลือกเกมที่จะเปลี่ยนสถานะ", options: ST_GAMES.map(opt) }),
    row(btn("ทุกเกมใช้งานได้ปกติ", "🟢", 3, "zh:st:allok"), btn("รีเฟรชการ์ดทั้งหมด", "🔄", 2, "zh:st:ref2")),
  ]);
}
function stGamePanel(id, note) {
  const g = stGameOf(id);
  const st = stOf(id);
  const S = ST_STATES[st.s];
  return stPanel([
    text(`### ${g.e} ${g.n}\nสถานะตอนนี้: ${S.e} **${S.th}**${st.n ? `\n📝 ${st.n}` : ""}${st.t ? `\n-# เปลี่ยนล่าสุด <t:${Math.floor(st.t / 1000)}:R>` : ""}${note ? `\n${note}` : ""}`),
    ...[0, 3].map((i) => row(...Object.entries(ST_STATES).slice(i, i + 3).map(([k, s]) => btn(s.b, s.e, k === st.s ? 1 : 2, `zh:st:s:${id}:${k}`)))),
    row(btn("ใส่ / แก้หมายเหตุ", "📝", 2, `zh:st:note:${id}`), btn("ล้างหมายเหตุ", "🧹", 2, `zh:st:clr:${id}`), btn("กลับ", "↩️", 2, "zh:st:back")),
  ]);
}

let stRefAt = 0;
async function handleStatusButton(res, body, id) {
  const parts = id.split(":");
  const act = parts[2];
  if (act === "ref") {
    const msg = await statusMessage();
    return send(res, 200, { type: 7, data: { components: msg.components } });
  }
  if (!discordIsAdmin(body.member)) return send(res, 200, { type: 4, data: { flags: 64, content: "ปุ่มนี้สำหรับแอดมินเท่านั้น 🔒" } });
  await loadStatus().catch(() => {});
  if (act === "menu") return send(res, 200, { type: 4, data: { ...stMenu(), flags: 64 | (1 << 15) } });
  if (act === "back") return send(res, 200, { type: 7, data: stMenu() });
  if (act === "pick") {
    const g = ((body.data && body.data.values) || [])[0];
    if (!stGameOf(g)) return send(res, 200, { type: 7, data: stMenu("⚠️ ไม่รู้จักเกมนี้") });
    return send(res, 200, { type: 7, data: stGamePanel(g) });
  }
  if (act === "s") {
    const [g, s] = [parts[3], parts[4]];
    if (!stGameOf(g) || !ST_STATES[s]) return send(res, 200, { type: 7, data: stMenu("⚠️ ข้อมูลปุ่มไม่ถูกต้อง") });
    await setGameStatus(g, s);
    return send(res, 200, { type: 7, data: stGamePanel(g, "✅ บันทึกแล้ว · การ์ดสถานะกำลังอัปเดต") });
  }
  if (act === "clr") {
    const g = parts[3];
    if (!stGameOf(g)) return send(res, 200, { type: 7, data: stMenu() });
    await setGameStatus(g, stOf(g).s, "");
    return send(res, 200, { type: 7, data: stGamePanel(g, "🧹 ล้างหมายเหตุแล้ว") });
  }
  if (act === "note") {
    const g = parts[3];
    if (!stGameOf(g)) return send(res, 200, { type: 7, data: stMenu() });
    const st = stOf(g);
    const input = { type: 4, custom_id: "n", label: "หมายเหตุ (แสดงใต้ชื่อเกมบนการ์ด)", style: 2, max_length: 160, required: false, placeholder: "เช่น เกมอัปเดต กำลังแก้ไข คาดว่าเสร็จคืนนี้" };
    if (st.n) input.value = st.n;
    return send(res, 200, { type: 9, data: { custom_id: `zh:stm:${g}`, title: `หมายเหตุ · ${stGameOf(g).n}`.slice(0, 45), components: [row(input)] } });
  }
  if (act === "allok") {
    for (const g of ST_GAMES) {
      const prev = stOf(g.id);
      stState.games[g.id] = { s: "ok", n: "", t: prev.s === "ok" && prev.t ? prev.t : Date.now() };
    }
    await setGameStatus("all", "ok", "");
    return send(res, 200, { type: 7, data: stMenu("✅ ตั้งทุกเกมเป็น **ใช้งานได้ปกติ** แล้ว") });
  }
  if (act === "ref2") {
    send(res, 200, { type: 7, data: stMenu("🔄 รีเฟรชการ์ดทุกห้องแล้ว") });
    return refreshStatusPosts().catch((err) => console.error("status refresh:", err.message));
  }
  send(res, 200, { type: 4, data: { flags: 64, content: "ไม่รู้จักปุ่มนี้" } });
}

async function handleStatusModal(res, body, g) {
  if (!discordIsAdmin(body.member)) return send(res, 200, { type: 4, data: { flags: 64, content: "สำหรับแอดมินเท่านั้น 🔒" } });
  if (!stGameOf(g)) return send(res, 200, { type: 4, data: { flags: 64, content: "ไม่รู้จักเกมนี้" } });
  await loadStatus().catch(() => {});
  let note = "";
  for (const r of (body.data && body.data.components) || []) for (const c of r.components || (r.component ? [r.component] : [])) if (c.custom_id === "n") note = c.value || "";
  await setGameStatus(g, stOf(g).s, note);
  send(res, 200, { type: 7, data: stGamePanel(g, "📝 บันทึกหมายเหตุแล้ว") });
}

async function handleStatusCommand(res, body) {
  if (!discordIsAdmin(body.member)) return send(res, 200, { type: 4, data: { flags: 64, content: "คำสั่งนี้สำหรับแอดมินเท่านั้น" } });
  const sub = ((body.data && body.data.options) || [])[0] || { name: "manager" };
  const o = optionsOf(sub);
  await loadStatus().catch(() => {});
  if (sub.name === "manager") {
    // a permanent control panel in this (private) channel; every press edits it in place
    try {
      await Promise.race([discordApi(`/channels/${body.channel_id}/messages`, "POST", stMenu()), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 2200))]);
      return send(res, 200, { type: 4, data: { flags: 64, content: "🎛️ วางแผงจัดการสถานะในห้องนี้แล้ว ✅\n-# ตั้งห้องนี้ให้เห็นแค่คุณ (ปิด ดูช่อง ของ @everyone) แผงนี้ใช้ได้เฉพาะแอดมินอยู่แล้ว" } });
    } catch (err) {
      if (/discord 403/.test(err.message)) return send(res, 200, { type: 4, data: { flags: 64, content: "วางแผงไม่สำเร็จ ❌ ให้บอทมีสิทธิ์ ดูช่อง + ส่งข้อความ ในห้องนี้ก่อน" } });
      return send(res, 200, { type: 4, data: stMenu() });
    }
  }
  if (sub.name === "set") {
    if (!stGameOf(o.game) || !ST_STATES[o.state]) return send(res, 200, { type: 4, data: { flags: 64, content: "เลือกเกมหรือสถานะไม่ถูกต้อง" } });
    await setGameStatus(o.game, o.state, o.note);
    return send(res, 200, { type: 4, data: { ...stGamePanel(o.game, "✅ บันทึกแล้ว · การ์ดสถานะกำลังอัปเดต"), flags: 64 | (1 << 15) } });
  }
  if (sub.name === "post") {
    if (!body.guild_id) return send(res, 200, { type: 4, data: { flags: 64, content: "ใช้ในเซิร์ฟเวอร์เท่านั้น" } });
    return deferred(
      res,
      body,
      async () => {
        try {
          const r = await setupStatusChannel(body.guild_id, { name: o.name, category: o.category, after: o.after, channel: o.here ? body.channel_id : null });
          return { content: `📡 ${o.here ? "โพสต์การ์ดสถานะในห้องนี้" : `สร้างห้อง <#${r.channel}>`} แล้ว ✅\n-# การ์ดอัปเดตเองทุก 5 นาที · เปลี่ยนสถานะได้ที่ปุ่ม ⚙️ จัดการ หรือ /status set${r.warn}` };
        } catch (err) {
          if (/discord 403/.test(err.message)) return { content: "สร้างห้อง / โพสต์ไม่สำเร็จ ❌ ให้บอทมีสิทธิ์ **จัดการช่อง** + **ส่งข้อความ** ก่อน แล้วลองใหม่ (หรือใช้ here:True เพื่อโพสต์ในห้องนี้)" };
          throw err;
        }
      },
      "status-post"
    );
  }
  send(res, 200, { type: 4, data: { flags: 64, content: "ไม่รู้จักคำสั่งย่อยนี้" } });
}

// ───────────── /giveaway: key giveaway with a live slot-machine draw ─────────────
// Flow: /giveaway (options) → modal (prizes, one per line) → card with Join button → at the end the card
// plays a slot animation per prize → winners announced (open a ticket) → the bot generates one unbound key
// per prize and sends winner ↔ prize ↔ key only to the admin channel (or DMs the creator). Admin hands keys out.
// State: memory first (fast joins), saved to shop_meta.giveaways (debounced); resumed after a restart.
const GA_COLOR = 0xf5b301;
const GA_MEDALS = ["🥇", "🥈", "🥉"];
const GA_MAX = 100;
const GA_BIG = 20;
const GA_TIER_EMOJI = { lifetime: "♾️", "7d": "👑", "3d": "🔥", "24h": "⚡" };
const gaDrafts = new Map();
let gaState = null;
let gaDirty = false;
const gaCardDirty = new Set();
const gaDrawing = new Set();

async function loadGa() {
  if (gaState) return gaState;
  const [meta] = await db("shop_meta?select=v&k=eq.giveaways");
  let v = {};
  try {
    v = JSON.parse(meta ? meta.v : "{}") || {};
  } catch {}
  gaState = { list: Array.isArray(v.list) ? v.list : [], prefs: v.prefs && typeof v.prefs === "object" ? v.prefs : {} };
  return gaState;
}
async function saveGa() {
  if (!gaState) return;
  gaDirty = false;
  const keep = gaState.list.filter((g) => g.status === "open" || g.status === "drawing" || Date.now() - (g.ends || 0) < 30 * 864e5).slice(-40);
  gaState.list = keep;
  await db("shop_meta", { method: "POST", body: { k: "giveaways", v: JSON.stringify(gaState) }, prefer: "resolution=merge-duplicates" });
}
const gaById = (id) => gaState && gaState.list.find((g) => g.id === id);

function gaParseDuration(raw) {
  const s = String(raw || "").toLowerCase().replace(/\s+/g, "");
  if (/^\d+$/.test(s)) return Number(s) * 60e3;
  let ms = 0;
  let ok = false;
  const re = /(\d+(?:\.\d+)?)(d|day|days|วัน|h|hr|hour|hours|ชม\.?|ชั่วโมง|m|min|mins|นาที|s|sec|วินาที)/g;
  let m;
  let used = "";
  while ((m = re.exec(s))) {
    ok = true;
    used += m[0];
    const n = Number(m[1]);
    const u = m[2];
    ms += n * (/^(d|day|days|วัน)$/.test(u) ? 864e5 : /^(h|hr|hour|hours|ชม\.?|ชั่วโมง)$/.test(u) ? 36e5 : /^(m|min|mins|นาที)$/.test(u) ? 60e3 : 1e3);
  }
  return ok && used.length === s.length ? ms : 0;
}

function gaTierOf(text) {
  const t = String(text || "").toLowerCase();
  if (/ถาวร|lifetime|perm|ตลอดชีพ|ไม่มีวันหมด/.test(t)) return "lifetime";
  if (/(^|[^\d])7\s*(d|day|days|วัน)/.test(t)) return "7d";
  if (/(^|[^\d])3\s*(d|day|days|วัน)/.test(t)) return "3d";
  if (/(^|[^\d])(24\s*(h|hr|ชม|ชั่วโมง)|1\s*(d|day|วัน))/.test(t)) return "24h";
  const id = t.trim();
  return ["24h", "3d", "7d", "lifetime"].includes(id) ? id : "";
}

// "🥇 คีย์ถาวร | ถาวร", "คีย์ 7 วัน", "คีย์ 24 ชม. x3"
function gaParsePrizes(raw) {
  const prizes = [];
  const bad = [];
  for (let line of String(raw || "").split(/\r?\n/)) {
    line = line.trim().replace(/^[-*•]\s*/, "");
    if (!line) continue;
    let count = 1;
    const mx = line.match(/\s*[x×]\s*(\d{1,2})\s*$/i);
    if (mx) {
      count = Math.max(1, Math.min(GA_MAX, Number(mx[1])));
      line = line.slice(0, mx.index).trim();
    }
    const [namePart, tierPart] = line.includes("|") ? line.split("|").map((x) => x.trim()) : [line, line];
    const tier = gaTierOf(tierPart) || gaTierOf(namePart);
    if (!tier) {
      bad.push(line);
      continue;
    }
    for (let i = 0; i < count; i++) prizes.push({ name: (namePart || "").slice(0, 80), tier });
  }
  return { prizes: prizes.slice(0, GA_MAX), bad, over: prizes.length > GA_MAX };
}

const GA_TIER_TH = { "24h": "24 ชม.", "3d": "3 วัน", "7d": "7 วัน", lifetime: "ถาวร" };
const gaStartsWithEmoji = (s) => /^\p{Extended_Pictographic}/u.test(String(s || ""));
function gaPrizeLabel(p, i) {
  const name = p.name || `รางวัลที่ ${i + 1}`;
  return `${gaStartsWithEmoji(name) ? "" : `${GA_MEDALS[i] || "🏅"} `}${name}`;
}
const gaNameOf = (member, user) => {
  const u = (member && member.user) || user || {};
  return String((member && member.nick) || u.global_name || u.username || "ผู้ใช้").slice(0, 40);
};
const gaAccountAgeDays = (uid) => {
  try {
    return (Date.now() - (Number(BigInt(uid) >> 22n) + 1420070400000)) / 864e5;
  } catch {
    return 9999;
  }
};
const gaEsc = (s) => String(s || "").replace(/([\\*_`~|>#\-\[\]])/g, "\\$1");

function gaHeader(g, kicker) {
  const top = [text(`-# ${kicker}`), text(`# ${g.title}`)];
  if (g.desc) top.push(text(g.desc));
  return top;
}
function gaGroups(g) {
  const out = [];
  g.prizes.forEach((p, i) => {
    const last = out[out.length - 1];
    if (last && last.tier === p.tier) last.idx.push(i);
    else out.push({ tier: p.tier, idx: [i] });
  });
  return out;
}
const gaTierName = (t) => `${GA_TIER_EMOJI[t] || "🎁"} คีย์ ${GA_TIER_TH[t] || t}`;
const gaWho = (w) => (w.fake ? `**${gaEsc(w.n)}**` : `<@${w.u}>`);
function gaPrizeBlock(g) {
  if (g.prizes.length > GA_BIG) {
    const lines = gaGroups(g).map((gr) => {
      const a = gr.idx[0] + 1;
      const b = gr.idx[gr.idx.length - 1] + 1;
      return `${gaTierName(gr.tier)} × **${gr.idx.length}** · -# อันดับ #${a}${b > a ? `–#${b}` : ""}`;
    });
    return text(`### 🎁 รางวัล ${g.prizes.length} รางวัล\n${lines.join("\n")}`);
  }
  return text(`### 🎁 รางวัล ${g.prizes.length} รางวัล\n${g.prizes.map((p, i) => `${gaPrizeLabel(p, i)}${String(p.name || "").includes(GA_TIER_TH[p.tier]) ? "" : ` · \`คีย์ ${GA_TIER_TH[p.tier] || p.tier}\``}`).join("\n")}`);
}
function gaRules(g) {
  const r = [];
  if (g.role) r.push(`ต้องมียศ <@&${g.role}>`);
  if (g.minAge) r.push(`บัญชี Discord อายุ ${g.minAge} วันขึ้นไป`);
  return r.length ? `\n-# 📋 เงื่อนไข: ${r.join(" · ")}` : "";
}
function gaImage(g) {
  return g.img ? [{ type: 12, items: [{ media: { url: `attachment://${g.img}` } }] }] : [];
}
function gaFoot(g) {
  return text(`-# 🆔 ${g.id} · จัดโดย <@${g.by}>${g.demo ? ` · 🧪 โหมดทดสอบ (มีผู้เล่นปลอม ${g.demo} คน)` : ""}`);
}

function gaOpenMessage(g) {
  if (g.kind === "drop") return dropCard(g);
  if (g.kind === "quiz") return quizCard(g);
  const end = Math.floor(g.ends / 1000);
  return {
    flags: 1 << 15,
    components: [
      {
        type: 17,
        accent_color: GA_COLOR,
        components: [
          ...gaHeader(g, "🎉 ZERO HUB GIVEAWAY · กิจกรรมแจกคีย์"),
          ...gaImage(g),
          line(true),
          gaPrizeBlock(g),
          line(),
          text(`⏰ **จบ** <t:${end}:R> · <t:${end}:f>\n👥 ผู้เข้าร่วม **${g.entrants.length.toLocaleString("en-US")}** คน${gaRules(g)}`),
          row(btn("เข้าร่วม", "🎉", 3, `zh:ga:join:${g.id}`), btn("คนเข้าร่วม", "👥", 2, `zh:ga:list:${g.id}`)),
          gaFoot(g),
        ],
      },
    ],
  };
}

function gaWinnerLines(g) {
  if (g.prizes.length > GA_BIG) {
    const live = g.winners.filter((x) => !x.gone);
    return gaGroups(g)
      .map((gr) => {
        const ws = gr.idx.map((i) => live.find((x) => x.p === i)).filter(Boolean);
        if (!ws.length && g.status !== "done") return null;
        const miss = gr.idx.length - ws.length;
        return `**${gaTierName(gr.tier)}** (${ws.length}/${gr.idx.length})\n${ws.map(gaWho).join(" ")}${g.status === "done" && miss ? `${ws.length ? " · " : ""}*ไม่มีผู้ชนะ ${miss} รางวัล*` : ""}`;
      })
      .filter(Boolean);
  }
  return g.prizes
    .map((p, i) => {
      const w = g.winners.find((x) => x.p === i && !x.gone);
      if (!w) return g.status === "done" ? `${gaPrizeLabel(p, i)} — *ไม่มีผู้ชนะ*` : null;
      return `${gaPrizeLabel(p, i)} — ${w.fake ? `**${gaEsc(w.n)}**` : `<@${w.u}>`}`;
    })
    .filter(Boolean);
}

function gaDoneMessage(g) {
  const lines = gaWinnerLines(g);
  const real = g.winners.some((w) => !w.gone);
  const ticket = g.ticket ? [row(btn("เปิดทิกเก็ตรับรางวัล", "📩", 5, `https://discord.com/channels/${g.guild}/${g.ticket}`))] : [];
  return {
    components: [
      {
        type: 17,
        accent_color: 0x22c55e,
        components: [
          ...gaHeader(g, g.kind === "quiz" ? "🏁 QUIZ จบแล้ว · เฉลย + ประกาศผล" : g.kind === "drop" ? "🏁 KEY DROP จบแล้ว · ประกาศผล" : "🏁 GIVEAWAY จบแล้ว · ประกาศผล"),
          ...gaImage(g),
          line(true),
          ...(g.kind === "quiz" ? [text(`❓ ${g.q}\n## ✅ เฉลย: ${g.answers[0]}${g.answers.length > 1 ? `\n-# นับว่าถูกด้วย: ${g.answers.slice(1).join(" · ")}` : ""}`), line()] : []),
          text(`### 🏆 ผู้ชนะ\n${lines.join("\n")}`),
          line(),
          text(
            real
              ? `📩 **ผู้ชนะทุกคน เปิดทิกเก็ตเพื่อรับรางวัลได้เลย**${g.ticket ? ` ที่ <#${g.ticket}>` : ""}\n-# แอดมินจะส่งคีย์ให้ในทิกเก็ต · ยินดีด้วยทุกคน 🎊`
              : g.kind === "quiz" ? "😢 ไม่มีใครตอบถูก รอบนี้ยากไปหน่อย!" : g.kind === "drop" ? "😢 ไม่มีใครชิงทันเวลา กล่องปิดแล้ว" : "😢 ไม่มีผู้เข้าร่วม กิจกรรมนี้จึงไม่มีผู้ชนะ"
          ),
          ...ticket,
          text(`-# ${g.kind === "quiz" ? `🧠 ตอบถูก ${g.winners.filter((w) => !w.gone).length}/${g.prizes.length} · มีคนตอบ ${g.entrants.length.toLocaleString("en-US")} คน (${g.tries || 0} ครั้ง)` : g.kind === "drop" ? `⚡ ${g.winners.some((w) => !w.gone) ? `${g.winners.filter((w) => !w.gone).length >= g.prizes.length ? "หมดใน" : "ชิงไปใน"} ${dropTakeText(g)}` : "ไม่มีคนชิง"}` : `👥 ผู้เข้าร่วม ${g.entrants.length.toLocaleString("en-US")} คน`} · จบเมื่อ <t:${Math.floor((g.doneAt || Date.now()) / 1000)}:f> · 🆔 ${g.id}${g.demo ? " · 🧪 ทดสอบ" : ""}`),
        ],
      },
    ],
  };
}

function gaSlotMessage(g, i, reel, phase) {
  // reel = [prev, mid, next] names; phase: { count } countdown | { spin, speed } | { hit }
  const p = g.prizes[i];
  const done = gaWinnerLines(g);
  let body;
  if (phase.count) body = `# ${["", "1️⃣", "2️⃣", "3️⃣"][phase.count]}\n-# เตรียมตัวลุ้น…`;
  else if (phase.hit) body = `-# ▫️ ${gaEsc(reel[0])}\n## 🏆 ${gaEsc(reel[1])} 🏆\n-# ▫️ ${gaEsc(reel[2])}\n### 🎊 ยินดีด้วย!`;
  else body = `-# ▫️ ${gaEsc(reel[0])}\n## ▶ ${gaEsc(reel[1])} ◀\n-# ▫️ ${gaEsc(reel[2])}\n-# 🎲 ${"▰".repeat(phase.speed)}${"▱".repeat(Math.max(0, 7 - phase.speed))}`;
  return {
    components: [
      {
        type: 17,
        accent_color: phase.hit ? 0x22c55e : 0xa855f7,
        components: [
          text(`-# 🎰 กำลังสุ่มผู้ชนะ · รางวัล ${g.prizes.length - i}/${g.prizes.length}`),
          text(`# ${g.title}`),
          line(true),
          text(`### กำลังสุ่ม: ${gaPrizeLabel(p, i)}\n-# คีย์ ${GA_TIER_TH[p.tier] || p.tier} · ผู้เข้าร่วม ${g.entrants.length} คน`),
          text(body),
          ...(done.length ? [line(), text(`### 🏆 ผู้ชนะที่ออกแล้ว\n${done.join("\n")}`)] : []),
        ],
      },
    ],
  };
}

const gaSleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function gaPatch(g, msg) {
  try {
    await discordApi(`/channels/${g.ch}/messages/${g.msg}`, "PATCH", { components: msg.components, allowed_mentions: { parse: [] } });
  } catch (err) {
    const m = String(err.message).match(/retry_after"?:\s*([\d.]+)/);
    if (/discord 429/.test(err.message) && m) {
      await gaSleep(Number(m[1]) * 1000 + 100);
      return gaPatch(g, msg);
    }
    throw err;
  }
}

function gaPickPool(g) {
  const taken = new Set(g.winners.filter((w) => !w.gone).map((w) => w.u));
  const gone = new Set(g.winners.filter((w) => w.gone).map((w) => w.u));
  return g.entrants.filter((e) => !taken.has(e.u) && !gone.has(e.u));
}

// One slot spin for prize i: countdown (first only), reel slowing down, then the hit.
async function gaSpin(g, i, first) {
  const pool = gaPickPool(g);
  if (!pool.length) return null;
  const winner = pool[crypto.randomInt(pool.length)];
  const names = g.entrants.map((e) => e.n);
  const rnd = () => names[crypto.randomInt(names.length)];
  if (first) for (const c of [3, 2, 1]) {
    await gaPatch(g, gaSlotMessage(g, i, [], { count: c }));
    await gaSleep(1000);
  }
  const quick = g.prizes.length > 5;
  const delays = quick ? [1000, 1100, 1400] : [1000, 1000, 1100, 1300, 1600, 2000];
  for (let k = 0; k < delays.length; k++) {
    await gaPatch(g, gaSlotMessage(g, i, [rnd(), rnd(), rnd()], { speed: Math.max(1, 7 - k) }));
    await gaSleep(delays[k]);
  }
  g.winners.push({ p: i, u: winner.u, n: winner.n, fake: !!winner.fake, at: Date.now() });
  await gaPatch(g, gaSlotMessage(g, i, [rnd(), winner.n, rnd()], { hit: true }));
  await gaSleep(quick ? 1800 : 2600);
  return winner;
}

function gaBatchMessage(g, gr, reel, phase, picked) {
  const done = gaWinnerLines(g);
  let body;
  if (phase.count) body = `# ${["", "1️⃣", "2️⃣", "3️⃣"][phase.count]}\n-# เตรียมตัวลุ้น…`;
  else if (phase.hit) body = `### 🎊 ได้ ${picked.length} คน!\n${picked.map(gaWho).join(" ")}`;
  else body = `-# ▫️ ${gaEsc(reel[0])}\n## ▶ ${gaEsc(reel[1])} ◀\n-# ▫️ ${gaEsc(reel[2])}\n-# 🎲 ${"▰".repeat(phase.speed)}${"▱".repeat(Math.max(0, 7 - phase.speed))}`;
  return {
    components: [
      {
        type: 17,
        accent_color: phase.hit ? 0x22c55e : 0xa855f7,
        components: [
          text(`-# 🎰 กำลังสุ่มผู้ชนะ · ${g.prizes.length} รางวัล`),
          text(`# ${g.title}`),
          line(true),
          text(`### กำลังสุ่ม: ${gaTierName(gr.tier)} × ${gr.idx.length}\n-# ผู้เข้าร่วม ${g.entrants.length} คน`),
          text(body),
          ...(done.length && !phase.hit ? [line(), text(`### 🏆 ผู้ชนะที่ออกแล้ว\n${done.join("\n")}`)] : []),
        ],
      },
    ],
  };
}

async function gaSpinBatch(g, gr, first) {
  const pool = gaPickPool(g).slice();
  if (!pool.length) return [];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const picked = pool.slice(0, gr.idx.length);
  const names = g.entrants.map((e) => e.n);
  const rnd = () => names[crypto.randomInt(names.length)];
  if (first) for (const c of [3, 2, 1]) {
    await gaPatch(g, gaBatchMessage(g, gr, [], { count: c }, []));
    await gaSleep(1000);
  }
  for (const [k, ms] of [1000, 1100, 1400].entries()) {
    await gaPatch(g, gaBatchMessage(g, gr, [rnd(), rnd(), rnd()], { speed: Math.max(1, 7 - k) }, []));
    await gaSleep(ms);
  }
  picked.forEach((w, k) => g.winners.push({ p: gr.idx[k], u: w.u, n: w.n, fake: !!w.fake, at: Date.now() }));
  await gaPatch(g, gaBatchMessage(g, gr, [], { hit: true }, picked));
  await gaSleep(2600);
  return picked;
}

async function gaMentionPost(g, users, head, tail) {
  for (let k = 0; k < users.length; k += 50) {
    const part = users.slice(k, k + 50);
    await discordApi(`/channels/${g.ch}/messages`, "POST", {
      content: `${head} ${part.map((u) => `<@${u}>`).join(" ")}\n${tail}`,
      allowed_mentions: { users: part },
      message_reference: { message_id: g.msg, fail_if_not_exists: false },
    }).catch((err) => console.error("giveaway ping:", err.message.slice(0, 160)));
  }
}

async function gaMakeKeys(g, list) {
  const tiers = await getTiers(true).catch(() => []);
  for (const w of list) {
    if (w.key || w.fake) continue;
    const tier = tiers.find((t) => t.id === g.prizes[w.p].tier) || { id: g.prizes[w.p].tier, hours: null };
    try {
      const [k] = await createKeys(tier, 1, { source: "promo", note: `giveaway ${g.id} #${w.p + 1} -> ${w.fake ? "demo" : w.u}`.slice(0, 200) });
      w.key = k.key;
    } catch (err) {
      w.keyErr = String(err.message).slice(0, 120);
      console.error("giveaway key:", err.message);
    }
  }
}

function gaAdminMessage(g) {
  const st = g.status === "wait" ? `⏳ รอเปิดกล่อง <t:${Math.floor(g.start / 1000)}:R> (<t:${Math.floor(g.start / 1000)}:T>)` : g.status === "live" ? `⚡ เปิดอยู่ · ได้แล้ว ${g.winners.filter((w) => !w.gone).length}/${g.prizes.length} · ปิด <t:${Math.floor(g.ends / 1000)}:R>` : g.status === "open" ? `🟢 เปิดอยู่ · จบ <t:${Math.floor(g.ends / 1000)}:R>` : g.status === "drawing" ? "🎰 กำลังสุ่ม…" : g.status === "cancelled" ? "❌ ยกเลิกแล้ว" : "🏁 จบแล้ว";
  const comps = [
    text(`-# 🎛️ แผงแอดมิน · เห็นเฉพาะห้องนี้\n## ${g.kind === "drop" ? "⚡" : g.kind === "quiz" ? "🧠" : "🎉"} ${g.title}\n${st}${g.kind === "drop" ? "" : g.kind === "quiz" ? ` · ✍️ ตอบแล้ว ${g.entrants.length} คน · ✅ ${g.winners.filter((w) => !w.gone).length}/${g.prizes.length}` : ` · 👥 ${g.entrants.length} คน`} · 🆔 \`${g.id}\`\n-# [ไปที่การ์ดกิจกรรม](https://discord.com/channels/${g.guild}/${g.ch}/${g.msg})${g.kind === "quiz" ? `\n🔐 เฉลย: ||${g.answers.join(" · ")}||` : ""}`),
    line(true),
  ];
  if (g.status === "done" && g.prizes.length > GA_BIG) {
    const ws = g.winners.filter((w) => !w.gone).sort((a, b) => a.p - b.p);
    const sent = ws.filter((w) => w.sent).length;
    comps.push(text(`### 🔑 ผู้ชนะ ${ws.length} คน · ✅ ส่งคีย์แล้ว ${sent}/${ws.filter((w) => !w.fake).length}\n-# รายชื่อผู้ชนะ ↔ คีย์ ส่งเป็นข้อความแยกด้านล่างแผงนี้ · เลือกชื่อในเมนูเพื่อติ๊ก/ยกเลิกติ๊ก "ส่งแล้ว"`));
    for (let k = 0; k < ws.length && k < 100; k += 25) {
      const part = ws.slice(k, k + 25);
      comps.push(
        row({
          type: 3,
          custom_id: `zh:ga:sel:${g.id}:${k}`,
          placeholder: `ติ๊กส่งแล้ว · อันดับ #${part[0].p + 1}–#${part[part.length - 1].p + 1}`,
          min_values: 1,
          max_values: part.length,
          options: part.map((w) => ({
            label: `#${w.p + 1} ${w.n || w.u}`.slice(0, 100),
            value: String(w.p),
            description: `${w.sent ? "✅ ส่งแล้ว" : "⬜ ยังไม่ส่ง"} · คีย์ ${GA_TIER_TH[g.prizes[w.p].tier] || ""}${w.fake ? " · ผู้เล่นปลอม" : ""}`.slice(0, 100),
          })),
        })
      );
    }
    if (!g.kind || g.kind === "giveaway") comps.push(row(btn("สุ่มใหม่บางรางวัล", "🔁", 1, `zh:ga:rr:${g.id}`), btn("รายชื่อผู้เข้าร่วม", "👥", 2, `zh:ga:list:${g.id}`)));
  } else if (g.status === "done") {
    const ws = g.winners.filter((w) => !w.gone).sort((a, b) => a.p - b.p);
    const rows = ws.map((w) => {
      const p = g.prizes[w.p];
      const who = w.fake ? `🧪 ${gaEsc(w.n)} (ผู้เล่นปลอม)` : `<@${w.u}> · ${gaEsc(w.n)}`;
      const key = w.fake ? "— (ผู้เล่นปลอม ไม่เจนคีย์)" : w.key ? `\`${w.key}\`` : `⚠️ เจนคีย์ไม่สำเร็จ${w.keyErr ? ` (${w.keyErr})` : ""}`;
      return `${w.sent ? "✅" : "⬜"} **#${w.p + 1}** ${gaPrizeLabel(p, w.p)} · คีย์ ${GA_TIER_TH[p.tier]}\n└ ${who}\n└ 🔑 ${key}`;
    });
    comps.push(text(`### 🔑 ผู้ชนะ ↔ คีย์ (ยังไม่ผูกกับใคร)\n${rows.join("\n") || "ไม่มีผู้ชนะ"}\n-# กด #เลข เพื่อติ๊กว่าส่งคีย์ให้แล้ว · ผู้ชนะเอาคีย์ไปผูกเองด้วย /redeem หรือใส่ในสคริปต์`));
    for (let k = 0; k < ws.length; k += 5) comps.push(row(...ws.slice(k, k + 5).map((w) => btn(`#${w.p + 1} ${w.sent ? "ส่งแล้ว" : "ยังไม่ส่ง"}`, w.sent ? "✅" : "📨", w.sent ? 3 : 2, `zh:ga:sent:${g.id}:${w.p}`))));
    if (!g.kind || g.kind === "giveaway") comps.push(row(btn("สุ่มใหม่บางรางวัล", "🔁", 1, `zh:ga:rr:${g.id}`), btn("รายชื่อผู้เข้าร่วม", "👥", 2, `zh:ga:list:${g.id}`)));
  } else if (g.status === "wait") {
    comps.push(row(btn("เปิดกล่องเลยตอนนี้", "⚡", 1, `zh:ga:open:${g.id}`), btn("ยกเลิกกิจกรรม", "❌", 4, `zh:ga:cx:${g.id}`)));
  } else if (g.status === "live") {
    comps.push(row(btn("ปิดกล่องเลยตอนนี้", "⏹️", 1, `zh:ga:end:${g.id}`)));
  } else if (g.status === "open") {
    comps.push(row(btn("จบเลยตอนนี้", "⏹️", 1, `zh:ga:end:${g.id}`), btn("ยกเลิกกิจกรรม", "❌", 4, `zh:ga:cx:${g.id}`), btn("รายชื่อผู้เข้าร่วม", "👥", 2, `zh:ga:list:${g.id}`)));
  }
  return { flags: 1 << 15, components: [{ type: 17, accent_color: g.status === "done" ? 0x22c55e : GA_COLOR, components: comps }] };
}

function gaKeyLine(g, w) {
  const p = g.prizes[w.p];
  const key = w.fake ? "— (ผู้เล่นปลอม)" : w.key ? `\`${w.key}\`` : `⚠️ เจนคีย์ไม่สำเร็จ${w.keyErr ? ` (${w.keyErr})` : ""}`;
  return `**#${w.p + 1}** ${GA_TIER_EMOJI[p.tier] || "🎁"} ${GA_TIER_TH[p.tier] || p.tier} · ${w.fake ? gaEsc(w.n) : `<@${w.u}> (${gaEsc(w.n)})`} · 🔑 ${key}`;
}
async function gaPostKeyList(g) {
  if (g.keysPosted || g.status !== "done" || g.prizes.length <= GA_BIG || !g.adminCh) return;
  g.keysPosted = true;
  gaDirty = true;
  const lines = g.winners.filter((w) => !w.gone).sort((a, b) => a.p - b.p).map((w) => gaKeyLine(g, w));
  let buf = `🔑 **${g.title}** · ผู้ชนะ ↔ คีย์ (ยังไม่ผูกกับใคร)`;
  for (const l of lines) {
    if (buf.length + l.length + 1 > 1900) {
      await discordApi(`/channels/${g.adminCh}/messages`, "POST", { content: buf, allowed_mentions: { parse: [] } }).catch((err) => console.error("giveaway keys:", err.message.slice(0, 160)));
      buf = "";
    }
    buf += (buf ? "\n" : "") + l;
  }
  if (buf) await discordApi(`/channels/${g.adminCh}/messages`, "POST", { content: buf, allowed_mentions: { parse: [] } }).catch((err) => console.error("giveaway keys:", err.message.slice(0, 160)));
}
async function gaPostAdmin(g) {
  const msg = gaAdminMessage(g);
  try {
    if (g.adminMsg) {
      await discordApi(`/channels/${g.adminCh}/messages/${g.adminMsg}`, "PATCH", { components: msg.components, allowed_mentions: { parse: [] } });
      await gaPostKeyList(g);
      return;
    }
    let ch = g.adminCh;
    if (!ch) {
      const dm = await discordApi("/users/@me/channels", "POST", { recipient_id: g.by });
      ch = dm.id;
    }
    const posted = await discordApi(`/channels/${ch}/messages`, "POST", { ...msg, allowed_mentions: { parse: [] } });
    g.adminCh = ch;
    g.adminMsg = posted.id;
    gaDirty = true;
    await gaPostKeyList(g);
  } catch (err) {
    console.error("giveaway admin post:", err.message.slice(0, 200));
  }
}

async function gaDraw(g) {
  if (gaDrawing.has(g.id)) return;
  gaDrawing.add(g.id);
  try {
    g.status = "drawing";
    g.winners = g.winners.filter((w) => w.gone);
    gaDirty = true;
    await saveGa().catch(() => {});
    gaPostAdmin(g).catch(() => {});
    let first = true;
    if (g.prizes.length > GA_BIG) {
      for (const gr of gaGroups(g).reverse()) {
        if (!gaPickPool(g).length) break;
        await gaSpinBatch(g, gr, first);
        first = false;
      }
    } else {
      for (let i = g.prizes.length - 1; i >= 0; i--) {
        if (!gaPickPool(g).length) break;
        await gaSpin(g, i, first);
        first = false;
      }
    }
    g.status = "done";
    g.doneAt = Date.now();
    await gaMakeKeys(g, g.winners.filter((w) => !w.gone));
    gaDirty = true;
    await saveGa().catch(() => {});
    await gaPatch(g, gaDoneMessage(g));
    const real = g.winners.filter((w) => !w.gone && !w.fake).sort((a, b) => a.p - b.p);
    if (real.length) await gaMentionPost(g, real.map((w) => w.u), "🎉 ยินดีด้วย", `คุณได้รับรางวัลจาก **${g.title}** 📩 เปิดทิกเก็ตเพื่อรับรางวัลได้เลย${g.ticket ? ` <#${g.ticket}>` : ""}`);
    await gaPostAdmin(g);
  } catch (err) {
    console.error("giveaway draw failed:", g.id, err.message.slice(0, 200));
    if (g.status === "drawing") g.status = "open";
    g.ends = Date.now() + 60e3;
    gaDirty = true;
  } finally {
    gaDrawing.delete(g.id);
  }
}

async function gaTick() {
  if (!DISCORD_BOT_TOKEN || !SUPABASE_URL) return;
  await loadGa();
  const now = Date.now();
  for (const g of gaState.list) {
    if (g.kind === "quiz") {
      if (g.status === "open" && g.ends <= now) quizFinish(g);
      else if (g.status === "open" && g.hint && !g.hintShown && quizHintAt(g) <= now) {
        g.hintShown = true;
        gaDirty = true;
        gaCardDirty.add(g.id);
      }
      continue;
    }
    if (g.kind === "drop") {
      if (g.status === "wait" && g.start <= now) dropOpen(g);
      else if (g.status === "live" && g.ends <= now) dropFinish(g);
      continue;
    }
    if ((g.status === "open" && g.ends <= now) || (g.status === "drawing" && !gaDrawing.has(g.id))) gaDraw(g);
  }
  for (const id of [...gaCardDirty]) {
    gaCardDirty.delete(id);
    const g = gaById(id);
    if (g && (g.status === "open" || g.status === "live")) await gaPatch(g, gaOpenMessage(g)).catch((err) => console.error("giveaway card:", err.message.slice(0, 160)));
  }
  if (gaDirty) await saveGa().catch((err) => console.error("giveaway save:", err.message));
}

function gaListText(g) {
  const shown = g.entrants.slice(0, 150).map((e, i) => `${i + 1}. ${gaEsc(e.n)}${e.fake ? " 🧪" : ""}`);
  return `### 👥 ผู้เข้าร่วม ${g.entrants.length} คน · ${g.title}\n${shown.join("\n") || "ยังไม่มีใครเข้าร่วม"}${g.entrants.length > 150 ? `\n…และอีก ${g.entrants.length - 150} คน` : ""}`.slice(0, 3900);
}

// ───────────── /drop: key drop (first N clicks win) — shares state, admin panel and keys with /giveaway ─────────────
// wait (box coming, countdown) → live (⚡ grab button) → done (all prizes taken, or the time limit ran out)
const DROP_COLOR = 0x06b6d4;
const dropCardAt = new Map();

function dropTakeText(g) {
  const ws = g.winners.filter((w) => !w.gone);
  if (!ws.length || !g.openedAt) return "";
  const s = (Math.max(...ws.map((w) => w.at)) - g.openedAt) / 1000;
  return s < 60 ? `${s.toFixed(1)} วินาที` : fmtHours(s / 3600);
}

function dropCard(g) {
  const n = g.prizes.length;
  const got = g.winners.filter((w) => !w.gone);
  const left = n - got.length;
  const comps = [...gaHeader(g, g.status === "wait" ? "📦 ZERO HUB KEY DROP · กล่องคีย์กำลังมา" : "⚡ ZERO HUB KEY DROP · กล่องเปิดแล้ว!"), ...gaImage(g), line(true), gaPrizeBlock(g), line()];
  if (g.status === "wait") {
    const at = Math.floor(g.start / 1000);
    const when = g.window ? `🎲 เวลาเปิดสุ่ม อยู่ระหว่าง <t:${Math.floor(g.winFrom / 1000)}:t> – <t:${Math.floor(g.winTo / 1000)}:t>\n-# ไม่บอกเวลาแน่นอน คอยดูห้องนี้ไว้!` : `⏰ **กล่องเปิด** <t:${at}:R> · <t:${at}:t>`;
    comps.push(text(`${when}\n-# 🏃 คนที่กด ⚡ ชิงเลย ทัน ${n} คนแรกได้รางวัล · คนละ 1 สิทธิ์${gaRules(g)}`));
    comps.push(row({ type: 2, style: 2, label: "ยังไม่เปิด", emoji: { name: "⏳" }, custom_id: `zh:ga:grab:${g.id}`, disabled: true }));
  } else {
    const bar = "🟩".repeat(got.length) + "⬛".repeat(left);
    const list = got
      .sort((a, b) => a.p - b.p)
      .map((w) => `${gaPrizeLabel(g.prizes[w.p], w.p)} — ${w.fake ? `**${gaEsc(w.n)}**` : `<@${w.u}>`} · \`${((w.at - g.openedAt) / 1000).toFixed(1)}s\``);
    comps.push(text(`## ⚡ ชิงเลย! เหลือ ${left}/${n}\n${bar.length <= 40 * 2 ? bar : ""}\n-# ปิดกล่อง <t:${Math.floor(g.ends / 1000)}:R> ถ้ายังไม่หมด${gaRules(g)}`));
    if (list.length) comps.push(text(`### 🏆 ได้แล้ว\n${n > GA_BIG ? gaWinnerLines(g).join("\n") : list.join("\n")}`));
    comps.push(row(btn("ชิงเลย!", "⚡", 3, `zh:ga:grab:${g.id}`)));
  }
  comps.push(gaFoot(g));
  return { flags: 1 << 15, components: [{ type: 17, accent_color: g.status === "wait" ? DROP_COLOR : 0xfacc15, components: comps }] };
}

async function dropOpen(g) {
  if (g.status !== "wait") return;
  g.status = "live";
  g.openedAt = Date.now();
  g.ends = g.openedAt + (g.limit || 30 * 60e3);
  gaDirty = true;
  await gaPatch(g, dropCard(g)).catch((err) => console.error("drop open card:", err.message.slice(0, 160)));
  discordApi(`/channels/${g.ch}/messages`, "POST", {
    content: `${g.ping ? `<@&${g.ping}> ` : ""}⚡ **กล่องคีย์เปิดแล้ว!** รีบกด ⚡ ชิงเลย ที่การ์ดด้านบน มีแค่ ${g.prizes.length} รางวัล!`,
    allowed_mentions: g.ping ? { roles: [g.ping] } : { parse: [] },
    message_reference: { message_id: g.msg, fail_if_not_exists: false },
  })
    .then((m) => (g.openPing = m && m.id))
    .catch(() => {});
  gaPostAdmin(g).catch(() => {});
  // test mode: fake players grab at random moments
  for (let k = 0; k < (g.demo || 0); k++) {
    setTimeout(() => {
      if (g.status !== "live" || g.winners.filter((w) => !w.gone).length >= g.prizes.length) return;
      g.winners.push({ p: g.winners.filter((w) => !w.gone).length, u: `demo${k + 1}`, n: `ผู้เล่นทดสอบ ${String(k + 1).padStart(2, "0")}`, fake: true, at: Date.now() });
      gaDirty = true;
      if (g.winners.filter((w) => !w.gone).length >= g.prizes.length) dropFinish(g);
      else gaCardDirty.add(g.id);
    }, 1500 + crypto.randomInt(9000));
  }
}

async function dropFinish(g) {
  if (g.status !== "live" || gaDrawing.has(g.id)) return;
  gaDrawing.add(g.id);
  try {
    g.status = "done";
    g.doneAt = Date.now();
    gaDirty = true;
    await gaMakeKeys(g, g.winners.filter((w) => !w.gone));
    await saveGa().catch(() => {});
    await gaPatch(g, gaDoneMessage(g)).catch((err) => console.error("drop done card:", err.message.slice(0, 160)));
    if (g.openPing) discordApi(`/channels/${g.ch}/messages/${g.openPing}`, "DELETE").catch(() => {});
    const real = g.winners.filter((w) => !w.gone && !w.fake).sort((a, b) => a.p - b.p);
    if (real.length) await gaMentionPost(g, real.map((w) => w.u), "⚡ ไวมาก!", `คุณชิงรางวัลจาก **${g.title}** ได้ 📩 เปิดทิกเก็ตเพื่อรับรางวัลได้เลย${g.ticket ? ` <#${g.ticket}>` : ""}`);
    await gaPostAdmin(g);
  } finally {
    gaDrawing.delete(g.id);
  }
}

function dropGrab(res, body, g) {
  const user = (body.member && body.member.user) || body.user || {};
  const uid = user.id;
  if (g.status === "wait") return send(res, 200, { type: 4, data: { flags: 64, content: "⏳ กล่องยังไม่เปิด รอแป๊บ!" } });
  if (g.status !== "live") return send(res, 200, { type: 4, data: { flags: 64, content: "😢 หมดแล้ว! ช้าไปนิดเดียว ไว้รอบหน้านะ" } });
  const mine = g.winners.find((w) => w.u === uid && !w.gone);
  if (mine) return send(res, 200, { type: 4, data: { flags: 64, content: `✅ คุณชิงได้แล้ว: ${gaPrizeLabel(g.prizes[mine.p], mine.p)} · 📩 เปิดทิกเก็ตรับรางวัลได้เลย` } });
  if (g.role && !((body.member && body.member.roles) || []).includes(g.role)) return send(res, 200, { type: 4, data: { flags: 64, content: `❌ ต้องมียศ <@&${g.role}> ก่อนถึงจะชิงได้` } });
  if (g.minAge && gaAccountAgeDays(uid) < g.minAge) return send(res, 200, { type: 4, data: { flags: 64, content: `❌ บัญชี Discord ต้องมีอายุ ${g.minAge} วันขึ้นไป` } });
  const taken = g.winners.filter((w) => !w.gone).length;
  if (taken >= g.prizes.length) return send(res, 200, { type: 4, data: { flags: 64, content: "😢 หมดแล้ว! ช้าไปนิดเดียว ไว้รอบหน้านะ" } });
  const w = { p: taken, u: uid, n: gaNameOf(body.member, body.user), at: Date.now() };
  g.winners.push(w);
  gaDirty = true;
  const sec = ((w.at - g.openedAt) / 1000).toFixed(1);
  send(res, 200, {
    type: 4,
    data: { flags: 64, content: `⚡ **ชิงได้!** คุณได้ ${gaPrizeLabel(g.prizes[w.p], w.p)} (คีย์ ${GA_TIER_TH[g.prizes[w.p].tier]}) ใน ${sec} วินาที\n📩 เปิดทิกเก็ตเพื่อรับรางวัลได้เลย${g.ticket ? ` <#${g.ticket}>` : ""}` },
  });
  if (taken + 1 >= g.prizes.length) return dropFinish(g);
  // card refresh: right away if the last one was > 1.2 s ago, otherwise on the next tick
  if (Date.now() - (dropCardAt.get(g.id) || 0) > 1200) {
    dropCardAt.set(g.id, Date.now());
    gaPatch(g, dropCard(g)).catch(() => gaCardDirty.add(g.id));
  } else gaCardDirty.add(g.id);
}

// ───────────── /quiz: answer the question — the first N correct answers win (shares state, admin panel and keys) ─────────────
// open (✍️ answer button → private modal, wrong = 10 s cooldown, hint after half the time) → done (all prizes taken or time up → reveal)
const QUIZ_COLOR = 0x8b5cf6;
const quizCd = new Map();
const quizCardAt = new Map();
const quizNorm = (s) => String(s || "").normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]/gu, "");
const quizHintAt = (g) => g.created + (g.ends - g.created) / 2;
const quizSec = (g, w) => {
  const s = (w.at - g.created) / 1000;
  return s < 60 ? `${s.toFixed(1)}s` : `${Math.floor(s / 60)}m${String(Math.round(s % 60)).padStart(2, "0")}s`;
};

function quizCard(g) {
  const n = g.prizes.length;
  const got = g.winners.filter((w) => !w.gone).sort((a, b) => a.p - b.p);
  const end = Math.floor(g.ends / 1000);
  const comps = [...gaHeader(g, "🧠 ZERO HUB QUIZ · ตอบคำถามชิงคีย์"), ...gaImage(g), line(true), text(`## ❓ ${g.q}`)];
  if (g.hint) comps.push(text(g.hintShown ? `💡 **คำใบ้:** ${g.hint}` : `-# 💡 คำใบ้จะโผล่ <t:${Math.floor(quizHintAt(g) / 1000)}:R>`));
  comps.push(line(), gaPrizeBlock(g), line());
  comps.push(
    text(
      `⏰ **หมดเวลา** <t:${end}:R> · <t:${end}:t>\n✅ ตอบถูกแล้ว **${got.length}/${n}** · ✍️ มีคนตอบ ${g.entrants.length} คน\n-# 🏃 ตอบถูก ${n} คนแรกได้รางวัล · ตอบผิดรอ 10 วินาทีแล้วตอบใหม่ได้ · ไม่สนตัวพิมพ์เล็ก/ใหญ่และช่องว่าง${gaRules(g)}`
    )
  );
  if (got.length && n > GA_BIG) comps.push(text(`### 🏆 ตอบถูกแล้ว\n${gaWinnerLines(g).join("\n")}`));
  else if (got.length) comps.push(text(`### 🏆 ตอบถูกแล้ว\n${got.map((w) => `${gaPrizeLabel(g.prizes[w.p], w.p)} — ${w.fake ? `**${gaEsc(w.n)}**` : `<@${w.u}>`} · \`${quizSec(g, w)}\``).join("\n")}`));
  comps.push(row(btn("ตอบคำถาม", "✍️", 1, `zh:ga:ans:${g.id}`)));
  comps.push(gaFoot(g));
  return { flags: 1 << 15, components: [{ type: 17, accent_color: QUIZ_COLOR, components: comps }] };
}

async function quizFinish(g) {
  if (g.status !== "open" || gaDrawing.has(g.id)) return;
  gaDrawing.add(g.id);
  try {
    g.status = "done";
    g.doneAt = Date.now();
    gaDirty = true;
    await gaMakeKeys(g, g.winners.filter((w) => !w.gone));
    await saveGa().catch(() => {});
    await gaPatch(g, gaDoneMessage(g)).catch((err) => console.error("quiz done card:", err.message.slice(0, 160)));
    const real = g.winners.filter((w) => !w.gone && !w.fake).sort((a, b) => a.p - b.p);
    if (real.length) await gaMentionPost(g, real.map((w) => w.u), "🧠 เก่งมาก!", `คุณตอบถูกและได้รางวัลจาก **${g.title}** 📩 เปิดทิกเก็ตเพื่อรับรางวัลได้เลย${g.ticket ? ` <#${g.ticket}>` : ""}`);
    await gaPostAdmin(g);
  } finally {
    gaDrawing.delete(g.id);
  }
}

// null = may answer now, otherwise the reason (shown only to that user)
function quizBlock(body, g) {
  const uid = ((body.member && body.member.user) || body.user || {}).id;
  if (g.status !== "open") return g.winners.filter((w) => !w.gone).length >= g.prizes.length ? "😢 รางวัลหมดแล้ว! มีคนตอบถูกครบแล้ว ไว้รอบหน้านะ" : "⏰ หมดเวลาตอบแล้ว ไว้รอบหน้านะ";
  const mine = g.winners.find((w) => w.u === uid && !w.gone);
  if (mine) return `✅ คุณตอบถูกไปแล้ว: ${gaPrizeLabel(g.prizes[mine.p], mine.p)} · 📩 เปิดทิกเก็ตรับรางวัลได้เลย`;
  if (g.winners.filter((w) => !w.gone).length >= g.prizes.length) return "😢 รางวัลหมดแล้ว! ไว้รอบหน้านะ";
  if (g.role && !((body.member && body.member.roles) || []).includes(g.role)) return `❌ ต้องมียศ <@&${g.role}> ก่อนถึงจะตอบได้`;
  if (g.minAge && gaAccountAgeDays(uid) < g.minAge) return `❌ บัญชี Discord ต้องมีอายุ ${g.minAge} วันขึ้นไป`;
  const wait = (quizCd.get(`${g.id}:${uid}`) || 0) - Date.now();
  if (wait > 0) return `⏳ ตอบผิดไปแล้ว รออีก ${Math.ceil(wait / 1000)} วินาทีค่อยตอบใหม่`;
  return null;
}

function quizAsk(res, body, g) {
  const why = quizBlock(body, g);
  if (why) return send(res, 200, { type: 4, data: { flags: 64, content: why } });
  send(res, 200, {
    type: 9,
    data: {
      custom_id: `zh:gaq:${g.id}`,
      title: "✍️ ตอบคำถาม",
      components: [row({ type: 4, custom_id: "a", label: "คำตอบของคุณ (คนอื่นไม่เห็น)", style: 1, required: true, max_length: 200, placeholder: String(g.q).replace(/[*_`~#>|]/g, "").slice(0, 100) })],
    },
  });
}

async function handleQuizAnswer(res, body, id) {
  await loadGa().catch(() => {});
  const g = gaById(id);
  if (!g || g.kind !== "quiz") return send(res, 200, { type: 4, data: { flags: 64, content: "ไม่พบกิจกรรมนี้แล้ว" } });
  const why = quizBlock(body, g);
  if (why) return send(res, 200, { type: 4, data: { flags: 64, content: why } });
  const uid = ((body.member && body.member.user) || body.user || {}).id;
  const a = String(modalValues(body).a || "").trim();
  if (!g.entrants.some((e) => e.u === uid)) g.entrants.push({ u: uid, n: gaNameOf(body.member, body.user) });
  g.tries = (g.tries || 0) + 1;
  gaDirty = true;
  const na = quizNorm(a);
  const ok = !!na && g.answers.some((x) => quizNorm(x) === na);
  if (!ok) {
    quizCd.set(`${g.id}:${uid}`, Date.now() + 10e3);
    gaCardDirty.add(g.id);
    return send(res, 200, { type: 4, data: { flags: 64, content: `❌ **ยังไม่ถูก** ลองใหม่ได้ในอีก 10 วินาที\n-# คำตอบของคุณ: ${gaEsc(a.slice(0, 100))}` } });
  }
  const taken = g.winners.filter((w) => !w.gone).length;
  const w = { p: taken, u: uid, n: gaNameOf(body.member, body.user), at: Date.now() };
  g.winners.push(w);
  send(res, 200, {
    type: 4,
    data: { flags: 64, content: `🎉 **ถูกต้อง!** คุณตอบถูกเป็นคนที่ ${taken + 1} ได้ ${gaPrizeLabel(g.prizes[w.p], w.p)} (คีย์ ${GA_TIER_TH[g.prizes[w.p].tier]})\n📩 เปิดทิกเก็ตเพื่อรับรางวัลได้เลย${g.ticket ? ` <#${g.ticket}>` : ""}` },
  });
  if (taken + 1 >= g.prizes.length) return quizFinish(g);
  if (Date.now() - (quizCardAt.get(g.id) || 0) > 1200) {
    quizCardAt.set(g.id, Date.now());
    gaPatch(g, quizCard(g)).catch(() => gaCardDirty.add(g.id));
  } else gaCardDirty.add(g.id);
}

// test mode: fake players answer correctly at random moments (they get no keys)
function quizDemo(g) {
  for (let k = 0; k < (g.demo || 0); k++) {
    setTimeout(() => {
      const taken = g.winners.filter((w) => !w.gone).length;
      if (g.status !== "open" || taken >= g.prizes.length) return;
      const n = `ผู้เล่นทดสอบ ${String(k + 1).padStart(2, "0")}`;
      g.entrants.push({ u: `demo${k + 1}`, n, fake: true });
      g.winners.push({ p: taken, u: `demo${k + 1}`, n, fake: true, at: Date.now() });
      gaDirty = true;
      if (taken + 1 >= g.prizes.length) quizFinish(g);
      else gaCardDirty.add(g.id);
    }, 3000 + crypto.randomInt(22000));
  }
}

const GA_PRIZE_FIELDS = [
  { id: "lifetime", name: "คีย์ถาวร", label: "♾️ คีย์ถาวร · กี่รางวัล (ไม่แจกเว้นว่าง)" },
  { id: "7d", name: "คีย์ 7 วัน", label: "👑 คีย์ 7 วัน · กี่รางวัล" },
  { id: "3d", name: "คีย์ 3 วัน", label: "🔥 คีย์ 3 วัน · กี่รางวัล" },
  { id: "24h", name: "คีย์ 24 ชม.", label: "⚡ คีย์ 24 ชม. · กี่รางวัล" },
];
async function handleGaCommand(res, body) {
  if (!discordIsAdmin(body.member)) return send(res, 200, { type: 4, data: { flags: 64, content: "คำสั่งนี้สำหรับแอดมินเท่านั้น" } });
  if (!body.guild_id) return send(res, 200, { type: 4, data: { flags: 64, content: "ใช้ในเซิร์ฟเวอร์เท่านั้น" } });
  const o = optionsOf(body.data);
  const resolved = (body.data && body.data.resolved) || {};
  const kind = body.data.name === "drop" ? "drop" : body.data.name === "quiz" ? "quiz" : "giveaway";
  let ms = 0;
  let delay = 0;
  let windowMs = 0;
  let limit = 0;
  let answers = [];
  if (kind === "drop") {
    const st = String(o.start || "now").trim().toLowerCase();
    delay = /^(now|ตอนนี้|เลย|0)$/.test(st) ? 0 : gaParseDuration(st);
    windowMs = o.random ? gaParseDuration(o.random) : 0;
    limit = o.limit ? gaParseDuration(o.limit) : 30 * 60e3;
    if ((st && !/^(now|ตอนนี้|เลย|0)$/.test(st) && !delay) || delay > 7 * 864e5) return send(res, 200, { type: 4, data: { flags: 64, content: "เวลาเริ่มไม่ถูกต้อง ใส่ `now` หรือ `10m` `2h` `1d` (ไม่เกิน 7 วัน)" } });
    if ((o.random && !windowMs) || windowMs > 7 * 864e5) return send(res, 200, { type: 4, data: { flags: 64, content: "ช่วงสุ่มเวลาไม่ถูกต้อง ใส่แบบ `30m` `2h` (ไม่เกิน 7 วัน)" } });
    if (!limit || limit < 30e3 || limit > 864e5) return send(res, 200, { type: 4, data: { flags: 64, content: "เวลาปิดกล่องไม่ถูกต้อง ใส่แบบ `5m` `30m` `2h` (30 วินาที – 1 วัน)" } });
  } else if (kind === "quiz") {
    ms = o.duration ? gaParseDuration(o.duration) : 10 * 60e3;
    if (!ms || ms < 30e3 || ms > 864e5) return send(res, 200, { type: 4, data: { flags: 64, content: "เวลาไม่ถูกต้อง ใส่แบบ `5m` `10m` `1h` (30 วินาที – 1 วัน)" } });
    answers = String(o.answer || "").split("|").map((x) => x.trim().slice(0, 100)).filter((x) => quizNorm(x)).slice(0, 10);
    if (!answers.length) return send(res, 200, { type: 4, data: { flags: 64, content: "ยังไม่ได้ใส่คำตอบที่ถูก (ถ้ามีหลายแบบคั่นด้วย | เช่น `ดาบ|sword`)" } });
    if (!String(o.question || "").trim()) return send(res, 200, { type: 4, data: { flags: 64, content: "ยังไม่ได้ใส่คำถาม" } });
  } else {
    ms = gaParseDuration(o.duration);
    if (!ms || ms < 30e3 || ms > 30 * 864e5) return send(res, 200, { type: 4, data: { flags: 64, content: "เวลาไม่ถูกต้อง ใส่แบบ `30m` `2h` `1d` `1d12h` (30 วินาที – 30 วัน)" } });
  }
  let image = null;
  if (o.image) {
    const a = resolved.attachments && resolved.attachments[o.image];
    if (!a || !/^image\//.test(a.content_type || "")) return send(res, 200, { type: 4, data: { flags: 64, content: "ไฟล์รูปต้องเป็นรูปภาพ (png / jpg / gif / webp)" } });
    if (a.size > 10 * 1024 * 1024) return send(res, 200, { type: 4, data: { flags: 64, content: "รูปใหญ่เกิน 10 MB" } });
    image = { url: a.url, name: String(a.filename || "giveaway.png").replace(/[^\w.-]/g, "_"), type: a.content_type };
  }
  await loadGa().catch(() => {});
  const pref = (gaState && gaState.prefs[body.guild_id]) || {};
  const id = crypto.randomBytes(4).toString("hex");
  gaDrafts.set(id, {
    at: Date.now(),
    guild: body.guild_id,
    by: (body.member && body.member.user && body.member.user.id) || "",
    title: String(o.title || (kind === "quiz" ? "ตอบคำถามชิงคีย์ Zero Hub" : "แจกคีย์ Zero Hub")).trim().slice(0, 100),
    q: String(o.question || "").trim().slice(0, 300),
    answers,
    hint: String(o.hint || "").trim().slice(0, 300),
    ms,
    kind,
    delay,
    windowMs,
    limit,
    ch: o.channel || body.channel_id,
    ticket: o.ticket || pref.ticket || "",
    adminCh: o.admin_channel || pref.adminCh || "",
    role: o.role || "",
    minAge: Math.max(0, Math.min(365, Number(o.min_age) || 0)),
    ping: o.ping || "",
    demo: Math.max(0, Math.min(50, Number(o.demo) || 0)),
    image,
  });
  send(res, 200, {
    type: 9,
    data: {
      custom_id: `zh:gam:${id}`,
      title: `🎁 ใส่จำนวนรางวัล (รวมไม่เกิน ${GA_MAX})`,
      components: [
        ...GA_PRIZE_FIELDS.map((t) => row({ type: 4, custom_id: `n_${t.id}`, label: t.label, style: 1, required: false, max_length: 2, placeholder: "0" })),
        row({ type: 4, custom_id: "desc", label: "ข้อความในการ์ด (ไม่ใส่ก็ได้)", style: 2, required: false, max_length: 800, placeholder: kind === "quiz" ? "ตอบถูกไวที่สุดได้รางวัลก่อน กด ✍️ ตอบคำถาม เลย!" : kind === "drop" ? "กล่องเปิดเมื่อไหร่ กด ⚡ ชิงเลย ให้ไวที่สุด!" : "กดปุ่ม 🎉 เข้าร่วม แล้วรอลุ้นตอนสุ่มสดได้เลย!" }),
      ],
    },
  });
}

async function handleGaModal(res, body, id) {
  const d = gaDrafts.get(id);
  if (!d) return send(res, 200, { type: 4, data: { flags: 64, content: "ฟอร์มหมดอายุ พิมพ์คำสั่งใหม่อีกครั้ง" } });
  const v = modalValues(body);
  // one box per package: how many prizes of it (best package first = prize #1)
  const prizes = [];
  const bad = [];
  for (const t of GA_PRIZE_FIELDS) {
    const raw = String(v[`n_${t.id}`] || "").trim();
    if (!raw) continue;
    const n = /^[0-9]{1,2}$/.test(raw) ? Number(raw) : NaN;
    if (!Number.isFinite(n)) bad.push(`${t.label}: "${raw}"`);
    else for (let i = 0; i < n; i++) prizes.push({ name: t.name, tier: t.id });
  }
  if (bad.length || !prizes.length || prizes.length > GA_MAX) {
    return send(res, 200, {
      type: 4,
      data: {
        flags: 64,
        content: bad.length
          ? `❌ ใส่ได้แค่ตัวเลข:\n${bad.map((b) => `- ${b}`).join("\n")}\nพิมพ์คำสั่งใหม่อีกครั้ง`
          : prizes.length > GA_MAX
          ? `❌ รวมได้ไม่เกิน ${GA_MAX} รางวัล (ใส่มา ${prizes.length}) พิมพ์คำสั่งใหม่อีกครั้ง`
          : "❌ ยังไม่ได้ใส่จำนวนรางวัล ใส่ตัวเลขอย่างน้อย 1 ช่อง แล้วพิมพ์คำสั่งใหม่อีกครั้ง",
      },
    });
  }
  return deferred(
    res,
    body,
    async () => {
      gaDrafts.delete(id);
      await loadGa();
      const g = {
        id,
        guild: d.guild,
        ch: d.ch,
        by: d.by,
        title: d.title,
        desc: String(v.desc || "").trim().slice(0, 800),
        prizes,
        ends: Date.now() + d.ms,
        created: Date.now(),
        ticket: d.ticket,
        adminCh: d.adminCh,
        role: d.role,
        minAge: d.minAge,
        demo: d.demo,
        status: "open",
        kind: d.kind,
        entrants: Array.from({ length: d.kind === "giveaway" ? d.demo : 0 }, (_, i) => ({ u: `demo${i + 1}`, n: `ผู้เล่นทดสอบ ${String(i + 1).padStart(2, "0")}`, fake: true })),
        winners: [],
        img: "",
      };
      if (d.kind === "drop") {
        const base = Date.now() + d.delay;
        g.status = "wait";
        g.start = base + (d.windowMs ? crypto.randomInt(Math.max(1, Math.floor(d.windowMs))) : 0);
        if (d.windowMs) Object.assign(g, { window: true, winFrom: base, winTo: base + d.windowMs });
        g.limit = d.limit;
        g.ends = g.start + d.limit;
        g.ping = d.ping;
      }
      if (d.kind === "quiz") Object.assign(g, { q: d.q, answers: d.answers, hint: d.hint, hintShown: false, tries: 0, ping: d.ping });
      const file = d.image ? await fetchImage(d.image) : null;
      if (file) g.img = file.name;
      const msg = gaOpenMessage(g);
      const payload = { ...msg, allowed_mentions: d.ping ? { roles: [d.ping] } : { parse: [] } };
      let posted;
      try {
        if (d.ping) {
          await discordApi(`/channels/${d.ch}/messages`, "POST", { content: `<@&${d.ping}> ${d.kind === "quiz" ? "🧠 **คำถามชิงคีย์มาแล้ว! ตอบถูกไวสุดได้รางวัล**" : d.kind === "drop" ? "📦 **กล่องคีย์กำลังมา! เตรียมนิ้วให้พร้อม**" : "🎉 **กิจกรรมแจกคีย์มาแล้ว!**"}`, allowed_mentions: { roles: [d.ping] } }).catch(() => {});
        }
        posted = file ? await discordPostFile(`/channels/${d.ch}/messages`, payload, file) : await discordApi(`/channels/${d.ch}/messages`, "POST", payload);
      } catch (err) {
        if (/discord 403/.test(err.message)) return { content: "โพสต์ไม่สำเร็จ ❌ บอทไม่มีสิทธิ์ส่งข้อความในห้องนั้น" };
        throw err;
      }
      g.msg = posted.id;
      gaState.list.push(g);
      gaState.prefs[d.guild] = { ticket: d.ticket || "", adminCh: d.adminCh || "" };
      gaDirty = true;
      await saveGa();
      await gaPostAdmin(g);
      await saveGa().catch(() => {});
      if (d.kind === "quiz") {
        quizDemo(g);
        return {
          content: `🧠 เริ่มตอบคำถามแล้ว · ${prizes.length} รางวัล · หมดเวลา <t:${Math.floor(g.ends / 1000)}:R>\n🔐 เฉลย: ||${g.answers.join(" · ")}||${g.hint ? `\n💡 คำใบ้โผล่ <t:${Math.floor(quizHintAt(g) / 1000)}:R>` : ""}\n-# แผงแอดมิน + คีย์ของผู้ชนะจะอยู่ที่ ${g.adminCh ? `<#${g.adminCh}>` : "DM ของคุณ"}${g.ticket ? "" : "\n⚠️ ยังไม่ได้ตั้งห้องทิกเก็ต (ตัวเลือก ticket)"}${d.demo ? `\n🧪 โหมดทดสอบ: ผู้เล่นปลอม ${d.demo} คนจะตอบถูกแข่งกับคุณใน 3–25 วินาที (ไม่เจนคีย์ให้)` : ""}`,
        };
      }
      if (d.kind === "drop") {
        if (!d.delay && !d.windowMs) dropOpen(g);
        return {
          content: `⚡ ตั้งกล่องคีย์แล้ว · ${prizes.length} รางวัล · ${d.delay || d.windowMs ? `เปิดจริง <t:${Math.floor(g.start / 1000)}:R> (<t:${Math.floor(g.start / 1000)}:T> · เห็นแค่คุณ)` : "เปิดเลยตอนนี้"}\n-# แผงแอดมิน + คีย์ของผู้ชนะจะอยู่ที่ ${g.adminCh ? `<#${g.adminCh}>` : "DM ของคุณ"}${g.ticket ? "" : "\n⚠️ ยังไม่ได้ตั้งห้องทิกเก็ต (ตัวเลือก ticket)"}${d.demo ? `\n🧪 โหมดทดสอบ: ผู้เล่นปลอม ${d.demo} คนจะกดชิงแข่งกับคุณ (ไม่เจนคีย์ให้)` : ""}`,
        };
      }
      return {
        content: `🎉 เริ่มกิจกรรมแล้ว · ${prizes.length} รางวัล · จบ <t:${Math.floor(g.ends / 1000)}:R>\n-# แผงแอดมิน + คีย์ของผู้ชนะจะอยู่ที่ ${g.adminCh ? `<#${g.adminCh}>` : "DM ของคุณ"}${g.ticket ? "" : "\n⚠️ ยังไม่ได้ตั้งห้องทิกเก็ต (ตัวเลือก ticket) การ์ดผลจะไม่มีปุ่มไปทิกเก็ต"}${d.demo ? `\n🧪 โหมดทดสอบ: เพิ่มผู้เล่นปลอม ${d.demo} คน (ผู้เล่นปลอมชนะได้ แต่ไม่เจนคีย์ให้)` : ""}`,
      };
    },
    "giveaway-create"
  );
}

async function handleGaButton(res, body, cid) {
  const [, , act, id, arg] = cid.split(":");
  await loadGa().catch(() => {});
  const g = gaById(id);
  if (!g) return send(res, 200, { type: 4, data: { flags: 64, content: "ไม่พบกิจกรรมนี้แล้ว" } });
  const user = (body.member && body.member.user) || body.user || {};
  const uid = user.id;
  if (act === "grab") return dropGrab(res, body, g);
  if (act === "ans") return quizAsk(res, body, g);
  if (act === "join") {
    if (g.status !== "open") return send(res, 200, { type: 4, data: { flags: 64, content: "กิจกรรมนี้ปิดรับแล้ว ⏰" } });
    if (g.entrants.some((e) => e.u === uid)) {
      return send(res, 200, {
        type: 4,
        data: { flags: 64, content: `✅ คุณเข้าร่วมอยู่แล้ว (คนที่ ${g.entrants.findIndex((e) => e.u === uid) + 1}) รอลุ้นตอนสุ่ม <t:${Math.floor(g.ends / 1000)}:R>`, components: [row(btn("ออกจากกิจกรรม", "🚪", 4, `zh:ga:leave:${g.id}`))] },
      });
    }
    if (g.role && !((body.member && body.member.roles) || []).includes(g.role)) return send(res, 200, { type: 4, data: { flags: 64, content: `❌ ต้องมียศ <@&${g.role}> ก่อนถึงจะเข้าร่วมได้` } });
    if (g.minAge && gaAccountAgeDays(uid) < g.minAge) return send(res, 200, { type: 4, data: { flags: 64, content: `❌ บัญชี Discord ต้องมีอายุ ${g.minAge} วันขึ้นไป` } });
    g.entrants.push({ u: uid, n: gaNameOf(body.member, body.user) });
    gaDirty = true;
    gaCardDirty.add(g.id);
    return send(res, 200, { type: 4, data: { flags: 64, content: `🎉 เข้าร่วมแล้ว! คุณคือคนที่ **${g.entrants.length}** · ลุ้นผล <t:${Math.floor(g.ends / 1000)}:R> ที่การ์ดนี้เลย` } });
  }
  if (act === "leave") {
    if (g.status !== "open") return send(res, 200, { type: 7, data: { content: "กิจกรรมปิดรับแล้ว ออกไม่ได้", components: [] } });
    g.entrants = g.entrants.filter((e) => e.u !== uid);
    gaDirty = true;
    gaCardDirty.add(g.id);
    return send(res, 200, { type: 7, data: { content: "🚪 ออกจากกิจกรรมแล้ว (กด 🎉 เข้าร่วม ใหม่ได้ถ้ายังไม่จบ)", components: [] } });
  }
  if (act === "list") return send(res, 200, { type: 4, data: { flags: 64 | (1 << 15), components: [text(gaListText(g))], allowed_mentions: { parse: [] } } });

  if (!discordIsAdmin(body.member) && !(g.by && uid === g.by)) return send(res, 200, { type: 4, data: { flags: 64, content: "ปุ่มนี้สำหรับแอดมินเท่านั้น 🔒" } });
  if (act === "open" && g.kind === "drop") {
    if (g.status !== "wait") return send(res, 200, { type: 4, data: { flags: 64, content: "กล่องนี้ไม่ได้รอเปิดอยู่แล้ว" } });
    send(res, 200, { type: 4, data: { flags: 64, content: "⚡ เปิดกล่องแล้ว!" } });
    g.start = Date.now();
    return dropOpen(g);
  }
  if (act === "end" && g.kind === "drop") {
    if (g.status !== "live") return send(res, 200, { type: 4, data: { flags: 64, content: "กล่องนี้ไม่ได้เปิดอยู่" } });
    send(res, 200, { type: 4, data: { flags: 64, content: "⏹️ ปิดกล่องแล้ว" } });
    return dropFinish(g);
  }
  if (act === "end" && g.kind === "quiz") {
    if (g.status !== "open") return send(res, 200, { type: 4, data: { flags: 64, content: "กิจกรรมนี้ไม่ได้เปิดอยู่แล้ว" } });
    send(res, 200, { type: 4, data: { flags: 64, content: "⏹️ จบคำถามแล้ว กำลังเฉลยที่การ์ด" } });
    return quizFinish(g);
  }
  if (act === "end") {
    if (g.status !== "open") return send(res, 200, { type: 4, data: { flags: 64, content: "กิจกรรมนี้ไม่ได้เปิดอยู่แล้ว" } });
    g.ends = Date.now();
    send(res, 200, { type: 4, data: { flags: 64, content: "⏹️ จบกิจกรรม กำลังเริ่มสุ่มที่การ์ด…" } });
    return gaDraw(g);
  }
  if (act === "cx") {
    if (g.status !== "open" && g.status !== "wait") return send(res, 200, { type: 4, data: { flags: 64, content: "กิจกรรมนี้ไม่ได้เปิดอยู่แล้ว" } });
    g.status = "cancelled";
    g.doneAt = Date.now();
    gaDirty = true;
    send(res, 200, { type: 7, data: { components: gaAdminMessage(g).components } });
    await gaPatch(g, {
      components: [{ type: 17, accent_color: 0x64748b, components: [...gaHeader(g, g.kind === "quiz" ? "❌ QUIZ ถูกยกเลิก" : g.kind === "drop" ? "❌ KEY DROP ถูกยกเลิก" : "❌ GIVEAWAY ถูกยกเลิก"), line(true), text("กิจกรรมนี้ถูกยกเลิกโดยแอดมิน ขออภัยในความไม่สะดวก 🙏"), gaFoot(g)] }],
    }).catch(() => {});
    return saveGa().catch(() => {});
  }
  if (act === "sel") {
    for (const v of (body.data && body.data.values) || []) {
      const w = g.winners.find((x) => x.p === Number(v) && !x.gone);
      if (w) w.sent = !w.sent;
    }
    gaDirty = true;
    send(res, 200, { type: 7, data: { components: gaAdminMessage(g).components } });
    return saveGa().catch(() => {});
  }
  if (act === "sent") {
    const w = g.winners.find((x) => x.p === Number(arg) && !x.gone);
    if (w) w.sent = !w.sent;
    gaDirty = true;
    send(res, 200, { type: 7, data: { components: gaAdminMessage(g).components } });
    return saveGa().catch(() => {});
  }
  if (act === "rr") {
    if (g.status !== "done") return send(res, 200, { type: 4, data: { flags: 64, content: "สุ่มใหม่ได้หลังกิจกรรมจบแล้วเท่านั้น" } });
    const ws = g.winners.filter((w) => !w.gone).sort((a, b) => a.p - b.p);
    if (!ws.length) return send(res, 200, { type: 4, data: { flags: 64, content: "ไม่มีผู้ชนะให้สุ่มใหม่" } });
    if (ws.length > 25) {
      return send(res, 200, {
        type: 9,
        data: {
          custom_id: `zh:garr:${g.id}`,
          title: "🔁 สุ่มใหม่บางรางวัล",
          components: [row({ type: 4, custom_id: "n", label: `อันดับรางวัลที่จะสุ่มใหม่ (1-${g.prizes.length})`, style: 1, required: true, max_length: 3, placeholder: "เช่น 12" })],
        },
      });
    }
    return send(res, 200, {
      type: 4,
      data: {
        flags: 64,
        content: "🔁 เลือกรางวัลที่จะสุ่มผู้ชนะใหม่ (คนเดิมจะถูกตัดสิทธิ์ และคีย์เดิมจะถูกลบ)",
        components: [
          row({
            type: 3,
            custom_id: `zh:ga:rrp:${g.id}`,
            placeholder: "เลือกรางวัล",
            options: ws.map((w) => ({ label: `#${w.p + 1} ${(g.prizes[w.p].name || `รางวัลที่ ${w.p + 1}`).slice(0, 60)}`, value: String(w.p), description: `ผู้ชนะเดิม: ${w.n}`.slice(0, 100) })),
          }),
        ],
      },
    });
  }
  if (act === "rrp") return gaReroll(res, g, Number(((body.data && body.data.values) || [])[0]), 7);
  send(res, 200, { type: 4, data: { flags: 64, content: "ไม่รู้จักปุ่มนี้" } });
}

async function handleGaRerollModal(res, body, id) {
  await loadGa().catch(() => {});
  const g = gaById(id);
  if (!g) return send(res, 200, { type: 4, data: { flags: 64, content: "ไม่พบกิจกรรมนี้แล้ว" } });
  const raw = String(modalValues(body).n || "").trim();
  const n = /^[0-9]{1,3}$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isFinite(n) || n < 1 || n > g.prizes.length) return send(res, 200, { type: 4, data: { flags: 64, content: `❌ ใส่อันดับ 1-${g.prizes.length}` } });
  return gaReroll(res, g, n - 1, 4);
}

async function gaReroll(res, g, p, rtype) {
  const reply = (content) => send(res, 200, { type: rtype, data: rtype === 7 ? { content, components: [] } : { flags: 64, content } });
  {
    const old = g.winners.find((x) => x.p === p && !x.gone);
    if (!old || g.status !== "done" || gaDrawing.has(g.id)) return reply("สุ่มใหม่ไม่ได้ตอนนี้");
    if (!gaPickPool(g).filter((e) => e.u !== old.u).length) return reply("ไม่มีผู้เข้าร่วมเหลือให้สุ่มแล้ว");
    reply(`🔁 กำลังสุ่มรางวัล #${p + 1} ใหม่ที่การ์ด…`);
    gaDrawing.add(g.id);
    try {
      old.gone = true;
      if (old.key) await db(`keys?key=eq.${q(old.key)}`, { method: "DELETE" }).catch(() => {});
      g.status = "drawing";
      const w = await gaSpin(g, p, true);
      g.status = "done";
      if (w) await gaMakeKeys(g, g.winners.filter((x) => x.p === p && !x.gone));
      gaDirty = true;
      await saveGa().catch(() => {});
      await gaPatch(g, gaDoneMessage(g));
      if (w && !w.fake) {
        await discordApi(`/channels/${g.ch}/messages`, "POST", {
          content: `🔁 สุ่มใหม่ ${gaPrizeLabel(g.prizes[p], p)} → ยินดีด้วย <@${w.u}> 🎉 เปิดทิกเก็ตเพื่อรับรางวัลได้เลย${g.ticket ? ` <#${g.ticket}>` : ""}`,
          allowed_mentions: { users: [w.u] },
          message_reference: { message_id: g.msg, fail_if_not_exists: false },
        }).catch(() => {});
      }
      await gaPostAdmin(g);
      const nw = g.winners.find((x) => x.p === p && !x.gone);
      if (nw && g.prizes.length > GA_BIG && g.adminCh) {
        await discordApi(`/channels/${g.adminCh}/messages`, "POST", { content: `🔁 สุ่มใหม่ · ${gaKeyLine(g, nw)}`, allowed_mentions: { parse: [] } }).catch(() => {});
      }
    } catch (err) {
      console.error("giveaway reroll:", err.message.slice(0, 200));
      g.status = "done";
    } finally {
      gaDrawing.delete(g.id);
    }
  }
}

const BOOTED_AT = Date.now();
let presenceIdx = 0;
async function presenceData() {
  let s = null;
  try {
    s = await getStats();
  } catch {}
  const states = [
    s ? `🔑 คีย์ใช้งานอยู่ ${s.active} คีย์` : null,
    `🟢 ออนไลน์มาแล้ว ${fmtHours((Date.now() - BOOTED_AT) / 3600000)}`,
    s ? `👥 สมาชิก ${s.members} คน · ขายแล้ว ${s.sold} คีย์` : null,
    "🛒 zerohub-shop.pages.dev",
  ].filter(Boolean);
  const state = states[presenceIdx++ % states.length];
  return { since: null, activities: [{ name: "Custom Status", type: 4, state }], status: "online", afk: false };
}

function startGateway() {
  if (!DISCORD_BOT_TOKEN) return;
  if (typeof WebSocket !== "function") return console.error("gateway: this Node version has no WebSocket, bot will show offline");
  let ws = null;
  let beat = null;
  let seq = null;
  let acked = true;
  let retry = 0;
  const sendOp = (op, d) => ws && ws.readyState === 1 && ws.send(JSON.stringify({ op, d }));
  const connect = () => {
    ws = new WebSocket("wss://gateway.discord.gg/?v=10&encoding=json");
    ws.onmessage = async (ev) => {
      let p;
      try {
        p = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (p.s != null) seq = p.s;
      if (p.op === 10) {
        clearInterval(beat);
        acked = true;
        beat = setInterval(() => {
          if (!acked) return ws.close(4000);
          acked = false;
          sendOp(1, seq);
        }, p.d.heartbeat_interval);
        sendOp(2, {
          token: DISCORD_BOT_TOKEN,
          intents: 0,
          properties: { os: "linux", browser: "zerohub", device: "zerohub" },
          presence: await presenceData(),
        });
      } else if (p.op === 11) acked = true;
      else if (p.op === 1) sendOp(1, seq);
      else if (p.op === 7 || p.op === 9) ws.close(4000);
      else if (p.op === 0 && p.t === "READY") {
        retry = 0;
        console.log("gateway: bot online");
      }
    };
    ws.onclose = (ev) => {
      clearInterval(beat);
      if ([4004, 4010, 4011, 4012, 4013, 4014].includes(ev.code)) return console.error("gateway: stopped, code", ev.code);
      setTimeout(connect, Math.min(60000, 5000 * ++retry));
    };
    ws.onerror = () => {};
  };
  connect();
  setInterval(async () => sendOp(3, await presenceData()), 60 * 1000).unref();
}

const ASSETS = ["panel-banner.png", "panel-banner.gif", "panel-logo.png"];
const assetCache = new Map();
function handleAsset(req, res, name) {
  if (!ASSETS.includes(name)) return send(res, 404, { ok: false });
  if (!assetCache.has(name)) {
    try {
      assetCache.set(name, require("fs").readFileSync(require("path").join(__dirname, name)));
    } catch {
      return send(res, 404, { ok: false });
    }
  }
  res.writeHead(200, { "Content-Type": name.endsWith(".gif") ? "image/gif" : "image/png", "Cache-Control": "public, max-age=86400" });
  res.end(assetCache.get(name));
}

async function route(req, res) {
  const cors = corsHeaders(req.headers.origin || "");
  const url = new URL(req.url || "/", "http://localhost");
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const m = req.method === "HEAD" ? "GET" : req.method;

  if (m === "OPTIONS") {
    res.writeHead(204, cors);
    return res.end();
  }
  if (m === "GET" && path === "/") return send(res, 200, { ok: true, service: "zerohub-api", build: "boost17-1" }, cors);
  if (m === "GET" && path.startsWith("/assets/")) return handleAsset(req, res, path.slice(8));
  if (m === "POST" && path === "/api/contact") return handleContact(req, res, cors);
  if (m === "GET" && path === "/api/script/ZeroHub") return handleLoader(req, res);
  if (m === "GET" && path === "/api/key/check") return handleKeyCheck(req, res, url);
  if (m === "GET" && path === "/api/key/script") return handleKeyScript(req, res, url);
  if (m === "GET" && path === "/api/key/session") return handleKeySession(req, res, url);
  if (m === "GET" && path === "/api/core") return handleCore(req, res, url);
  if (m === "GET" && path === "/api/key/tiers") return handleTiers(req, res, cors);
  if (m === "GET" && path === "/api/stats") return handleStats(req, res, cors);
  if (m === "POST" && path === "/api/key/info") return handleKeyInfo(req, res, cors);
  if (m === "POST" && path === "/api/key/resethwid") return handleKeyReset(req, res, cors);
  if (m === "GET" && path === "/api/me") return handleMe(req, res, cors);
  if (m === "POST" && path === "/api/me/claim") return handleClaim(req, res, cors);
  if (m === "POST" && path === "/api/me/resethwid") return handleUserReset(req, res, cors);
  if (m === "POST" && path === "/api/wallet/topup") return handleTopup(req, res, cors);
  if (m === "POST" && path === "/api/shop/buy") return handleBuy(req, res, cors);
  if (m === "POST" && path === "/api/shop/quote") return handleQuote(req, res, cors);
  if (m === "GET" && path === "/api/wallet/bank") return handleBankInfo(req, res, cors);
  if (m === "POST" && path === "/api/wallet/slip") return handleSlip(req, res, cors);
  if (m === "GET" && path === "/api/wallet/slips") return handleMySlips(req, res, cors);
  if (m === "POST" && path === "/api/promo/redeem") return handlePromoRedeem(req, res, cors);
  if (m === "POST" && path === "/api/free/start") return handleFreeStart(req, res, cors);
  if (m === "POST" && path === "/api/free/link") return handleFreeLink(req, res, cors);
  if (m === "POST" && path === "/api/free/verify") return handleFreeVerify(req, res, cors);
  if (m === "POST" && path === "/api/discord/interactions") return handleInteraction(req, res);
  if (path.startsWith("/api/admin/")) return handleAdmin(req, res, cors, path, url);
  send(res, 404, { ok: false, error: "not found" }, cors);
}

http
  .createServer((req, res) => {
    route(req, res).catch((err) => {
      const cors = corsHeaders(req.headers.origin || "");
      const bad = err && (err.message === "bad_json" || err.message === "too_large");
      if (!bad) console.error("request failed:", req.method, req.url && req.url.split("?")[0], err && err.message);
      if (res.headersSent) return res.end();
      send(res, bad ? 400 : 500, { ok: false, error: bad ? "ข้อมูลไม่ถูกต้อง" : "เซิร์ฟเวอร์ขัดข้อง ลองใหม่อีกครั้ง" }, cors);
    });
  })
  .listen(PORT, () => {
    console.log(`ZeroHub API on :${PORT}`);
    startGateway();
    setTimeout(() => loadUpdLog().catch(() => {}), 5000).unref();
    setTimeout(() => checkLootLinks().catch((err) => console.error("loot check:", err.message)), 20 * 1000).unref();
    setInterval(() => checkLootLinks().catch((err) => console.error("loot check:", err.message)), 3 * 60 * 1000).unref();
    setTimeout(() => sweepBuyerRoles().catch(() => {}), 2 * 60 * 1000).unref();
    setInterval(() => sweepBuyerRoles().catch(() => {}), 15 * 60 * 1000).unref();
    setInterval(() => dailySummaryTick().catch((err) => console.error("daily summary:", err.message)), 5 * 60 * 1000).unref();
    setInterval(() => refreshPanels().catch((err) => console.error("panel refresh:", err.message)), 2 * 60 * 1000).unref();
    setInterval(() => refreshWebPosts().catch((err) => console.error("webpost refresh:", err.message)), 5 * 60 * 1000).unref();
    setTimeout(() => refreshStatusPosts().catch((err) => console.error("status refresh:", err.message)), 30 * 1000).unref();
    setInterval(() => gaTick().catch((err) => console.error("giveaway tick:", err.message)), 4000).unref();
    setInterval(() => refreshStatusPosts().catch((err) => console.error("status refresh:", err.message)), 5 * 60 * 1000).unref();
  });
