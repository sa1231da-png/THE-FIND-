/* =========================================================
   THE FIND — prototype script
   ========================================================= */

// Prototype only: any of these codes opens the door.
const VALID_CODES = ["GION2027", "THEFIND"];
const STORAGE_KEY = "thefind:code";

const gate = document.getElementById("gate");
const site = document.getElementById("site");
const gateForm = document.getElementById("gateForm");
const codeInput = document.getElementById("code");
const gateMsg = document.getElementById("gateMsg");

/* ---------- small storage helpers (may be blocked in private mode) ---------- */
function saveCode(code) {
  try { sessionStorage.setItem(STORAGE_KEY, code); } catch (e) { /* ignore */ }
}
function loadCode() {
  try { return sessionStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
}
function clearCode() {
  try { sessionStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
}

/* ---------- 1. Headline: letters appear one by one ---------- */
function playHeadline() {
  const lines = document.querySelectorAll(".gate__line");
  let delay = 0.9;   // seconds before the first letter
  const step = 0.055;

  lines.forEach((line) => {
    const text = line.dataset.text;
    line.innerHTML = "";
    for (const ch of text) {
      const span = document.createElement("span");
      if (ch === " ") {
        span.className = "sp";
      } else {
        span.className = "ch";
        span.textContent = ch;
        span.style.animationDelay = delay.toFixed(2) + "s";
      }
      line.appendChild(span);
      delay += step;
    }
    delay += 0.45; // short pause between the two lines
  });

  // show the code field after the sentence has finished
  setTimeout(() => {
    gateForm.classList.add("is-visible");
  }, (delay + 0.4) * 1000);
}

/* ---------- 2. Invitation code ---------- */
function normalise(value) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

gateForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const code = normalise(codeInput.value);

  if (!code) {
    showGateMessage("Enter the code on your card.", "error");
    shake();
    return;
  }

  if (VALID_CODES.includes(code)) {
    showGateMessage("Welcome.", "ok");
    codeInput.blur();
    saveCode(code);
    setTimeout(() => openDoors(code), 700);
  } else {
    showGateMessage("This code is not recognised.", "error");
    shake();
    codeInput.select();
  }
});

function showGateMessage(text, type) {
  gateMsg.textContent = text;
  gateMsg.className = "gate__msg " + (type === "error" ? "is-error" : "is-ok");
}

function shake() {
  gateForm.classList.remove("shake");
  void gateForm.offsetWidth; // restart the animation
  gateForm.classList.add("shake");
}

/* ---------- 3. Doors close, then slide open to reveal the site ---------- */
function openDoors(code) {
  gate.classList.add("is-closing");
  setTimeout(() => {
    enterSite(code);
    gate.classList.add("is-open");
  }, 1000);
}

function enterSite(code) {
  document.body.classList.remove("is-locked");
  site.setAttribute("aria-hidden", "false");
  site.classList.add("is-visible");
  window.scrollTo(0, 0);
  document.getElementById("f-code").value = code;
  revealOnScroll();
}

// Footer link: lock the door again (handy for demoing the intro).
document.getElementById("relock").addEventListener("click", () => {
  clearCode();
  window.location.hash = "";
  window.location.reload();
});

/* ---------- Navigation ---------- */
const nav = document.getElementById("nav");
const navToggle = document.getElementById("navToggle");

navToggle.addEventListener("click", () => {
  const open = nav.classList.toggle("is-open");
  navToggle.setAttribute("aria-expanded", String(open));
  navToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
});
document.querySelectorAll(".nav__menu a").forEach((a) =>
  a.addEventListener("click", () => {
    nav.classList.remove("is-open");
    navToggle.setAttribute("aria-expanded", "false");
  })
);
window.addEventListener("scroll", () => {
  nav.classList.toggle("is-scrolled", window.scrollY > 40);
}, { passive: true });

/* ---------- Fade sections in as they scroll into view ---------- */
function revealOnScroll() {
  const items = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("is-in"));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-in");
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15, rootMargin: "0px 0px -40px 0px" });
  items.forEach((el) => io.observe(el));
}

