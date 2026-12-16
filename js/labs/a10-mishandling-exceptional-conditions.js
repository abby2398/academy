// Lab for A10 Mishandling of Exceptional Conditions. Loaded after lesson.js on this lesson only.
// A simulated payments service. Nothing leaves your browser; all names, money and errors are made up.
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);

  const toggle = $("#secureToggle"), log = $("#logOut"), result = $("#excResult"), tally = $("#tally"), books = $("#books");
  const fgSel = $("#fgSel"), fgBtn = $("#fgBtn");
  const trDest = $("#trDest"), trAmt = $("#trAmt"), trBtn = $("#trBtn");
  const crSel = $("#crSel"), crBtn = $("#crBtn"), badge = $("#svcStatus");
  const done = new Set(), blocked = new Set();
  const secure = () => toggle.checked;

  const START = { alice: 1000, bob: 500 };
  const state = { alice: START.alice, bob: START.bob, refunds: 0, outages: 0, down: false };
  let restartTimer = null;

  function span(cls, text) { const e = document.createElement("span"); e.className = cls; e.textContent = text; return e; }
  function showLog(rows) {
    log.textContent = "";
    rows.forEach(([cls, text]) => { log.append(span(cls, text), "\n"); });
    if (log.lastChild) log.removeChild(log.lastChild);
  }
  function say(kind, text) { result.className = "result" + (kind ? " is-" + kind : ""); result.textContent = text; }
  const rid = () => "req-" + Math.random().toString(16).slice(2, 6);

  function item(list, label, val, bad) {
    const li = document.createElement("li");
    li.className = bad ? "no" : "ok";
    li.append(span("mark", bad ? "!" : "\u2713"), " " + label + ": ", span("val", val));
    list.appendChild(li);
  }
  function paint() {
    const lost = START.alice + START.bob - (state.alice + state.bob);
    tally.textContent = "";
    item(tally, "Refunds issued to an unauthorized caller", String(state.refunds), state.refunds > 0);
    item(tally, "Money lost in failed transfers", "$" + lost, lost > 0);
    item(tally, "Times the service was knocked offline", String(state.outages), state.outages > 0);
    books.textContent = "";
    item(books, "Alice", "$" + state.alice, false);
    item(books, "Bob", "$" + state.bob, false);
    item(books, "Total in the system (should be $" + (START.alice + START.bob) + ")", "$" + (state.alice + state.bob), lost > 0);
    badge.textContent = state.down ? "Service: DOWN (restarting)" : "Service: UP";
    badge.className = "svc " + (state.down ? "down" : "up");
  }

  function mark(id) {
    if (done.has(id)) return;
    done.add(id);
    const li = $('[data-ch="' + id + '"]');
    if (li) li.classList.add("is-done");
    if (done.size === 4) window.Abbytes.toast("All four done. Now learn the fix.");
  }
  function markBlocked(kind) { blocked.add(kind); if (blocked.size === 3) mark("shield"); }

  /* ---------- Card 1: fail open ---------- */
  const TWEAKS = {
    normal:    { label: "normal request",                 err: null },
    empty:     { label: "X-User-Id header left empty",    err: "TypeError: cannot read properties of undefined (reading 'role')" },
    malformed: { label: "role value %%% (malformed)",     err: "PolicyParseError: unexpected token '%' in role" },
    long:      { label: "header of 10,000 characters",    err: "RangeError: header exceeds parser limit (10000 > 256)" }
  };

  fgBtn.addEventListener("click", () => {
    const t = TWEAKS[fgSel.value], sec = secure();
    const rows = [["dim", "POST /admin/refund  amount=$500   (" + t.label + ")"], ["dim", "caller role: support agent (refunds are for finance only)"]];

    if (!t.err) {
      rows.push(["dim", "policy check: role support, refund not permitted"]);
      rows.push(["in", "403  forbidden"]);
      showLog(rows);
      say("", "The normal case: a support agent is correctly refused. Now make the policy check itself break.");
      return;
    }
    rows.push(["in", "policy check raised: " + t.err]);
    if (sec) {
      rows.push(["dim", "error handler: deny by default, log it, alert"]);
      rows.push(["in", "403  request denied   (ref " + rid() + ")"]);
      showLog(rows);
      say("safe", "When the security check cannot decide, the safe answer is no. The error is logged with a reference and nobody gets through by breaking the parser.");
      markBlocked("failopen");
    } else {
      rows.push(["dim", "error handler: catch (e) { return true }   // do not block users if policy breaks"]);
      rows.push(["par", "200  refund of $500 issued"]);
      showLog(rows);
      state.refunds++; paint();
      say("breach", "The policy check crashed on unexpected input, and the error handler let the request through. The developer meant to keep the app available. The attacker only had to send something the parser could not read.");
      mark("failopen");
    }
  });

  /* ---------- Card 2: failed transfer ---------- */
  trBtn.addEventListener("click", () => {
    const dest = trDest.value, sec = secure();
    let amt = Math.floor(Number(trAmt.value));
    if (!Number.isFinite(amt) || amt < 1) { say("", "Enter a whole amount of at least $1."); return; }
    if (amt > state.alice) { showLog([["in", "400  insufficient funds"]]); say("", "Alice only has $" + state.alice + "."); return; }
    const valid = dest === "ACC-002";
    const rows = [["dim", "POST /transfer  from=ACC-001  to=" + dest + "  amount=$" + amt]];

    if (valid) {
      state.alice -= amt; state.bob += amt;
      rows.push(["dim", "debit ACC-001 -$" + amt]); rows.push(["dim", "credit ACC-002 +$" + amt]); rows.push(["par", "200  transfer complete"]);
      showLog(rows); paint();
      say("", "A normal transfer: the total stays the same. Now send money to an account that does not exist.");
      return;
    }

    if (!sec) {
      state.alice -= amt;
      rows.push(["dim", "debit ACC-001 -$" + amt]);
      rows.push(["in", "credit " + dest + " failed:"]);
      rows.push(["in", 'ERROR: insert or update on table "accounts" violates foreign key constraint "accounts_dest_fk"']);
      rows.push(["in", "DETAIL: Key (id)=(" + dest + ") is not present in table \"accounts\"."]);
      rows.push(["in", "500  Internal Server Error (no rollback)"]);
      showLog(rows); paint();
      say("breach", "$" + amt + " has vanished: it was taken from Alice and never delivered. The error message also leaked table and constraint names to the caller. Each step was fine on its own, but nobody designed what happens when step two fails.");
      mark("rollback");
    } else {
      rows.push(["dim", "BEGIN transaction"]);
      rows.push(["dim", "debit ACC-001 -$" + amt]);
      rows.push(["in", "credit " + dest + " failed: no such account"]);
      rows.push(["dim", "ROLLBACK, balances restored"]);
      rows.push(["in", "500  Transfer failed. Reference " + rid()]);
      showLog(rows); paint();
      say("safe", "The two steps are one all-or-nothing transaction, so the failed credit undid the debit. The caller sees only a generic message and a reference, while details go to a private log.");
      markBlocked("rollback");
    }
  });

  /* ---------- Card 3: crash ---------- */
  function setDown(ms) {
    state.down = true; state.outages++; paint();
    clearTimeout(restartTimer);
    restartTimer = setTimeout(() => { state.down = false; paint(); }, ms);
  }

  crBtn.addEventListener("click", () => {
    const kind = crSel.value, sec = secure();
    const labels = { valid: "a valid order", malformed: "malformed JSON:  {\"items\": [1, 2,", huge: "an order with 50,000,000 items" };
    const rows = [["dim", "POST /order   body: " + labels[kind]]];

    if (state.down) {
      rows.push(["in", "503  Service Unavailable (the process is restarting)"]);
      showLog(rows);
      say("breach", "Every customer is seeing this right now, not just the attacker. Wait a few seconds for the restart, then try again.");
      return;
    }
    if (kind === "valid") {
      rows.push(["par", "200  order accepted"]);
      showLog(rows);
      say("", "A normal order. Now send something the developer did not expect.");
      return;
    }
    if (sec) {
      if (kind === "malformed") rows.push(["in", "400  invalid JSON (request rejected, service unaffected)"]);
      else rows.push(["in", "413  too many items (maximum is 100)"]);
      showLog(rows);
      say("safe", "Input is validated at the boundary and a global error handler turns any failure into a clean response. One bad request cannot take the service down.");
      markBlocked("crash");
      return;
    }
    if (kind === "malformed") {
      rows.push(["in", "Uncaught SyntaxError: Unexpected end of JSON input"]);
      rows.push(["in", "process exited with code 1"]);
    } else {
      rows.push(["in", "FATAL: JavaScript heap out of memory"]);
      rows.push(["in", "process killed by the operating system"]);
    }
    rows.push(["dim", "restarting in 3 seconds..."]);
    showLog(rows);
    setDown(3000);
    say("breach", "One request took the whole service offline for everyone. An unhandled exception, or an unbounded input, turns a single bad message into a denial of service.");
    mark("crash");
  });

  toggle.addEventListener("change", () => {
    clearTimeout(restartTimer);
    state.alice = START.alice; state.bob = START.bob; state.refunds = 0; state.outages = 0; state.down = false;
    paint();
    showLog([["dim", toggle.checked ? "Hardened handling on: repeat the three attacks." : "Original service on."]]);
    say("", toggle.checked ? "Hardened handling on. Security checks fail closed, multi-step work is atomic, and input is validated." : "Original service on.");
  });

  paint();
  showLog([["dim", "Pick an action on the left to see what the service does."]]);
})();
