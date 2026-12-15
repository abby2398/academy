// Lab for A04 Cryptographic Failures. Loaded after lesson.js on this lesson only.
// Plain, unsalted and salted modes use REAL SHA-256 hashing in your browser (Web Crypto) against
// a small demo wordlist. The slow-hash mode is simulated, because bcrypt/Argon2 are not built into browsers.
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  // Ordered roughly by popularity: an attacker tries the most common passwords first.
  const WORDS = ["password","123456","12345678","qwerty","abc123","password1","iloveyou","admin","welcome","letmein",
    "monkey","dragon","sunshine","master","shadow","football","baseball","login","passw0rd","qwerty123",
    "admin123","1q2w3e4r","123123","trustno1","princess","starwars","whatever","freedom","hello123","charlie",
    "welcome1","changeme","summer2024","letmein1","monkey123","dragon123","sunshine1","master123","shadow1","football1",
    "baseball1","secret","michael","jennifer","hunter2","batman","superman","jordan23","pass1234","test1234",
    "guest","root","toor","default","computer","internet","cheese","banana","flower","purple"];

  const USERS = [
    { u: "admin", p: "admin123" },
    { u: "priya", p: "iloveyou" },
    { u: "sam",   p: "password1" },
    { u: "raj",   p: "summer2024" },
    { u: "meera", p: "Zk9#pLw2!vQe" },   // long and random: not on any wordlist
    { u: "dev",   p: "123456" },
    { u: "tom",   p: "password1" }       // same password as sam on purpose
  ];

  const SLOW_BUDGET = 12;                 // guesses per user the attacker can afford against a slow hash (demo scale)
  const FAST_RATE = 2e10;                 // rough guesses per second for a fast hash on one modern GPU
  const LIST_SIZE = 14e6;                 // size of a typical leaked-password list

  const form = $("#hashForm"), costEl = $("#costRange"), costVal = $("#costVal");
  const tbody = $("#hashTable tbody"), stats = $("#atkStats"), result = $("#hashResult"), est = $("#estOut");
  const btn = $("#atkBtn");
  const done = new Set();
  const hasCrypto = !!(window.crypto && window.crypto.subtle);

  const salts = {};
  USERS.forEach(x => {
    const a = new Uint8Array(8); crypto.getRandomValues(a);
    salts[x.u] = Array.from(a, b => b.toString(16).padStart(2, "0")).join("");
  });

  let stored = {};       // user -> { full, shown }
  let lastResults = null;

  const mode = () => $('input[name="mode"]:checked').value;
  const cost = () => Number(costEl.value);

  async function sha256hex(str) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, "0")).join("");
  }
  const cut = (s, n) => (s.length > n ? s.slice(0, n) + "..." : s);

  async function prepare() {
    const m = mode();
    stored = {};
    for (const x of USERS) {
      if (m === "plain") stored[x.u] = { full: x.p, shown: x.p };
      else if (!hasCrypto) stored[x.u] = { full: "", shown: "(needs HTTPS or localhost)" };
      else if (m === "unsalted") { const h = await sha256hex(x.p); stored[x.u] = { full: h, shown: cut(h, 20) }; }
      else if (m === "salted") { const h = await sha256hex(salts[x.u] + x.p); stored[x.u] = { full: h, shown: cut(salts[x.u] + ":" + h, 26) }; }
      else { const h = (await sha256hex(salts[x.u] + x.p + cost())).slice(0, 31); stored[x.u] = { full: h, shown: "$2b$" + cost() + "$" + cut(h, 18) }; }
    }
  }

  function render(results) {
    const m = mode();
    tbody.textContent = "";
    const firstByHash = {};
    USERS.forEach(x => { const h = stored[x.u].full; if (m === "unsalted") { (firstByHash[h] = firstByHash[h] || []).push(x.u); } });

    USERS.forEach(x => {
      const tr = document.createElement("tr");
      const tdU = document.createElement("td"); tdU.textContent = x.u;
      const tdS = document.createElement("td"); tdS.textContent = stored[x.u].shown; tdS.title = stored[x.u].full;
      if (m === "unsalted" && firstByHash[stored[x.u].full] && firstByHash[stored[x.u].full].length > 1) {
        tr.className = "dup";
        const others = firstByHash[stored[x.u].full].filter(n => n !== x.u);
        const note = document.createElement("div"); note.className = "dupnote"; note.textContent = "same hash as " + others.join(", ");
        tdS.appendChild(note);
      }
      const tdR = document.createElement("td");
      if (results) {
        if (results.has(x.u)) { tdR.textContent = results.get(x.u); tr.classList.add("cracked"); }
        else { tdR.textContent = "survived"; tdR.className = "survived"; }
      } else { tdR.textContent = "-"; }
      tr.append(tdU, tdS, tdR);
      tbody.appendChild(tr);
    });
  }

  function human(sec) {
    if (sec < 1) return "well under a second";
    if (sec < 120) return Math.round(sec) + " seconds";
    if (sec < 7200) return Math.round(sec / 60) + " minutes";
    if (sec < 172800) return Math.round(sec / 3600) + " hours";
    return Math.round(sec / 86400) + " days";
  }

  function renderEstimate() {
    const m = mode();
    if (!lastResults) { est.textContent = ""; return; }
    let text;
    if (m === "plain") text = "Nothing to crack: the passwords are readable the moment the table leaks.";
    else if (m === "unsalted") text = "One pass over a " + (LIST_SIZE / 1e6) + " million password list serves every user at once: " + human(LIST_SIZE / FAST_RATE) + ".";
    else if (m === "salted") text = "Salting forces separate work per user (" + USERS.length + " users), but a fast hash still finishes the same list in " + human(LIST_SIZE * USERS.length / FAST_RATE) + ".";
    else {
      const rate = 1000 / Math.pow(2, cost() - 12);
      const perUser = LIST_SIZE / rate;
      text = "At work factor " + cost() + " an attacker manages roughly " + Math.round(rate) + " guesses a second per GPU. The same list takes about " + human(perUser) + " per user, or " + human(perUser * USERS.length) + " for all " + USERS.length + ".";
    }
    est.textContent = "Rough estimate with a real " + (LIST_SIZE / 1e6) + " million password list on one modern GPU: " + text;
  }

  function mark(id) {
    if (done.has(id)) return;
    done.add(id);
    const li = $('[data-ch="' + id + '"]');
    if (li) li.classList.add("is-done");
    if (done.size === 4) window.Abbytes.toast("All four modes tried. Now learn the fix.");
  }

  async function runAttack() {
    const m = mode();
    if (m !== "plain" && !hasCrypto) {
      result.className = "result is-breach";
      result.textContent = "This lab needs a secure context (HTTPS or localhost) for in-browser hashing.";
      return;
    }
    btn.disabled = true; btn.textContent = "Attacking...";
    await prepare();
    const results = new Map();
    let hashes = 0;

    if (m === "plain") {
      USERS.forEach(x => results.set(x.u, x.p));
    } else if (m === "unsalted") {
      const lookup = new Map();
      for (const w of WORDS) { lookup.set(await sha256hex(w), w); hashes++; }
      USERS.forEach(x => { if (lookup.has(stored[x.u].full)) results.set(x.u, lookup.get(stored[x.u].full)); });
    } else if (m === "salted") {
      for (const x of USERS) {
        for (const w of WORDS) {
          hashes++;
          if ((await sha256hex(salts[x.u] + w)) === stored[x.u].full) { results.set(x.u, w); break; }
        }
      }
    } else {
      USERS.forEach(x => {
        const idx = WORDS.indexOf(x.p);
        if (idx >= 0 && idx < SLOW_BUDGET) { results.set(x.u, x.p); hashes += idx + 1; } else { hashes += SLOW_BUDGET; }
      });
    }

    lastResults = results;
    render(results);

    const n = results.size;
    stats.textContent = m === "plain"
      ? "Passwords recovered: " + n + " of " + USERS.length + " (no hashing involved)"
      : "Hashes computed: " + hashes + "  |  Passwords recovered: " + n + " of " + USERS.length;

    const survivors = USERS.filter(x => !results.has(x.u)).map(x => x.u);
    const msgs = {
      plain: ["is-breach", "Anyone who reads the table has every password, including the strong one. People reuse passwords, so this also hands attackers access to those users' email and bank accounts."],
      unsalted: ["is-breach", "One pass of " + hashes + " hashes cracked " + n + " users at once, because the same password always gives the same hash. Notice that sam and tom share a hash, so an attacker can see who reuses a password. SHA-256 was designed to be fast, which is the problem here."],
      salted: ["is-breach", "Each user now needed their own guesses (" + hashes + " hashes instead of " + WORDS.length + "), and sam and tom no longer match. But SHA-256 is still so fast that every weak password fell in moments. Salting is necessary, not sufficient."],
      slow: ["is-safe", "A slow, salted hash stretched the attacker's budget. Only the most common passwords fell (" + n + " of " + USERS.length + "), and " + survivors.join(", ") + " survived. Real attackers have more patience, so the work factor and strong passwords both matter."]
    };
    result.className = "result " + msgs[m][0];
    result.textContent = msgs[m][1];
    renderEstimate();
    mark(m);
    btn.disabled = false; btn.textContent = "Run wordlist attack";
  }

  async function reset() {
    lastResults = null;
    stats.textContent = "";
    est.textContent = "";
    result.className = "result";
    result.textContent = "Pick how the passwords were stored, then run the attack.";
    await prepare();
    render(null);
  }

  form.addEventListener("submit", e => { e.preventDefault(); runAttack(); });
  $$('input[name="mode"]').forEach(r => r.addEventListener("change", reset));
  costEl.addEventListener("input", async () => {
    costVal.textContent = costEl.value;
    if (mode() === "slow") { await prepare(); render(lastResults); renderEstimate(); }
  });

  if (!hasCrypto) {
    result.textContent = "Note: in-browser hashing needs HTTPS or localhost. Plain-text mode still works.";
  }
  reset();
  if (!hasCrypto) { result.textContent = "Note: in-browser hashing needs HTTPS or localhost. Plain-text mode still works."; }
})();