/* ---------- 4. Collection (placeholder cards) ---------- */
const CARDS = [
  {
    tag: "Vintage",
    name: "1952 Hall of Fame Outfielder",
    meta: "Original issue · Graded 8",
    grade: "8",
    plate: "Legend",
    art: "linear-gradient(160deg, #6b5536, #2a2015)",
    accent: "#e8d3a6",
  },
  {
    tag: "One of One",
    name: "Rookie Autograph Superfractor",
    meta: "1/1 · On-card auto",
    grade: "10",
    plate: "1 / 1",
    art: "linear-gradient(160deg, #a8843f, #3a2a10)",
    accent: "#fff1c9",
  },
  {
    tag: "From Japan",
    name: "Two-Way Phenom Rookie Patch",
    meta: "Numbered /25 · Patch auto",
    grade: "9.5",
    plate: "Rookie",
    art: "linear-gradient(160deg, #7a2a22, #1d0b09)",
    accent: "#f2c1b6",
  },
  {
    tag: "Vintage",
    name: "1968 Slugger Rookie Card",
    meta: "Original issue · Graded 7",
    grade: "7",
    plate: "1968",
    art: "linear-gradient(160deg, #3d4a3a, #121611)",
    accent: "#d6e0cf",
  },
  {
    tag: "Game-Used",
    name: "World Series Bat Relic",
    meta: "Numbered /10 · Bat piece",
    grade: "9",
    plate: "Relic",
    art: "linear-gradient(160deg, #2e3446, #0d0f15)",
    accent: "#cfd6ea",
  },
  {
    tag: "Autograph",
    name: "Cy Young Ace Gold Refractor",
    meta: "Numbered /50 · Signed",
    grade: "10",
    plate: "Gold",
    art: "linear-gradient(160deg, #8a6a2c, #241a0b)",
    accent: "#f6e2b0",
  },
  {
    tag: "Rookie",
    name: "Debut Season Shortstop",
    meta: "First edition · Graded 10",
    grade: "10",
    plate: "Debut",
    art: "linear-gradient(160deg, #4a3a52, #140f17)",
    accent: "#e2d4ea",
  },
  {
    tag: "Kyoto Exclusive",
    name: "The Find Washi Edition",
    meta: "Handled only in the room",
    grade: "—",
    plate: "秘",
    art: "linear-gradient(160deg, #1a1714, #070605)",
    accent: "#c9a96e",
  },
];

// Simple abstract artwork: a stitched baseball over a diamond.
function cardArt(accent, plate) {
  return `
    <svg viewBox="0 0 100 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g fill="none" stroke="${accent}" stroke-opacity="0.18" stroke-width="0.6">
        <path d="M50 70 L80 100 L50 130 L20 100 Z"/>
        <path d="M50 40 L95 85 M50 40 L5 85"/>
      </g>
      <circle cx="50" cy="52" r="24" fill="${accent}" fill-opacity="0.08" stroke="${accent}" stroke-opacity="0.55" stroke-width="0.8"/>
      <g fill="none" stroke="#b3372b" stroke-opacity="0.85" stroke-width="0.9" stroke-dasharray="1.6 1.6">
        <path d="M33 35 C42 44 42 60 33 69"/>
        <path d="M67 35 C58 44 58 60 67 69"/>
      </g>
      <text x="50" y="58" text-anchor="middle" font-family="Cormorant Garamond, serif"
            font-size="${plate.length > 3 ? 11 : 16}" fill="${accent}" fill-opacity="0.9">${plate}</text>
    </svg>`;
}

function renderCards() {
  const wrap = document.getElementById("cards");
  wrap.innerHTML = CARDS.map((c) => `
    <article class="card reveal">
      <div class="card__frame">
        <div class="card__slab"><span>The Find · Cert</span><b>${c.grade}</b></div>
        <div class="card__art" style="--art:${c.art}">
          ${cardArt(c.accent, c.plate)}
          <div class="card__plate">${c.plate}</div>
        </div>
        <div class="card__shine"></div>
      </div>
      <div class="card__info">
        <p class="card__tag">${c.tag}</p>
        <h3 class="card__name">${c.name}</h3>
        <p class="card__meta">${c.meta}</p>
        <p class="card__price">Price on request</p>
      </div>
    </article>
  `).join("");

  wrap.querySelectorAll(".card__frame").forEach(addTilt);
}

