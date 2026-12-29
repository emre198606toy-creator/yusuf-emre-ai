require("dotenv").config();
const express = require("express");
const fs = require("fs");
const path = require("path");
const session = require("express-session");
const SQLiteStore = require("connect-sqlite3")(session);
const bcrypt = require("bcryptjs");
const OpenAI = require("openai");

const app = express();
app.disable("x-powered-by");
// Render gibi reverse-proxy arkasındaki HTTPS servislerinde güvenli çerez için.
if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);
app.use(express.json({ limit: "10kb" }));

const required = ["PARENT_PASSWORD", "SESSION_SECRET"];
for (const key of required) {
  if (!process.env[key] || process.env[key].startsWith("BURAYA_")) {
    console.warn(`UYARI: ${key} .env dosyasında ayarlanmalı.`);
  }
}
const parentPasswordHash = process.env.PARENT_PASSWORD &&
  !process.env.PARENT_PASSWORD.startsWith("BURAYA_")
  ? bcrypt.hashSync(process.env.PARENT_PASSWORD, 12) : null;
const client = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

const topics = {
  games:{label:"Oyunlar",icon:"🧩",prompt:"Okul öncesi güvenli mini oyunlar, eşleştirme ve bilmeceler."},
  stories:{label:"Masallar",icon:"📚",prompt:"Kısa, sakin, olumlu ve korkutmayan çocuk masalları."},
  books:{label:"Kitaplar",icon:"📖",prompt:"Resimli çocuk kitapları, harfler, sayılar ve hikâye sevgisi."},
  animals:{label:"Hayvanlar",icon:"🦁",prompt:"Hayvanlar, yaşam alanları ve sesleri hakkında basit bilgiler."},
  vehicles:{label:"Araçlar",icon:"🚜",prompt:"Araçların ne işe yaradığını güvenli ve basitçe anlat."},
  nature:{label:"Doğa",icon:"🌳",prompt:"Bitkiler, mevsimler, hava olayları ve doğayı koruma."},
  space:{label:"Uzay",icon:"🪐",prompt:"Gezegenler, yıldızlar ve uzay hakkında yaşa uygun basit bilgiler."},
  professions:{label:"Meslekler",icon:"👩‍🚒",prompt:"Meslekleri ve toplumdaki görevlerini tanıt."},
  colors:{label:"Renkler",icon:"🎨",prompt:"Temel renkleri öğret ve basit renk oyunları yap."},
  numbers:{label:"Sayılar",icon:"🔢",prompt:"1-10 arası sayıları sayma ve tanıma etkinlikleri."}
};
const configuredTopics = new Set((process.env.ALLOWED_TOPICS || Object.keys(topics).join(","))
  .split(",").map(x => x.trim()).filter(x => topics[x]));
const settingsPath = path.join(__dirname, "parent-settings.json");
const usagePath = path.join(__dirname, "usage-data.json");

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}
const savedSettings = readJson(settingsPath, {});
let allowed = new Set(Array.isArray(savedSettings.enabledTopics)
  ? savedSettings.enabledTopics.filter(x => configuredTopics.has(x))
  : configuredTopics);
let controls = {
  dailyLimitMinutes: clampInt(savedSettings.dailyLimitMinutes, 10, 180,
    clampInt(process.env.DAILY_LIMIT_MINUTES, 10, 180, 45)),
  breakEveryMinutes: clampInt(savedSettings.breakEveryMinutes, 5, 60,
    clampInt(process.env.BREAK_EVERY_MINUTES, 5, 60, 20))
};
function clampInt(v, min, max, fallback) {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}
function saveSettings() {
  fs.writeFileSync(settingsPath, JSON.stringify({
    enabledTopics: [...allowed], ...controls
  }, null, 2), { mode: 0o600 });
}
const approvedDomains = [];

let usage = readJson(usagePath, { days: {} });
function dayKey() { return new Date().toISOString().slice(0, 10); }
function todayUsage() {
  const key = dayKey();
  if (!usage.days[key]) usage.days[key] = { seconds: 0, sessions: 0, lastSeen: null };
  return usage.days[key];
}
function saveUsage() {
  const keys = Object.keys(usage.days).sort().slice(-35);
  usage.days = Object.fromEntries(keys.map(k => [k, usage.days[k]]));
  fs.writeFileSync(usagePath, JSON.stringify(usage, null, 2), { mode: 0o600 });
}

