// Lab for A08 Software or Data Integrity Failures. Loaded after lesson.js on this lesson only.
// HMAC and SHA-256 checks use REAL Web Crypto in your browser. The "attacker" effects are text mock-ups
// (nothing is executed, deleted or installed). All keys and data are made up.
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);

  const toggle = $("#secureToggle"), log = $("#logOut"), result = $("#integResult"), tally = $("#tally");
  const ckRole = $("#ckRole"), ckPlan = $("#ckPlan"), ckOut = $("#ckOut"), ckBtn = $("#ckBtn");
  const dsType = $("#dsType"), dsVal = $("#dsVal"), dsOut = $("#dsOut"), dsBtn = $("#dsBtn");
  const upTamper = $("#upTamper"), upBtn = $("#upBtn");
  const done = new Set(), blocked = new Set();
  const stats = { cookies: 0, code: 0, updates: 0 };
  const hasCrypto = !!(window.crypto && window.crypto.subtle);
  const enc = new TextEncoder();
  const secure = () => toggle.checked;

  const SECRET = "demo-server-secret-not-real";
  const ORIGINAL = { user: "sam", role: "user", plan: "free" };
  const GENUINE = "update-2.1-genuine-build";
  const TAMPERED = GENUINE + "+backdoor";

  const hex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, "0")).join("");
  async function hmacHex(msg) {
    const key = await crypto.subtle.importKey("raw", enc.encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    return hex(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
  }
  async function sha256hex(msg) { return hex(await crypto.subtle.digest("SHA-256", enc.encode(msg))); }
  function b64url(str) {
    let bin = ""; enc.encode(str).forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function fromB64url(s) {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
  }

  function span(cls, text) { const e = document.createElement("span"); e.className = cls; e.textContent = text; return e; }
  function showLog(rows) {
    log.textContent = "";
    rows.forEach(([cls, text]) => { log.append(span(cls, text), "\n"); });
    if (log.lastChild) log.removeChild(log.lastChild);
  }
  function say(kind, text) { result.className = "result" + (kind ? " is-" + kind : ""); result.textContent = text; }
  const cut = (s, n) => s.slice(0, n) + "...";

  function paintTally() {
    tally.textContent = "";
    [
      ["Forged cookies the server accepted", String(stats.cookies), stats.cookies > 0],
      ["Times attacker data chose which code ran", String(stats.code), stats.code > 0],
      ["Tampered updates installed", String(stats.updates), stats.updates > 0]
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
  function markBlocked(kind) { blocked.add(kind); if (blocked.size === 3) mark("shield"); }

  /* ---------- Card 1: session cookie ---------- */
  let origSig = "", seq = 0;

  async function renderCookie() {
    const my = ++seq;
    const payload = b64url(JSON.stringify({ user: "sam", role: ckRole.value, plan: ckPlan.value }));
    ckOut.textContent = "";
    ckOut.append(span("in", payload));
    if (secure()) ckOut.append(".", span("dim", origSig ? cut(origSig, 24) : "(signing needs HTTPS or localhost)"));
    if (my !== seq) return;
  }

  async function sendCookie() {
    const sec = secure();
    const changed = ckRole.value !== ORIGINAL.role || ckPlan.value !== ORIGINAL.plan;
    const payload = b64url(JSON.stringify({ user: "sam", role: ckRole.value, plan: ckPlan.value }));
    const rows = [["dim", "GET /account   Cookie: session=" + cut(payload, 18) + (sec ? ".<signature>" : "")]];

    if (!sec) {
      const obj = JSON.parse(fromB64url(payload));          // the server decodes and simply believes it
      rows.push(["dim", "server decoded: " + JSON.stringify(obj)]);
      if (obj.role === "admin") rows.push(["par", "200  admin panel: refunds, user management"]);
      else if (obj.plan === "premium") rows.push(["par", "200  premium features unlocked (no payment)"]);
      else rows.push(["dim", "200  account page for a free user"]);
      showLog(rows);
      if (changed) {
        stats.cookies++; paintTally();
        say("breach", "The server accepted a cookie the user edited. Base64 only changes how the data looks. It is not protection, and nothing proved the server wrote these values.");
        mark("cookie");
      } else {
        say("", "A normal, unmodified cookie. Now change the role or plan and send again.");
      }
      return;
    }

    if (!hasCrypto) { say("breach", "Signing needs HTTPS or localhost for in-browser crypto."); return; }
    const expected = await hmacHex(payload);               // real HMAC-SHA256 over the payload the client sent
    if (expected !== origSig) {
      rows.push(["dim", "server recomputed HMAC: " + cut(expected, 16)]);
      rows.push(["dim", "signature in cookie:    " + cut(origSig, 16)]);
      rows.push(["in", "401  signature mismatch, cookie rejected"]);
      showLog(rows);
      say("safe", "The payload was changed but the signature was not. Only the server holds the secret key, so the attacker cannot produce a valid signature for edited data.");
      markBlocked("cookie");
    } else {
      rows.push(["dim", "signature verified"]);
      rows.push(["dim", "200  account page for a free user"]);
      showLog(rows);
      say("", "A genuine cookie, signature verified. Now change the role or plan and send again.");
    }
  }

  /* ---------- Card 2: unsafe deserialization (simulated) ---------- */
  function renderObj() {
    dsOut.textContent = "";
    dsOut.append("{ ", span("kw", '"@type"'), ": ", span("in", JSON.stringify(dsType.value)), ", ", span("kw", '"value"'), ": ", span("in", JSON.stringify(dsVal.value)), " }");
  }

  function sendObj() {
    const sec = secure(), type = dsType.value, val = dsVal.value.slice(0, 40);
    const rows = [["dim", "POST /import   body: the object above"]];

    if (sec) {
      if (type !== "Profile") {
        rows.push(["in", "400  type not allowed (this endpoint only accepts: Profile)"]);
        showLog(rows);
        say("safe", "The server treats the input as plain data and checks it against an allow-list. The data cannot pick which code runs.");
        markBlocked("deser");
      } else {
        rows.push(["par", "200  profile saved for " + val]);
        showLog(rows);
        say("", "A normal profile import. Try a different type.");
      }
      return;
    }

    // vulnerable: the type named in the data decides which class gets created
    if (type === "Profile") {
      rows.push(["par", "200  Profile created for " + val]);
      showLog(rows);
      say("", "As intended. Now try one of the other types the data can name.");
    } else if (type === "Cleanup") {
      rows.push(["in", "[SIMULATED] Cleanup constructor ran: deleted /tmp/session-cache"]);
      rows.push(["par", "200  object created"]);
      showLog(rows);
      stats.code++; paintTally(); mark("deser");
      say("breach", "Creating the object triggered code the developer never meant to expose. The server instantiated whatever class the incoming data named. Real attacks chain such classes together into full remote code execution.");
    } else {
      rows.push(["in", "[SIMULATED] Command constructor ran: executed '" + val + "' on the server"]);
      rows.push(["par", "200  object created"]);
      showLog(rows);
      stats.code++; paintTally(); mark("deser");
      say("breach", "The attacker's data chose which code ran, and even supplied its argument. Nothing was really executed here, but this is the shape of insecure deserialization leading to remote code execution.");
    }
  }

  /* ---------- Card 3: software update ---------- */
  async function runUpdate() {
    if (!hasCrypto) { say("breach", "Hash checking needs HTTPS or localhost for in-browser crypto."); return; }
    const sec = secure(), tampered = upTamper.checked;
    const downloaded = tampered ? TAMPERED : GENUINE;
    const expected = await sha256hex(GENUINE);               // published in a signed manifest
    const got = await sha256hex(downloaded);
    const rows = [["dim", "Checking for updates... found version 2.1"], ["dim", "Downloading update-2.1.zip from mirror.example"]];

    if (!sec) {
      rows.push(["dim", "No verification performed"]);
      rows.push(["par", "Installed version 2.1"]);
      if (tampered) {
        rows.push(["in", "[SIMULATED] attacker's post-install script ran with full privileges"]);
        stats.updates++; paintTally(); mark("update");
        say("breach", "The updater installed whatever it downloaded. HTTPS protected the connection to the mirror, but it cannot tell whether the file on the mirror was replaced.");
      } else {
        say("", "A genuine update installs normally. Now tick the box so an attacker replaces the file on the mirror.");
      }
      showLog(rows);
      return;
    }

    rows.push(["dim", "expected sha256 (signed manifest): " + cut(expected, 16)]);
    rows.push(["dim", "downloaded file sha256:            " + cut(got, 16)]);
    if (got !== expected) {
      rows.push(["in", "MISMATCH: update rejected, nothing installed"]);
      showLog(rows);
      say("safe", "The hash of the downloaded file did not match the value in the signed manifest, so the updater refused it. A single changed byte gives a completely different hash.");
      markBlocked("update");
    } else {
      rows.push(["par", "hash matches, installing version 2.1"]);
      showLog(rows);
      say("", "A genuine update passes verification and installs. Now tick the box to simulate a replaced file.");
    }
  }

  /* ---------- Controls ---------- */
  ckBtn.addEventListener("click", sendCookie);
  dsBtn.addEventListener("click", sendObj);
  upBtn.addEventListener("click", runUpdate);
  [ckRole, ckPlan].forEach(el => el.addEventListener("input", renderCookie));
  [dsType, dsVal].forEach(el => el.addEventListener("input", renderObj));
  toggle.addEventListener("change", () => {
    stats.cookies = stats.code = stats.updates = 0; paintTally();
    renderCookie();
    showLog([["dim", toggle.checked ? "Integrity checks on: repeat the three attacks." : "Original app on."]]);
    say("", toggle.checked ? "Integrity checks on. Cookies are signed, input is allow-listed and updates are verified." : "Original app on.");
  });

  paintTally(); renderObj();
  showLog([["dim", "Pick an action on the left to see the server's responses."]]);
  (async () => {
    if (hasCrypto) origSig = await hmacHex(b64url(JSON.stringify(ORIGINAL)));
    renderCookie();
  })();
})();