// Cards tilt slightly when touched / hovered, with a moving shine.
function addTilt(frame) {
  function move(x, y) {
    const r = frame.getBoundingClientRect();
    const px = (x - r.left) / r.width;   // 0 → 1
    const py = (y - r.top) / r.height;
    const rx = (0.5 - py) * 14;
    const ry = (px - 0.5) * 14;
    frame.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
    frame.style.setProperty("--sx", px * 100 + "%");
    frame.style.setProperty("--sy", py * 100 + "%");
  }
  function reset() {
    frame.style.transform = "";
  }
  frame.addEventListener("pointermove", (e) => move(e.clientX, e.clientY));
  frame.addEventListener("pointerleave", reset);
  frame.addEventListener("pointerup", reset);
  frame.addEventListener("pointercancel", reset);
}

/* ---------- 5. Reservation form ---------- */
// Web app URL from google/SETUP.md. While empty, nothing is sent.
const RESERVE_ENDPOINT = "";
const RESERVE_TIMEOUT = 30000;

const reserveForm = document.getElementById("reserveForm");
const reserveBtn = document.getElementById("reserveBtn");
const formError = document.getElementById("formError");
const dateInput = document.getElementById("f-date");

// earliest selectable date: tomorrow in Kyoto (UTC+9)
dateInput.min = new Date(Date.now() + (24 + 9) * 3600 * 1000).toISOString().slice(0, 10);

// Same id on every retry, so a resent request is never recorded twice.
const requestId = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
let sending = false;

async function sendRequest() {
  const data = new FormData(reserveForm);
  const body = new URLSearchParams();
  data.forEach((value, key) => { if (key !== "interest") body.set(key, value); });
  body.set("interest", data.getAll("interest").join(", "));
  body.set("id", requestId);

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), RESERVE_TIMEOUT);
  try {
    const res = await fetch(RESERVE_ENDPOINT, { method: "POST", body, signal: abort.signal });
    const result = await res.json();
    if (!result.ok) throw new Error(result.error);
  } finally {
    clearTimeout(timer);
  }
}

reserveForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (sending) return;
  const required = reserveForm.querySelectorAll("[required]");
  let firstBad = null;

  required.forEach((field) => {
    const ok = field.value.trim() !== "" && field.checkValidity();
    field.classList.toggle("is-invalid", !ok);
    if (!ok && !firstBad) firstBad = field;
  });

  if (firstBad) {
    formError.textContent = "Please complete your name, a valid email and a preferred date.";
    firstBad.focus();
    return;
  }

  formError.textContent = "";
  if (RESERVE_ENDPOINT) {
    sending = true;
    reserveBtn.disabled = true;
    reserveBtn.textContent = "Sending";
    try {
      await sendRequest();
    } catch (err) {
      formError.textContent = "Your request could not be sent. Please try again in a moment.";
      return;
    } finally {
      sending = false;
      reserveBtn.disabled = false;
      reserveBtn.textContent = "Send request";
    }
    document.getElementById("thanksProto").hidden = true;
  }

  reserveForm.hidden = true;
  const thanks = document.getElementById("thanks");
  thanks.hidden = false;
  thanks.scrollIntoView({ behavior: "smooth", block: "center" });
});

reserveForm.addEventListener("input", (e) => {
  if (e.target.classList.contains("is-invalid")) e.target.classList.remove("is-invalid");
});

/* ---------- Start ---------- */
renderCards();

const remembered = loadCode();
if (remembered && VALID_CODES.includes(remembered)) {
  // already entered a code in this visit → skip the intro
  gate.style.display = "none";
  enterSite(remembered);
} else {
  playHeadline();
  // allow ?code=GION2027 in the QR link to pre-fill the field
  const fromUrl = new URLSearchParams(window.location.search).get("code");
  if (fromUrl) codeInput.value = normalise(fromUrl);
}
