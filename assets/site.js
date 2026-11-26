/* santehnikismarupe.lv - phone menu (owner rule 12), services panel, header shade, form card height, jump to the form,
   floating button, the house drawing, lead route. No dependencies. */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* header height (anchors, sticky form) and the form card height: a card taller than the screen sticks by its bottom */
  const head = $(".site-head"), rail = $(".desk .formrail");
  if ("ResizeObserver" in window) {
    if (head) new ResizeObserver(() => root.style.setProperty("--head-h", `${head.offsetHeight}px`)).observe(head);
    if (rail) new ResizeObserver(() => root.style.setProperty("--form-h", `${rail.offsetHeight}px`)).observe(rail);
  }
  if (head) {
    const shade = () => head.classList.toggle("is-over", scrollY > 40);
    shade();
    addEventListener("scroll", shade, { passive: true });
  }

  /* phone menu: dims and blurs the page, stops it scrolling behind */
  const toggle = $(".burger"), nav = $("#nav"), backdrop = $(".nav-backdrop");
  if (toggle && nav) {
    const setOpen = (open) => {
      root.classList.toggle("nav-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? toggle.dataset.close : toggle.dataset.open);
    };
    toggle.addEventListener("click", () => setOpen(!root.classList.contains("nav-open")));
    nav.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
    if (backdrop) backdrop.addEventListener("click", () => setOpen(false));
    addEventListener("keydown", (e) => { if (e.key === "Escape" && root.classList.contains("nav-open")) { setOpen(false); toggle.focus(); } });
    matchMedia("(min-width: 1080px)").addEventListener("change", (m) => { if (m.matches) setOpen(false); });
  }

  /* the services panel closes with Escape and opens again on the next visit */
  $$(".has-sub").forEach((li) => {
    li.addEventListener("keydown", (e) => { if (e.key === "Escape") { li.classList.add("is-shut"); $("a", li).focus(); } });
    li.addEventListener("mouseleave", () => li.classList.remove("is-shut"));
    li.addEventListener("focusout", (e) => { if (!li.contains(e.relatedTarget)) li.classList.remove("is-shut"); });
  });

  /* the floating phone button steps aside while a lead form or the hero action is on screen */
  const sticky = $(".mcta"), zones = $$("[data-form-zone], .hero .actions");
  if (sticky && zones.length && "IntersectionObserver" in window) {
    const seen = new Set();
    let focused = false;
    const update = () => sticky.classList.toggle("is-away", focused || seen.size > 0);
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => (en.isIntersecting ? seen.add(en.target) : seen.delete(en.target)));
      update();
    });
    zones.forEach((f) => io.observe(f));
    zones.forEach((f) => {
      f.addEventListener("focusin", () => { focused = true; update(); });
      f.addEventListener("focusout", () => { setTimeout(() => { focused = zones.some((x) => x.contains(document.activeElement)); update(); }, 0); });
    });
  }

  /* jump to the form and focus its first field */
  const toForm = () => {
    const zone = $("#forma");
    if (!zone) return;
    zone.scrollIntoView({ behavior: still() ? "auto" : "smooth", block: "start" });
    const first = $$("input:not([type=hidden]), select, textarea", zone).find((el) => el.tabIndex !== -1 && el.offsetParent !== null);
    setTimeout(() => first && first.focus({ preventScroll: true }), 450);
  };
  $$("[data-to-form]").forEach((a) => a.addEventListener("click", (e) => { if ($("#forma")) { e.preventDefault(); toForm(); } }));

  /* the house: rooms light up once, then answer on touch; the button picks the matching problem in the form.
     Without scripts every room is a plain link to its page. */
  const cut = $(".cut"), note = $(".cut__note"), more = $(".cut__more"), book = $(".btn--book"), rooms = $$(".room");
  if (cut && note && rooms.length) {
    const pick = (b) => {
      rooms.forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
      $("strong", note).textContent = `${b.dataset.name}.`;
      $("span", note).textContent = b.dataset.note;
      if (more) more.href = b.href;
      if (book) book.dataset.problem = b.dataset.problem || "";
    };
    rooms.forEach((b) => {
      b.setAttribute("role", "button");
      b.addEventListener("click", (e) => { e.preventDefault(); pick(b); });
      b.addEventListener("keydown", (e) => { if (e.key === " ") { e.preventDefault(); pick(b); } });
    });
    pick(rooms.find((b) => b.hasAttribute("data-default")) || rooms[0]);
    if (book) book.addEventListener("click", (e) => {
      e.preventDefault();
      const select = $("#forma select[name=problem]"), value = book.dataset.problem;
      if (select && value && Array.from(select.options).some((o) => o.value === value)) select.value = value;
      toForm();
    });
    if ("IntersectionObserver" in window && !still()) {
      cut.classList.add("is-dark");
      const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { cut.classList.add("is-lit"); io.disconnect(); } }, { threshold: 0.35 });
      io.observe(cut);
    }
  }
})();

/* Lead route (owner rule 6; kit submit sequence). The inline form script builds the owner's ORIGINAL data object and calls
   window.leadSend(data, proxy, webhook): the site's own Pages Function first (/api/forma/pieteikums saves the lead in KV and
   forwards it to Activepieces with retries), twice, 1.5 s apart; then the original webhook directly as the last resort; after
   a direct success a fire-and-forget {action:"direct_ok"} tells the proxy. Resolves true when one leg answered ok. */
window.leadSend = async (data, proxy, webhook) => {
  const post = (url, body, ms) => {
    const c = new AbortController(), timer = setTimeout(() => c.abort(), ms);
    return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: c.signal })
      .catch(() => ({ ok: false }))                                             // network error counts as a failed attempt
      .finally(() => clearTimeout(timer));
  };
  const id = (window.crypto && typeof crypto.randomUUID === "function") ? crypto.randomUUID()
    : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12);
  const pause = () => new Promise((r) => setTimeout(r, 1500));
  let res = { ok: false };
  if (proxy) {
    res = await post(proxy, { ...data, client_id: id, attempt: "proxy-1" }, 35000);
    if (!res.ok) { await pause(); res = await post(proxy, { ...data, client_id: id, attempt: "proxy-2" }, 35000); }
  }
  if (!res.ok && webhook) {
    if (proxy) await pause();
    res = await post(webhook, { ...data, via: "direct-fallback", record_id: id }, 20000);
    if (res.ok && proxy) post(proxy, { action: "direct_ok", id }, 8000);
  }
  return !!res.ok;
};