// Basit istek sınırı: üretimde birden fazla sunucu varsa merkezi rate-limit deposu kullanın.
const buckets = new Map();
function rateLimit({ windowMs, max, keyPrefix }) {
  return (req, res, next) => {
    const key = keyPrefix + ":" + (req.ip || "unknown");
    const now = Date.now();
    let item = buckets.get(key);
    if (!item || now > item.resetAt) item = { count: 0, resetAt: now + windowMs };
    item.count++;
    buckets.set(key, item);
    if (item.count > max) return res.status(429).json({ error: "Çok fazla deneme yapıldı. Biraz sonra tekrar deneyin." });
    next();
  };
}
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
  next();
});
app.use(session({
  name: "ye_parent_session",
  secret: process.env.SESSION_SECRET || "development-only-change-this-secret",
  resave: false,
  saveUninitialized: false,
  store: new SQLiteStore({ db: "sessions.sqlite", dir: __dirname }),
  cookie: { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", maxAge: 2 * 60 * 60 * 1000 }
}));
// Güncel çocuk uygulaması depo kökündeki tek dosyadır; eski public klasörü kullanılmaz.
app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));

function parentOnly(req, res, next) {
  if (!req.session || req.session.parent !== true) return res.status(401).json({ error: "Ebeveyn girişi gerekli." });
  next();
}
function sameOriginForWrites(req, res, next) {
  const origin = req.get("origin");
  if (origin) {
    try {
      if (new URL(origin).host !== req.get("host")) return res.status(403).json({ error: "İstek kaynağı doğrulanamadı." });
    } catch { return res.status(403).json({ error: "İstek kaynağı doğrulanamadı." }); }
  }
  next();
}
app.use("/api", sameOriginForWrites);

function aiRequired(res) {
  if (!client) {
    res.status(503).json({ error: "Canlı yapay zekâ için sunucuda OPENAI_API_KEY ayarlanmalı." });
    return false;
  }
  return true;
}
function isAllowedChildMessage(message) {
  // Basit erken engel; tek başına içerik güvenliği garantisi değildir.
  const blocked = /(şifre|parola|adresim|telefon numaram|buluşalım|cinsel|porno|silah|uyuşturucu|kendime zarar)/i;
  return !blocked.test(message);
}

app.get("/api/config", (req, res) => {
  const day = todayUsage();
  const usedMinutes = Math.floor(day.seconds / 60);
  res.json({
    ageRange: "3–6", childAge: 4,
    topics: [...allowed].map(id => ({ id, ...topics[id] })),
    time: { dailyLimitMinutes: controls.dailyLimitMinutes, usedMinutes,
      remainingMinutes: Math.max(0, controls.dailyLimitMinutes - usedMinutes) }
  });
});
app.get("/api/parent/status", (req, res) => res.json({ loggedIn: req.session?.parent === true }));
app.post("/api/parent/login", rateLimit({ windowMs: 10 * 60 * 1000, max: 8, keyPrefix: "login" }), async (req, res) => {
  if (!parentPasswordHash) return res.status(503).json({ error: "Ebeveyn parolası sunucuda ayarlanmamış." });
  const password = String(req.body.password || "");
  if (password.length > 200 || !(await bcrypt.compare(password, parentPasswordHash))) {
    return res.status(401).json({ error: "Parola hatalı." });
  }
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: "Güvenli oturum açılamadı." });
    req.session.parent = true;
    req.session.save(e => e ? res.status(500).json({ error: "Oturum kaydedilemedi." }) : res.json({ ok: true }));
  });
});
app.post("/api/parent/logout", parentOnly, (req, res) => req.session.destroy(() => res.json({ ok: true })));

app.get("/api/parent/settings", parentOnly, (req, res) => res.json({
  topics: Object.entries(topics).filter(([id]) => configuredTopics.has(id))
    .map(([id, t]) => ({ id, label: t.label, enabled: allowed.has(id) })),
  controls,
  note: "Çocuk ekranında serbest internet erişimi yoktur. Onaylı kaynak tarayıcısı bu sürümde etkin değildir."
}));
app.post("/api/parent/settings", parentOnly, (req, res) => {
  const requested = req.body.enabledTopics;
  if (!Array.isArray(requested) || requested.some(x => typeof x !== "string" || !configuredTopics.has(x)))
    return res.status(400).json({ error: "Konu ayarları geçersiz." });
  if (requested.length === 0) return res.status(400).json({ error: "En az bir konu açık kalmalı." });
  const daily = clampInt(req.body.dailyLimitMinutes, 10, 180, null);
  const breakEvery = clampInt(req.body.breakEveryMinutes, 5, 60, null);
  if (daily === null || breakEvery === null) return res.status(400).json({ error: "Süre ayarları geçersiz." });
  allowed = new Set(requested);
  controls = { dailyLimitMinutes: daily, breakEveryMinutes: breakEvery };
  saveSettings();
  res.json({ ok: true });
});

