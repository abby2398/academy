// Auth + progress sync with Supabase. If config is not filled in yet, the site
// still works fully with local progress and the dialog explains what is missing.
(function () {
  "use strict";
  const cfg = window.ABBYTES_CONFIG || {};
  const A = (window.Abbytes = window.Abbytes || {});
  const configured = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY &&
    !/YOUR_SUPABASE/.test(cfg.SUPABASE_URL + cfg.SUPABASE_ANON_KEY);
  const client = configured && window.supabase
    ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      })
    : null;

  let currentUser = null;
  let mode = "signin"; // signin | signup | reset | newpass

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  const dialog = $("#authDialog");
  const form = $("#authForm");
  const msg = $("#authMsg");
  const submit = $("#authSubmit");
  const nameField = $("#nameField");
  const emailEl = $("#authEmail");
  const passEl = $("#authPass");
  const title = $("#authTitle");
  const sub = $("#authSub");
  const forgot = $("#forgotBtn");
  const tabsWrap = $(".tabs-small");
  // The 18+ / Privacy Policy checkbox normally comes from the page HTML. If a page is missing it
  // (for example an older cached or partly deployed copy), build it here so sign-up never breaks.
  let consentRow = $("#consentRow"), consentBox = $("#authConsent");
  if (!consentRow && msg && msg.parentNode) {
    consentRow = document.createElement("label");
    consentRow.className = "consent"; consentRow.id = "consentRow"; consentRow.hidden = true;
    consentBox = document.createElement("input"); consentBox.type = "checkbox"; consentBox.id = "authConsent";
    const text = document.createElement("span");
    const link = document.createElement("a");
    link.href = "/privacy.html"; link.target = "_blank"; link.rel = "noopener"; link.textContent = "Privacy Policy";
    text.append("I am 18 or older and I have read the ", link, ".");
    consentRow.append(consentBox, text);
    msg.parentNode.insertBefore(consentRow, msg);
  }

  /* ---------- tiny helpers ---------- */
  A.toast = function (text) {
    const t = $("#toast");
    t.textContent = text;
    t.hidden = false;
    clearTimeout(A._toastTimer);
    A._toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
  };

  function showMsg(text, ok) {
    msg.textContent = text;
    msg.className = "auth-msg" + (ok ? " ok" : "");
    msg.hidden = !text;
  }

  function setBusy(busy) {
    submit.disabled = busy;
    submit.style.opacity = busy ? ".6" : "";
  }

  /* ---------- dialog modes ---------- */
  function setMode(next) {
    mode = next;
    showMsg("");
    const isSignup = next === "signup";
    const isReset = next === "reset";
    const isNewPass = next === "newpass";

    nameField.hidden = !isSignup;
    consentRow.hidden = !isSignup;
    $("#authEmail").closest(".field").hidden = isNewPass;
    passEl.closest(".field").hidden = isReset;
    passEl.autocomplete = isSignup || isNewPass ? "new-password" : "current-password";
    emailEl.required = !isNewPass;
    passEl.required = !isReset;
    tabsWrap.hidden = isReset || isNewPass;
    forgot.hidden = next !== "signin";

    $$("[data-auth-tab]").forEach(b => {
      const on = b.dataset.authTab === next;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", on);
      b.tabIndex = on ? 0 : -1;
    });

    const copy = {
      signin:  ["Welcome back", "Sign in to load your saved progress.", "Sign in"],
      signup:  ["Create your free account", "Save lessons, notes and progress on every device.", "Create account"],
      reset:   ["Reset your password", "We will email you a link to choose a new one.", "Send reset link"],
      newpass: ["Choose a new password", "Use at least 8 characters.", "Save new password"]
    }[next];
    title.textContent = copy[0];
    sub.textContent = copy[1];
    submit.textContent = copy[2];
  }

  function openAuth(m) {
    setMode(m || "signin");
    if (!configured) {
      showMsg("Accounts are not connected yet. Add your Supabase URL and anon key in js/config.js. Your progress is still saved on this device.");
    }
    if (!dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
    setTimeout(() => (mode === "signup" ? $("#authName") : emailEl).focus(), 30);
  }
  A.openAuth = openAuth;

  $$("[data-open-auth]").forEach(b => b.addEventListener("click", () => openAuth(b.dataset.openAuth)));
  $("#signInBtn").addEventListener("click", () => openAuth("signin"));
  $$("[data-auth-tab]").forEach(b => b.addEventListener("click", () => setMode(b.dataset.authTab)));
  forgot.addEventListener("click", () => setMode("reset"));
  dialog.addEventListener("click", e => { if (e.target === dialog) dialog.close(); }); // click on backdrop

  /* ---------- submit ---------- */
  form.addEventListener("submit", async e => {
    e.preventDefault();
    showMsg("");
    if (!client) { showMsg("Accounts are not connected yet. See js/config.js."); return; }

    const email = emailEl.value.trim();
    const password = passEl.value;

    if (mode !== "newpass" && !/^\S+@\S+\.\S+$/.test(email)) { showMsg("Enter a valid email address."); emailEl.focus(); return; }
    if ((mode === "signup" || mode === "newpass") && password.length < 8) { showMsg("Use at least 8 characters for your password."); passEl.focus(); return; }
    if (mode === "signin" && !password) { showMsg("Enter your password."); passEl.focus(); return; }
    if (mode === "signup" && !consentBox.checked) { showMsg("Please confirm that you are 18 or older and have read the Privacy Policy."); consentBox.focus(); return; }

    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        dialog.close();
        A.toast("Signed in. Your progress is syncing.");
      } else if (mode === "signup") {
        const display_name = $("#authName").value.trim().slice(0, 60);
        const { data, error } = await client.auth.signUp({
          email, password,
          options: { data: { display_name, over_18: true, privacy_policy_version: "2026-12-16", consented_at: new Date().toISOString() }, emailRedirectTo: cfg.SITE_URL || location.origin }
        });
        if (error) throw error;
        if (data.session) { dialog.close(); A.toast("Account created. Welcome!"); }
        else showMsg("Almost there. Check your email and click the confirmation link, then sign in.", true);
      } else if (mode === "reset") {
        const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: cfg.SITE_URL || location.origin });
        if (error) throw error;
        showMsg("If that email has an account, a reset link is on its way.", true);
      } else if (mode === "newpass") {
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        dialog.close();
        A.toast("Password updated.");
      }
    } catch (err) {
      showMsg(friendly(err));
    } finally {
      setBusy(false);
    }
  });

  function friendly(err) {
    const m = (err && err.message) || "Something went wrong. Try again.";
    if (/invalid login/i.test(m)) return "Email or password is incorrect.";
    if (/already registered|already been registered/i.test(m)) return "That email already has an account. Try signing in.";
    if (/rate limit|too many/i.test(m)) return "Too many attempts. Wait a minute and try again.";
    if (/not confirmed/i.test(m)) return "Confirm your email first. Check your inbox for the link.";
    return m;
  }

  /* ---------- account UI ---------- */
  function renderAccount() {
    const slot = $("#accountSlot");
    slot.textContent = "";
    if (!currentUser) {
      const b = document.createElement("button");
      b.className = "btn btn-ghost"; b.type = "button"; b.textContent = "Sign in";
      b.addEventListener("click", () => openAuth("signin"));
      slot.appendChild(b);
    } else {
      const name = (currentUser.user_metadata && currentUser.user_metadata.display_name) || currentUser.email.split("@")[0];
      const av = document.createElement("span");
      av.className = "avatar"; av.setAttribute("aria-hidden", "true"); av.textContent = name.charAt(0).toUpperCase();
      const nm = document.createElement("span");
      nm.className = "account-name"; nm.textContent = name;
      const out = document.createElement("button");
      out.className = "btn btn-ghost"; out.type = "button"; out.textContent = "Sign out";
      out.addEventListener("click", async () => {
        await client.auth.signOut();
        A.progress.clear(); // do not leave one student's progress on a shared computer
        A.toast("Signed out.");
      });
      slot.append(av, nm, out);
    }

    // Hero sign-up button only makes sense for visitors
    $$("[data-open-auth]").forEach(b => { b.style.display = currentUser ? "none" : ""; });

    // Bottom call-to-action adapts to state
    const t = $("[data-cta-title]"), p = $("[data-cta-text]"), btn = $("[data-cta-btn]");
    if (t && p && btn) {
      if (currentUser) {
        t.textContent = "Your progress is saved";
        p.textContent = "Pick up any lesson on any device. Tick lessons as you finish them and they sync automatically.";
        btn.textContent = "Continue learning";
        btn.onclick = () => { location.href = "/#topics"; };
      } else {
        t.textContent = "Save your progress across devices";
        p.textContent = "Create a free account to keep your completed lessons, notes and interview practice. Start on your laptop, continue on your phone.";
        btn.textContent = "Create free account";
        btn.onclick = () => openAuth("signup");
      }
    }
  }

  /* ---------- sync ---------- */
  async function syncDown() {
    if (!client || !currentUser) return;
    const { data, error } = await client.from("progress")
      .select("topic_slug, completed, note, updated_at");
    if (error) { A.toast("Could not load saved progress. Showing this device's copy."); return; }

    const local = A.progress.all();
    const merged = Object.assign({}, local);
    const toPush = [];

    (data || []).forEach(r => {
      const remoteTs = new Date(r.updated_at).getTime();
      const l = local[r.topic_slug];
      if (!l || (l.updated || 0) < remoteTs) {
        merged[r.topic_slug] = { completed: r.completed, note: r.note || "", updated: remoteTs };
      } else {
        toPush.push(r.topic_slug); // local is newer
      }
    });
    Object.keys(local).forEach(slug => {
      if (!(data || []).some(r => r.topic_slug === slug)) toPush.push(slug);
    });

    A.progress.replaceAll(merged);
    for (const slug of toPush) await push(slug, merged[slug]);
  }

  async function push(slug, v) {
    if (!client || !currentUser || !v) return;
    const { error } = await client.from("progress").upsert({
      user_id: currentUser.id,
      topic_slug: slug,
      completed: !!v.completed,
      note: v.note || null,
      updated_at: new Date(v.updated || Date.now()).toISOString()
    }, { onConflict: "user_id,topic_slug" });
    if (error) A.toast("Saved on this device. Cloud save failed, will retry next time.");
  }

  document.addEventListener("abbytes:progress", e => {
    if (e.detail.source === "local" && e.detail.slug) push(e.detail.slug, A.progress.all()[e.detail.slug]);
  });

  /* ---------- session lifecycle ---------- */
  A.auth = { user: () => currentUser, open: openAuth, configured };

  if (client) {
    client.auth.onAuthStateChange((event, session) => {
      currentUser = session ? session.user : null;
      renderAccount();
      document.dispatchEvent(new CustomEvent("abbytes:auth", { detail: { user: currentUser } }));
      if (event === "PASSWORD_RECOVERY") openAuth("newpass");
      if (event === "SIGNED_IN") setTimeout(syncDown, 0); // avoid deadlock inside the auth callback
    });
  }
  renderAccount();
})();
