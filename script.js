/* Jule Buchmann Portfolio – Scroll-Effekte ohne Libraries */

/* Projektvideos und Showreel liegen bei Cloudflare R2 (Infomaniak-Starter hat nur 10 MB).
   Zum Testen mit lokalen Videos: VIDEO_BASE = "video/" setzen. */
const VIDEO_BASE = "https://pub-ef171a0094e444728aa668ad2a0d800e.r2.dev/";
const videoUrl = (path) => VIDEO_BASE + path.replace(/^video\//, "");
(async () => {
  "use strict";


  if (!document.documentElement.lang) document.documentElement.lang = "de";

  /* ======================================================
     PROJEKTE – hier eigene Projekte eintragen.
     img:   grosses Standbild (wird im Player angezeigt, bis das Video läuft)
     thumb: Vorschaubild fürs Bilderfeld (ca. 1280 px breit)
     video: "video/<name>.mp4" – liegt bei Cloudflare R2 (siehe VIDEO_BASE)
     real:  true = echtes Projekt, false = Platzhalter
     tile:  optional, z.B. { wide: true } = Querformat, { tall: true, size: 1 } = grosses Hochformat,
            size = Grösse (0–1), align: "left"/"right"
     ====================================================== */
  /* Die Projekte stehen in projekte.json und werden mit admin/ bearbeitet (Mini-CMS).
     Pro Projekt: title, de {type, role, desc}, en {type, role, desc}, img, thumb, video, real, tile */
  const loadProjects = async () => {
    try {
      const r = await fetch("projekte.json", { cache: "no-cache" });
      if (!r.ok) throw new Error(r.status);
      const data = await r.json();
      return (data.projekte || []).map((p) => ({ ...p, type: p.de.type, role: p.de.role, desc: p.de.desc }));
    } catch (err) {
      console.warn("projekte.json konnte nicht geladen werden (lokal bitte über einen kleinen Server öffnen):", err);
      return [];
    }
  };
  const PROJECTS = await loadProjects();

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];


  /* ======================================================
     SPRACHE Deutsch / Englisch
     Texte im HTML: data-en="…" (Inhalt), data-en-aria / data-en-alt (Beschriftungen)
     Standard ist Deutsch; die Wahl wird gespeichert, ?lang=en öffnet direkt Englisch
     ====================================================== */
  let LANG = "de";
  try {
    const q = new URLSearchParams(location.search).get("lang");
    LANG = q === "en" || q === "de" ? q : (localStorage.getItem("lang") === "en" ? "en" : "de");
  } catch (_) {}
  const t = (de, en) => (LANG === "en" ? en : de);
  const pf = (p, k) => (LANG === "en" && p.en && p.en[k]) || p[k];
  const META = {
    de: "Jule Buchmann – Filmemacherin aus Bern. Zwischen Dokumentarfilm, Werbung und allem dazwischen.",
    en: "Jule Buchmann – filmmaker from Bern. Documentary, commercials and everything in between.",
  };
  const swapAttr = (sel, key, attr) => $$(sel).forEach((el) => {
    const store = "de" + key;
    if (el.dataset[store] === undefined) el.dataset[store] = el.getAttribute(attr) || "";
    el.setAttribute(attr, LANG === "en" ? el.dataset["en" + key] : el.dataset[store]);
  });
  const applyLang = () => {
    const en = LANG === "en";
    document.documentElement.lang = en ? "en" : "de-CH";
    $$("[data-en]").forEach((el) => {
      if (el.dataset.de === undefined) el.dataset.de = el.innerHTML;
      el.innerHTML = en ? el.dataset.en : el.dataset.de;
    });
    swapAttr("[data-en-aria]", "Aria", "aria-label");
    swapAttr("[data-en-alt]", "Alt", "alt");
    const canon = document.querySelector('link[rel="canonical"]');   // englische Version ist eine eigene Adresse für Google
    if (canon) canon.href = en ? "https://julebuchmann.ch/?lang=en" : "https://julebuchmann.ch/";
    const md = document.querySelector('meta[name="description"]');
    if (md) md.content = META[LANG];
    const lb = $("#langBtn");
    if (lb) {
      lb.textContent = en ? "DE" : "EN";
      lb.lang = en ? "de" : "en";
      lb.setAttribute("aria-label", en ? "DE – Auf Deutsch wechseln" : "EN – Switch to English");
    }
    document.dispatchEvent(new Event("langchange"));
  };
  applyLang();
  const langBtn = $("#langBtn");
  if (langBtn) langBtn.addEventListener("click", () => {
    LANG = LANG === "en" ? "de" : "en";
    try { localStorage.setItem("lang", LANG); } catch (_) {}
    try { const u = new URL(location.href); u.searchParams.delete("lang"); history.replaceState(history.state, "", u); } catch (_) {}
    applyLang();
  });
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let vh = innerHeight, vw = innerWidth;
  addEventListener("resize", () => { vh = innerHeight; vw = innerWidth; });

  /* Fortschritt 0..1 durch eine Sektion mit sticky Stage */
  const stickyProgress = (el) => {
    const r = el.getBoundingClientRect();
    return clamp(-r.top / Math.max(1, r.height - vh), 0, 1);
  };
  /* Fortschritt 0..1, solange die Sektion im Viewport durchläuft */
  const viewProgress = (el) => {
    const r = el.getBoundingClientRect();
    return clamp((vh - r.top) / (vh + r.height), 0, 1);
  };

  /* ---------- Arbeiten: verstreute Bilder (wie Caora) ----------
     Das Feld ist in Spalten geteilt. Jede Spalte treibt mit eigenem Tempo
     nach oben (= Tiefe), alle Bilder einer Spalte gleich schnell und mit
     festem Abstand. So überlappen sich die Bilder nie.
     Jede Spalte hat eine feste Anzahl Bilder: am Ende des Abschnitts
     sind alle oben rausgelaufen und das Feld ist leer. */
  const field = $("#workField");
  const TRAVEL = 2.2;   // wie weit eine Spalte wandert (in Feldhöhen, bei Tempo 1)
  const FADE = 60;      // px über denen ein Bild oben ganz ausblendet
  let GAP = 36;         // Mindestabstand zwischen Bildern in px (Handy: 20)
  let columns = [];

  function buildField() {
    // Jedes Projekt erscheint genau einmal. Verteilung Zeile für Zeile über die
    // Spalten, damit hintere Projekte in der Liste weiter unten auftauchen.
    field.innerHTML = "";
    columns = [];
    if (!PROJECTS.length) {
      field.innerHTML = `<p class="label" style="padding:40px 0">${t("Projekte konnten nicht geladen werden.", "Projects could not be loaded.")}</p>`;
      return;
    }
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const W = field.clientWidth, H = field.clientHeight;
    GAP = W < 560 ? 20 : 36;
    const nCols = Math.min(PROJECTS.length, W < 560 ? 2 : W < 1000 ? 3 : 4);
    const colW = W / nCols;
    for (let c = 0; c < nCols; c++) {
      const list = PROJECTS.map((p, i) => ({ p, i })).filter(({ i }) => i % nCols === c);
      const n = list.length;
      const maxW = Math.min(colW - GAP, nCols === 2 ? 200 : 300);
      const maxH = maxW * 4 / 3;                       // grösstmögliche Bildhöhe (Hochformat 3:4)
      // Tempo so wählen, dass die Bilder einer Spalte nie überlappen
      const minSpeed = (n * (maxH + GAP)) / (TRAVEL * H);
      const speed = Math.max(0.65 + rand() * 0.6, minSpeed);
      const travel = TRAVEL * H * speed;
      const slot = travel / n;
      const items = [];
      list.forEach(({ p }, j) => {
        // optional pro Projekt: tile: { size: 0.55, align: "right", wide: true }
        const opt = p.tile || {};
        const r1 = rand(), r2 = rand(), r3 = rand();
        const tall = opt.wide ? false : opt.tall ? true : r1 > 0.55;
        const w = opt.size ? maxW * opt.size : maxW * (0.72 + r2 * 0.28);
        const h = tall ? w * 4 / 3 : w * 10 / 16;
        const free = colW - GAP - w;
        // Paar (z.B. Necessaire neben Berlin): zur Partner-Spalte hin ausrichten
        const partnerOf = (q) => PROJECTS.findIndex((o) => o.title === q);
        const pi = opt.pair ? partnerOf(opt.pair) : PROJECTS.findIndex((o) => o.tile && o.tile.pair === p.title);
        const align = opt.align || (pi < 0 ? "" : (pi % nCols) > c ? "right" : "left");
        const x = c * colW + GAP / 2 + (align === "right" ? free : align === "left" ? 0 : r3 * free);
        const y0 = FADE + 20 + j * slot + rand() * Math.max(0, Math.min(slot - GAP - h, H * 0.35));   // startet unter der Ausblend-Zone, bleibt im eigenen Slot
        const b = document.createElement("button");
        b.type = "button";
        b.className = "tile";
        b.style.left = x + "px";
        b.style.width = w + "px";
        b.innerHTML = `<img src="${p.thumb}" alt="" loading="lazy" decoding="async" style="aspect-ratio:${tall ? "3/4" : "16/10"}"><span class="tile__cap">${p.title} · ${pf(p, "type")}</span>`;
        b.dataset.i = PROJECTS.indexOf(p);
        b.setAttribute("aria-label", `${p.title}: ${t("Video ansehen", "watch video")}`);
        b.addEventListener("click", () => openFromPage(PROJECTS.indexOf(p)));
        field.appendChild(b);
        items.push({ el: b, y0, h, p });
      });
      columns.push({ speed, maxH, items, H });
    }
    // Paare auf gleiche Höhe bringen: wenn der Partner mittig im Bild ist,
    // steht das Paar-Bild mittig daneben (nur wenn es in der Spalte Platz hat)
    columns.forEach((col) => col.items.forEach((t) => {
      const opt = t.p.tile || {}; if (!opt.pair) return;
      const pc = columns.find((cc) => cc.items.some((u) => u.p.title === opt.pair)); if (!pc || pc === col) return;
      const u = pc.items.find((v) => v.p.title === opt.pair);
      const S = (cc) => TRAVEL * cc.H * cc.speed;
      const wp = (u.y0 - (pc.H - u.h) / 2) / S(pc);
      const y0 = (col.H - t.h) / 2 + wp * S(col);
      const free = col.items.every((v) => v === t || y0 + t.h + GAP <= v.y0 || v.y0 + v.h + GAP <= y0);
      if (free && y0 >= FADE + 20) t.y0 = y0;
    }));
    // Tempo so strecken, dass das letzte Bild erst kurz vor Ende des Abschnitts oben raus ist
    const pExit = Math.max(...columns.map((col) => Math.max(...col.items.map((t) => t.y0 + t.h)) / (TRAVEL * col.H * col.speed)));
    const stretch = pExit / 0.97;
    columns.forEach((col) => { col.speed *= stretch; });
  }

  /* Hover selber ausrechnen (Maus-Position vs. Bildrahmen) statt :hover:
     Safari verliert :hover bei bewegten Ebenen ständig -> Flackern. */
  let px = -1, py = -1, hoverEl = null;
  // nur echte Maus: auf Handy/Tablet gibt es keinen Hover (sonst bleibt er nach dem Tippen hängen)
  addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { px = e.clientX; py = e.clientY; } else { px = py = -1; } }, { passive: true });
  document.addEventListener("pointerleave", () => { px = py = -1; });
  addEventListener("blur", () => { px = py = -1; });
  const inside = (el, pad) => { const r = el.getBoundingClientRect(); return px >= r.left - pad && px <= r.right + pad && py >= r.top - pad && py <= r.bottom + pad; };
  const updateHover = () => {
    // bleibt auf dem aktuellen Bild, solange die Maus (mit etwas Spielraum) drauf ist: kein Hin- und Herspringen
    if (hoverEl && px >= 0 && hoverEl.style.visibility !== "hidden" && hoverEl.style.pointerEvents !== "none" && inside(hoverEl, 6)) return;
    let hit = null;
    if (px >= 0) for (const col of columns) for (const t of col.items) {
      if (t.vis === "hidden" || t.pe === "none") continue;
      const r = t.el.getBoundingClientRect();
      if (px >= r.left && px <= r.right && py >= r.top && py <= r.bottom) hit = t.el;
    }
    if (hit !== hoverEl) { if (hoverEl) hoverEl.classList.remove("is-hover"); if (hit) hit.classList.add("is-hover"); hoverEl = hit; }
  };

  const placeTiles = (wp) => {
    columns.forEach((col) => {
      const shift = wp * TRAVEL * col.H * col.speed;
      col.items.forEach((t) => {
        const y = Math.round(t.y0 - shift);
        // nur schreiben, wenn sich etwas ändert: ständiges Neusetzen lässt Safari den Hover verlieren (Flackern)
        if (t.y !== y) { t.y = y; t.el.style.transform = `translate3d(0, ${y}px, 0)`; }
        // oben: ganzes Bild blendet aus, bevor es den Rand erreicht (kein angeschnittener Streifen)
        const op = Math.min(1, Math.max(0, y / FADE));
        const o = op.toFixed(2);
        if (t.o !== o) { t.o = o; t.el.style.opacity = o; }
        const vis = (y > col.H + 10 || op <= 0) ? "hidden" : "";
        t.vis = vis;   // nicht per visibility verstecken: so bleiben alle Bilder per Tab-Taste erreichbar
        const pe = op > 0.15 ? "" : "none";
        if (t.pe !== pe) { t.pe = pe; t.el.style.pointerEvents = pe; }
      });
    });
  };
  buildField();
  placeTiles(0);
  // Tab-Reihenfolge = Reihenfolge der Projekte (nicht Spalte für Spalte)
  const sortTiles = () => [...field.querySelectorAll(".tile")].sort((a, b) => a.dataset.i - b.dataset.i).forEach((el) => field.appendChild(el));
  sortTiles();
  // Tastatur: fokussiertes Bild ins Sichtfeld scrollen (die Bilder wandern ja mit dem Scrollen)
  field.addEventListener("focusin", (e) => {
    const el = e.target.closest(".tile"); if (!el) return;
    for (const col of columns) for (const t of col.items) {
      if (t.el !== el) continue;
      const wp = clamp((t.y0 - col.H * 0.3) / (TRAVEL * col.H * col.speed), 0, 1);
      const sec = $(".work");
      const top = sec.getBoundingClientRect().top + scrollY + wp * (sec.offsetHeight - innerHeight);
      scrollTo({ top, behavior: "auto" });
    }
  });
  let lastW = innerWidth;
  addEventListener("resize", () => {
    if (Math.abs(innerWidth - lastW) < 40) return;   // Handy-Adressleiste ignorieren
    lastW = innerWidth; buildField(); sortTiles(); placeTiles(stickyProgress($(".work")));
  });

  /* ---------- Video-Player ---------- */
  const player = $("#player"), plVideo = $("#plVideo"), plLoading = $("#plLoading");
  let current = 0;

  /* Videos werden erst beim Klick geladen (Streaming).
     Davor sieht man nur die kleinen Thumbnails (thumb-*.webp).        */
  plVideo.addEventListener("waiting", () => { if ($("#plMsg").hidden) plLoading.hidden = false; });
  plVideo.addEventListener("playing", () => { plLoading.hidden = true; });
  plVideo.addEventListener("canplay", () => { plLoading.hidden = true; });
  // fehlt ein Video (noch nicht hochgeladen), kein ewiges Laden: kurzer Hinweis statt Spinner
  plVideo.addEventListener("error", () => {
    if (!plVideo.getAttribute("src")) return;
    plLoading.hidden = true; plVideo.controls = false; $("#plFull").hidden = true;   // keine Play-/Ton-/Vollbild-Knöpfe beim Hinweis
    $("#plMsg").style.setProperty("--msg-img", `url("${PROJECTS[current].img}")`);
    $("#plMsg").hidden = false;
  });

  function fillPlayerText() {
    const p = PROJECTS[current]; if (!p) return;
    $("#plMeta").textContent = [pf(p, "type"), pf(p, "role"), p.real ? "" : t("Platzhalter", "Placeholder")].filter(Boolean).join(" · ");
    $("#plTitle").textContent = p.title;
    $("#plDesc").textContent = pf(p, "desc");
  }
  // Sprache gewechselt: Bildbeschriftungen und offenen Player nachführen
  document.addEventListener("langchange", () => {
    $$(".tile").forEach((b) => {
      const p = PROJECTS[b.dataset.i]; if (!p) return;
      const cap = $(".tile__cap", b); if (cap) cap.textContent = `${p.title} · ${pf(p, "type")}`;
      b.setAttribute("aria-label", `${p.title}: ${t("Video ansehen", "watch video")}`);
    });
    if (player.open) fillPlayerText();
  });

  let afterOpen = () => {};   // wird unten gesetzt: Adresse ?projekt=… nachführen
  function openProject(i) {
    current = (i + PROJECTS.length) % PROJECTS.length;
    const p = PROJECTS[current];
    plVideo.poster = p.img;
    plLoading.hidden = false; $("#plMsg").hidden = true; plVideo.controls = true; $("#plFull").hidden = false;
    plVideo.src = videoUrl(p.video);
    fillPlayerText();
    afterOpen();
    $("#plCount").textContent = `${String(current + 1).padStart(2, "0")} / ${String(PROJECTS.length).padStart(2, "0")}`;
    if (!player.open) { if (typeof player.showModal === "function") player.showModal(); else player.setAttribute("open", ""); plVideo.focus({ preventScroll: true }); }
    const pr = plVideo.play(); if (pr && pr.catch) pr.catch(() => {});
  }
  const closePlayer = () => { plLoading.hidden = true; plVideo.pause(); plVideo.removeAttribute("src"); plVideo.load(); player.close ? player.close() : player.removeAttribute("open"); };
  /* ---------- Showreel (Intro) ----------
     Solange video/showreel.mp4 fehlt, bleibt der Platzhalter sichtbar. */
  const reel = $("#showreel"), reelVideo = $("#reelVideo");
  // Safari spielt nur ab, wenn das Video sicher stumm ist; sonst beim ersten Scrollen/Tippen nochmal versuchen
  reelVideo.muted = true; reelVideo.defaultMuted = true; reelVideo.playsInline = true;
  reelVideo.setAttribute("muted", ""); reelVideo.setAttribute("playsinline", "");
  reelVideo.addEventListener("volumechange", () => { if (!reelVideo.muted || reelVideo.volume) { reelVideo.muted = true; reelVideo.volume = 0; } });   // nie Ton
  reelVideo.volume = 0;
  // Blockiert das Gerät Autoplay (z. B. iPhone-Stromsparmodus), läuft stattdessen ein animiertes Bild
  let reelImg = null;
  const useFallback = () => {
    if (reelImg) return;
    reelImg = new Image();
    reelImg.className = "showreel__img"; reelImg.alt = ""; reelImg.decoding = "async";
    reelImg.src = "img/showreel-loop.webp";
    reelImg.onload = () => reel.classList.add("is-fallback");
    reelVideo.after(reelImg);
  };
  const tryPlay = () => {
    const pr = reelVideo.play();
    if (pr && pr.catch) pr.catch(() => useFallback());
  };
  // Sicherheitsnetz: ist das Video nach 2.5 s immer noch pausiert (= blockiert), Bild zeigen.
  // Lädt es nur langsam, ist es nicht pausiert: dann kein Ersatzbild, damit langsame Netze nicht doppelt laden.
  setTimeout(() => { if (reelVideo.paused) useFallback(); }, 2500);
  reelVideo.addEventListener("loadeddata", () => { reel.classList.add("is-ready"); tryPlay(); });
  reelVideo.addEventListener("canplay", tryPlay, { once: true });
  reelVideo.addEventListener("timeupdate", () => {   // erst wenn das Video wirklich weiterläuft, Bild ausblenden
    if (reelVideo.currentTime > 0.3 && !reelVideo.paused) { reel.classList.add("is-ready"); reel.classList.remove("is-fallback"); }
  });
  // Nochmals versuchen, sobald jemand tippt/klickt/scrollt – so lange, bis das Video wirklich läuft
  const retry = () => { if (reelVideo.paused) tryPlay(); else ["touchend", "click", "scroll", "keydown"].forEach((ev) => removeEventListener(ev, retry)); };
  ["touchend", "click", "scroll", "keydown"].forEach((ev) => addEventListener(ev, retry, { passive: true }));
  document.addEventListener("visibilitychange", () => { if (!document.hidden && reelVideo.paused) tryPlay(); });
  tryPlay();
  reelVideo.addEventListener("error", () => { reelVideo.removeAttribute("src"); });
  // Klick aufs Showreel: weiter runter zum Text
  reel.addEventListener("click", () => {
    const t = $("#vorstellung"); scrollTo({ top: t.getBoundingClientRect().top + scrollY, behavior: "smooth" });
  });
  /* ---------- Easter Eggs ---------- */
  // 2) Greenscreen-Foto anklicken: Grün weg; durchklicken: Strand, Berge, Schnee, zurück ins Studio
  (() => {
    const card = $("#greenCard"); if (!card) return;
    const srcs = ["img/making-greenscreen.webp", "img/egg-greenscreen-strand.webp", "img/egg-greenscreen-berge.webp", "img/egg-greenscreen-schnee.webp"];
    // erst vorladen, wenn das Foto in die Nähe kommt (spart Daten beim ersten Laden), dann wechselt es ohne Flackern
    const preload = () => srcs.slice(1).forEach((u) => { const i = new Image(); i.src = u; });
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { preload(); io.disconnect(); } }, { rootMargin: "600px" });
      io.observe(card);
    } else preload();
    let k = 0;
    card.addEventListener("click", () => {
      k = (k + 1) % srcs.length;
      card.classList.add("is-swapping");
      setTimeout(() => { card.src = srcs[k]; card.classList.remove("is-swapping"); }, 220);
    });
  })();

  /* ---------- Zurück-Knopf des Browsers ----------
     Menü und Logo springen ohne #-Adresse; jeder Sprung und jedes geöffnete Video
     ist ein eigener Schritt im Verlauf. "Zurück" bringt genau an die vorherige Stelle
     bzw. schliesst den Player statt die Seite zu verlassen.                         */
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  // Adresse ohne #… und ohne ?projekt=… (Seite selbst)
  const cleanUrl = () => { const u = new URL(location.href); u.hash = ""; u.searchParams.delete("projekt"); return u.pathname + u.search; };
  // eigene Adresse pro Projekt, z. B. julebuchmann.ch/?projekt=oakley (zum Teilen)
  const slugOf = (p) => p.slug || p.title.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const projUrl = (i) => { const u = new URL(cleanUrl(), location.href); u.searchParams.set("projekt", slugOf(PROJECTS[i])); return u.pathname + u.search; };
  if (location.hash) history.replaceState(history.state, "", cleanUrl());
  const remember = () => history.replaceState({ ...(history.state || {}), y: scrollY }, "", cleanUrl());
  const targetY = (sel) => {
    if (sel === "#top") return 0;
    const el = document.querySelector(sel); if (!el) return null;
    return el.getBoundingClientRect().top + scrollY;
  };
  document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener("click", (e) => {
    const y = targetY(a.getAttribute("href")); if (y == null) return;
    e.preventDefault();
    remember();
    history.pushState({ y }, "", cleanUrl());
    scrollTo({ top: y, behavior: "smooth" });
  }));
  let playerInHistory = false;
  addEventListener("popstate", (e) => {
    if (player.open) { playerInHistory = false; closePlayer(); return; }
    if (e.state && e.state.player && typeof e.state.i === "number") { playerInHistory = true; openProject(e.state.i); return; }
    const y = e.state && typeof e.state.y === "number" ? e.state.y : 0;
    scrollTo({ top: y, behavior: "smooth" });
  });
  const openFromPage = (i) => {   // Player öffnen = ein Schritt im Verlauf
    if (!player.open && !playerInHistory) { remember(); history.pushState({ player: true, i, y: scrollY }, "", projUrl(i)); playerInHistory = true; }
    openProject(i);
  };
  const closeFromPage = () => { if (playerInHistory) history.back(); else closePlayer(); };

  /* Vollbild: Knopf im Player oder Doppelklick aufs Video (iPhone: eigener Vollbild-Player) */
  const goFull = () => {
    const v = plVideo;
    if (document.fullscreenElement) return document.exitFullscreen();
    if (v.requestFullscreen) v.requestFullscreen().catch(() => {});
    else if (v.webkitRequestFullscreen) v.webkitRequestFullscreen();
    else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();
  };
  $("#plFull").addEventListener("click", goFull);
  plVideo.addEventListener("dblclick", goFull);

  $("#plClose").addEventListener("click", closeFromPage);
  $("#plPrev").addEventListener("click", () => openProject(current - 1));
  $("#plNext").addEventListener("click", () => openProject(current + 1));
  afterOpen = () => {
    if (playerInHistory) history.replaceState({ ...(history.state || {}), player: true, i: current }, "", projUrl(current));
  };
  // Link zum offenen Projekt teilen (Handy: Teilen-Menü, sonst in die Zwischenablage)
  const shareBtn = $("#plShare");
  if (shareBtn) shareBtn.addEventListener("click", async () => {
    const url = new URL(projUrl(current), location.href).href;
    const label = $(".sh-d", shareBtn);
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ title: PROJECTS[current].title + " – Jule Buchmann", url }); } catch (_) {}
      return;
    }
    let ok = false;
    try { await navigator.clipboard.writeText(url); ok = true; } catch (_) {}
    label.textContent = ok ? t("Kopiert", "Copied") : url;
    setTimeout(() => { label.textContent = t("Link kopieren", "Copy link"); }, 1600);
  });
  // Projekt direkt öffnen, wenn die Seite mit ?projekt=… aufgerufen wird
  (() => {
    const want = new URLSearchParams(location.search).get("projekt");
    if (!want) return;
    const i = PROJECTS.findIndex((p) => slugOf(p) === want);
    if (i < 0) { history.replaceState(null, "", cleanUrl()); return; }
    history.replaceState({ y: 0 }, "", cleanUrl());
    history.pushState({ player: true, i, y: 0 }, "", projUrl(i));
    playerInHistory = true;
    openProject(i);
  })();
  player.addEventListener("cancel", (e) => { e.preventDefault(); closeFromPage(); });
  addEventListener("keydown", (e) => {
    if (!player.open) return;
    if (e.key === "ArrowRight") openProject(current + 1);
    if (e.key === "ArrowLeft") openProject(current - 1);
  });

  /* ---------- Text, der beim Scrollen "aufleuchtet" ---------- */
  let reveals = [];
  const buildReveals = () => { reveals = $$(".reveal").map((el) => {
    // Zeilenumbrüche (<br>) aus dem HTML bleiben erhalten
    el.innerHTML = el.innerHTML.split(/<br\s*\/?>/i)
      .map((part) => part.trim().split(/\s+/).filter(Boolean).map((w) => `<span class="w">${w}</span>`).join(" "))
      .join("<br>");
    return { el, words: $$(".w", el) };
  }); };
  buildReveals();
  document.addEventListener("langchange", buildReveals);

  /* ---------- Logo/Links dunkel über dem hellen Kontaktbereich ---------- */
  const lightSecs = [...$$(".band--bone")];
  const shardsEl = $("#shards");
  const updateHeader = () => {
    const sh = shardsEl.getBoundingClientRect();
    const on = (sh.top < 40 && sh.bottom > 40) ||   // heller Teil von "Über mich"
      lightSecs.some((el) => { const r = el.getBoundingClientRect(); return r.top < 40 && r.bottom > 40; });
    document.body.classList.toggle("on-light", on);
  };
  addEventListener("scroll", updateHeader, { passive: true });

  /* Menü beim Runterscrollen ausblenden, beim Hochscrollen zeigen */
  let lastY = scrollY;
  addEventListener("scroll", () => {
    const y = scrollY, d = y - lastY;
    if (Math.abs(d) < 6) return;
    document.body.classList.toggle("nav-hidden", d > 0 && y > 200);
    lastY = y;
  }, { passive: true });
  document.querySelector(".top-nav").addEventListener("focusin", () => document.body.classList.remove("nav-hidden"));
  updateHeader();

  if (reduce) {
    // Ruhiger Modus: keine Bewegung
    addEventListener("scroll", () => { placeTiles(stickyProgress($(".work"))); updateHover(); }, { passive: true });
    addEventListener("pointermove", updateHover, { passive: true });
    return;
  }

  /* ---------- Elemente für den Loop ---------- */
  const intro = $(".intro");
  const reelBox = $("#showreel");
  const reelSec = $(".reel"), cards = $$(".reel__card").map((el) => ({ el, par: parseFloat(el.dataset.par), base: getComputedStyle(el).transform }));
  const marquees = $$(".marquee").map((m) => ({ m, track: $(".marquee__track", m), speed: parseFloat(m.dataset.speed), x: 0 }));
  // Schriftgrösse neu einpassen, sobald die Schriften wirklich geladen sind
  if (document.fonts) { const refit = () => marquees.forEach((q) => { q.fitW = 0; }); document.fonts.ready.then(refit); document.fonts.addEventListener("loadingdone", refit); }
  document.addEventListener("langchange", () => marquees.forEach((q) => { q.fitW = 0; }));
  const work = $(".work");
  /* Übergang zu "Über mich": "none" (fixe Kante, Standard), "leak" (Light Leak), "iris" (Kamerablende) oder "focus" (Schärfe ziehen) */
  const TRANSITION = "none";
  const shardsSec = $("#shards");
  const aboutme = $("#aboutme");
  const stage = $("#shards .shards__stage");
  const focusImg = $("#focusImg"), vf = $("#viewfinder"), vfAf = $("#vfAf"), aboutText = $("#aboutText");
  const contact = $(".contact");

  /* Maus = leichte Kamerabewegung im Intro */
  let mx = 0, my = 0, smx = 0, smy = 0;
  addEventListener("pointermove", (e) => { mx = e.clientX / vw - 0.5; my = e.clientY / vh - 0.5; }, { passive: true });

  /* Lade-Animation: Kamera zoomt beim Start aus den Ebenen heraus */
  const t0 = performance.now();
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOut = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  /* ---------- Kamerablende ----------
     r = 0 geschlossen, 1 ganz offen. Gezeichnet werden 9 Lamellen um eine
     polygonale Öffnung, die sich beim Schliessen leicht dreht. */
  const iris = $("#iris"), ictx = iris.getContext("2d");
  const BLADES = 9;
  let irisW = 0, irisH = 0, irisDpr = 1;
  function sizeIris() {
    irisDpr = Math.min(2, devicePixelRatio || 1);
    irisW = innerWidth; irisH = innerHeight;
    iris.width = irisW * irisDpr; iris.height = irisH * irisDpr;
  }
  sizeIris(); addEventListener("resize", sizeIris);
  const css = getComputedStyle(document.documentElement);
  function drawIris(r) {
    if (r >= 0.999) { iris.style.display = "none"; return; }
    iris.style.display = "block";
    const ctx = ictx, W = irisW, H = irisH, cx = W / 2, cy = H / 2;
    // Radius, bei dem die Öffnung (Vieleck) den ganzen Bildschirm freigibt
    const R = (Math.hypot(W, H) / 2) / Math.cos(Math.PI / BLADES) * 1.04;
    const ap = R * r;
    const rot = (1 - r) * 1.1;                        // Lamellen drehen beim Schliessen
    const far = Math.hypot(W, H) * 2;
    const tone = ["#04060d", "#0a0f1d"];
    ctx.setTransform(irisDpr, 0, 0, irisDpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (ap < 1) { ctx.fillStyle = tone[0]; ctx.fillRect(0, 0, W, H); return; }
    const p = [];
    for (let i = 0; i < BLADES; i++) {
      const ang = rot + (i / BLADES) * Math.PI * 2;
      p.push([cx + Math.cos(ang) * ap, cy + Math.sin(ang) * ap]);
    }
    // Richtung jeder Kante (p[i] → p[i+1]); die Lamellenkante läuft darüber hinaus nach aussen
    const u = p.map((pi, i) => {
      const q = p[(i + 1) % BLADES]; const dx = q[0] - pi[0], dy = q[1] - pi[1], l = Math.hypot(dx, dy) || 1;
      return [dx / l, dy / l];
    });
    for (let i = 0; i < BLADES; i++) {
      const a1 = p[(i + 1) % BLADES], a2 = p[(i + 2) % BLADES];
      const d1 = u[i], d2 = u[(i + 1) % BLADES];
      ctx.beginPath();
      ctx.moveTo(a1[0], a1[1]);
      ctx.lineTo(a1[0] + d1[0] * far, a1[1] + d1[1] * far);
      ctx.lineTo(a2[0] + d2[0] * far, a2[1] + d2[1] * far);
      ctx.lineTo(a2[0], a2[1]);
      ctx.closePath();
      // leichter Verlauf pro Lamelle, damit sie wie Metall wirken
      const g = ctx.createLinearGradient(a1[0], a1[1], a1[0] + d1[0] * 400, a1[1] + d1[1] * 400);
      g.addColorStop(0, i % 2 ? "#141b2c" : "#0d1322");
      g.addColorStop(1, tone[i % 2]);
      ctx.fillStyle = g;
      ctx.fill();
    }
    // feine Kanten in Big Fish
    ctx.strokeStyle = "rgba(153,163,142,.28)";
    ctx.lineWidth = 1;
    for (let i = 0; i < BLADES; i++) {
      const a1 = p[(i + 1) % BLADES], d1 = u[i];
      ctx.beginPath(); ctx.moveTo(a1[0], a1[1]); ctx.lineTo(a1[0] + d1[0] * far, a1[1] + d1[1] * far); ctx.stroke();
    }
  }

  /* ---------- Light Leak ----------
     I = 0 nichts, 1 ganz ausgebrannt. Mehrere warme Lichtflecken, die langsam
     wandern und flackern (Canvas mit mix-blend-mode: screen). */
  const LEAKS = [   // hellgrün (Big Fish / Salbei)
    { x: 0.08, y: 0.25, r: 0.75, c: [185, 200, 160], sp: 0.00031, ph: 0.0 },
    { x: 0.95, y: 0.15, r: 0.6,  c: [153, 175, 130], sp: 0.00023, ph: 1.7 },
    { x: 0.7,  y: 0.9,  r: 0.7,  c: [205, 222, 180], sp: 0.00027, ph: 3.1 },
    { x: 0.3,  y: 0.75, r: 0.5,  c: [140, 165, 120], sp: 0.00035, ph: 4.4 },
    { x: 0.55, y: 0.45, r: 0.55, c: [231, 236, 215], sp: 0.0002, ph: 2.2 },
  ];
  function drawLeak(I, now) {
    if (I <= 0.001) { iris.style.display = "none"; return; }
    iris.style.display = "block";
    iris.style.mixBlendMode = "screen";
    const ctx = ictx, W = irisW, H = irisH, D = Math.hypot(W, H);
    ctx.setTransform(irisDpr, 0, 0, irisDpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const flicker = 0.9 + 0.1 * Math.sin(now * 0.013) * Math.sin(now * 0.0071);
    LEAKS.forEach((l, i) => {
      const t = now * l.sp + l.ph;
      const x = (l.x + Math.sin(t) * 0.12) * W, y = (l.y + Math.cos(t * 1.3) * 0.1) * H;
      const rad = D * l.r * (0.4 + I * 0.9);
      const a = Math.min(1, I * 1.4) * flicker;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(${l.c[0]},${l.c[1]},${l.c[2]},${0.85 * a})`);
      g.addColorStop(0.45, `rgba(${Math.round(l.c[0] * 0.7)},${Math.round(l.c[1] * 0.75)},${Math.round(l.c[2] * 0.65)},${0.35 * a})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    });
    // Ausbrennen: helles Grün (= Hintergrund danach) über alles, wenn I gegen 1 geht
    const burn = Math.max(0, (I - 0.6) / 0.4);
    if (burn > 0) {
      ctx.fillStyle = `rgba(231,233,223,${Math.pow(burn, 1.6) * 0.97})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  let last = performance.now(), lastWp = -1;
  function frame(now) {
    const dt = Math.min(64, now - last); last = now;
    smx += (mx - smx) * 0.06; smy += (my - smy) * 0.06;
    const load = 1 - easeOut(clamp((now - t0) / 2600, 0, 1)); // 1 → 0

    /* INTRO */
    const r = intro.getBoundingClientRect();
    if (r.bottom > 0) {
      const p = clamp(-r.top / (r.height - vh), 0, 1);
      reelBox.style.transform = `scale(${1 + p * 0.08 + load * 0.06})`;
      reelBox.style.opacity = String(1 - clamp((p - 0.55) / 0.45, 0, 1) * 0.6);
    }

    /* Collage-Parallaxe */
    const rp = viewProgress(reelSec) - 0.5;
    cards.forEach(({ el, par, base }) => {
      el.style.transform = `translateY(${rp * par * vh * 1.6}px) ${base === "none" ? "" : base}`;
    });
    // Regel für die ganze Seite: Bilder schweben (Parallax), Text steht still

    /* Laufschriften: Zeit + Scroll */
    marquees.forEach((q) => {
      if (q.m.dataset.start === "scroll") {
        // ganzer Satz immer komplett im Bild (Schrift passt sich der Breite an),
        // beim Scrollen wandert er nur leicht und schwingt sanft mit
        const span = q.track.firstElementChild;
        if (q.fitW !== vw) {
          q.fitW = vw; span.style.fontSize = ""; span.style.whiteSpace = ""; span.style.display = ""; span.style.width = ""; span.style.textAlign = "";
          const w0 = span.offsetWidth, fs0 = parseFloat(getComputedStyle(span).fontSize);
          let fs = fs0 * (vw * 0.84) / w0;
          if (fs < 30 && vw < 700) {
            // Handy: lieber zwei Zeilen in gut lesbarer Grösse als eine winzige
            span.style.whiteSpace = "normal"; span.style.display = "inline-block"; span.style.width = (vw * 0.84) + "px"; span.style.textAlign = "center";
            fs = Math.min(fs * 2, vw * 0.11);
          }
          span.style.fontSize = fs + "px";
        }
        const w = span.offsetWidth;
        const mr = q.m.getBoundingClientRect();
        const t = clamp((vh - mr.top) / (vh + mr.height), 0, 1);       // 0 = kommt rein, 1 = geht raus
        const free = Math.max(0, vw - w);
        // Kontakt: kommt von rechts und steht ganz unten genau mittig; sonst pendelt er um die Mitte
        const endCenter = q.m.classList.contains("marquee--warp");
        const maxScroll = document.documentElement.scrollHeight - vh;
        const te = endCenter ? clamp(1 - (maxScroll - scrollY) / vh, 0, 1) : t;
        const x = endCenter ? free / 2 : free / 2 + (0.5 - t) * free * 0.7;   // Kontakt: steht ruhig in der Mitte   // bleibt immer innerhalb des Bildes
        q.track.style.transform = endCenter ? `translate3d(${x}px,0,0)` : `translate3d(${x}px,0,0) rotate(${(0.5 - t) * 1.6}deg)`;
        return;
      }
      const half = q.track.scrollWidth / 2;
      q.x -= q.speed * dt * 0.06;
      const sx = (q.x - scrollY * q.speed * 0.5) % half;
      q.track.style.transform = `translate3d(${sx > 0 ? sx - half : sx}px,0,0)`;
    });

    /* Text-Highlights */
    // alle Texte nacheinander: erst der erste ganz, dann der nächste
    if (reveals.length) {
      const a = reveals[0].el.getBoundingClientRect(), z = reveals[reveals.length - 1].el.getBoundingClientRect();
      if (z.bottom > -50 && a.top < vh + 50) {
        const q = clamp((vh * 0.85 - a.top) / (z.bottom - a.top + vh * 0.1), 0, 1);
        const all = reveals.flatMap((r) => r.words);
        const lit = Math.round(q * all.length * 1.03);
        all.forEach((w, i) => { w.style.opacity = i < lit ? "1" : "0.28"; });
      }
    }

    /* Arbeiten: Bilderfeld treibt nach oben */
    const wr = work.getBoundingClientRect();
    if (wr.top < vh && wr.bottom > 0) { const wp = stickyProgress(work); if (wp !== lastWp) { lastWp = wp; placeTiles(wp); } updateHover(); }
    else if (hoverEl) { hoverEl.classList.remove("is-hover"); hoverEl = null; }

    /* Bergstücke brechen auseinander */
    /* Über mich: Übergang */
    const sr = shardsSec.getBoundingClientRect();
    if (TRANSITION === "none") {
      // fixe Kante, keine Effekte
      vf.style.display = "none";
    } else if (TRANSITION === "leak") {
      // brennt rein, während die Sektion von unten kommt; blendet aus, sobald sie oben steht
      const sp = stickyProgress(shardsSec);
      let I = 0;
      if (sr.top < vh && sr.top > 0) I = easeInOut(clamp((1 - sr.top / vh - 0.2) / 0.8, 0, 1));
      else if (sr.top <= 0 && sr.bottom > 0) I = 1 - easeInOut(clamp((sp - 0.02) / 0.3, 0, 1));
      drawLeak(I, now);
      aboutme.style.visibility = sr.top > 2 ? "hidden" : "";
      stage.classList.toggle("is-light", sr.top <= 2);
      const o = sr.top <= 0 ? clamp((sp - 0.02) / 0.35, 0, 1) : 0;   // Porträt: überbelichtet → normal
      focusImg.style.filter = o < 0.999 ? `brightness(${1.7 - o * 0.7}) contrast(${0.8 + o * 0.2}) saturate(${0.6 + o * 0.4})` : "";
      focusImg.style.transform = "";
      const t = clamp((sp - 0.2) / 0.2, 0, 1);
      aboutText.style.opacity = String(t);
      aboutText.style.transform = `translate3d(0, ${(1 - t) * 30}px, 0)`;
      aboutText.style.pointerEvents = t > 0.5 ? "auto" : "none";
      vf.style.display = "none";
    } else if (TRANSITION === "iris") {
      // schliesst, während die Sektion von unten reinkommt; öffnet, sobald sie oben steht
      const sp = stickyProgress(shardsSec);
      const closing = clamp(1 - sr.top / vh, 0, 1);                 // 0 → 1 bis Sektion oben
      const opening = sr.top <= 0 ? clamp((sp - 0.02) / 0.3, 0, 1) : 0;
      let r = 1;
      if (sr.top < vh && sr.top > 0) r = 1 - easeInOut(clamp((closing - 0.25) / 0.75, 0, 1));
      else if (sr.top <= 0 && sr.bottom > 0) r = easeInOut(opening);
      iris.style.mixBlendMode = "normal";
      drawIris(r);
      aboutme.style.visibility = sr.top > 2 ? "hidden" : "";
      const t = clamp((sp - 0.18) / 0.2, 0, 1);
      aboutText.style.opacity = String(t);
      aboutText.style.transform = `translate3d(0, ${(1 - t) * 30}px, 0)`;
      aboutText.style.pointerEvents = t > 0.5 ? "auto" : "none";
      vf.style.display = "none";
    } else if (sr.top < vh && sr.bottom > 0) {
      const sp = stickyProgress(shardsSec);
      const enter = clamp(1 - sr.top / vh, 0, 1);              // Sektion kommt von unten rein
      const f = easeInOut(clamp((sp - 0.04) / 0.42, 0, 1));    // 0 = unscharf, 1 = scharf
      focusImg.style.filter = f < 0.999 ? `blur(${(1 - f) * 26}px) brightness(${0.7 + f * 0.3})` : "";
      focusImg.style.transform = `scale(${1.06 - f * 0.06})`;
      vf.style.opacity = String(clamp(enter * 1.4, 0, 1) * (1 - clamp((sp - 0.62) / 0.18, 0, 1)));
      vf.style.inset = `${-14 - (1 - f) * 22}px`;
      vf.classList.toggle("is-sharp", f > 0.98);
      vfAf.style.opacity = String(1 - clamp((f - 0.85) / 0.15, 0, 1));
      const t = clamp((sp - 0.4) / 0.2, 0, 1);
      aboutText.style.opacity = String(t);
      aboutText.style.transform = `translate3d(0, ${(1 - t) * 30}px, 0)`;
      aboutText.style.pointerEvents = t > 0.5 ? "auto" : "none";
    }

    updateHeader();

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

/* Kleines Logo unten rechts: erscheint, sobald "Über mich"-Band das Showreel-Logo verdeckt */
(() => {
  const corner = document.getElementById("cornerLogo"), about = document.querySelector(".about");
  if (!corner || !about) return;
  let on = null;
  const check = () => {
    const show = about.getBoundingClientRect().top < innerHeight * 0.5;
    if (show !== on) { on = show; corner.classList.toggle("is-on", show); corner.tabIndex = show ? 0 : -1; }
  };
  addEventListener("scroll", check, { passive: true }); addEventListener("resize", check); check();
})();

/* ---------- Easter Eggs Making-of: Klick auf die Lampe im Wohnzimmer / Regen am Fluss ---------- */
(() => {
  const card = document.querySelector(".fx--lamp"); if (!card) return;
  let busy = false;
  card.addEventListener("click", () => {
    if (busy) return; busy = true;
    const end = !card.classList.contains("is-off");      // Ziel: aus (true) oder wieder an
    [70, 140, 230, 300].forEach((ms, i) => setTimeout(() => card.classList.toggle("is-off", i % 2 === 0 ? end : !end), ms));   // kurz flackern
    setTimeout(() => { card.classList.toggle("is-off", end); busy = false; }, 420);
  });
})();
/* Regen über dem Foto am Fluss */
(() => {
  const card = document.querySelector(".fx--rain"), cv = card && card.querySelector(".fx__rain");
  if (!cv || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ctx = cv.getContext("2d");
  let drops = [], visible = false, raining = false, nextSwitch = 0;
  const setRain = (on) => { raining = on; card.classList.toggle("is-raining", on); if (on) nextSwitch = performance.now() + 7000; };
  card.addEventListener("click", () => setRain(!raining));   // Easter Egg: nur auf Klick
  const size = () => { const r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); cv.width = Math.max(1, r.width * d); cv.height = Math.max(1, r.height * d); };
  const spawn = () => ({ x: Math.random() * cv.width * 1.2, y: Math.random() * -cv.height, v: (0.9 + Math.random() * 0.6) * cv.height / 38, l: (8 + Math.random() * 14) * (cv.height / 300) });
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; if (visible) { size(); requestAnimationFrame(loop); } }).observe(card);
  addEventListener("resize", size);
  function loop(t) {
    if (!visible) return;
    if (raining && t > nextSwitch) setRain(false);   // hört nach ein paar Sekunden von selbst auf
    const want = raining ? Math.round(cv.width * cv.height / 2600) : 0;
    while (drops.length < want) drops.push(spawn());
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.strokeStyle = "rgba(225, 236, 244, 0.7)"; ctx.lineWidth = Math.max(1.2, cv.width / 480); ctx.beginPath();
    for (const p of drops) { ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.l * 0.25, p.y + p.l); p.y += p.v; p.x -= p.v * 0.25; }
    ctx.stroke();
    // unten raus: bei Regen oben neu starten, sonst verschwinden lassen
    drops = drops.map((p) => (p.y > cv.height + p.l ? (raining ? { ...spawn(), y: -p.l } : null) : p)).filter(Boolean);
    requestAnimationFrame(loop);
  }
})();

/* ---------- Kontakt: Mailadresse antippen -> Auswahl kopieren / schreiben ---------- */
(() => {
  const btn = document.getElementById("mailBtn"), menu = document.getElementById("mailMenu"), copy = document.getElementById("mailCopy");
  if (!btn) return;
  const addr = "jule.buchmann@bluewin.ch";
  const set = (open) => { menu.hidden = !open; btn.setAttribute("aria-expanded", String(open)); };
  btn.addEventListener("click", (e) => { e.stopPropagation(); set(menu.hidden); });
  document.addEventListener("click", (e) => { if (!menu.hidden && !e.target.closest(".mailbox")) set(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") set(false); });
  copy.addEventListener("click", async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(addr); ok = true; } catch (_) {
      const t = document.createElement("textarea"); t.value = addr; t.setAttribute("readonly", ""); t.style.position = "fixed"; t.style.opacity = "0";
      document.body.appendChild(t); t.select(); try { ok = document.execCommand("copy"); } catch (_) {} t.remove();
    }
    copy.textContent = ok ? t("Kopiert", "Copied") : addr;
    setTimeout(() => { copy.textContent = t("Adresse kopieren", "Copy address"); set(false); }, 1600);
  });
})();

/* Sprunglink: Fokus direkt aufs erste Projektbild */
(() => {
  const skip = document.querySelector(".skip");
  if (skip) skip.addEventListener("click", () => setTimeout(() => { const t = document.querySelector(".tile"); if (t) t.focus(); }, 50));
})();

/* Easter Eggs auch per Tastatur (Enter / Leertaste) */
document.querySelectorAll(".fx[role=button], #greenCard").forEach((el) => el.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); el.click(); }
}));