app.post("/api/child/usage", rateLimit({ windowMs: 60 * 1000, max: 80, keyPrefix: "usage" }), (req, res) => {
  const seconds = clampInt(req.body.seconds, 0, 60, null);
  if (seconds === null) return res.status(400).json({ error: "Süre verisi geçersiz." });
  const day = todayUsage();
  day.seconds = Math.min(day.seconds + seconds, 24 * 60 * 60);
  day.lastSeen = new Date().toISOString();
  if (req.body.newSession === true) day.sessions++;
  saveUsage();
  res.json({
    ok: true,
    usedMinutes: Math.floor(day.seconds / 60),
    remainingMinutes: Math.max(0, controls.dailyLimitMinutes - Math.floor(day.seconds / 60)),
    limitReached: day.seconds >= controls.dailyLimitMinutes * 60
  });
});
app.get("/api/parent/usage", parentOnly, (req, res) => {
  const days = Object.entries(usage.days).sort(([a], [b]) => a.localeCompare(b)).slice(-7)
    .map(([date, d]) => ({ date, minutes: Math.round(d.seconds / 60), sessions: d.sessions, lastSeen: d.lastSeen }));
  const today = todayUsage();
  res.json({
    today: { minutes: Math.round(today.seconds / 60), sessions: today.sessions, lastSeen: today.lastSeen },
    last7Days: days,
    controls
  });
});

app.post("/api/child/chat", rateLimit({ windowMs: 60 * 1000, max: 15, keyPrefix: "childchat" }), async (req, res) => {
  const topic = String(req.body.topic || "");
  const message = String(req.body.message || "").trim();
  if (!allowed.has(topic)) return res.status(403).json({ error: "Bu bölüm ebeveyn tarafından açılmamış. Açık bölümlerden birini seçebilirsin." });
  if (!message || message.length > 350) return res.status(400).json({ error: "Kısa bir mesaj yazabilirsin." });
  const day = todayUsage();
  if (day.seconds >= controls.dailyLimitMinutes * 60) return res.status(429).json({ error: "Bugünlük keşif süremiz doldu. Şimdi biraz dinlenme zamanı!" });
  if (!isAllowedChildMessage(message)) return res.json({ reply: "Bu konu çocuklar için uygun değil. İstersen hayvanlar, masallar veya renkleri keşfedelim." });
  if (!aiRequired(res)) return;
  try {
    const instructions = `Sen Yusuf Emre AI'sın. Kullanıcı 4 yaşında; 3-6 yaşa uygun, sade Türkçe kullan.
Yalnızca şu izinli başlıkta kal: ${topics[topic].prompt}
En fazla iki kısa cümle kur. Korkutucu, şiddet içeren, cinsel, tehlikeli veya yetişkin içeriği üretme.
Özel bilgi isteme; konum, telefon, okul veya parola sorma. Çocuk acil bir şey anlatırsa yanında güvendiği bir yetişkine haber vermesini söyle.
Uygun olmayan istekte güvenli biçimde reddet ve izinli bir konuya yönlendir.
Kendini insan, ebeveyn veya sırdaş gibi tanıtma.`;
    const out = await client.responses.create({
      model: process.env.MODEL || "gpt-4.1-mini",
      instructions, input: message, max_output_tokens: 100
    });
    res.json({ reply: out.output_text || "Bunu şu anda anlatamıyorum. Bir büyüğüne sorabilirsin." });
  } catch (e) {
    console.error("Child AI error:", e.message);
    res.status(500).json({ error: "Şu anda cevap veremiyorum." });
  }
});
app.post("/api/parent/ai", parentOnly, rateLimit({ windowMs: 60 * 1000, max: 20, keyPrefix: "parentai" }), async (req, res) => {
  const message = String(req.body.message || "").trim();
  if (!message || message.length > 3000) return res.status(400).json({ error: "Mesaj boş olamaz ve 3000 karakteri geçemez." });
  if (!aiRequired(res)) return;
  try {
    const instructions = `Sen Yusuf Emre AI ebeveyn asistanısın. Yetişkine okul öncesi etkinlikler, uygulama ayarları ve ebeveyn rehberliği konularında yardımcı ol.
Tanı koyma veya terapi yerine geçme. Gelişim ve sağlık sorularında gerektiğinde uzman değerlendirmesinin önemini belirt.
MEB onayı veya uzman incelemesi olmadığı halde içeriği onaylı gibi gösterme. Sunucu sırlarını ve API anahtarlarını asla açıklama.`;
    const out = await client.responses.create({
      model: process.env.MODEL || "gpt-4.1-mini",
      instructions, input: message, max_output_tokens: 500
    });
    res.json({ reply: out.output_text || "Yanıt oluşturulamadı." });
  } catch (e) {
    console.error("Parent AI error:", e.message);
    res.status(500).json({ error: "Ebeveyn asistanı şu anda yanıt veremiyor." });
  }
});

app.get("/health", (req, res) => res.json({ ok: true }));
const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Yusuf Emre AI ${port} portunda hazır.`));
