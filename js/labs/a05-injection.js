// Lab for A05 Injection. Loaded after lesson.js on topics/a05-injection.html only.
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  /* =====================================================================
     LAB (A05 specific): simulated vulnerable product search.
     Nothing here talks to a real database. It imitates how a string-built
     query would behave so students can see the cause and effect.
     ===================================================================== */
  const DB = {
    products: [
      { n: "Wireless mouse", p: 19, c: "gadgets", pub: 1 },
      { n: "Mechanical keyboard", p: 45, c: "gadgets", pub: 1 },
      { n: "Pentest handbook", p: 32, c: "books", pub: 1 },
      { n: "Web hacking field guide", p: 28, c: "books", pub: 1 },
      { n: "Staff discount codes", p: 0, c: "internal", pub: 0 },
      { n: "Unreleased router v2", p: 149, c: "internal", pub: 0 }
    ],
    users: [
      { username: "admin", password_hash: "$2b$12$demoHashAdminNotReal" },
      { username: "priya", password_hash: "$2b$12$demoHashPriyaNotReal" },
      { username: "sam", password_hash: "$2b$12$demoHashSamNotReal" }
    ]
  };

  const form = $("#shopForm"), input = $("#shopCat"), toggle = $("#secureToggle");
  const qOut = $("#shopQuery"), table = $("#shopTable"), result = $("#shopResult");
  const done = new Set();

  function span(cls, text) { const s = document.createElement("span"); s.className = cls; s.textContent = text; return s; }

  function renderQuery() {
    const v = input.value;
    qOut.textContent = "";
    if (toggle.checked) {
      qOut.append(
        span("kw", "SELECT"), " name, price ", span("kw", "FROM"), " products\n",
        span("kw", "WHERE"), " category = ", span("par", "?"), " ", span("kw", "AND"), " published = 1;\n\n",
        span("dim", "// sent separately as data, never as SQL\n"),
        span("par", JSON.stringify([v]))
      );
    } else {
      qOut.append(
        span("kw", "SELECT"), " name, price ", span("kw", "FROM"), " products\n",
        span("kw", "WHERE"), " category = '", span("in", v || " "), "'\n",
        span("kw", "AND"), " published = 1;"
      );
    }
  }

  function run(v, secure) {
    const productRows = list => list.map(p => ({ cells: [p.n, "$" + p.p], hidden: !p.pub }));

    if (secure) {
      const rows = DB.products.filter(p => p.c === v.trim().toLowerCase() && p.pub);
      return { kind: "safe", rows: productRows(rows),
        msg: rows.length ? "Normal results. The input was only ever a category name."
                         : "No products found. The whole input, quotes and all, was treated as a category name that does not exist." };
    }

    if (!v.includes("'")) {
      const rows = DB.products.filter(p => p.c === v.trim().toLowerCase() && p.pub);
      return { kind: "normal", rows: productRows(rows),
        msg: rows.length ? "Normal results." : "No products found." };
    }

    const hasComment = /(--|#|\/\*)/.test(v);
    const quotes = (v.match(/'/g) || []).length;
    if (!hasComment && quotes % 2 === 1) {
      return { kind: "error", rows: [],
        msg: "Database error: unterminated quoted string at or near \"'\". The database is telling you your quote reached the query." };
    }

    const base = DB.products.filter(p => p.c === v.slice(0, v.indexOf("'")).trim().toLowerCase() && p.pub);

    const union = v.match(/union\s+(?:all\s+)?select\s+(.+?)\s+from\s+(\w+)/i);
    if (union) {
      const cols = union[1].split(",").map(s => s.trim());
      if (cols.length !== 2) {
        return { kind: "error", rows: [], msg: "Database error: each UNION query must have the same number of columns. The original query selects 2." };
      }
      if (union[2].toLowerCase() !== "users") {
        return { kind: "error", rows: [], msg: "Database error: that table does not exist." };
      }
      const leaked = DB.users.map(u => ({
        cells: cols.map(c => (u[c.toLowerCase()] !== undefined ? u[c.toLowerCase()] : "NULL")), leak: true
      }));
      return { kind: "breach", users: true, rows: productRows(base).concat(leaked),
        msg: "Data from the users table is now shown as if it were products. The page has no idea." };
    }

    if (/'\s*or\s+'?(\w+)'?\s*=\s*'?\1/i.test(v) || /\bor\s+1\s*=\s*1/i.test(v)) {
      const rows = hasComment ? DB.products : DB.products.filter(p => p.pub);
      return { kind: "breach", showedHidden: hasComment, rows: productRows(rows),
        msg: hasComment
          ? "Unpublished products are visible. The -- comment removed the published = 1 check."
          : "Every category is listed, but only published ones. AND binds tighter than OR, so published = 1 still applied. What could remove it?" };
    }

    return { kind: "normal", rows: [], msg: "No products found. Your quote was accepted but changed nothing useful." };
  }

  function show(res) {
    const head = $("thead", table), body = $("tbody", table);
    head.textContent = ""; body.textContent = "";
    if (res.kind !== "error") {
      const tr = document.createElement("tr");
      ["name", "price"].forEach(h => { const th = document.createElement("th"); th.textContent = h; tr.appendChild(th); });
      head.appendChild(tr);
    }
    if (!res.rows.length) {
      const tr = document.createElement("tr"), td = document.createElement("td");
      td.colSpan = 2; td.className = "empty"; td.textContent = res.kind === "error" ? "(no results)" : "(no rows)";
      tr.appendChild(td); body.appendChild(tr);
    }
    res.rows.forEach(r => {
      const tr = document.createElement("tr");
      if (r.hidden) tr.className = "is-hidden";
      if (r.leak) tr.className = "is-leak";
      r.cells.forEach(c => { const td = document.createElement("td"); td.textContent = c; tr.appendChild(td); });
      body.appendChild(tr);
    });
    result.className = "result" + (res.kind === "breach" || res.kind === "error" ? " is-breach" : res.kind === "safe" ? " is-safe" : "");
    result.textContent = res.msg;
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
    const v = input.value;
    if (!v.trim()) { result.className = "result"; result.textContent = "Type a category first."; return; }
    const res = run(v, toggle.checked);
    show(res);
    if (!toggle.checked) {
      if (res.kind === "normal" && res.rows.length) mark("normal");
      if (res.kind === "error") mark("error");
      if (res.showedHidden) mark("hidden");
      if (res.users) mark("users");
    }
  });
  input.addEventListener("input", renderQuery);
  toggle.addEventListener("change", () => {
    renderQuery();
    result.className = "result";
    result.textContent = toggle.checked
      ? "Fixed version on. Try the same inputs again and compare."
      : "Vulnerable version on.";
    if (input.value.trim()) form.requestSubmit();
  });

  renderQuery();
  show({ kind: "normal", rows: [], msg: "Run a search to see results here." });
  result.className = "result";
})();
