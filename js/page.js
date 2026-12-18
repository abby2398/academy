// Shared behaviour for static pages (privacy, contact): mobile menu and the contact email from config.
(function () {
  "use strict";
  const menuBtn = document.getElementById("menuBtn"), nav = document.getElementById("nav");
  if (menuBtn && nav) {
    menuBtn.addEventListener("click", () => {
      const open = nav.classList.toggle("is-open");
      menuBtn.setAttribute("aria-expanded", open);
      menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });
  }
  const email = (window.ABBYTES_CONFIG && window.ABBYTES_CONFIG.CONTACT_EMAIL) || "";
  if (email) {
    const mailto = el => "mailto:" + email + (el.dataset.subject ? "?subject=" + encodeURIComponent(el.dataset.subject) : "");
    document.querySelectorAll("[data-contact-email], [data-contact-link]").forEach(el => {
      // Replace the visible text only when the element is meant to DISPLAY the address (its text is an
      // email address). Labelled links such as "Lesson feedback" keep their label and only get the mailto target.
      if (el.hasAttribute("data-contact-email") && el.textContent.indexOf("@") !== -1) el.textContent = email;
      if (el.tagName === "A") el.href = mailto(el);
    });
  }
})();
