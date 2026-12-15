// Local-first progress store. Works for visitors who never sign in.
// Lesson pages (built next) call Abbytes.progress.setDone(slug, true) and saveNote(slug, text).
(function () {
  "use strict";
  const KEY = "abbytes.progress.v1";

  function read() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; }
    catch (e) { return {}; }
  }
  function write(map) {
    try { localStorage.setItem(KEY, JSON.stringify(map)); } catch (e) { /* private mode */ }
  }
  function emit(source, slug) {
    document.dispatchEvent(new CustomEvent("abbytes:progress", { detail: { source, slug } }));
  }

  const progress = {
    all() { return read(); },
    isDone(slug) { return !!(read()[slug] && read()[slug].completed); },
    count() { return Object.values(read()).filter(v => v && v.completed).length; },

    setDone(slug, completed) {
      const map = read();
      map[slug] = Object.assign({}, map[slug], { completed: !!completed, updated: Date.now() });
      write(map);
      emit("local", slug);
    },

    saveNote(slug, note) {
      const map = read();
      map[slug] = Object.assign({}, map[slug], { note: String(note).slice(0, 5000), updated: Date.now() });
      write(map);
      emit("local", slug);
    },

    // Used by auth.js after merging with the server copy.
    replaceAll(map) { write(map); emit("remote"); },
    clear() { write({}); emit("remote"); }
  };

  window.Abbytes = window.Abbytes || {};
  window.Abbytes.progress = progress;
})();
