const APP_ID = (process.env.DISCORD_APP_ID || "").trim();
const GUILD_ID = (process.env.DISCORD_GUILD_ID || "").trim();
const TOKEN = (process.env.DISCORD_BOT_TOKEN || "").trim();

if (!APP_ID || !GUILD_ID || !TOKEN) {
  console.error("ต้องตั้ง DISCORD_APP_ID, DISCORD_GUILD_ID, DISCORD_BOT_TOKEN ก่อนรัน");
  process.exit(1);
}

const STRING = 3;
const INTEGER = 4;
const BOOLEAN = 5;
const USER = 6;
const NUMBER = 10;
const ROLE = 8;
const CHANNEL = 7;
const ATTACHMENT = 11;
const ADMIN = "8";

const GAMES = [
  { name: "🌐 Zero Hub (ทุกเกม / Loader)", value: "all" },
  { name: "🥚 Break and Steal an Egg", value: "egg" },
  { name: "⚡ Anime Zero", value: "animezero" },
  { name: "🏰 All Star Tower Defense", value: "astd" },
  { name: "☣️ Survive the Apocalypse", value: "sta" },
  { name: "👁️ Anime Eyes", value: "animeeyes" },
  { name: "⚔️ Attack on Titan Revolution", value: "aotr" },
  { name: "🕷️ Venom Evolution", value: "venom" },
  { name: "🍖 Throw Food For Animals", value: "throwfood" },
  { name: "🏍️ Mahanakhon Racing", value: "mahanakhon" },
  { name: "🗡️ Anime Crusaders X", value: "acx" },
  { name: "👻 The Pran", value: "thepran" },
  { name: "🧟 Operation Z-Day", value: "zday" },
  { name: "🌴 คนใต้เนทีฟ", value: "khontai" },
];

const UPDATE_TYPES = [
  { name: "🚀 อัปเดตใหญ่", value: "major" },
  { name: "✨ ฟีเจอร์ใหม่", value: "feature" },
  { name: "🔧 แก้ไขบัค", value: "fix" },
  { name: "🩹 แก้ด่วน (Hotfix)", value: "hotfix" },
  { name: "🎉 เกมใหม่", value: "newgame" },
  { name: "🛠️ ปิดปรับปรุง", value: "maint" },
];

const UPDATE_STATUS = [
  { name: "🟢 ใช้งานได้ปกติ", value: "ok" },
  { name: "🟡 ใช้ได้บางส่วน", value: "partial" },
  { name: "🔴 ใช้งานไม่ได้ชั่วคราว", value: "down" },
  { name: "🧪 กำลังทดสอบ", value: "test" },
];

const TIERS = [
  { name: "1 วัน", value: "24h" },
  { name: "3 วัน", value: "3d" },
  { name: "7 วัน", value: "7d" },
  { name: "ถาวร", value: "lifetime" },
  { name: "17 วัน (แจกบูสเตอร์)", value: "boost17" },
];

const PERIODS = [
  { name: "วันนี้", value: "today" },
  { name: "เมื่อวาน", value: "yesterday" },
  { name: "7 วันล่าสุด", value: "7d" },
  { name: "30 วันล่าสุด", value: "30d" },
  { name: "เดือนนี้", value: "month" },
  { name: "เดือนที่แล้ว", value: "lastmonth" },
  { name: "ทั้งหมด", value: "all" },
];

const METHODS = [
  { name: "โอนธนาคาร", value: "bank" },
  { name: "TrueMoney (โอนตรง)", value: "truemoney" },
  { name: "อื่น ๆ", value: "other" },
];

