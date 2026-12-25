// google/reservation.gs の確認。Googleの機能を偽物に置き換えるので、何も送信されない。
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const source = fs.readFileSync(path.resolve(__dirname, "../../../google/reservation.gs"), "utf8");
const site = fs.readFileSync(path.resolve(__dirname, "../../../script.js"), "utf8");
let failed = 0;
function check(label, fn) {
  let ok = false, note = "";
  try { ok = fn(); } catch (e) { note = " (" + e.message + ")"; }
  if (!ok) failed++;
  console.log((ok ? "OK    " : "FAIL  ") + label + note);
}

function start({ mailFails = false } = {}) {
  const rows = [], raw = [], mails = [], props = {};
  // 本物の表と同じく、先頭の ' は文字扱いの印として外れる
  const cell = (v) => (typeof v === "string" && v[0] === "'" ? v.slice(1) : v);
  const sheet = {
    getLastRow: () => rows.length,
    appendRow: (r) => { raw.push(r); rows.push(r.map(cell)); },
    setFrozenRows() {},
    getDataRange: () => ({ getValues: () => rows.map((r) => [...r]) }),
    getRange: (r, c) => ({ setValue: (v) => { rows[r - 1][c - 1] = v; } }),
  };
  let made = false;
  const book = {
    getId: () => "book",
    getSheetByName: () => (made ? sheet : null),
    insertSheet: () => { made = true; return sheet; },
  };
  const context = vm.createContext({
    console: { error() {} },
    SpreadsheetApp: { getActiveSpreadsheet: () => book, openById: () => book },
    PropertiesService: { getScriptProperties: () => ({ setProperty: (k, v) => { props[k] = v; }, getProperty: (k) => props[k] }) },
    MailApp: { sendEmail: (m) => { if (mailFails && mails.length) throw new Error("mail"); mails.push(m); } },
    Session: { getEffectiveUser: () => ({ getEmail: () => "owner@example.com" }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: {
      MimeType: { JSON: "json" },
      createTextOutput: (text) => ({ text, setMimeType() { return this; } }),
    },
  });
  vm.runInContext(source, context);
  context.setup();
  mails.length = mailFails ? 1 : 0;
  let n = 0;
  const post = (change = {}) => JSON.parse(context.doPost({ parameter: {
    id: "id" + n++, name: "Test Guest", email: "guest@example.com", country: "USA",
    date: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10), guests: "2",
    time: "Evening", interest: "vintage", message: "Hello", code: "GION2027", website: "", ...change,
  } }).text);
  return { rows, raw, mails, post, context };
}

check("予約が記録され、店とお客様に1通ずつ届く", () => {
  const s = start();
  return s.post().ok && s.rows.length === 2 && s.rows[0].length === s.rows[1].length &&
    s.mails.map((m) => m.to).join() === "owner@example.com,guest@example.com" &&
    s.mails[0].replyTo === "guest@example.com" && s.rows[1][10] === "送信済み";
});
check("お客様へのメールに、入力された文章が混ざらない", () => {
  const s = start();
  s.post({ name: "SPAMNAME", message: "SPAMTEXT" });
  return !/SPAM/.test(s.mails[1].subject + s.mails[1].body);
});
check("同じ受付IDの再送は二重に記録しない", () => {
  const s = start();
  return s.post({ id: "x" }).ok && s.post({ id: "x" }).ok && s.rows.length === 2 && s.mails.length === 2;
});
check("おかしな内容は記録もメールもしない", () => {
  const s = start();
  const bad = [
    { code: "WRONG" }, { name: " " }, { email: "x" }, { email: "a@b.co,c@d.co" }, { email: "a@b" },
    { date: "2020-01-01" }, { date: "soon" }, { guests: "9" }, { id: "" }, { name: undefined },
  ];
  return bad.every((b) => s.post(b).ok === false) && s.rows.length === 1 && s.mails.length === 0;
});
check("自動プログラムの送信は記録しない", () => {
  const s = start();
  s.post({ website: "http://spam" });
  return s.rows.length === 1 && s.mails.length === 0;
});
check("入力はすべて文字として保存する（数式にならない）", () => {
  const s = start();
  s.post({ name: "=HYPERLINK(1)", message: "+1", country: "@x" });
  return s.raw[1].slice(1, 10).every((v) => v[0] === "'");
});
check("改行でメールの件名を壊せない", () => {
  const s = start();
  s.post({ name: "A\r\nBcc: x@example.com" });
  return !/[\r\n]/.test(s.mails[0].subject);
});
check("同じ人への自動返信は24時間に1通", () => {
  const s = start();
  s.post(); s.post({ email: "GUEST@example.com" });
  return s.rows.length === 3 && s.mails.filter((m) => m.to !== "owner@example.com").length === 1;
});
check("自動返信は30通、受付は100件で止まる", () => {
  const s = start();
  const results = Array.from({ length: 101 }, (_, i) => s.post({ email: `g${i}@example.com` }).ok);
  return results.slice(0, 100).every(Boolean) && results[100] === false && s.rows.length === 101 &&
    s.mails.filter((m) => m.to !== "owner@example.com").length === 30;
});
check("メールが失敗しても予約は残る", () => {
  const s = start({ mailFails: true });
  return s.post().ok && s.rows.length === 2 && s.rows[1][10] === "失敗";
});
check("招待コードがサイト側と同じ", () => {
  const codes = (t) => t.match(/VALID_CODES = (\[.*?\])/)[1];
  return codes(source) === codes(site);
});

console.log(failed ? failed + "件の失敗" : "すべてOK");
process.exit(failed ? 1 : 0);
