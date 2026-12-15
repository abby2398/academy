// Page behaviour. All content is already in the HTML for SEO; this file only enhances it.
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const P = window.Abbytes.progress;

  /* ---------- Mobile menu ---------- */
  const menuBtn = $("#menuBtn"), nav = $("#nav");
  function closeMenu() { nav.classList.remove("is-open"); menuBtn.setAttribute("aria-expanded", "false"); menuBtn.setAttribute("aria-label", "Open menu"); }
  menuBtn.addEventListener("click", () => {
    const open = nav.classList.toggle("is-open");
    menuBtn.setAttribute("aria-expanded", open);
    menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  });
  nav.addEventListener("click", e => { if (e.target.tagName === "A") closeMenu(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeMenu(); });

  /* ---------- Lab: SQL injection demo ---------- */
  const form = $("#labForm"), userEl = $("#labUser"), passEl = $("#labPass");
  const out = $("#queryOut"), result = $("#labResult"), toggle = $("#secureToggle");

  function span(cls, text) { const s = document.createElement("span"); s.className = cls; s.textContent = text; return s; }

  function renderQuery() {
    const u = userEl.value, p = passEl.value;
    out.textContent = "";
    if (toggle.checked) {
      out.append(
        span("kw", "SELECT"), " * ", span("kw", "FROM"), " users\n",
        span("kw", "WHERE"), " username = ", span("par", "?"), " ", span("kw", "AND"), " password = ", span("par", "?"), ";\n\n",
        span("dim", "// sent separately as data, never as SQL\n"),
        span("par", JSON.stringify([u, p]))
      );
    } else {
      out.append(
        span("kw", "SELECT"), " * ", span("kw", "FROM"), " users\n",
        span("kw", "WHERE"), " username = '", span("in", u || " "), "'\n",
        span("kw", "AND"), " password = '", span("in", p || " "), "';"
      );
    }
  }

  // Simulate how a naive, concatenated query would behave. Nothing here touches a real database.
  function analyse(u, p) {
    if (/^\s*admin\s*'\s*(--|#)/i.test(u)) return "comment";
    const tautology = /'\s*or\s+'?(\w+)'?\s*=\s*'?\1/i;
    if (tautology.test(u) || tautology.test(p)) return "tautology";
    return "none";
  }

  function setResult(kind, heading, body) {
    result.className = "result" + (kind ? " is-" + kind : "");
    result.textContent = "";
    const h = document.createElement("strong");
    h.textContent = heading;
    result.append(h, body);
  }

  function reset() {
    result.className = "result";
    result.textContent = "Type in the form and watch the query change. Then press Log in.";
  }

  form.addEventListener("submit", e => {
    e.preventDefault();
    const u = userEl.value, p = passEl.value;
    if (!u && !p) { reset(); return; }

    if (toggle.checked) {
      setResult("safe", "Login failed. The fix worked.",
        "With a parameterized query the quote is just a character inside the username. The database never reads it as SQL.");
      return;
    }
    const hit = analyse(u, p);
    if (hit === "comment") {
      setResult("breach", "Logged in as admin without a password.",
        "The ' closed the username string and -- turned the rest of the query, including the password check, into a comment.");
    } else if (hit === "tautology") {
      setResult("breach", "Logged in as the first user in the table.",
        "Your input added OR '1'='1' which is always true, so the WHERE clause matches every row.");
    } else {
      setResult("", "Invalid username or password.",
        "That is the normal outcome. Now try one of the inputs above and compare the query.");
    }
  });

  [userEl, passEl].forEach(el => el.addEventListener("input", () => { renderQuery(); reset(); }));
  toggle.addEventListener("change", () => { renderQuery(); reset(); });
  $$(".chip").forEach(c => c.addEventListener("click", () => {
    userEl.value = c.dataset.payload;
    passEl.value = passEl.value || "x";
    renderQuery(); reset(); userEl.focus();
  }));
  renderQuery(); reset();

  /* ---------- Topic filter ---------- */
  $$(".filter").forEach(btn => btn.addEventListener("click", () => {
    $$(".filter").forEach(b => { const on = b === btn; b.classList.toggle("is-active", on); b.setAttribute("aria-pressed", on); });
    const f = btn.dataset.filter;
    $$(".topic").forEach(t => { t.hidden = !(f === "all" || t.dataset.level === f); });
  }));

  /* ---------- Progress UI ---------- */
  const countEl = $("#doneCount"), bar = $("#doneBar");

  function paintProgress() {
    $$(".topic").forEach(t => {
      const done = P.isDone(t.dataset.slug);
      t.classList.toggle("is-done", done);
      $(".tick", t).setAttribute("aria-pressed", done);
    });
    const n = P.count();
    countEl.textContent = n;
    bar.setAttribute("aria-valuenow", n);
    $("span", bar).style.width = (n * 10) + "%";
  }

  $$(".tick").forEach(btn => btn.addEventListener("click", () => {
    const slug = btn.closest(".topic").dataset.slug;
    P.setDone(slug, !P.isDone(slug));
    const a = window.Abbytes.auth;
    if (!a.user() && P.count() === 1 && P.isDone(slug)) {
      window.Abbytes.toast("Saved on this device. Create a free account to keep it everywhere.");
    }
  }));

  document.addEventListener("abbytes:progress", paintProgress);
  paintProgress();

  /* ---------- Interview tabs (arrow-key accessible) ---------- */
  const tabs = $$(".tabs[aria-label='Difficulty'] .tab");
  function selectTab(tab, focus) {
    tabs.forEach(t => {
      const on = t === tab;
      t.classList.toggle("is-active", on);
      t.setAttribute("aria-selected", on);
      t.tabIndex = on ? 0 : -1;
      $("#" + t.getAttribute("aria-controls")).hidden = !on;
    });
    if (focus) tab.focus();
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => selectTab(tab));
    tab.addEventListener("keydown", e => {
      let n = null;
      if (e.key === "ArrowRight") n = tabs[(i + 1) % tabs.length];
      if (e.key === "ArrowLeft") n = tabs[(i - 1 + tabs.length) % tabs.length];
      if (e.key === "Home") n = tabs[0];
      if (e.key === "End") n = tabs[tabs.length - 1];
      if (n) { e.preventDefault(); selectTab(n, true); }
    });
  });

  /* Auth dialog tabs get the same arrow-key behaviour */
  const atabs = $$("[data-auth-tab]");
  atabs.forEach((tab, i) => tab.addEventListener("keydown", e => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const n = atabs[(i + 1) % atabs.length];
      n.click(); n.focus();
    }
  }));
})();
