// Lab for A03 Software Supply Chain Failures. Loaded after lesson.js on this lesson only.
// A simulated package install. Nothing is downloaded or executed; the "attacker" output is a text mock-up.
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);

  const form = $("#supForm");
  const specEl = $("#specSel"), scopeEl = $("#optScope"), lockEl = $("#optLock"), scriptsEl = $("#optScripts"), tamperEl = $("#optTamper");
  const projOut = $("#projOut"), logOut = $("#logOut"), result = $("#supResult");
  const done = new Set();

  const PRIVATE = [1, 4, 2];
  const ATTACKER = [1, 99, 0];
  const str = v => v.join(".");
  const cmp = (a, b) => { for (let i = 0; i < 3; i++) { if (a[i] !== b[i]) return a[i] - b[i]; } return 0; };
  const satisfies = (spec, v) => {
    if (spec === "1.4.2") return cmp(v, [1, 4, 2]) === 0;
    if (spec === "^1.4.0") return v[0] === 1 && cmp(v, [1, 4, 0]) >= 0;
    return cmp(v, [1, 4, 0]) >= 0; // >=1.4.0
  };

  function state() {
    return { spec: specEl.value, scope: scopeEl.checked, lock: lockEl.checked, scripts: scriptsEl.checked, tamper: tamperEl.checked };
  }

  // Decide what the package manager would do. Returns outcome: pwn | partial | safe | fail
  function evaluate(s) {
    if (s.lock) {
      if (s.tamper && !s.scope) return { outcome: "fail", chosen: { v: PRIVATE, src: "private" } };
      return { outcome: "safe", chosen: { v: PRIVATE, src: "private" } };
    }
    const cands = [{ v: PRIVATE, src: "private", bad: false }];
    if (!s.scope) {
      cands.push({ v: ATTACKER, src: "public", bad: true });
      if (s.tamper) cands.push({ v: PRIVATE, src: "public", bad: true });
    }
    const ok = cands.filter(c => satisfies(s.spec, c.v));
    // highest version wins; on a tie the public copy can win
    ok.sort((a, b) => cmp(b.v, a.v) || (b.src === "public") - (a.src === "public"));
    const chosen = ok[0];
    if (chosen.bad) return { outcome: s.scripts ? "partial" : "pwn", chosen };
    return { outcome: "safe", chosen };
  }

  const nameOf = s => (s.scope ? "@acme/billing-utils" : "acme-billing-utils");

  function span(cls, text) { const e = document.createElement("span"); e.className = cls; e.textContent = text; return e; }
  function lines(target, arr) {
    target.textContent = "";
    arr.forEach(([cls, text]) => { target.append(span(cls, text), "\n"); });
  }

  function renderProject() {
    const s = state();
    lines(projOut, [
      ["dim", "// package.json"],
      ["", '"dependencies": { "' + nameOf(s) + '": "' + s.spec + '" }'],
      ["dim", "// .npmrc"],
      ["", s.scope ? "@acme:registry=https://registry.internal.acme/" : "(none) public + internal registries both used"],
      ["dim", "// package-lock.json"],
      ["", s.lock ? "committed, with integrity hashes" : "not used"],
      ["dim", "// build command"],
      ["", (s.lock ? "npm ci" : "npm install") + (s.scripts ? " --ignore-scripts" : "")]
    ]);
    projOut.lastChild && projOut.removeChild(projOut.lastChild);
  }

  function buildLog(s, ev) {
    const name = nameOf(s);
    const L = [];
    L.push(["dim", "$ " + (s.lock ? "npm ci" : "npm install") + (s.scripts ? " --ignore-scripts" : "")]);
    if (s.lock) {
      L.push(["", "reading package-lock.json"]);
      L.push(["", "  locked " + name + "@1.4.2 from the private registry"]);
      L.push(["dim", "  expected integrity: sha512-Zq9demoHashAAAA"]);
      if (ev.outcome === "fail") {
        L.push(["in", "  downloaded integrity: sha512-Ab3demoHashDIFFERENT"]);
        L.push(["in", "npm ERR! code EINTEGRITY"]);
        L.push(["in", "npm ERR! integrity checksum failed"]);
        L.push(["par", "Build stopped. Nothing was installed."]);
        return L;
      }
      L.push(["par", "  integrity OK"]);
    } else {
      L.push(["", "resolving " + name + "@" + s.spec]);
      L.push(["dim", "  private registry: 1.4.2"]);
      if (!s.scope) {
        L.push(["dim", "  public registry:  1.99.0" + (s.tamper ? ", 1.4.2 (tampered copy)" : "")]);
      } else {
        L.push(["dim", "  @acme scope is routed to the private registry only"]);
      }
      L.push([ev.chosen.bad ? "in" : "par", "  chosen: " + str(ev.chosen.v) + " (" + ev.chosen.src + " registry)"]);
    }

    const ver = str(ev.chosen.v);
    L.push(["", "added " + name + "@" + ver]);
    if (ev.outcome === "pwn") {
      L.push(["dim", "> " + name + "@" + ver + " postinstall"]);
      L.push(["dim", "> node collect.js"]);
      L.push(["in", "[SIMULATED] collect.js read CI_TOKEN, AWS_ACCESS_KEY_ID, NPM_TOKEN"]);
      L.push(["in", "[SIMULATED] ...and sent them to attacker.example"]);
    } else if (ev.outcome === "partial") {
      L.push(["dim", "install scripts skipped (--ignore-scripts)"]);
    }
    L.push(["par", "Build finished: green."]);
    return L;
  }

  function messageFor(s, ev) {
    if (ev.outcome === "pwn" && cmp(ev.chosen.v, PRIVATE) === 0) return ["is-breach", "A tampered copy of the exact version you pinned was accepted, because nothing checked that the bytes matched what you originally trusted. An exact version alone does not prove integrity. A lockfile hash does."];
    if (ev.outcome === "pwn") return ["is-breach", "The attacker's package won. A higher version number on the public registry beat your private one, and its install script ran with your build server's secrets in reach. No exploit was needed, only a version number."];
    if (ev.outcome === "partial") return ["is-breach", "The install-time script was skipped, so nothing was stolen during the build. But the malicious package is still in your project and runs as soon as your code imports it. This is a partial defence only."];
    if (ev.outcome === "fail") return ["is-safe", "The build failed loudly, which is the right outcome. The lockfile hash did not match the tampered download, so nothing was installed."];
    // safe: say which defence did the work
    if (s.lock) return ["is-safe", "Safe. npm ci installs exactly what the lockfile records, including the integrity hash, so a new public version is simply ignored."];
    if (s.scope) return ["is-safe", "Safe. Scoped names are routed only to your private registry, so a public package cannot take that name."];
    if (s.spec === "1.4.2") return ["is-safe", "Safe. An exact version never matches the attacker's 1.99.0. This only holds while every dependency is pinned, including the ones your dependencies pull in."];
    return ["is-safe", "Safe in this scenario."];
  }

  function flags(s, ev) {
    const out = [];
    const worse = x => x.outcome === "pwn" || x.outcome === "partial";
    if (ev.outcome === "pwn") out.push("pwn");
    if (ev.outcome === "partial") out.push("scripts");
    if (ev.outcome === "safe" && s.spec === "1.4.2" && !s.lock && !s.scope && !s.tamper && worse(evaluate(Object.assign({}, s, { spec: "^1.4.0" })))) out.push("pin");
    if (s.scope && ev.outcome === "safe" && worse(evaluate(Object.assign({}, s, { scope: false, tamper: s.tamper })))) out.push("scope");
    if (s.lock && (ev.outcome === "safe" || ev.outcome === "fail") && worse(evaluate(Object.assign({}, s, { lock: false })))) out.push("lock");
    return out;
  }

  function mark(id) {
    if (done.has(id)) return;
    done.add(id);
    const li = $('[data-ch="' + id + '"]');
    if (li) li.classList.add("is-done");
    if (done.size === 5) window.Abbytes.toast("All five done. Now learn the fix.");
  }

  form.addEventListener("submit", e => {
    e.preventDefault();
    const s = state();
    const ev = evaluate(s);
    lines(logOut, buildLog(s, ev));
    const [cls, text] = messageFor(s, ev);
    result.className = "result " + cls;
    result.textContent = text;
    flags(s, ev).forEach(mark);
  });

  [specEl, scopeEl, lockEl, scriptsEl, tamperEl].forEach(el => el.addEventListener("change", renderProject));

  $("#supReset").addEventListener("click", () => {
    specEl.value = "^1.4.0";
    scopeEl.checked = lockEl.checked = scriptsEl.checked = tamperEl.checked = false;
    renderProject();
    result.className = "result";
    result.textContent = "Back to the default setup.";
  });

  renderProject();
  logOut.textContent = "Press Run install to see what the package manager does.";
})();
