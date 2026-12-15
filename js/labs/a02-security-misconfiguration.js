// Lab for A02 Security Misconfiguration. Loaded after lesson.js on this lesson only.
// A simulated web server: nothing here makes a real network request, and all secrets are fake.
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);

  const form = $("#cfgForm"), pathEl = $("#cfgPath"), userEl = $("#cfgUser"), passEl = $("#cfgPass");
  const toggle = $("#secureToggle"), reqOut = $("#reqOut"), resHead = $("#resHead");
  const resHeaders = $("#resHeaders"), resBody = $("#resBody"), result = $("#cfgResult"), score = $("#hdrScore");
  const done = new Set();

  function span(cls, text) { const s = document.createElement("span"); s.className = cls; s.textContent = text; return s; }
  function basic() { try { return btoa(userEl.value + ":" + passEl.value); } catch (e) { return "(not encodable)"; } }

  function renderRequest() {
    reqOut.textContent = "";
    reqOut.append(span("kw", "GET"), " ", span("in", pathEl.value || "/"), " HTTP/1.1\n", span("dim", "Host: shop.example"));
    if (userEl.value || passEl.value) {
      reqOut.append(span("dim", "\nAuthorization: Basic "), span("in", basic()));
    }
  }

  const SECURE_HEADERS = [
    ["Strict-Transport-Security", "max-age=31536000; includeSubDomains"],
    ["Content-Security-Policy", "default-src 'self'"],
    ["X-Content-Type-Options", "nosniff"],
    ["Referrer-Policy", "strict-origin-when-cross-origin"]
  ];
  const LEAKY_HEADERS = [["Server", "nginx/1.14.0 (Ubuntu)"], ["X-Powered-By", "Express 4.16.0"]];

  function headersFor(type, secure) {
    const h = [["Content-Type", type]];
    return secure ? h.concat(SECURE_HEADERS) : h.concat(LEAKY_HEADERS);
  }

  const STACK =
    "Error: invalid input syntax for type integer: \"abc\"\n" +
    "    at Parser.parseErrorMessage (/var/www/shop/node_modules/pg/lib/parser.js:287:98)\n" +
    "    at Query.handleError (/var/www/shop/node_modules/pg/lib/query.js:146:17)\n" +
    "    at /var/www/shop/routes/orders.js:42:17\n\n" +
    "Database: postgres://shop_user@10.0.3.12:5432/shop_prod\n" +
    "Node v12.22.1, Express 4.16.0";

  const ENV =
    "# DEMO VALUES ONLY. These are fake.\n" +
    "DB_HOST=10.0.3.12\nDB_USER=shop_user\nDB_PASSWORD=demo-not-a-real-password\n" +
    "JWT_SECRET=demo-not-a-real-secret\nSTRIPE_KEY=sk_demo_not_real";

  function R(status, type, body, note, flag) { return { status, type, body, note, flag }; }

  function handle(rawPath, user, pass, secure) {
    let p = rawPath.trim().split("?")[0] || "/";
    if (p[0] !== "/") p = "/" + p;

    if (p === "/") return R(200, "text/html", "<h1>Example Shop</h1>\n<p>Welcome. Browse our catalogue.</p>", "The normal home page. Now look at the response headers on the right: what do they tell an attacker?");

    if (p === "/robots.txt") {
      return R(200, "text/plain",
        secure ? "User-agent: *\nAllow: /" : "User-agent: *\nDisallow: /admin\nDisallow: /uploads/",
        secure ? "Nothing sensitive is listed. Protect things with access control, not with robots.txt."
               : "robots.txt asks polite crawlers to stay away. It is not a lock, and it advertises exactly where the interesting paths are.");
    }

    if (p === "/.env") {
      return secure
        ? R(404, "text/html", "Not Found", "Dotfiles are blocked and secrets are no longer stored in the web root. A 404 does not even confirm the file exists.")
        : R(200, "text/plain", ENV, "A configuration file with database and token secrets is downloadable by anyone. These values are fake, but real ones like this are a classic finding.", "env");
    }

    if (/^\/api\/orders\/\d+$/.test(p)) {
      return R(200, "application/json", JSON.stringify({ id: Number(p.split("/").pop()), status: "shipped" }), "A normal API response. Now try breaking it: what if the ID is not a number?");
    }
    if (/^\/api\/orders\/.+/.test(p)) {
      return secure
        ? R(400, "application/json", JSON.stringify({ error: "Invalid order id", requestId: "req-8f3a21" }, null, 2), "A generic message plus a request ID. The full details go to a private log that support can search by that ID.")
        : R(500, "text/plain", STACK, "The error leaks file paths, library versions, the database host and the database name. Everything an attacker needs for the next step.", "error");
    }

    if (p === "/uploads" || p === "/uploads/") {
      return secure
        ? R(403, "text/html", "Forbidden", "Directory listing is switched off, so visitors cannot browse the folder.")
        : R(200, "text/html", "Index of /uploads/\n\n  invoice-2024-001.pdf\n  logo.png\n  backup.sql\n  customers-export.csv", "Directory listing is on, so the server shows every file, including a database backup and a customer export nobody meant to publish.", "listing");
    }
    if (p === "/uploads/backup.sql") {
      return secure
        ? R(404, "text/html", "Not Found", "Backups no longer live in a public folder.")
        : R(200, "application/sql", "-- DEMO dump, fake data\nINSERT INTO users VALUES ('admin', 'demo-hash');", "Because listing was on, the backup is one click away.");
    }

    if (p === "/admin") {
      if (!user && !pass) {
        return R(401, "text/html", "401 Authorization Required", "The panel asks for credentials. What would the developer have set during installation?");
      }
      if (!secure && user === "admin" && pass === "admin") {
        return R(200, "text/html", "Admin dashboard\n\n  128 customers, 54 open orders\n  [Export all customers]  [Manage users]", "You are in with the factory default login. Attackers and botnets try these pairs first, because they work more often than you would hope.", "creds");
      }
      return R(401, "text/html", "401 Unauthorized",
        secure ? "Default credentials are gone. In the fixed setup the admin panel also uses a long unique password and a second factor, and is not exposed to the public internet."
               : "Wrong credentials. Try the pair a vendor would ship in a default install.");
    }

    return R(404, "text/html",
      secure ? "Not Found" : "404 Not Found\n\nnginx/1.14.0 (Ubuntu)",
      secure ? "A plain 404 with no software banner." : "Even the 404 page shows the exact web server and operating system version, so an attacker can look up known flaws for it.");
  }

  function updateScore(headers) {
    const has = n => headers.some(h => h[0].toLowerCase() === n.toLowerCase());
    const rows = [
      ["HSTS (forces HTTPS)", has("Strict-Transport-Security")],
      ["Content-Security-Policy", has("Content-Security-Policy")],
      ["X-Content-Type-Options", has("X-Content-Type-Options")],
      ["Referrer-Policy", has("Referrer-Policy")],
      ["No software banner leaked", !has("Server") && !has("X-Powered-By")]
    ];
    score.textContent = "";
    rows.forEach(([label, ok]) => {
      const li = document.createElement("li");
      li.className = ok ? "ok" : "no";
      li.append(span("mark", ok ? "\u2713" : "\u2717"), " " + label);
      score.appendChild(li);
    });
  }

  function show(r, secure) {
    const reason = { 200: "OK", 400: "Bad Request", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found", 500: "Internal Server Error" }[r.status];
    const headers = headersFor(r.type, secure);
    if (r.status === 401) headers.push(["WWW-Authenticate", 'Basic realm="Admin"']);

    resHead.textContent = "";
    resHead.append(span(r.status < 300 ? "par" : r.status >= 500 ? "in" : "dim", "HTTP/1.1 " + r.status + " " + reason));
    resHeaders.textContent = "";
    headers.forEach(h => {
      const line = document.createElement("div");
      const leaky = !secure && (h[0] === "Server" || h[0] === "X-Powered-By");
      line.append(span(leaky ? "in" : "dim", h[0] + ": "), span(leaky ? "in" : "", h[1]));
      resHeaders.appendChild(line);
    });
    resBody.textContent = r.body;
    updateScore(headers);

    const bad = !secure && r.flag;
    result.className = "result" + (bad ? " is-breach" : secure && r.status >= 400 ? " is-safe" : "");
    result.textContent = r.note;
  }

  function mark(id) {
    if (done.has(id)) return;
    done.add(id);
    const li = $('[data-ch="' + id + '"]');
    if (li) li.classList.add("is-done");
    if (done.size === 4) window.Abbytes.toast("All four findings reported. Now learn the fix.");
  }

  form.addEventListener("submit", e => {
    e.preventDefault();
    const secure = toggle.checked;
    const r = handle(pathEl.value, userEl.value, passEl.value, secure);
    show(r, secure);
    if (!secure && r.flag) mark(r.flag);
  });
  [pathEl, userEl, passEl].forEach(el => el.addEventListener("input", renderRequest));

  document.querySelectorAll("[data-fill]").forEach(b => b.addEventListener("click", () => {
    const [p, u, pw] = b.dataset.fill.split("|");
    pathEl.value = p; userEl.value = u || ""; passEl.value = pw || "";
    renderRequest(); pathEl.focus();
  }));

  toggle.addEventListener("change", () => {
    renderRequest();
    result.className = "result";
    result.textContent = toggle.checked ? "Hardened configuration on. Send the same requests again and compare." : "Default configuration on.";
    const r = handle(pathEl.value || "/", userEl.value, passEl.value, toggle.checked);
    show(r, toggle.checked);
    result.className = "result";
    result.textContent = toggle.checked ? "Hardened configuration on. Send the same requests again and compare." : "Default configuration on.";
  });

  renderRequest();
  resHead.textContent = "";
  resBody.textContent = "Send a request to see the response.";
  updateScore(headersFor("text/html", false));
})();