const commands = [
  {
    name: "genkey",
    description: "สร้างคีย์ (แอดมิน)",
    default_member_permissions: ADMIN,
    dm_permission: false,
    options: [
      { type: STRING, name: "tier", description: "แพ็กเกจ", required: true, choices: TIERS },
      { type: USER, name: "user", description: "ผู้ซื้อ (ให้ยศ Buyer อัตโนมัติ)" },
      { type: INTEGER, name: "count", description: "จำนวนคีย์ (1-20)", min_value: 1, max_value: 20 },
      { type: STRING, name: "note", description: "บันทึก เช่น สลิปจากใคร", max_length: 200 },
    ],
  },
  {
    name: "keys",
    description: "ดูรายการคีย์ (แอดมิน)",
    default_member_permissions: ADMIN,
    dm_permission: false,
    options: [
      { type: USER, name: "user", description: "กรองตามผู้ใช้" },
      { type: STRING, name: "key", description: "ค้นหาคีย์" },
    ],
  },
  {
    name: "revokekey",
    description: "ระงับคีย์ (แอดมิน)",
    default_member_permissions: ADMIN,
    dm_permission: false,
    options: [
      { type: STRING, name: "key", description: "คีย์", required: true },
      { type: BOOLEAN, name: "undo", description: "ยกเลิกการระงับ" },
    ],
  },
  {
    name: "deletekey",
    description: "ลบคีย์ถาวร (แอดมิน)",
    default_member_permissions: ADMIN,
    dm_permission: false,
    options: [{ type: STRING, name: "key", description: "คีย์ที่จะลบ", required: true }],
  },
  {
    name: "extendkey",
    description: "ต่อเวลาคีย์ (แอดมิน)",
    default_member_permissions: ADMIN,
    dm_permission: false,
    options: [
      { type: STRING, name: "key", description: "คีย์", required: true },
      { type: NUMBER, name: "days", description: "จำนวนวัน (ใส่ 0.5 = 12 ชม.)", required: true, min_value: 0.01, max_value: 3650 },
    ],
  },
  {
    name: "redeem",
    description: "ผูกคีย์กับบัญชี Discord และรับยศ Buyer",
    dm_permission: false,
    options: [{ type: STRING, name: "key", description: "คีย์ที่ซื้อมา", required: true }],
  },
  {
    name: "mykey",
    description: "ดูคีย์ของฉัน",
    dm_permission: false,
  },
  {
    name: "resethwid",
    description: "รีเซ็ต HWID เพื่อย้ายเครื่อง (วันละครั้ง)",
    dm_permission: false,
    options: [{ type: STRING, name: "key", description: "คีย์ (ไม่ต้องใส่ถ้ามีคีย์เดียว)" }],
  },
  {
    name: "sales",
    description: "ดูยอดขายร้าน รายวัน/รายเดือน (แอดมิน)",
    default_member_permissions: ADMIN,
    dm_permission: false,
    options: [
      { type: STRING, name: "period", description: "ช่วงเวลา (ค่าเริ่มต้น = วันนี้)", choices: PERIODS },
      { type: STRING, name: "month", description: "ดูทั้งเดือน เช่น 2026-11", max_length: 7 },
      { type: STRING, name: "from", description: "ตั้งแต่วันที่ เช่น 2026-11-01", max_length: 10 },
      { type: STRING, name: "to", description: "ถึงวันที่ เช่น 2026-11-09", max_length: 10 },
    ],
  },
  {
    name: "addsale",
    description: "ลงบิลยอดขายที่ลูกค้าโอนเอง (แอดมิน)",
    default_member_permissions: ADMIN,
    dm_permission: false,
    options: [
      { type: NUMBER, name: "amount", description: "ยอดเงิน (บาท)", required: true, min_value: 0.01, max_value: 1000000 },
      { type: STRING, name: "method", description: "ช่องทาง (ค่าเริ่มต้น = โอนธนาคาร)", choices: METHODS },
      { type: USER, name: "user", description: "ลูกค้า (ถ้าอยู่ในดิสคอร์ด)" },
      { type: STRING, name: "name", description: "ชื่อลูกค้า (ถ้าไม่ได้เลือก user)", max_length: 100 },
      { type: STRING, name: "note", description: "บันทึก เช่น ซื้อคีย์ 7 วัน", max_length: 200 },
      { type: STRING, name: "date", description: "วันที่โอน เช่น 2026-11-08 (ไม่ใส่ = วันนี้)", max_length: 10 },
    ],
  },
  {
    name: "bills",
    description: "ดูรายการบิลที่ลงเอง (แอดมิน)",
    default_member_permissions: ADMIN,
    dm_permission: false,
    options: [
      { type: STRING, name: "period", description: "ช่วงเวลา (ค่าเริ่มต้น = 7 วันล่าสุด)", choices: PERIODS },
      { type: STRING, name: "month", description: "ดูทั้งเดือน เช่น 2026-11", max_length: 7 },
    ],
  },
  {
    name: "delsale",
    description: "ลบบิลที่ลงผิด (แอดมิน)",
    default_member_permissions: ADMIN,
    dm_permission: false,
    options: [{ type: INTEGER, name: "id", description: "เลขบิล เช่น 12", required: true, min_value: 1 }],
  },
  {
    name: "panel",
    description: "โพสต์แผงคีย์ Zero Hub ในห้องนี้ (แอดมิน)",
    default_member_permissions: ADMIN,
    dm_permission: false,
  },
  {
    name: "update",
    description: "โพสต์ประกาศอัปเดตสคริปต์แบบสวยๆ (แอดมิน)",
    default_member_permissions: ADMIN,
    dm_permission: false,
    options: [
      { type: STRING, name: "game", description: "เกมที่อัปเดต", required: true, choices: GAMES },
      { type: STRING, name: "version", description: "เวอร์ชัน เช่น v0.0.3.8 (ไม่ใส่ = นับต่อจากครั้งก่อนให้เอง)", max_length: 32 },
      { type: STRING, name: "type", description: "ประเภทอัปเดต (สีแถบจะเปลี่ยนตาม)", choices: UPDATE_TYPES },
      { type: STRING, name: "status", description: "สถานะสคริปต์ตอนนี้", choices: UPDATE_STATUS },
      { type: ATTACHMENT, name: "image", description: "รูปประกอบ (ไม่ใส่ = ใช้รูปปกเกม)" },
      { type: ROLE, name: "ping", description: "ยศที่จะแท็ก (ไม่ใส่ = ยศ Buyer)" },
      { type: BOOLEAN, name: "silent", description: "ไม่แท็กใครเลย" },
      { type: CHANNEL, name: "channel", description: "ห้องที่จะโพสต์ (ไม่ใส่ = ห้องนี้)", channel_types: [0, 5] },
      { type: BOOLEAN, name: "thread", description: "เปิดเธรดให้คนคุยใต้โพสต์" },
      { type: BOOLEAN, name: "react", description: "ให้บอทใส่รีแอค 🔥❤️👍🎉 (ค่าเริ่มต้น = ใส่)" },
      { type: STRING, name: "emoji", description: "อีโมจิหน้าชื่อเกม เช่น 🔥 หรือ :ชื่ออีโมจิเซิร์ฟ: (ไม่ใส่ = ของเกม)", max_length: 100 },
      { type: STRING, name: "reactions", description: "รีแอคที่บอทจะใส่ เช่น 🔥 ❤️ :zero: (สูงสุด 10)", max_length: 300 },
      { type: BOOLEAN, name: "copy_last", description: "ดึงข้อความจากอัปเดตครั้งก่อนของเกมนี้มาแก้ต่อ" },
    ],
  },
  {
    name: "addemoji",
    description: "เพิ่มอีโมจิให้บอท ใช้ได้ทุกเซิร์ฟ (ใช้ใน /update ด้วย :ชื่อ:) (แอดมิน)",
    default_member_permissions: ADMIN,
    dm_permission: false,
    options: [
      { type: STRING, name: "name", description: "ชื่ออีโมจิ (a-z 0-9 _)", required: true, min_length: 2, max_length: 32 },
      { type: ATTACHMENT, name: "image", description: "ไฟล์รูป png/jpg/gif/webp ไม่เกิน 256 KB" },
      { type: STRING, name: "link", description: "หรือลิงก์อีโมจิ (คลิกขวาอีโมจิ > คัดลอกลิงก์) / <:ชื่อ:ไอดี>", max_length: 300 },
    ],
  },
  {
    name: "website",
    description: "โพสต์การ์ดเว็บไซต์ Zero Hub Shop ในห้องนี้ (แอดมิน)",
    default_member_permissions: ADMIN,
    dm_permission: false,
  },
  {
    name: "status",
    description: "ห้องสถานะสคริปต์แบบเรียลไทม์ (แอดมิน)",
    default_member_permissions: ADMIN,
    dm_permission: false,
    options: [
      {
        type: 1,
        name: "post",
        description: "สร้างห้องสถานะ + โพสต์การ์ด (อัปเดตเองทุก 5 นาที)",
        options: [
          { type: STRING, name: "name", description: "ชื่อห้อง (ค่าเริ่มต้น: script-status) บอทจะใส่ 🟢/🟡/🔴 นำหน้าให้เอง", max_length: 80 },
          { type: CHANNEL, name: "category", description: "หมวดที่จะสร้างห้อง (ซิงก์สิทธิ์ตามหมวด)", channel_types: [4] },
          { type: CHANNEL, name: "after", description: "วางห้องไว้ใต้ห้องนี้ (ต้องอยู่ในหมวดเดียวกัน)", channel_types: [0, 5] },
          { type: BOOLEAN, name: "here", description: "โพสต์การ์ดในห้องนี้แทนการสร้างห้องใหม่" },
        ],
      },
      {
        type: 1,
        name: "set",
        description: "เปลี่ยนสถานะของเกม",
        options: [
          { type: STRING, name: "game", description: "เกม", required: true, choices: GAMES },
          {
            type: STRING,
            name: "state",
            description: "สถานะ",
            required: true,
            choices: [
              { name: "🟢 ใช้งานได้ปกติ", value: "ok" },
              { name: "🟡 ใช้ได้บางส่วน", value: "partial" },
              { name: "🛠️ กำลังแก้ไข / ปิดปรับปรุง", value: "maint" },
              { name: "🔴 ใช้งานไม่ได้ชั่วคราว", value: "down" },
              { name: "🧪 กำลังทดสอบ", value: "test" },
              { name: "⏳ ยังไม่ได้อัปเดต (รอสคริปต์อัปเดตตามเกม)", value: "outdated" },
            ],
          },
          { type: STRING, name: "note", description: "หมายเหตุใต้ชื่อเกม (เว้นว่าง = คงเดิม)", max_length: 160 },
        ],
      },
      { type: 1, name: "manager", description: "วางแผงจัดการสถานะแบบถาวรในห้องนี้ (ใช้ในห้องส่วนตัว)" },
    ],
  },
  {
    name: "giveaway",
    description: "สร้างกิจกรรมสุ่มแจกคีย์ พร้อมสุ่มสดในห้อง (แอดมิน)",
    default_member_permissions: ADMIN,
    dm_permission: false,
    options: [
      { type: STRING, name: "title", description: "หัวข้อกิจกรรม", required: true, max_length: 100 },
      { type: STRING, name: "duration", description: "ระยะเวลา เช่น 30m 2h 1d 1d12h", required: true, max_length: 20 },
      { type: CHANNEL, name: "channel", description: "ห้องที่จะโพสต์ (ค่าเริ่มต้น: ห้องนี้)", channel_types: [0, 5] },
      { type: CHANNEL, name: "ticket", description: "ห้องทิกเก็ตให้ผู้ชนะไปเปิด (จำไว้ใช้ครั้งต่อไป)", channel_types: [0, 5] },
      { type: CHANNEL, name: "admin_channel", description: "ห้องแอดมินที่รับสรุปผู้ชนะ + คีย์ (จำไว้ · ไม่ใส่ = DM คุณ)", channel_types: [0] },
      { type: ROLE, name: "role", description: "ยศที่ต้องมีถึงจะเข้าร่วมได้" },
      { type: INTEGER, name: "min_age", description: "อายุบัญชี Discord ขั้นต่ำ (วัน) กันบัญชีปลอม", min_value: 0, max_value: 365 },
      { type: ROLE, name: "ping", description: "ยศที่จะแท็กตอนเริ่มกิจกรรม" },
      { type: ATTACHMENT, name: "image", description: "รูปปกการ์ด" },
      { type: INTEGER, name: "demo", description: "🧪 ทดสอบ: เพิ่มผู้เล่นปลอม N คน ให้เห็นแอนิเมชันสุ่ม", min_value: 0, max_value: 50 },
    ],
  },
  {
    name: "drop",
    description: "กล่องคีย์ชิงไว: ใครกด ⚡ ทันก่อนได้รางวัล (แอดมิน)",
    default_member_permissions: ADMIN,
    dm_permission: false,
    options: [
      { type: STRING, name: "title", description: "หัวข้อกิจกรรม", required: true, max_length: 100 },
      { type: STRING, name: "start", description: "เปิดกล่องเมื่อไหร่: now หรือ 10m 2h 1d (นับจากตอนนี้)", max_length: 20 },
      { type: STRING, name: "random", description: "สุ่มเวลาเปิดเพิ่มในช่วงนี้ เช่น 1h = เปิดตอนไหนก็ได้ใน 1 ชม. หลังเวลาเริ่ม", max_length: 20 },
      { type: STRING, name: "limit", description: "ปิดกล่องถ้ายังไม่หมดภายใน (ค่าเริ่มต้น 30m)", max_length: 20 },
      { type: CHANNEL, name: "channel", description: "ห้องที่จะโพสต์ (ค่าเริ่มต้น: ห้องนี้)", channel_types: [0, 5] },
      { type: CHANNEL, name: "ticket", description: "ห้องทิกเก็ตให้ผู้ชนะไปเปิด (จำไว้ใช้ครั้งต่อไป)", channel_types: [0, 5] },
      { type: CHANNEL, name: "admin_channel", description: "ห้องแอดมินที่รับสรุปผู้ชนะ + คีย์ (จำไว้ · ไม่ใส่ = DM คุณ)", channel_types: [0] },
      { type: ROLE, name: "role", description: "ยศที่ต้องมีถึงจะชิงได้" },
      { type: INTEGER, name: "min_age", description: "อายุบัญชี Discord ขั้นต่ำ (วัน) กันบัญชีปลอม", min_value: 0, max_value: 365 },
      { type: ROLE, name: "ping", description: "ยศที่จะแท็กตอนตั้งกล่อง และตอนกล่องเปิด" },
      { type: ATTACHMENT, name: "image", description: "รูปปกการ์ด" },
      { type: INTEGER, name: "demo", description: "🧪 ทดสอบ: ผู้เล่นปลอม N คนกดชิงแข่ง (ไม่ได้คีย์)", min_value: 0, max_value: 50 },
    ],
  },
  {
    name: "quiz",
    description: "ตอบคำถามชิงคีย์: ตอบถูกไวสุดได้รางวัล (แอดมิน)",
    default_member_permissions: ADMIN,
    dm_permission: false,
    options: [
      { type: STRING, name: "question", description: "คำถาม", required: true, max_length: 300 },
      { type: STRING, name: "answer", description: "คำตอบที่ถูก (หลายแบบคั่นด้วย | เช่น ดาบ|sword) · คนอื่นไม่เห็น", required: true, max_length: 300 },
      { type: STRING, name: "title", description: "หัวข้อการ์ด (ค่าเริ่มต้น: ตอบคำถามชิงคีย์ Zero Hub)", max_length: 100 },
      { type: STRING, name: "duration", description: "เวลาตอบ เช่น 5m 10m 1h (ค่าเริ่มต้น 10m)", max_length: 20 },
      { type: STRING, name: "hint", description: "คำใบ้ (โผล่เมื่อผ่านไปครึ่งเวลา)", max_length: 300 },
      { type: CHANNEL, name: "channel", description: "ห้องที่จะโพสต์ (ค่าเริ่มต้น: ห้องนี้)", channel_types: [0, 5] },
      { type: CHANNEL, name: "ticket", description: "ห้องทิกเก็ตให้ผู้ชนะไปเปิด (จำไว้ใช้ครั้งต่อไป)", channel_types: [0, 5] },
      { type: CHANNEL, name: "admin_channel", description: "ห้องแอดมินที่รับสรุปผู้ชนะ + คีย์ (จำไว้ · ไม่ใส่ = DM คุณ)", channel_types: [0] },
      { type: ROLE, name: "role", description: "ยศที่ต้องมีถึงจะตอบได้" },
      { type: INTEGER, name: "min_age", description: "อายุบัญชี Discord ขั้นต่ำ (วัน) กันบัญชีปลอม", min_value: 0, max_value: 365 },
      { type: ROLE, name: "ping", description: "ยศที่จะแท็กตอนเริ่ม" },
      { type: ATTACHMENT, name: "image", description: "รูปประกอบคำถาม" },
      { type: INTEGER, name: "demo", description: "🧪 ทดสอบ: ผู้เล่นปลอม N คนตอบถูกแข่ง (ไม่ได้คีย์)", min_value: 0, max_value: 50 },
    ],
  },
];

// giveaway is still being tested: only the test server (GGโบร๋) gets it for now
const TEST_GUILD = "1499749727527370912";
const TEST_ONLY = [];
if (GUILD_ID !== TEST_GUILD) for (let i = commands.length - 1; i >= 0; i--) if (TEST_ONLY.includes(commands[i].name)) commands.splice(i, 1);

fetch(`https://discord.com/api/v10/applications/${APP_ID}/guilds/${GUILD_ID}/commands`, {
  method: "PUT",
  headers: { Authorization: `Bot ${TOKEN}`, "Content-Type": "application/json" },
  body: JSON.stringify(commands),
})
  .then(async (r) => {
    const text = await r.text();
    if (!r.ok) throw new Error(`${r.status} ${text}`);
    console.log(`ลงทะเบียน ${JSON.parse(text).length} คำสั่งแล้ว`);
  })
  .catch((err) => {
    console.error("ลงทะเบียนไม่สำเร็จ:", err.message);
    process.exit(1);
  });
