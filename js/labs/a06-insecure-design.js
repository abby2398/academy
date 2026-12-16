// Lab for A06 Insecure Design. Loaded after lesson.js on this lesson only.
// A simulated shop. The coupon race uses real overlapping timers in your browser so the timing is genuine,
// but nothing talks to a server and no money is involved.
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  const PRICE = 100, COUPON = 50;
  const toggle = $("#secureToggle"), log = $("#logOut"), result = $("#designResult"), books = $("#books");
  const raceN = $("#raceN"), raceNVal = $("#raceNVal"), raceBtn = $("#raceBtn");
  const qtyIn = $("#qtyIn"), qtyBtn = $("#qtyBtn");
  const done = new Set();
  const ledger = { discount: 0, unpaid: 0, refund: 0 };

  const secure = () => toggle.checked;
  const rand = (a, b) => a + Math.random() * (b - a);
  function span(cls, text) { const s = document.createElement("span"); s.className = cls; s.textContent = text; return s; }

  function showLog(rows) {
    log.textContent = "";
    rows.forEach(([cls, text]) => { log.append(span(cls, text), "\n"); });
    if (log.lastChild) log.removeChild(log.lastChild);
  }
  function say(kind, text) { result.className = "result" + (kind ? " is-" + kind : ""); result.textContent = text; }

  function paintBooks() {
    books.textContent = "";
    [
      ["Discount given away", "$" + ledger.discount, ledger.discount > COUPON],
      ["Unpaid orders confirmed", String(ledger.unpaid), ledger.unpaid > 0],
      ["Refunds owed for goods never bought", "$" + ledger.refund, ledger.refund > 0]
    ].forEach(([label, val, bad]) => {
      const li = document.createElement("li");
      li.className = bad ? "no" : "ok";
      li.append(span("mark", bad ? "!" : "\u2713"), " " + label + ": ", span("val", val));
      books.appendChild(li);
    });
  }

  function mark(id) {
    if (done.has(id)) return;
    done.add(id);
    const li = $('[data-ch="' + id + '"]');
    if (li) li.classList.add("is-done");
    if (done.size === 4) window.Abbytes.toast("All four flaws found. Now learn the fix.");
  }

  /* ---------- Card 1: coupon race ---------- */
  async function runRace() {
    const n = Number(raceN.value);
    const sec = secure();
    raceBtn.disabled = true;
    const coupon = { used: false };           // each press starts with a fresh, unused coupon
    const jobs = [];

    for (let i = 1; i <= n; i++) {
      jobs.push(new Promise(resolve => {
        setTimeout(() => {                     // requests arrive at slightly different moments
          if (sec) {
            // check and set happen in ONE synchronous step: this is what "atomic" means
            if (coupon.used) { resolve({ i, ok: false }); return; }
            coupon.used = true;
            setTimeout(() => resolve({ i, ok: true }), rand(30, 60));
          } else {
            const seenUsed = coupon.used;      // 1. check
            setTimeout(() => {                 // 2. slow work (payment gateway, database)
              if (seenUsed) resolve({ i, ok: false });
              else { coupon.used = true; resolve({ i, ok: true }); } // 3. act
            }, rand(30, 60));
          }
        }, rand(0, 50));
      }));
    }

    const res = (await Promise.all(jobs)).sort((a, b) => a.i - b.i);
    const wins = res.filter(r => r.ok).length;
    showLog(res.map(r => r.ok
      ? ["par", "#" + r.i + "  200 OK    coupon applied (-$" + COUPON + ")"]
      : ["in",  "#" + r.i + "  409       coupon already used"]));
    ledger.discount += wins * COUPON;
    paintBooks();

    if (sec) {
      say("safe", "Exactly one request won, however many you send. Check and set happen as a single atomic step, so the others are rejected.");
    } else if (wins >= 2) {
      say("breach", "A coupon meant to work once was applied " + wins + " times (-$" + wins * COUPON + "). Every request checked 'is it used?' before any of them recorded 'used'. Nothing was hacked: the design left a gap between the check and the update.");
      mark("race");
    } else if (n === 1) {
      say("", "Works as designed with a single request. The danger only appears when requests overlap.");
      mark("normal");
    } else {
      say("", "Only one got through this time because the rest arrived after it was recorded. Send more at once and try again.");
    }
    if (!sec && n === 1) mark("normal");
    raceBtn.disabled = false;
  }

  /* ---------- Card 2: workflow ---------- */
  $("#flowFollow").addEventListener("click", () => {
    showLog([
      ["par", "POST /cart           200 OK"],
      ["par", "POST /order/pay      200 OK   charged $" + PRICE],
      ["par", "POST /order/confirm  200 OK   order confirmed (paid)"]
    ]);
    say("", "The intended path. Every step happens in order, so everything looks fine to the developer.");
  });

  $("#flowSkip").addEventListener("click", () => {
    if (secure()) {
      showLog([["dim", "POST /order/confirm  (no payment made)"], ["in", "409 Conflict   payment required first"]]);
      say("safe", "The server keeps the order's state and only allows 'confirm' after 'paid'. Skipping a step gets nowhere.");
      return;
    }
    ledger.unpaid += 1; paintBooks();
    showLog([["dim", "POST /order/confirm  (no payment made)"], ["in", "200 OK   order confirmed   payment_status: unpaid"]]);
    say("breach", "The order is confirmed and will ship without payment. The design assumed users would follow the page flow, but the server never checked that payment had happened.");
    mark("skip");
  });

  /* ---------- Card 3: quantity ---------- */
  qtyBtn.addEventListener("click", () => {
    const raw = qtyIn.value.trim();
    const q = Number(raw);
    if (raw === "" || !Number.isInteger(q)) {
      showLog([["in", "400 Bad Request   quantity must be a whole number"]]);
      say("", "Enter a whole number such as 1 or -3.");
      return;
    }
    if (secure()) {
      if (q < 1 || q > 5) {
        showLog([["in", "422 Unprocessable   quantity must be between 1 and 5"]]);
        say("safe", "A business rule (1 to 5 per order) is enforced on the server. The design decided what a sensible order looks like.");
      } else {
        showLog([["par", "200 OK   cart total $" + q * PRICE]]);
        say("safe", "Accepted. A valid quantity gives a normal total.");
      }
      return;
    }
    const total = q * PRICE;
    if (q < 0) {
      ledger.refund += -total; paintBooks();
      showLog([["in", "200 OK   cart total -$" + (-total) + "   (refund to customer)"]]);
      say("breach", "Cart total is negative, so at checkout the shop would pay you $" + (-total) + " for goods you never bought. Nobody wrote a rule saying quantities must be positive.");
      mark("negative");
    } else {
      showLog([["par", "200 OK   cart total $" + total]]);
      say("", "A normal total. Now try a quantity that makes no business sense.");
    }
  });

  /* ---------- Controls ---------- */
  raceBtn.addEventListener("click", runRace);
  raceN.addEventListener("input", () => { raceNVal.textContent = raceN.value; });
  toggle.addEventListener("change", () => {
    ledger.discount = ledger.unpaid = ledger.refund = 0; paintBooks();
    showLog([["dim", toggle.checked ? "Fixed design on: send the same requests again." : "Original design on."]]);
    say("", toggle.checked ? "Fixed design on. The server now enforces atomic redemption, workflow state and quantity rules." : "Original design on.");
  });

  paintBooks();
  showLog([["dim", "Pick an action on the left to see the server's responses."]]);

  /* ---------- Threat-model game (STRIDE) ---------- */
  let correct = 0;
  const total = $$(".stride-item").length;
  $$(".stride-item").forEach(item => {
    $$("[data-g]", item).forEach(btn => btn.addEventListener("click", () => {
      const right = btn.dataset.g === item.dataset.answer;
      item.classList.add(right ? "is-right" : "is-wrong");
      const fb = $(".spot-fb", item);
      fb.textContent = right ? "Correct." : "Not quite. The answer is " + item.dataset.answerName + ".";
      fb.hidden = false;
      $(".spot-why", item).hidden = false;
      $$("[data-g]", item).forEach(b => { b.disabled = true; });
      if (right) correct++;
      const score = $("#strideScore");
      const answered = $$(".stride-item.is-right, .stride-item.is-wrong").length;
      score.textContent = answered === total ? "Score: " + correct + " of " + total : "Answered " + answered + " of " + total;
    }));
  });
})();
