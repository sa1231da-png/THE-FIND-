/* =========================================================
   THE FIND — 予約の受け取り（Google Apps Script）
   設定の手順は google/SETUP.md を参照。
   ========================================================= */

// 招待コードを変えるときは script.js の VALID_CODES も同じにする
const VALID_CODES = ["GION2027", "THEFIND"];
const SHEET_NAME = "予約";
const MAX_REQUESTS_PER_DAY = 100; // 24時間に受け付ける件数の上限
const MAX_REPLIES_PER_DAY = 30;   // 24時間に送る自動返信の上限

const HEADERS = [
  "受付日時", "名前", "メール", "国・地域", "希望日", "人数", "時間帯",
  "興味", "メッセージ", "招待コード", "自動返信", "受付ID", "対応メモ",
];
const COL = { time: 0, email: 2, reply: 10, id: 11 };
const DAY = 24 * 60 * 60 * 1000;

const REPLY_SUBJECT = "THE FIND: your request has been received";
// 悪用を防ぐため、入力された名前や文章はここに入れない
const REPLY_BODY = [
  "Your request has been received.",
  "",
  "This is not yet a confirmation. We will write to you within 48 hours to confirm your visit.",
  "The location is shared only once your visit is confirmed.",
  "",
  "Until then, keep this between us.",
  "",
  "THE FIND",
  "Gion, Kyoto",
  "",
  "If you did not make this request, please disregard this email.",
].join("\n");

/* ---------- 最初に一度だけ手動で実行する ---------- */
function setup() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  PropertiesService.getScriptProperties().setProperty("BOOK_ID", book.getId());
  const sheet = book.getSheetByName(SHEET_NAME) || book.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  }
  MailApp.sendEmail({
    to: Session.getEffectiveUser().getEmail(),
    subject: "THE FIND：予約通知のテスト",
    body: "このメールが届いていれば、通知の準備はできています。",
  });
}

/* ---------- 公開URLをブラウザで開いたときの表示 ---------- */
function doGet() {
  return ContentService.createTextOutput("THE FIND");
}

/* ---------- 予約フォームから届いたとき ---------- */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    return respond(receive(e.parameter));
  } catch (err) {
    console.error(err);
    return respond({ ok: false, error: "server" });
  } finally {
    lock.releaseLock();
  }
}

function respond(result) {
  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

function receive(p) {
  // 人には見えない欄。埋まっていれば自動プログラムなので、記録せず終える
  if (p.website) return { ok: true };

  const line = (value, max) =>
    String(value || "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max);
  const r = {
    id: line(p.id, 64),
    name: line(p.name, 100),
    email: line(p.email, 254),
    country: line(p.country, 100),
    date: line(p.date, 10),
    guests: line(p.guests, 2),
    time: line(p.time, 60),
    interest: line(p.interest, 100),
    message: String(p.message || "").trim().slice(0, 2000),
    code: line(p.code, 20).toUpperCase(),
  };

  if (!VALID_CODES.includes(r.code)) return { ok: false, error: "code" };
  const valid = r.id && r.name && /^[1-4]$/.test(r.guests) &&
    // 宛先を複数にできる記号（, ; < >）も拒否する
    /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(r.email) &&
    /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.date > kyotoToday();
  if (!valid) return { ok: false, error: "invalid" };

  const bookId = PropertiesService.getScriptProperties().getProperty("BOOK_ID");
  const sheet = SpreadsheetApp.openById(bookId).getSheetByName(SHEET_NAME);
  const rows = sheet.getDataRange().getValues().slice(1);

  // 通信が切れて再送された同じ予約は、二重に記録しない
  if (rows.some((row) => row[COL.id] === r.id)) return { ok: true };

  const recent = rows.filter((row) => Date.now() - new Date(row[COL.time]).getTime() < DAY);
  if (recent.length >= MAX_REQUESTS_PER_DAY) return { ok: false, error: "limit" };

  // 先頭の ' で必ず文字として保存する（= で始まる入力が数式として動くのを防ぐ）
  const text = (value) => "'" + value;
  sheet.appendRow([
    new Date(), text(r.name), text(r.email), text(r.country), text(r.date), text(r.guests),
    text(r.time), text(r.interest), text(r.message), text(r.code), "", text(r.id), "",
  ]);
  const rowNumber = sheet.getLastRow();

  // ここから先のメールが失敗しても、予約は記録済みなので受付は成功とする
  let reply = "上限のため未送信";
  const sameGuest = recent.some((row) =>
    String(row[COL.email]).toLowerCase() === r.email.toLowerCase());
  const sentCount = recent.filter((row) => row[COL.reply] === "送信済み").length;
  try {
    notifyOwner(r);
  } catch (err) {
    console.error(err);
  }
  if (sameGuest) {
    reply = "24時間以内に受付済みのため省略";
  } else if (sentCount < MAX_REPLIES_PER_DAY) {
    try {
      MailApp.sendEmail({ to: r.email, subject: REPLY_SUBJECT, body: REPLY_BODY, name: "THE FIND" });
      reply = "送信済み";
    } catch (err) {
      console.error(err);
      reply = "失敗";
    }
  }
  sheet.getRange(rowNumber, COL.reply + 1).setValue(reply);
  return { ok: true };
}

function notifyOwner(r) {
  MailApp.sendEmail({
    to: Session.getEffectiveUser().getEmail(),
    replyTo: r.email,
    subject: "予約リクエスト：" + r.date + " " + r.name,
    body: [
      "新しい予約リクエストが届きました。",
      "このメールに返信すると、お客様に直接届きます。",
      "",
      "名前：" + r.name,
      "メール：" + r.email,
      "国・地域：" + r.country,
      "希望日：" + r.date,
      "人数：" + r.guests,
      "時間帯：" + r.time,
      "興味：" + r.interest,
      "招待コード：" + r.code,
      "",
      "メッセージ：",
      r.message,
    ].join("\n"),
  });
}

function kyotoToday() {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
