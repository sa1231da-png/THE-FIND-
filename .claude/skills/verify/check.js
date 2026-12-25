// THE FIND の動作確認。使い方: node check.js <スクリーンショットの保存先>
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { pathToFileURL } = require("url");

const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "thefind-"));
fs.mkdirSync(out, { recursive: true });
const url = pathToFileURL(path.resolve(__dirname, "../../../index.html")).href;
const CODE = "GION2027";
const FAKE_ENDPOINT = "https://reserve.example/exec";
const scriptSource = fs.readFileSync(path.resolve(__dirname, "../../../script.js"), "utf8");
const SCREENS = [
  { name: "phone", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
  { name: "desktop", viewport: { width: 1280, height: 800 } },
];

let failed = 0;
async function run(browser, { name, ...options }) {
  // 画面ごとに同時に動かすので、結果はためておいて最後にまとめて出す
  const lines = ["\n== " + name];
  async function check(label, fn) {
    let ok = false, note = "";
    try { ok = await fn(); } catch (e) { note = " (" + e.message.split("\n")[0] + ")"; }
    if (!ok) failed++;
    lines.push((ok ? "OK    " : "FAIL  ") + label + note);
  }
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  // 本物の予約を送らないよう、送信先を必ず偽物に差し替える
  let endpoint = FAKE_ENDPOINT;
  const pattern = /const RESERVE_ENDPOINT = "[^"]*";/;
  if (!pattern.test(scriptSource)) throw new Error("RESERVE_ENDPOINT が見つからない");
  await page.route("**/script.js", (route) => route.fulfill({
    contentType: "text/javascript",
    body: scriptSource.replace(pattern, `const RESERVE_ENDPOINT = "${endpoint}";`),
  }));
  const sent = [];
  let answer = { status: 200, body: '{"ok":true}' };
  await page.route(FAKE_ENDPOINT, async (route) => {
    sent.push(Object.fromEntries(new URLSearchParams(route.request().postData())));
    await new Promise((r) => setTimeout(r, 500));
    if (!answer) return route.abort();
    return route.fulfill({ ...answer, contentType: "application/json", headers: { "access-control-allow-origin": "*" } });
  });
  page.on("pageerror", (e) => errors.push(e.message));
  const shot = (n, fullPage = false) =>
    page.screenshot({ path: path.join(out, `${name}-${n}.png`), fullPage });
  const waitText = (sel, text) =>
    page.waitForFunction(([s, t]) => document.querySelector(s).textContent === t, [sel, text]).then(() => true);
  const noOverflow = () =>
    page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

  // 入口
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await check("見出しのあとにコード欄が出る", async () => {
    await page.waitForSelector("#gateForm.is-visible");
    return true;
  });
  await page.waitForTimeout(1200);
  await shot("1-gate");
  await check("空欄では入れない", async () => {
    await page.click(".gate__submit");
    return waitText("#gateMsg", "Enter the code on your card.");
  });
  await check("間違ったコードでは入れない", async () => {
    await page.fill("#code", "WRONG");
    await page.click(".gate__submit");
    await waitText("#gateMsg", "This code is not recognised.");
    await page.waitForTimeout(2000);
    return page.evaluate(() => document.body.classList.contains("is-locked"));
  });
  await check("QRコード用のURLでコードが入力済みになる", async () => {
    await page.goto(url + "?code=gion2027", { waitUntil: "domcontentloaded" });
    return (await page.inputValue("#code")) === CODE;
  });
  await check("正しいコードで扉が開く", async () => {
    await page.waitForSelector("#gateForm.is-visible");
    await page.click(".gate__submit");
    await page.waitForSelector("#gate.is-open", { state: "attached" });
    await page.waitForSelector("#gate", { state: "hidden" });
    return page.isVisible(".hero__title");
  });
  await page.waitForTimeout(1200);
  await shot("2-hero");

  // メニュー（ページ途中で開く）
  await page.evaluate(() => window.scrollTo({ top: 900, behavior: "instant" }));
  await page.waitForSelector("#nav.is-scrolled");
  await page.waitForTimeout(600);
  if (await page.isVisible("#navToggle")) {
    await check("ページ途中で開いたメニューが画面全体を覆う", async () => {
      await page.click("#navToggle");
      await page.waitForTimeout(600);
      await shot("3-menu");
      const box = await page.locator("#navMenu").boundingBox();
      return box.y <= 0 && box.height >= options.viewport.height - 1;
    });
  }
  await check("メニューのReserveで予約欄へ移動する", async () => {
    await page.click('#navMenu a[href="#reserve"]');
    await page.waitForFunction(() => {
      const top = document.getElementById("reserve").getBoundingClientRect().top;
      return Math.abs(top) < 5;
    });
    return !(await page.evaluate(() => document.getElementById("nav").classList.contains("is-open")));
  });

  // カードと全体
  await check("カードが表示される", async () => (await page.locator(".card").count()) > 0);
  await check("最後まで見るとすべての文章が現れる", async () => {
    const height = await page.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y <= height; y += 300) {
      await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
      await page.waitForTimeout(60);
    }
    await page.waitForTimeout(1100);
    return (await page.locator(".reveal:not(.is-in)").count()) === 0;
  });
  await check("横にはみ出していない", noOverflow);
  await shot("4-full", true);

  // 予約フォーム
  await check("招待コードが予約欄に引き継がれる", async () => (await page.inputValue("#f-code")) === CODE);
  await check("未入力では送信できない", async () => {
    await page.click("#reserveForm .btn");
    return (await page.textContent("#formError")) !== "" && (await page.isHidden("#thanks"));
  });
  await page.fill("#f-name", "Test Guest");
  await page.fill("#f-date", await page.evaluate(() => {
    const d = new Date(); d.setDate(d.getDate() + 30); return d.toISOString().slice(0, 10);
  }));
  await check("おかしなメールアドレスでは送信できない", async () => {
    await page.fill("#f-email", "not-an-email");
    await page.click("#reserveForm .btn");
    return (await page.isHidden("#thanks")) && sent.length === 0;
  });
  await page.fill("#f-email", "guest@example.com");
  await page.fill("#f-msg", "=1+1 & 日本語");
  await page.locator("#reserveForm .form__chips label").nth(0).click();
  await page.locator("#reserveForm .form__chips label").nth(2).click();
  for (const [label, bad] of [
    ["通信が切れたとき", null],
    ["受け取り側が断ったとき", { status: 200, body: '{"ok":false,"error":"limit"}' }],
    ["受け取り側が壊れているとき", { status: 500, body: "<html>" }],
  ]) {
    await check(label + "は、入力を残してもう一度送れる", async () => {
      answer = bad;
      await page.click("#reserveBtn");
      await waitText("#formError", "Your request could not be sent. Please try again in a moment.");
      return (await page.isHidden("#thanks")) && (await page.isEnabled("#reserveBtn")) &&
        (await page.inputValue("#f-name")) === "Test Guest";
    });
  }
  await shot("5-error");
  answer = { status: 200, body: '{"ok":true}' };
  await check("正しく入力すると受付画面になる", async () => {
    sent.splice(0, sent.length, sent[0]);
    // 連打しても一度しか送らない
    await page.evaluate(() => {
      const f = document.getElementById("reserveForm");
      f.requestSubmit(); f.requestSubmit(); f.requestSubmit();
    });
    await page.waitForSelector("#thanks", { state: "visible" });
    return (await page.isHidden("#reserveForm")) && (await page.isHidden("#thanksProto")) && sent.length === 2;
  });
  await check("入力した内容がそのまま送られ、再送でも受付IDが同じ", async () => {
    const [first, last] = sent;
    return last.name === "Test Guest" && last.email === "guest@example.com" &&
      last.message === "=1+1 & 日本語" && last.interest === "vintage, autograph" &&
      last.guests === "2" && last.code === CODE && last.website === "" &&
      last.time.startsWith("Evening") && Boolean(last.id) && first.id === last.id;
  });
  await page.waitForTimeout(1500);
  await shot("6-thanks");

  // 再訪と退出
  await check("読み込み直しても入口は省略される", async () => {
    await page.goto(url, { waitUntil: "domcontentloaded" });
    return page.isHidden("#gate");
  });
  await check("送信先が未設定なら、送っていないと正直に表示する", async () => {
    endpoint = "";
    const before = sent.length;
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.fill("#f-name", "Test Guest");
    await page.fill("#f-email", "guest@example.com");
    await page.fill("#f-date", await page.getAttribute("#f-date", "min"));
    await page.click("#reserveBtn");
    await page.waitForSelector("#thanksProto", { state: "visible" });
    return sent.length === before;
  });
  await check("Leave quietlyで入口に戻る", async () => {
    await page.click("#relock");
    await page.waitForSelector("#gate", { state: "visible" });
    return page.evaluate(() => document.body.classList.contains("is-locked"));
  });
  await check("スクリプトのエラーがない", async () => {
    if (errors.length) lines.push("      " + errors.join("\n      "));
    return errors.length === 0;
  });
  await context.close();
  return lines.join("\n");
}

(async () => {
  const browser = await chromium.launch();
  try {
    const results = await Promise.all(SCREENS.map((screen) => run(browser, screen)));
    results.forEach((text) => console.log(text));
  } finally {
    await browser.close();
  }
  console.log(`\n${failed ? failed + "件の失敗" : "すべてOK"}  画像: ${out}`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
