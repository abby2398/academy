// Lab for A09 Security Logging & Alerting Failures. Loaded after lesson.js on this lesson only.
// A simulated company, attack and log file. Every name, address and number here is made up.
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const toggle = $("#secureToggle"), playBtn = $("#playBtn"), resetBtn = $("#resetBtn");
  const logOut = $("#logOut"), alertsEl = $("#alerts"), facts = $("#facts"), summary = $("#detectSummary");
  const liIn = $("#liIn"), liBtn = $("#liBtn"), liClear = $("#liClear"), fileLog = $("#fileLog"), liResult = $("#liResult");
  const done = new Set();
  const secure = () => toggle.checked;
  let running = false, ran = false;

  const EVENTS = [
    { when: "Day 1  02:10", poor: ["dim", "ERROR  401 Unauthorized (x412)  no username, no source IP recorded"],
      good: ["par", "auth.login_failed x412  distinct_ip=380  window=5m"],
      alert: "Day 1  02:15  Credential stuffing pattern: 412 failures from 380 addresses in 5 minutes", first: true },
    { when: "Day 1  02:16", poor: ["dim", "(nothing: successful logins are not logged)"],
      good: ["par", "auth.login_success  user=dev  ip=203.0.113.7  (after failures from the same range)"],
      alert: "Day 1  02:16  Successful login right after a burst of failures from the same range" },
    { when: "Day 2  11:42", poor: ["dim", "(nothing: page views and searches are not logged)"],
      good: ["par", "auth.login_success  user=dev  country=NEW  geo_velocity=impossible"],
      alert: "Day 2  11:42  dev signed in from a country never seen before" },
    { when: "Day 3  03:05", poor: ["dim", "(nothing: data exports are not logged)"],
      good: ["par", "data.export  user=dev  role=support  rows=50000"],
      alert: "Day 3  03:05  Bulk export of 50,000 rows by a non-admin role" },
    { when: "Day 4  03:20", poor: ["dim", "(nothing: admin actions are not logged)"],
      good: ["par", "admin.user_created  user=support2  role=admin  by=dev"],
      alert: "Day 4  03:20  New administrator account created outside a change window" },
    { when: "Day 5  04:00", poor: ["dim", "(nothing: outbound traffic is not monitored)"],
      good: ["par", "net.egress  bytes=2.1GB  dest=198.51.100.9  new_destination=true"],
      alert: "Day 5  04:00  2 GB sent to a destination never used before" }
  ];
  const WHAT = [
    "412 failed logins from 380 addresses in five minutes (credential stuffing)",
    "Three of those logins succeed, including the account dev",
    "dev signs in from a new country and browses customer records",
    "dev exports 50,000 customer records",
    "A new administrator account, support2, is created",
    "2 GB of data is sent to an unknown external address"
  ];

  function span(cls, text) { const e = document.createElement("span"); e.className = cls; e.textContent = text; return e; }
  function mark(id) {
    if (done.has(id)) return;
    done.add(id);
    const li = $('[data-ch="' + id + '"]');
    if (li) li.classList.add("is-done");
    if (done.size === 4) window.Abbytes.toast("All four done. Now learn the fix.");
  }

  function paintFacts(first, seen) {
    facts.textContent = "";
    [
      ["First alert", first, first === "never"],
      ["Events you can investigate", seen + " of " + EVENTS.length, seen === 0],
      ["Events you were blind to", (EVENTS.length - seen) + " of " + EVENTS.length, seen < EVENTS.length]
    ].forEach(([label, val, bad]) => {
      const li = document.createElement("li");
      li.className = bad ? "no" : "ok";
      li.append(span("mark", bad ? "!" : "\u2713"), " " + label + ": ", span("val", val));
      facts.appendChild(li);
    });
  }

  function resetTimeline() {
    logOut.textContent = "";
    logOut.append(span("dim", "Press Play attack to watch six attacker actions happen over five days."));
    alertsEl.textContent = "";
    const li = document.createElement("li"); li.className = "ok"; li.append(span("mark", "-"), " No alerts yet"); alertsEl.appendChild(li);
    summary.className = "result"; summary.textContent = "";
    paintFacts("-", 0);
    ran = false;
  }

  async function play() {
    if (running) return;
    running = true; playBtn.disabled = true; toggle.disabled = true;
    const sec = secure();
    logOut.textContent = ""; alertsEl.textContent = ""; summary.className = "result"; summary.textContent = "";
    let seen = 0, first = "never";

    for (let i = 0; i < EVENTS.length; i++) {
      const ev = EVENTS[i];
      logOut.append(span("kw", ev.when + "  "), span("", WHAT[i]), "\n");
      const line = sec ? ev.good : ev.poor;
      logOut.append(span(line[0], "   log: " + line[1]), "\n\n");
      logOut.scrollTop = logOut.scrollHeight;
      if (sec) {
        seen++;
        const li = document.createElement("li"); li.className = "no";
        li.append(span("mark", "!"), " " + ev.alert); alertsEl.appendChild(li);
        if (ev.first) first = "Day 1  02:15 (5 minutes in)";
      }
      paintFacts(first, seen);
      await sleep(520);
    }

    if (sec) {
      summary.className = "result is-safe";
      summary.textContent = "Caught on day 1, five minutes after the attack began, and again at every later step. You could force password resets, block the addresses and cut the attacker off before 50,000 records left. Your logs also answer who, what, when and from where.";
      mark("detect");
    } else {
      summary.className = "result is-breach";
      summary.textContent = "You never noticed. In this scenario a customer reported fraud 87 days later, and you cannot say what was taken, because almost nothing was recorded. The attack succeeded not because defences failed at the door, but because nobody was looking.";
      mark("blind");
    }
    ran = true; running = false; playBtn.disabled = false; toggle.disabled = false;
  }

  /* ---------- Card 2: forging a log line ---------- */
  let tick = 0;
  const stamp = () => { tick++; return "2026-12-16T09:14:" + String(3 + tick).padStart(2, "0") + "Z"; };

  function submitLogin() {
    const raw = liIn.value || "";
    const forged = raw.split("\n").filter(l => l.trim()).length > 1;

    if (!secure()) {
      const lines = (stamp() + " WARN  auth.login_failed user=" + raw).split("\n");
      lines.forEach((l, i) => { fileLog.append(span(i === 0 ? "dim" : "in", l), "\n"); });
      if (forged) {
        liResult.className = "result is-breach";
        liResult.textContent = "The attacker's text became extra, believable log lines. Someone reading this file later would see a successful administrator login that never happened, and could be misled or distracted during an investigation.";
        mark("inject");
      } else {
        liResult.className = "result";
        liResult.textContent = "A normal failed login. Now insert the example and submit again.";
      }
    } else {
      fileLog.append(span("dim", JSON.stringify({ ts: stamp(), level: "WARN", event: "auth.login_failed", user: raw, ip: "203.0.113.7" })), "\n");
      if (forged) {
        liResult.className = "result is-safe";
        liResult.textContent = "The newline was escaped inside a JSON string, so the whole input stayed on one line and is clearly marked as data. Structured logging makes this class of forgery much harder.";
        mark("fixlog");
      } else {
        liResult.className = "result";
        liResult.textContent = "A normal failed login, written as one structured line. Try the example with a newline.";
      }
    }
    fileLog.scrollTop = fileLog.scrollHeight;
  }

  /* ---------- Controls ---------- */
  playBtn.addEventListener("click", play);
  resetBtn.addEventListener("click", () => { if (!running) resetTimeline(); });
  liBtn.addEventListener("click", submitLogin);
  liClear.addEventListener("click", () => { fileLog.textContent = ""; liResult.className = "result"; liResult.textContent = ""; });
  document.querySelectorAll("[data-fill]").forEach(b => b.addEventListener("click", () => {
    liIn.value = b.dataset.fill.replace(/\\n/g, "\n");
    liIn.focus();
  }));
  toggle.addEventListener("change", () => {
    if (running) return;
    resetTimeline();
    liResult.className = "result"; liResult.textContent = "";
    fileLog.textContent = "";
  });

  resetTimeline();
})();
