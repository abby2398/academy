// Lab for A01 Broken Access Control. Loaded after lesson.js on this lesson only.
// A simulated shop API: nothing here makes a real network request.
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);

  const ME = { user: "sam", name: "Sam", id: 7 };

  const ORDERS = {
    1001: { owner: "priya", item: "Noise-cancelling headphones", total: 129, address: "14 Sample Road, Exampleton" },
    1002: { owner: "sam",   item: "USB-C hub",                   total: 39,  address: "8 Demo Lane, Testville" },
    1003: { owner: "raj",   item: "Mechanical keyboard",         total: 85,  address: "3 Placeholder Street, Mockford" }
  };
  const USERS = [
    { id: 1, name: "Admin", email: "admin@shop.example", role: "admin" },
    { id: 3, name: "Priya", email: "priya@mail.example", role: "user" },
    { id: 7, name: "Sam",   email: "sam@mail.example",   role: "user" },
    { id: 9, name: "Raj",   email: "raj@mail.example",   role: "user" }
  ];
  const cancelled = new Set();

  const form = $("#reqForm"), method = $("#reqMethod"), path = $("#reqPath"), role = $("#reqRole");
  const toggle = $("#secureToggle"), reqOut = $("#reqOut"), resHead = $("#resHead"), resBody = $("#resBody");
  const done = new Set();

  function span(cls, text) { const s = document.createElement("span"); s.className = cls; s.textContent = text; return s; }

  function renderRequest() {
    reqOut.textContent = "";
    reqOut.append(
      span("kw", method.value), " ", span("in", path.value || "/"), " HTTP/1.1\n",
      span("dim", "Host: shop.example\n"),
      span("dim", "Cookie: session=sam-7; "), span("kw", "role="), span("in", role.value || ""), "\n",
      span("dim", toggle.checked ? "\n// server ignores the role cookie and checks the server-side session" : "\n// server trusts what the client sends")
    );
  }

  const reply = (status, body, note, flag) => ({ status, body, note, flag });

  function handle(m, p, roleCookie, secure) {
    const clean = p.trim().split("?")[0];
    let match;

    if ((match = clean.match(/^\/api\/orders\/(\d+)\/?$/))) {
      const id = Number(match[1]);
      const o = ORDERS[id];
      if (!["GET", "DELETE"].includes(m)) return reply(405, { error: "Method not allowed" }, "This lab supports GET and DELETE.");
      if (!o) return reply(404, { error: "Order not found" }, "No order with that ID.");
      const mine = o.owner === ME.user;

      if (m === "GET") {
        if (!secure || mine) {
          return reply(200, Object.assign({ id }, { item: o.item, total: o.total, address: o.address, customer: o.owner }),
            mine ? "Your own order. This is the normal case."
                 : "This order belongs to someone else, yet the server returned it. It only checked that you were logged in, not whose order it is.",
            mine ? "own" : "idor");
        }
        return reply(404, { error: "Order not found" }, "The server checked ownership. It answers 404 rather than 403 so it does not even confirm the order exists.");
      }

      // DELETE
      if (cancelled.has(id)) return reply(404, { error: "Order not found" }, "That order is already cancelled.");
      if (!secure || mine) {
        cancelled.add(id);
        return reply(200, { id, status: "cancelled" },
          mine ? "You cancelled your own order." : "You just cancelled someone else's order. The GET was protected in the developer's mind, but the DELETE was never checked.",
          mine ? null : "delete");
      }
      return reply(403, { error: "Forbidden" }, "Ownership check on every method, not only on GET.");
    }

    if (clean === "/api/orders") {
      if (m !== "GET") return reply(405, { error: "Method not allowed" }, "This lab supports GET and DELETE.");
      const mine = Object.keys(ORDERS).filter(k => ORDERS[k].owner === ME.user && !cancelled.has(Number(k))).map(Number);
      return reply(200, { orders: mine }, "The list only shows your orders. The app's own screens never link to anyone else's. That is why developers miss this bug.");
    }

    if (clean === "/admin/users") {
      if (m !== "GET") return reply(405, { error: "Method not allowed" }, "This lab supports GET and DELETE.");
      const effective = secure ? "user" : roleCookie.trim().toLowerCase();
      if (effective === "admin") {
        return reply(200, { users: USERS }, "Admin data returned because the request said role=admin. The server believed a value the user controls.", "admin");
      }
      return reply(403, { error: "Admins only" },
        secure ? "In the fixed version the role comes from the server-side session, so editing the cookie changes nothing."
               : "Blocked, for now. How does the server decide who is an admin?");
    }

    return reply(404, { error: "Not found" }, "Try /api/orders/1002, /api/orders or /admin/users.");
  }

  function show(r) {
    resHead.textContent = "";
    const cls = r.status < 300 ? "par" : r.status === 405 ? "dim" : "in";
    resHead.append(span(cls, "HTTP/1.1 " + r.status + " " + ({ 200: "OK", 403: "Forbidden", 404: "Not Found", 405: "Method Not Allowed" }[r.status])));
    resBody.textContent = JSON.stringify(r.body, null, 2);
    const result = $("#reqResult");
    const bad = r.flag && r.flag !== "own";
    result.className = "result" + (bad ? " is-breach" : toggle.checked && r.status >= 400 ? " is-safe" : "");
    result.textContent = r.note;
  }

  function mark(id) {
    if (done.has(id)) return;
    done.add(id);
    const li = $('[data-ch="' + id + '"]');
    if (li) li.classList.add("is-done");
    if (done.size === 4) window.Abbytes.toast("All four challenges done. Now learn the fix.");
  }

  form.addEventListener("submit", e => {
    e.preventDefault();
    const r = handle(method.value, path.value, role.value, toggle.checked);
    show(r);
    if (!toggle.checked && r.flag) mark(r.flag);
  });
  [method, path, role].forEach(el => el.addEventListener("input", renderRequest));
  method.addEventListener("change", renderRequest);

  document.querySelectorAll("[data-fill]").forEach(b => b.addEventListener("click", () => {
    const [m, p, r] = b.dataset.fill.split("|");
    method.value = m; path.value = p; role.value = r || "user";
    renderRequest(); path.focus();
  }));

  toggle.addEventListener("change", () => {
    renderRequest();
    const result = $("#reqResult");
    result.className = "result";
    result.textContent = toggle.checked ? "Fixed version on. Send the same requests again and compare." : "Vulnerable version on.";
    cancelled.clear();
  });

  renderRequest();
  resHead.textContent = "";
  resBody.textContent = "Send a request to see the response.";
  $("#reqResult").textContent = "";
})();
