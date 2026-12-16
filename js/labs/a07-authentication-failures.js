// Lab for A07 Authentication Failures. Loaded after lesson.js on this lesson only.
// A simulated login service. Nothing leaves your browser; all accounts, passwords and tokens are made up.
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const toggle = $("#secureToggle"), log = $("#logOut"), result = $("#authResult"), tally = $("#tally");
  const bfBtn = $("#bfBtn"), stuffBtn = $("#stuffBtn"), jwtBtn = $("#jwtBtn");
  const jwtAlg = $("#jwtAlg"), jwtRole = $("#jwtRole"), jwtOut = $("#jwtOut"), pairsEl = $("#pairs");
  const done = new Set(), blocked = new Set();
  const stats = { attempts: 0, takeovers: 0, admin: false };

  const secure = () => toggle.checked;
  function span(cls, text) { const s = document.createElement("span"); s.className = cls; s.textContent = text; return s; }
  function showLog(rows) {
    log.textContent = "";
    rows.forEach(([cls, text]) => { log.append(span(cls, text), "\n"); });
    if (log.lastChild) log.removeChild(log.lastChild);
    log.scrollTop = log.scrollHeight;
  }
  function say(kind, text) { result.className = "result" + (kind ? " is-" + kind : ""); result.textContent = text; }
  function busy(b) { [bfBtn, stuffBtn, jwtBtn].forEach(x => { x.disabled = b; }); }

  function paintTally() {
    tally.textContent = "";
    [
      ["Guesses the server allowed", String(stats.attempts), false],
      ["Accounts taken over with leaked passwords", String(stats.takeovers), stats.takeovers > 0],
      ["Admin access gained with a forged token", stats.admin ? "yes" : "no", stats.admin]
    ].forEach(([label, val, bad]) => {
      const li = document.createElement("li");
      li.className = bad ? "no" : "ok";
      li.append(span("mark", bad ? "!" : "\u2713"), " " + label + ": ", span("val", val));
      tally.appendChild(li);
    });
  }

  function mark(id) {
    if (done.has(id)) return;
    done.add(id);
    const li = $('[data-ch="' + id + '"]');
    if (li) li.classList.add("is-done");
    if (done.size === 4) window.Abbytes.toast("All four done. Now learn the fix.");
  }
  function markBlocked(kind) {
    blocked.add(kind);
    if (blocked.size === 3) mark("shield");
  }

  /* ---------- Card 1: brute force ---------- */
  const WORDS = ["123456","password","qwerty","letmein","welcome","iloveyou","admin","monkey","dragon","sunshine",
    "football","princess","abc123","master","shadow","login","passw0rd","starwars","hello123","trustno1"];
  const TARGET_PW = "princess";

  async function brute() {
    busy(true);
    const sec = secure(), rows = [["dim", "Target: priya@mail.example  (20 guesses from a common-password list)"]];
    let cracked = false, allowed = 0;
    showLog(rows);
    for (let i = 0; i < WORDS.length; i++) {
      const w = WORDS[i];
      if (sec && i >= 5) {
        rows.push(["in", "#" + (i + 1) + "  429  too many attempts, account locked for 15 minutes"]);
        showLog(rows);
        break;
      }
      allowed++;
      if (w === TARGET_PW) { rows.push(["par", "#" + (i + 1) + "  200  '" + w + "'  logged in as priya"]); cracked = true; showLog(rows); break; }
      rows.push(["dim", "#" + (i + 1) + "  401  '" + w + "'"]);
      showLog(rows);
      await sleep(40);
    }
    stats.attempts += allowed; paintTally();
    if (cracked) {
      say("breach", "Cracked in " + allowed + " guesses. Nothing slowed or stopped the attacker, so a short list of common passwords was enough.");
      mark("brute");
    } else if (sec) {
      say("safe", "Stopped after 5 failed attempts. Real systems usually combine per-account delays, per-IP limits and bot detection, because a hard lockout alone can be abused to lock real users out.");
      markBlocked("brute");
    }
    busy(false);
  }

  /* ---------- Card 2: credential stuffing ---------- */
  const ACCOUNTS = { "sam@mail.example": "sunshine1", "priya@mail.example": "princess", "raj@mail.example": "Trailer#Fox88",
    "meera@mail.example": "Zk9#pLw2!vQe", "dev@mail.example": "hunter2", "tom@mail.example": "Tr0ub4dor&3" };
  const LEAKED = [
    ["sam@mail.example", "sunshine1"], ["priya@mail.example", "iloveyou"], ["raj@mail.example", "Trailer#Fox88"],
    ["dev@mail.example", "hunter2"], ["meera@mail.example", "Spring2023!"], ["tom@mail.example", "password1"],
    ["anita@mail.example", "qwerty123"], ["kiran@mail.example", "letmein"]
  ];

  pairsEl.textContent = "";
  LEAKED.forEach(([e, p]) => { const li = document.createElement("li"); li.textContent = e + " : " + p; pairsEl.appendChild(li); });

  async function stuff() {
    busy(true);
    const sec = secure(), rows = [["dim", "Replaying 8 email:password pairs leaked from a different website"]];
    let takeovers = 0, allowed = 0;
    showLog(rows);
    for (let i = 0; i < LEAKED.length; i++) {
      const [email, pw] = LEAKED[i];
      const tag = "#" + (i + 1) + "  ";
      if (sec && i >= 4) { rows.push(["in", tag + "429  too many attempts from this address"]); showLog(rows); await sleep(40); continue; }
      allowed++;
      const exists = Object.prototype.hasOwnProperty.call(ACCOUNTS, email);
      const match = exists && ACCOUNTS[email] === pw;
      if (!sec) {
        if (!exists) rows.push(["dim", tag + "404  " + email + "  no such user"]);
        else if (!match) rows.push(["dim", tag + "401  " + email + "  wrong password"]);
        else { rows.push(["par", tag + "200  " + email + "  logged in (password reused)"]); takeovers++; }
      } else {
        if (match) rows.push(["dim", tag + "401  " + email + "  second factor required"]);
        else rows.push(["dim", tag + "401  " + email + "  invalid email or password"]);
      }
      showLog(rows);
      await sleep(40);
    }
    stats.attempts += allowed; stats.takeovers += takeovers; paintTally();
    if (!sec && takeovers > 0) {
      say("breach", takeovers + " accounts taken over without guessing anything. Those users reused a password that was already leaked elsewhere. Also notice the server said 'no such user' versus 'wrong password', which tells attackers which emails are real.");
      mark("stuff");
    } else if (sec) {
      say("safe", "Three of the passwords were correct, but a second factor was required, so the attacker gained nothing. Generic errors hide which emails exist, and after 4 attempts this address was refused. Real attackers rotate addresses, which is why MFA matters more than IP limits.");
      markBlocked("stuff");
    }
    busy(false);
  }

  /* ---------- Card 3: forged session token ---------- */
  function b64url(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = ""; bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  const ORIGINAL_SIG = "kQ9v2pXr7sDemoSig";

  function currentToken() {
    const alg = jwtAlg.value, role = jwtRole.value;
    const header = b64url(JSON.stringify({ alg, typ: "JWT" }));
    const payload = b64url(JSON.stringify({ sub: "sam", role }));
    const sig = alg === "none" ? "" : ORIGINAL_SIG;   // an attacker cannot recompute a valid signature
    return { header, payload, sig, alg, role };
  }
  function renderToken() {
    const t = currentToken();
    jwtOut.textContent = "";
    jwtOut.append(span("kw", t.header), ".", span("in", t.payload), ".", span("dim", t.sig || "(empty)"));
  }

  function sendToken() {
    const t = currentToken(), sec = secure();
    const signatureValid = t.alg === "HS256" && t.role === "user";   // signature only matches the original payload
    const rows = [["dim", "GET /admin   Authorization: Bearer <token>"], ["dim", "header alg: " + t.alg + "   payload role: " + t.role]];

    if (sec) {
      if (t.alg !== "HS256") { rows.push(["in", "401  algorithm not allowed (server expects HS256)"]); say("safe", "The server fixes the accepted algorithm itself and never lets the token choose. Tokens with alg none are rejected."); markBlocked("jwt"); }
      else if (!signatureValid) { rows.push(["in", "401  invalid signature"]); say("safe", "The payload was changed but the signature was not, so verification fails. Only the server's secret can produce a valid signature."); markBlocked("jwt"); }
      else { rows.push(["dim", "403  admins only"]); say("", "A genuine token for a normal user. Authenticated, but not authorized for /admin. Now try to forge one."); }
      showLog(rows); return;
    }

    if (t.alg === "none") {
      if (t.role === "admin") {
        rows.push(["par", "200  admin panel: 128 customers, refunds, user management"]);
        stats.admin = true; paintTally();
        say("breach", "Accepted. The server read the algorithm from the token itself, saw 'none', and skipped signature checking. Anyone can write 'role: admin' into a token and become an admin.");
        mark("jwt");
      } else {
        rows.push(["dim", "403  admins only"]);
        say("", "The unsigned token was accepted, but it still says role: user. What if you edit the role?");
      }
    } else if (signatureValid) {
      rows.push(["dim", "403  admins only"]);
      say("", "A genuine token for a normal user. The signature protects the payload, so editing the role alone will not work. The server also takes its instructions about verification from the token. Can you exploit that?");
    } else {
      rows.push(["in", "401  invalid signature"]);
      say("", "Changing the role broke the signature, so this server rejected it. But look at the algorithm menu: what else does the token tell the server?");
    }
    showLog(rows);
  }

  /* ---------- Controls ---------- */
  bfBtn.addEventListener("click", brute);
  stuffBtn.addEventListener("click", stuff);
  jwtBtn.addEventListener("click", sendToken);
  [jwtAlg, jwtRole].forEach(el => el.addEventListener("input", renderToken));
  toggle.addEventListener("change", () => {
    stats.attempts = 0; stats.takeovers = 0; stats.admin = false; paintTally();
    showLog([["dim", toggle.checked ? "Hardened login on: repeat the three attacks." : "Original login on."]]);
    say("", toggle.checked ? "Hardened login on. Rate limiting, MFA, generic errors and a pinned token algorithm are active." : "Original login on.");
  });

  paintTally(); renderToken();
  showLog([["dim", "Pick an attack on the left to see the server's responses."]]);
})();
