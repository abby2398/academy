// Shared lesson behaviour: menu, stepper, completion, notes, language tabs, spot-the-bug.
// Each lesson's interactive lab lives in js/labs/<slug>.js and is loaded after this file.
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const P = window.Abbytes.progress;
  const slug = document.body.dataset.slug;

  /* ---------- Mobile menu ---------- */
  const menuBtn = $("#menuBtn"), nav = $("#nav");
  menuBtn.addEventListener("click", () => {
    const open = nav.classList.toggle("is-open");
    menuBtn.setAttribute("aria-expanded", open);
    menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") { nav.classList.remove("is-open"); menuBtn.setAttribute("aria-expanded", "false"); } });

  /* ---------- Stepper scroll-spy ---------- */
  const links = $$(".stepper a");
  const sections = links.map(a => $("#" + a.dataset.step));
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (en.isIntersecting) links.forEach(a => a.classList.toggle("is-current", a.dataset.step === en.target.id));
      });
    }, { rootMargin: "-30% 0px -60% 0px" });
    sections.forEach(s => s && io.observe(s));
  }

  /* ---------- Completion buttons ---------- */
  const completeBtns = $$("[data-complete]");
  function paintComplete() {
    const done = P.isDone(slug);
    completeBtns.forEach(b => {
      b.setAttribute("aria-pressed", done);
      b.textContent = done ? "Lesson complete" : "Mark lesson complete";
    });
  }
  completeBtns.forEach(b => b.addEventListener("click", () => {
    const next = !P.isDone(slug);
    P.setDone(slug, next);
    if (next) {
      const signedIn = window.Abbytes.auth && window.Abbytes.auth.user();
      window.Abbytes.toast(signedIn ? "Lesson complete. Saved to your account." : "Lesson complete. Saved on this device. Sign in to keep it everywhere.");
    }
  }));

  /* ---------- Notes (autosave) ---------- */
  const notes = $("#notes"), status = $("#notesStatus");
  let timer = null;
  function loadNote() {
    const entry = P.all()[slug];
    if (document.activeElement !== notes) notes.value = (entry && entry.note) || "";
  }
  notes.addEventListener("input", () => {
    status.textContent = "Saving...";
    clearTimeout(timer);
    timer = setTimeout(() => {
      P.saveNote(slug, notes.value);
      const signedIn = window.Abbytes.auth && window.Abbytes.auth.user();
      status.textContent = signedIn ? "Saved to your account." : "Saved on this device.";
    }, 700);
  });

  document.addEventListener("abbytes:progress", () => { paintComplete(); loadNote(); });
  document.addEventListener("abbytes:auth", e => {
    $("#notesHelp").textContent = e.detail.user
      ? "Write what you learned in your own words. Notes save automatically to your account."
      : "Write what you learned in your own words. Notes save automatically on this device.";
  });
  paintComplete(); loadNote();

  /* ---------- Language tabs ---------- */
  const ltabs = $$("[data-lang]");
  function selectLang(tab, focus) {
    ltabs.forEach(t => {
      const on = t === tab;
      t.classList.toggle("is-active", on);
      t.setAttribute("aria-selected", on);
      t.tabIndex = on ? 0 : -1;
      $("#" + t.getAttribute("aria-controls")).hidden = !on;
    });
    if (focus) tab.focus();
  }
  ltabs.forEach((tab, i) => {
    tab.addEventListener("click", () => selectLang(tab));
    tab.addEventListener("keydown", e => {
      let n = null;
      if (e.key === "ArrowRight") n = ltabs[(i + 1) % ltabs.length];
      if (e.key === "ArrowLeft") n = ltabs[(i - 1 + ltabs.length) % ltabs.length];
      if (n) { e.preventDefault(); selectLang(n, true); }
    });
  });

  /* ---------- Spot the bug ---------- */
  $$(".spot-item").forEach(item => {
    $$("[data-guess]", item).forEach(btn => btn.addEventListener("click", () => {
      const right = btn.dataset.guess === item.dataset.answer;
      item.classList.add(right ? "is-right" : "is-wrong");
      $(".spot-fb", item).textContent = right ? "Correct." : "Not quite.";
      $(".spot-fb", item).hidden = false;
      $(".spot-why", item).hidden = false;
      $$("[data-guess]", item).forEach(b => { b.disabled = true; });
    }));
  });
})();
