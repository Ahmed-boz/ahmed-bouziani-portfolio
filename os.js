/* AhmedOS : un portfolio en forme de système d'exploitation.
   Démarrage, bureau, fenêtres déplaçables, dock, menus, notifications, terminal, visite guidée, version document. */
(() => {
  "use strict";
  const html = document.documentElement;
  const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobile = matchMedia("(max-width: 760px)");
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const memo = {
    lire(k, sess) { try { return (sess ? sessionStorage : localStorage).getItem(k); } catch (e) { return null; } },
    ecrire(k, v, sess) { try { (sess ? sessionStorage : localStorage).setItem(k, v); } catch (e) { /* stockage indisponible */ } },
  };

  const bureau = $("#bureau");
  const fenetres = {};
  $$(".fenetre").forEach((f) => { fenetres[f.dataset.app] = f; });
  const NOMS = { bienvenue: "Bienvenue", profil: "Profil", parcours: "Parcours", competences: "Compétences", realisations: "Réalisations", stages: "Stages", veille: "Veille", contact: "Contact", terminal: "Terminal", apropos: "À propos", corbeille: "Corbeille", applications: "Applications", netlab: "NetLab", radar: "Radar", supervision: "Supervision", baie: "Baie du labo", photos: "Photos", "calc-ip": "Calculatrice IP", tickets: "Tickets", demineur: "Démineur" };
  const LARGEURS = { bienvenue: 660, profil: 640, parcours: 620, competences: 640, realisations: 780, stages: 520, veille: 780, contact: 600, terminal: 560, apropos: 450, corbeille: 380, applications: 640, netlab: 1060, radar: 820, supervision: 900, baie: 860, photos: 800, "calc-ip": 600, tickets: 620, demineur: 360 };
  const CV = "cv-ahmed-bouziani.pdf";
  let zMax = 30, cascade = 0;

  /* =====================================================================
     Fenêtres
     ===================================================================== */
  // Disposition d'accueil : Bienvenue à gauche ; à droite, si la place le permet, la « vitrine »
  // (Radar en haut, Supervision en bas), sinon le terminal et les compétences.
  // Les fenêtres se placent entre la colonne d'icônes de gauche et celle de droite.
  function accueil() {
    const W = bureau.clientWidth, H = bureau.clientHeight, { gauche, droite } = bordsIcones();
    const bx = Math.max(124, Math.round(gauche + 18)), marge = Math.round(droite + 22);
    const dispo = W - bx - marge;
    const vitrine = H >= 600 && dispo - 520 - 24 >= 500;
    const bw = vitrine
      ? Math.round(Math.min(660, Math.max(520, dispo - 24 - Math.min(820, Math.max(500, dispo * 0.5)))))
      : Math.round(Math.min(660, Math.max(520, W * 0.46)));
    return { bx, bw, marge, libre: dispo - bw - 24, vitrine };
  }
  function placer(f, mode) {
    const app = f.dataset.app, W = bureau.clientWidth, H = bureau.clientHeight, A = accueil();
    let w = Math.min(LARGEURS[app] || 600, W - 32);
    if (mode === "accueil") w = app === "bienvenue" ? A.bw : A.vitrine ? Math.min(LARGEURS[app] || 600, A.libre) : Math.min(560, Math.max(380, A.libre));
    const hautVitrine = Math.round((H - 108 - 14 - 14) * 0.5);
    let x, y;
    if (mode === "accueil" && app === "bienvenue") { x = A.bx; y = 22; }
    else if (mode === "accueil" && app === "terminal") { x = W - w - A.marge; y = 14; }
    else if (mode === "accueil" && app === "competences") { x = W - w - A.marge; y = Math.round(H * 0.43); }
    else if (mode === "accueil" && app === "radar") { x = W - w - A.marge; y = 14; }
    else if (mode === "accueil" && app === "supervision") { x = W - w - A.marge; y = 14 + hautVitrine + 14; }
    else if (mode === "visite") { x = Math.round((W - w) / 2); y = 18; }
    else { x = Math.round((W - w) / 2 + cascade * 28 - 60); y = 22 + cascade * 26; cascade = (cascade + 1) % 6; }
    x = Math.max(8, Math.min(x, W - w - 8));
    if (app === "demineur") { f.style.left = x + "px"; f.style.top = y + "px"; f.dataset.place = "1"; return; } // largeur adaptée à la grille
    f.style.width = w + "px";
    f.style.left = x + "px";
    f.style.top = y + "px";
    f.style.maxHeight = (mode === "accueil" && app === "radar" ? hautVitrine : Math.max(260, H - y - (mode === "visite" ? 170 : 108))) + "px";
    f.dataset.place = "1";
  }
  function premierPlan(f) {
    if (zMax > 600) {
      $$(".fenetre").sort((a, b) => (+a.style.zIndex || 0) - (+b.style.zIndex || 0)).forEach((x, i) => { x.style.zIndex = 30 + i; });
      zMax = 30 + Object.keys(fenetres).length;
    }
    f.style.zIndex = ++zMax;
    $$(".fenetre").forEach((x) => x.classList.toggle("active", x === f));
  }
  const iconeDock = (app) => $(`.dock .app[data-ouvrir="${app}"]`);
  function sautDock(app) {
    const a = iconeDock(app);
    if (a && !reduit) a.animate([{ transform: "translateY(0)" }, { transform: "translateY(-18px)" }, { transform: "translateY(0)" }, { transform: "translateY(-6px)" }, { transform: "translateY(0)" }], { duration: 650, easing: "ease-out" });
  }
  function majEtat() {
    $$(".dock .app").forEach((a) => {
      const f = fenetres[a.dataset.ouvrir];
      a.classList.toggle("ouverte", !!f && (!f.hidden || f.dataset.etat === "reduite"));
    });
    html.classList.toggle("app-ouverte", mobile.matches && $$(".fenetre").some((x) => !x.hidden && x.dataset.app !== "bienvenue"));
  }
  function activerSuivante() {
    const ouvertes = $$(".fenetre").filter((x) => !x.hidden);
    ouvertes.sort((a, b) => (+b.style.zIndex || 0) - (+a.style.zIndex || 0));
    $$(".fenetre").forEach((x) => x.classList.toggle("active", x === ouvertes[0]));
  }
  function animerOuverture(f, depuis, restauration) {
    if (reduit) return;
    if (mobile.matches) { f.animate([{ transform: "translateY(100%)" }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.2, .9, .3, 1)" }); return; }
    const r = f.getBoundingClientRect();
    let dx = 0, dy = 34, s = 0.6;
    const source = depuis || (restauration ? iconeDock(f.dataset.app) : null);
    if (source && source.getBoundingClientRect().width) {
      const q = source.getBoundingClientRect();
      dx = q.left + q.width / 2 - (r.left + r.width / 2);
      dy = q.top + q.height / 2 - (r.top + r.height / 2);
      s = 0.1;
    }
    f.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0 },
      { opacity: 1, offset: 0.3 },
      { transform: "none", opacity: 1 },
    ], { duration: 520, easing: "cubic-bezier(.2, 1.15, .35, 1)" });
  }

  function ouvrir(app, opts = {}) {
    const f = fenetres[app];
    if (!f) return null;
    if (html.classList.contains("vue-doc")) { f.scrollIntoView({ behavior: reduit ? "auto" : "smooth", block: "start" }); return f; }
    if (mobile.matches && app === "bienvenue") { scrollTo({ top: 0, behavior: reduit ? "auto" : "smooth" }); return f; }
    if (f.hidden) {
      const restauration = f.dataset.etat === "reduite";
      if (!mobile.matches && (!f.dataset.place || opts.mode)) placer(f, opts.mode);
      f.hidden = false;
      f.dataset.etat = "";
      premierPlan(f);
      animerOuverture(f, opts.depuis, restauration);
    } else {
      if (opts.mode === "visite" && !mobile.matches) placer(f, "visite");
      premierPlan(f);
      if (!reduit && !opts.calme) f.animate([{ transform: "scale(1)" }, { transform: "scale(1.015)" }, { transform: "scale(1)" }], { duration: 260 });
    }
    majEtat();
    sautDock(app);
    if (!opts.sansFocus) (app === "terminal" ? entree : f).focus({ preventScroll: true });
    if (!opts.sansHash && app !== "bienvenue") history.replaceState(null, "", "#" + app);
    return f;
  }
  function fermer(app, opts = {}) {
    const f = fenetres[app];
    if (!f || f.hidden || (mobile.matches && app === "bienvenue")) return;
    if (location.hash === "#" + app) history.replaceState(null, "", location.pathname + location.search);
    const fin = () => { f.hidden = true; f.classList.remove("maxi"); f.dataset.etat = ""; majEtat(); activerSuivante(); };
    if (reduit || opts.immediat) return fin();
    const k = mobile.matches ? [{ transform: "none" }, { transform: "translateY(100%)" }] : [{ transform: "none", opacity: 1 }, { transform: "scale(.92)", opacity: 0 }];
    f.animate(k, { duration: mobile.matches ? 280 : 170, easing: "ease-in" }).finished.then(fin, fin);
  }
  function reduire(app) {
    const f = fenetres[app];
    if (!f || f.hidden || mobile.matches) return;
    const cible = iconeDock(app);
    const fin = () => { f.hidden = true; f.dataset.etat = "reduite"; majEtat(); activerSuivante(); };
    if (reduit || !cible) return fin();
    const r = f.getBoundingClientRect(), q = cible.getBoundingClientRect();
    f.animate([
      { transform: "none", opacity: 1 },
      { transform: `translate(${q.left + q.width / 2 - (r.left + r.width / 2)}px, ${q.top + q.height / 2 - (r.top + r.height / 2)}px) scale(.06)`, opacity: 0.3 },
    ], { duration: 440, easing: "cubic-bezier(.6, 0, .4, 1)" }).finished.then(fin, fin);
  }
  function agrandir(f) {
    if (mobile.matches) return;
    f.classList.add("anim-maxi");
    f.classList.toggle("maxi");
    setTimeout(() => f.classList.remove("anim-maxi"), 360);
    premierPlan(f);
  }
  function deplacable(f) {
    const barre = $(".f-barre", f);
    barre.addEventListener("pointerdown", (e) => {
      if (mobile.matches || e.button !== 0 || e.target.closest("button") || f.classList.contains("maxi") || html.classList.contains("vue-doc")) return;
      e.preventDefault();
      premierPlan(f);
      const x0 = e.clientX, y0 = e.clientY, l0 = f.offsetLeft, t0 = f.offsetTop;
      const W = bureau.clientWidth, H = bureau.clientHeight;
      barre.setPointerCapture(e.pointerId);
      f.classList.add("deplace");
      const bouger = (ev) => {
        f.style.left = Math.min(W - 90, Math.max(90 - f.offsetWidth, l0 + ev.clientX - x0)) + "px";
        f.style.top = Math.min(H - 70, Math.max(0, t0 + ev.clientY - y0)) + "px";
      };
      const fin = () => {
        f.classList.remove("deplace");
        f.style.maxHeight = Math.max(260, H - f.offsetTop - 108) + "px";
        barre.removeEventListener("pointermove", bouger);
        barre.removeEventListener("pointerup", fin);
        barre.removeEventListener("pointercancel", fin);
      };
      barre.addEventListener("pointermove", bouger);
      barre.addEventListener("pointerup", fin);
      barre.addEventListener("pointercancel", fin);
    });
    barre.addEventListener("dblclick", (e) => { if (!e.target.closest("button")) agrandir(f); });
  }
  $$(".fenetre").forEach((f) => {
    f.tabIndex = -1;
    f.addEventListener("pointerdown", () => { if (!f.classList.contains("active")) premierPlan(f); });
    $(".f-fermer", f).addEventListener("click", () => fermer(f.dataset.app));
    $(".f-reduire", f).addEventListener("click", () => reduire(f.dataset.app));
    $(".f-agrandir", f).addEventListener("click", () => agrandir(f));
    deplacable(f);
  });
  function ranger() {
    cascade = 0;
    $$(".fenetre").filter((f) => !f.hidden).forEach((f) => { f.classList.remove("maxi"); placer(f, f.dataset.app === "bienvenue" ? "accueil" : undefined); });
  }

  /* =====================================================================
     Lanceurs, menus, actions
     ===================================================================== */
  const menus = $$(".menu");
  let menuOuvert = null;
  function ouvrirMenu(m) {
    fermerMenus();
    $(".menu-titre", m).setAttribute("aria-expanded", "true");
    $(".menu-liste", m).hidden = false;
    m.classList.add("ouvert");
    menuOuvert = m;
  }
  function fermerMenus() {
    menus.forEach((m) => { $(".menu-titre", m).setAttribute("aria-expanded", "false"); $(".menu-liste", m).hidden = true; m.classList.remove("ouvert"); });
    menuOuvert = null;
  }
  menus.forEach((m) => {
    const t = $(".menu-titre", m);
    t.addEventListener("click", (e) => { e.stopPropagation(); if (menuOuvert === m) fermerMenus(); else { ouvrirMenu(m); } });
    t.addEventListener("pointerenter", () => { if (menuOuvert && menuOuvert !== m) ouvrirMenu(m); });
    t.addEventListener("keydown", (e) => { if (e.key === "ArrowDown") { e.preventDefault(); ouvrirMenu(m); const p = $(".menu-liste [role=menuitem]", m); if (p) p.focus(); } });
    $(".menu-liste", m).addEventListener("keydown", (e) => {
      const items = $$("[role=menuitem]", m), i = items.indexOf(document.activeElement);
      if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    });
  });
  document.addEventListener("pointerdown", (e) => { if (menuOuvert && !e.target.closest(".menu")) fermerMenus(); });

  document.addEventListener("click", (e) => {
    const o = e.target.closest("[data-ouvrir]");
    if (o) { e.preventDefault(); fermerMenus(); ouvrir(o.dataset.ouvrir, { depuis: o.closest(".menu") ? null : o }); return; }
    const a = e.target.closest("[data-action]");
    if (a) { e.preventDefault(); fermerMenus(); action(a.dataset.action); return; }
    if (e.target.closest(".menu-liste a")) fermerMenus();
  });
  function action(nom) {
    if (nom.startsWith("cmd:")) { ouvrir("terminal"); executer(nom.slice(4), true); return; }
    switch (nom) {
      case "visite": demarrerVisite(); break;
      case "vue-doc": vueDoc(true); break;
      case "bureau": vueDoc(false); break;
      case "fond": changerFond(); break;
      case "ranger": ranger(); break;
      case "reorganiser": reorganiserIcones(); break;
      case "tout-selectionner": choisirIcones(icones.filter((ic) => ic.offsetParent !== null)); break;
      case "fermer-active": { const f = $(".fenetre.active:not([hidden])"); if (f) fermer(f.dataset.app); break; }
      case "redemarrer": location.href = location.pathname + "?boot"; break;
      default: break;
    }
  }
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    if (menuOuvert) { const t = $(".menu-titre", menuOuvert); fermerMenus(); t.focus(); return; }
    const f = e.target.closest && e.target.closest(".fenetre");
    if (f && !html.classList.contains("vue-doc") && !(mobile.matches && f.dataset.app === "bienvenue")) fermer(f.dataset.app);
  });

  /* ---------- Fond d'écran ---------- */
  const FONDS = ["Coucher de soleil", "Lagon", "Néon"];
  function changerFond() {
    const n = ((+html.dataset.fond || 1) % 3) + 1;
    html.dataset.fond = n;
    memo.ecrire("ahmedos-fond", n);
    notifier({ titre: "Fond d’écran", texte: FONDS[n - 1] });
  }

  /* ---------- Horloge ---------- */
  const horloge = $("#horloge");
  function heure() {
    const d = new Date();
    horloge.textContent = d.toLocaleDateString("fr-FR", { weekday: "short" }) + " " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  }
  heure();
  setInterval(heure, 15000);

  /* ---------- Onglets (Compétences) ---------- */
  $$("[role=tablist]").forEach((liste) => {
    const onglets = $$("[role=tab]", liste);
    const choisir = (o) => {
      onglets.forEach((x) => {
        const sel = x === o;
        x.setAttribute("aria-selected", String(sel));
        x.tabIndex = sel ? 0 : -1;
        document.getElementById(x.getAttribute("aria-controls")).hidden = !sel;
      });
      const corps = o.closest(".fenetre").querySelector(".f-corps");
      if (corps) corps.scrollTop = 0;
    };
    onglets.forEach((o) => o.addEventListener("click", () => choisir(o)));
    liste.addEventListener("keydown", (e) => {
      const i = onglets.indexOf(document.activeElement);
      if (i < 0) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const n = onglets[(i + (e.key === "ArrowRight" ? 1 : onglets.length - 1)) % onglets.length];
        n.focus(); choisir(n);
      }
    });
  });

  /* ---------- Dock : effet loupe ---------- */
  const dock = $(".dock"), appsDock = $$(".dock .app");
  if (!reduit) {
    dock.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      appsDock.forEach((a) => {
        const r = a.getBoundingClientRect();
        const k = Math.max(0, 1 - Math.abs(e.clientX - (r.left + r.width / 2)) / 140);
        a.style.setProperty("--k", (k * k).toFixed(3));
      });
    });
    dock.addEventListener("pointerleave", () => appsDock.forEach((a) => a.style.setProperty("--k", "0")));
  }

  /* =====================================================================
     Icônes du bureau : on les déplace (alignées sur une grille) et on en
     sélectionne plusieurs au lasso, comme sur Windows
     ===================================================================== */
  const icones = $$(".icones .ic, .fichiers .ic");
  const CLE_ICONES = "ahmedos-icones", PAS_X = 104, PAS_Y = 96, ORIGINE = 14;
  const cleIcone = (ic) => ic.dataset.ouvrir || ic.getAttribute("href");
  const positions = new Map();
  let selectionIcones = new Set(), geste = null, ignorerClicJusqua = 0;
  const lasso = document.createElement("div");
  lasso.className = "lasso";
  lasso.hidden = true;
  bureau.appendChild(lasso);
  icones.forEach((ic) => ic.setAttribute("draggable", "false"));
  const iconesLibres = () => !mobile.matches && !html.classList.contains("vue-doc");
  function bordsIcones() { // largeur occupée par les icônes à gauche et à droite de l'écran
    const b = bureau.getBoundingClientRect(), W = b.width;
    let gauche = 0, droite = 0;
    icones.forEach((ic) => {
      const r = ic.getBoundingClientRect();
      if (!r.width) return;
      const x = r.left - b.left;
      if (x + r.width / 2 < W / 2) gauche = Math.max(gauche, x + r.width); else droite = Math.max(droite, W - x);
    });
    return { gauche, droite };
  }
  function lirePositions() { try { return JSON.parse(memo.lire(CLE_ICONES) || "null"); } catch (e) { return null; } }
  function sauverPositions() {
    const o = {};
    positions.forEach((p, ic) => { o[cleIcone(ic)] = p; });
    memo.ecrire(CLE_ICONES, JSON.stringify(o));
  }
  function poser(ic) { const [x, y] = positions.get(ic); ic.style.left = x + "px"; ic.style.top = y + "px"; }
  function disposerIcones() {
    if (!iconesLibres()) {
      html.classList.remove("icones-libres");
      icones.forEach((ic) => { ic.style.left = ""; ic.style.top = ""; });
      return;
    }
    // disposition par défaut (les colonnes) mesurée, puis positions enregistrées par le visiteur
    html.classList.remove("icones-libres");
    const b = bureau.getBoundingClientRect();
    const defaut = new Map(icones.map((ic) => { const r = ic.getBoundingClientRect(); return [ic, [Math.round(r.left - b.left), Math.round(r.top - b.top)]]; }));
    html.classList.add("icones-libres");
    const sauvees = lirePositions() || {}, W = bureau.clientWidth, H = bureau.clientHeight;
    icones.forEach((ic) => {
      const s = sauvees[cleIcone(ic)];
      positions.set(ic, s ? [Math.max(0, Math.min(s[0], W - ic.offsetWidth)), Math.max(0, Math.min(s[1], H - ic.offsetHeight))] : defaut.get(ic));
      poser(ic);
    });
    // une nouvelle app (absente des positions enregistrées) prend une place libre au lieu de se superposer
    const nouvelles = Object.keys(sauvees).length ? icones.filter((ic) => !sauvees[cleIcone(ic)]) : [];
    if (nouvelles.length) aimanter(nouvelles);
  }
  function choisirIcones(liste) {
    selectionIcones = new Set(liste);
    icones.forEach((ic) => ic.classList.toggle("selectionnee", selectionIcones.has(ic)));
  }
  function animerVers(ic) {
    if (reduit) return poser(ic);
    ic.classList.add("aimant");
    poser(ic);
    setTimeout(() => ic.classList.remove("aimant"), 240);
  }
  function aimanter(liste) { // aligne les icônes déplacées sur la grille, sans chevauchement
    const W = bureau.clientWidth, H = bureau.clientHeight;
    const cols = Math.max(1, Math.floor((W - ORIGINE) / PAS_X)), lignes = Math.max(1, Math.floor((H - ORIGINE - 10) / PAS_Y));
    const cellule = ([x, y]) => [Math.min(cols - 1, Math.max(0, Math.round((x - ORIGINE) / PAS_X))), Math.min(lignes - 1, Math.max(0, Math.round((y - ORIGINE) / PAS_Y)))];
    const prises = new Set();
    icones.forEach((ic) => { if (!liste.includes(ic) && ic.offsetParent !== null) prises.add(cellule(positions.get(ic)).join(",")); });
    liste.forEach((ic) => {
      let [c, l] = cellule(positions.get(ic));
      if (prises.has(c + "," + l)) {
        let meilleur = null;
        for (let r = 1; r < Math.max(cols, lignes) && !meilleur; r++) {
          for (let dc = -r; dc <= r; dc++) for (let dl = -r; dl <= r; dl++) {
            const nc = c + dc, nl = l + dl;
            if (Math.max(Math.abs(dc), Math.abs(dl)) !== r || nc < 0 || nl < 0 || nc >= cols || nl >= lignes || prises.has(nc + "," + nl)) continue;
            if (!meilleur || Math.hypot(dc, dl) < Math.hypot(meilleur[0] - c, meilleur[1] - l)) meilleur = [nc, nl];
          }
        }
        if (meilleur) [c, l] = meilleur;
      }
      prises.add(c + "," + l);
      positions.set(ic, [ORIGINE + c * PAS_X, ORIGINE + l * PAS_Y]);
      animerVers(ic);
    });
  }
  function reorganiserIcones() {
    try { localStorage.removeItem(CLE_ICONES); } catch (e) { /* stockage indisponible */ }
    const avant = new Map(icones.map((ic) => [ic, positions.get(ic)]));
    disposerIcones();
    icones.forEach((ic) => { const p = avant.get(ic); if (p && !reduit) { ic.style.left = p[0] + "px"; ic.style.top = p[1] + "px"; void ic.offsetWidth; animerVers(ic); } });
    choisirIcones([]);
  }
  bureau.addEventListener("pointerdown", (e) => {
    if (!iconesLibres() || e.button !== 0) return;
    const ic = e.target.closest(".ic");
    const ajout = e.ctrlKey || e.metaKey || e.shiftKey;
    if (ic && icones.includes(ic)) {
      const groupe = selectionIcones.has(ic) ? [...selectionIcones] : [ic];
      geste = { type: "icone", ic, id: e.pointerId, x0: e.clientX, y0: e.clientY, bouge: false, depart: new Map(groupe.map((i) => [i, positions.get(i).slice()])) };
      ic.setPointerCapture(e.pointerId);
      return;
    }
    if (e.target !== bureau) return;
    e.preventDefault();
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (!ajout) choisirIcones([]);
    const b = bureau.getBoundingClientRect();
    geste = { type: "lasso", id: e.pointerId, x0: e.clientX - b.left, y0: e.clientY - b.top, base: new Set(selectionIcones), bouge: false };
    bureau.setPointerCapture(e.pointerId);
  });
  bureau.addEventListener("pointermove", (e) => {
    if (!geste || e.pointerId !== geste.id) return;
    if (geste.type === "icone") {
      const dx = e.clientX - geste.x0, dy = e.clientY - geste.y0;
      if (!geste.bouge && Math.hypot(dx, dy) < 5) return;
      if (!geste.bouge) {
        geste.bouge = true;
        if (!selectionIcones.has(geste.ic)) choisirIcones([geste.ic]);
        geste.depart.forEach((p, ic) => ic.classList.add("en-deplacement"));
      }
      const W = bureau.clientWidth, H = bureau.clientHeight;
      geste.depart.forEach(([x, y], ic) => {
        positions.set(ic, [Math.max(0, Math.min(x + dx, W - ic.offsetWidth)), Math.max(0, Math.min(y + dy, H - ic.offsetHeight))]);
        poser(ic);
      });
      return;
    }
    const b = bureau.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    if (!geste.bouge && Math.hypot(x - geste.x0, y - geste.y0) < 4) return;
    geste.bouge = true;
    const gx = Math.min(x, geste.x0), gy = Math.min(y, geste.y0), w = Math.abs(x - geste.x0), h = Math.abs(y - geste.y0);
    lasso.style.left = gx + "px"; lasso.style.top = gy + "px"; lasso.style.width = w + "px"; lasso.style.height = h + "px";
    lasso.hidden = false;
    const choix = new Set(geste.base);
    icones.forEach((ic) => {
      if (ic.offsetParent === null) return;
      const [ix, iy] = positions.get(ic);
      if (ix < gx + w && ix + ic.offsetWidth > gx && iy < gy + h && iy + ic.offsetHeight > gy) choix.add(ic);
    });
    choisirIcones([...choix]);
  });
  const finGeste = (e) => {
    if (!geste || e.pointerId !== geste.id) return;
    if (geste.type === "icone" && geste.bouge) {
      const deplacees = [...geste.depart.keys()];
      deplacees.forEach((ic) => ic.classList.remove("en-deplacement"));
      aimanter(deplacees);
      sauverPositions();
      ignorerClicJusqua = performance.now() + 400;
    }
    if (geste.type === "lasso") lasso.hidden = true;
    geste = null;
  };
  bureau.addEventListener("pointerup", finGeste);
  bureau.addEventListener("pointercancel", finGeste);
  // après un glisser, le clic ne doit pas ouvrir l'app ; Ctrl/Cmd/Maj + clic = ajouter à la sélection
  addEventListener("click", (e) => {
    const ic = e.target.closest && e.target.closest(".ic");
    if (!ic || !icones.includes(ic)) return;
    if (performance.now() < ignorerClicJusqua) { e.preventDefault(); e.stopPropagation(); return; }
    if (iconesLibres() && (e.ctrlKey || e.metaKey || e.shiftKey)) {
      e.preventDefault(); e.stopPropagation();
      const s = new Set(selectionIcones);
      if (s.has(ic)) s.delete(ic); else s.add(ic);
      choisirIcones([...s]);
      return;
    }
    if (iconesLibres()) choisirIcones([ic]);
  }, true);
  document.addEventListener("keydown", (e) => {
    if (!iconesLibres() || e.target.closest && e.target.closest("input, textarea, select, .fenetre")) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") { e.preventDefault(); choisirIcones(icones.filter((ic) => ic.offsetParent !== null)); }
    else if (e.key === "Escape" && selectionIcones.size) choisirIcones([]);
  });
  disposerIcones();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!lirePositions()) disposerIcones(); });

  /* ---------- Notifications ---------- */
  const zoneNotifs = $(".notifs");
  function notifier({ titre, texte, action: agir, ico = "AB", couleur }) {
    const n = document.createElement("div");
    n.className = "notif" + (agir ? " cliquable" : "");
    n.setAttribute("role", "status");
    n.innerHTML = `<span class="notif-ico" aria-hidden="true"${couleur ? ` style="background:${esc(couleur)}"` : ""}>${esc(ico)}</span><div><b>${esc(titre)}</b><p>${esc(texte)}</p></div><button class="notif-fermer" type="button" aria-label="Fermer la notification">×</button>`;
    const enlever = () => {
      if (!n.isConnected) return;
      if (reduit) return n.remove();
      n.animate([{ transform: "none", opacity: 1 }, { transform: "translateX(120%)", opacity: 0 }], { duration: 260, easing: "ease-in" }).finished.then(() => n.remove(), () => n.remove());
    };
    n.addEventListener("click", (e) => {
      if (e.target.closest(".notif-fermer")) return enlever();
      if (agir) { agir(); enlever(); }
    });
    zoneNotifs.appendChild(n);
    if (!reduit) n.animate([{ transform: "translateX(120%)" }, { transform: "none" }], { duration: 520, easing: "cubic-bezier(.2, 1.2, .35, 1)" });
    setTimeout(enlever, 9000);
  }

  /* =====================================================================
     Terminal
     ===================================================================== */
  const termCorps = $(".term"), sortie = $(".term-sortie"), formT = $(".term-saisie"), entree = $("#term-entree");
  const histo = [];
  let posH = 0;
  function ecrire(contenu, cls) {
    const l = document.createElement("div");
    l.className = "t-ligne" + (cls ? " " + cls : "");
    l.innerHTML = contenu;
    sortie.appendChild(l);
    termCorps.scrollTop = termCorps.scrollHeight;
    return l;
  }
  const invite = '<span class="t-invite">ahmed@os:~$</span> ';
  const HOTES = {
    "srv-ad": ["srv-ad.sio.local", "192.168.10.10"], "srv-web": ["srv-web.sio.local", "192.168.10.20"], glpi: ["glpi.sio.local", "192.168.10.30"],
    r1: ["r1.sio.local", "192.168.10.1"], sw1: ["sw1.sio.local", "192.168.10.2"], localhost: ["localhost", "127.0.0.1"],
    "8.8.8.8": ["dns.google", "8.8.8.8"], google: ["dns.google", "8.8.8.8"], "dns.google": ["dns.google", "8.8.8.8"],
    stage: ["stage.votre-entreprise.fr", "203.0.113.42"], "stage.votre-entreprise.fr": ["stage.votre-entreprise.fr", "203.0.113.42"],
  };
  const APPS = { profil: "profil", "profil.txt": "profil", parcours: "parcours", competences: "competences", "compétences": "competences", realisations: "realisations", "réalisations": "realisations", stages: "stages", stage: "stages", veille: "veille", contact: "contact", apropos: "apropos", "a-propos": "apropos", corbeille: "corbeille", bienvenue: "bienvenue", terminal: "terminal",
    photos: "photos", galerie: "photos", "calc-ip": "calc-ip", calc: "calc-ip", calculatrice: "calc-ip", tickets: "tickets", ticket: "tickets", glpi: "tickets", demineur: "demineur", "démineur": "demineur", applications: "applications", apps: "applications",
    netlab: "netlab", radar: "radar", supervision: "supervision", zabbix: "supervision", grafana: "supervision", centreon: "supervision", nagios: "supervision", monitor: "supervision", baie: "baie", rack: "baie", serveurs: "baie", alertes: "radar", cert: "radar", "cert-fr": "radar", "packet-tracer": "netlab", packettracer: "netlab", simulateur: "netlab", labo: "netlab" };
  const ms = (ext) => (ext ? 11 + Math.random() * 6 : 0.3 + Math.random() * 0.9).toFixed(1);

  const C = {
    help() {
      ecrire(`<b>Commandes disponibles</b>
  <span class="t-cmd">whoami</span>            qui je suis
  <span class="t-cmd">neofetch</span>          fiche système
  <span class="t-cmd">ls</span>                contenu du bureau
  <span class="t-cmd">open</span> [app]        ouvrir une app (ex. open competences)
  <span class="t-cmd">cat</span> profil.txt    lire mon profil
  <span class="t-cmd">stage</span>             ma recherche de stage
  <span class="t-cmd">contact</span>           me joindre
  <span class="t-cmd">cv</span>                ouvrir mon CV (PDF)
  <span class="t-cmd">ping</span> [hôte]       tester une connexion (srv-ad, glpi, stage…)
  <span class="t-cmd">ipconfig</span>          configuration réseau
  <span class="t-cmd">traceroute</span> [hôte] chemin jusqu’à un hôte
  <span class="t-cmd">nmap</span>              scanner le labo 192.168.10.0/24
  <span class="t-cmd">ipcalc</span> [ip/cidr]  calculer un réseau (ex. ipcalc 172.16.5.4/20)
  <span class="t-cmd">open</span> netlab       mon simulateur réseau (façon Packet Tracer)
  <span class="t-cmd">open</span> demineur     faire une pause (aussi : photos, tickets, calc)
  <span class="t-cmd">veille</span>            dernières alertes de sécurité (CERT-FR)
  <span class="t-cmd">open</span> supervision  superviser mon labo (aussi : open baie)
  <span class="t-cmd">visite</span>            visite guidée du portfolio
  <span class="t-cmd">clear</span>             effacer l’écran
<span class="t-gris">↑ ↓ : historique · Tab : compléter</span>`);
    },
    whoami() { ecrire("<b>Ahmed Bouziani</b>\nÉtudiant en BTS SIO option SISR au CNED (1re année).\nJe recherche un stage de 4 à 5 semaines en systèmes et réseaux, entre mai et août."); },
    neofetch() {
      ecrire(`<div class="nf"><pre class="nf-logo"><span class="o"> ▄████▄ </span> <span class="b">█████▄</span>
<span class="o"> ██  ██ </span> <span class="b">██  ██</span>
<span class="o"> ██████ </span> <span class="b">█████ </span>
<span class="o"> ██  ██ </span> <span class="b">██  ██</span>
<span class="o"> ██  ██ </span> <span class="b">█████▀</span>
<span class="j">  ◆ AhmedOS</span></pre><div class="nf-info"><b class="o">ahmed</b>@<b class="b">ahmedos</b>
<span class="t-gris">──────────────────</span>
<b>OS</b>         AhmedOS 26.12
<b>Formation</b>  BTS SIO · option SISR
<b>École</b>      CNED · 1re année
<b>Lieu</b>       Roubaix (59)
<b>Langues</b>    anglais B2 · arabe A1
<b>Stage</b>      4 à 5 sem. · mai → août
<span class="nf-couleurs"><i></i><i></i><i></i><i></i><i></i><i></i></span></div></div>`);
    },
    ls() { ecrire('<span class="t-info">Profil.txt</span>  <span class="t-cmd">Parcours.app</span>  <span class="t-cmd">Compétences.app</span>  <span class="t-info">Réalisations/</span>  <span class="t-cmd">Stages.app</span>  <span class="t-cmd">Veille.app</span>  <span class="t-cmd">Contact.app</span>  <span class="t-cmd">NetLab.app</span>  <span class="t-cmd">Photos.app</span>  <span class="t-cmd">Calculatrice-IP.app</span>  <span class="t-cmd">Tickets.app</span>  <span class="t-cmd">Démineur.app</span>  <span class="t-ok">CV.pdf</span>  <span class="t-ok">Fiche-metier.pdf</span>'); },
    open(args) {
      const cle = (args[0] || "").toLowerCase().replace(/\.app$/, "");
      const app = APPS[cle];
      if (!app) return ecrire("open : précise une app → profil, parcours, competences, realisations, stages, veille, contact, photos, calc, tickets, demineur", "t-err");
      ecrire(`Ouverture de ${NOMS[app]}…`, "t-gris");
      ouvrir(app);
    },
    cat(args) {
      const f = (args[0] || "").toLowerCase();
      if (/profil/.test(f)) return ecrire("Je suis en première année de BTS SIO option SISR au CNED. Je me forme à l’installation, à la configuration et à la sécurisation des infrastructures informatiques : serveurs, réseaux, postes de travail et services aux utilisateurs.\nLa cybersécurité m’intéresse particulièrement.");
      if (/\.pdf$/.test(f)) return ecrire("cat : fichier binaire. Essaie plutôt <b>cv</b> pour l’ouvrir.", "t-err");
      ecrire(`cat : ${esc(args[0] || "")} : aucun fichier de ce type`, "t-err");
    },
    stage() { ecrire('<span class="t-info">● Recherche active</span> : stage de 4 à 5 semaines en systèmes et réseaux, entre mai et août.\nTape <b>open contact</b> pour me proposer un stage.'); },
    contact() { ecrire('mail      <a href="mailto:rami.bouziani@icloud.com">rami.bouziani@icloud.com</a>\nlinkedin  <a href="https://www.linkedin.com/in/ahmed-bouziani-9917a72a2/" target="_blank" rel="noopener">linkedin.com/in/ahmed-bouziani-9917a72a2</a>\ngithub    <a href="https://github.com/Ahmed-boz" target="_blank" rel="noopener">github.com/Ahmed-boz</a>'); },
    cv() { window.open(CV, "_blank", "noopener"); ecrire("Ouverture de CV.pdf…", "t-gris"); },
    async ping(args) {
      const cible = args.filter((a) => !a.startsWith("-"))[0] || "";
      if (!cible) return ecrire("usage : ping [hôte] · ex. ping srv-ad, ping glpi, ping stage", "t-gris");
      const h = HOTES[cible.toLowerCase()];
      if (!h) return ecrire(`ping : ${esc(cible)} : nom ou service inconnu`, "t-err");
      const ext = !h[1].startsWith("192.168") && h[1] !== "127.0.0.1";
      ecrire(`PING ${h[0]} (${h[1]}) 56(84) octets de données.`);
      const labo = window.AhmedOS.labo, idLabo = h[0].split(".")[0];
      const coupe = labo && h[1] !== "127.0.0.1" && (ext ? labo.etat("r1") !== "up" : labo.connu(idLabo) && labo.etat(idLabo) !== "up");
      if (coupe) {
        for (let n = 1; n <= 4; n++) {
          await attendre(reduit ? 0 : 420);
          ecrire(`De 192.168.10.50 icmp_seq=${n} <span class="t-err">Hôte de destination injoignable</span>`);
        }
        ecrire(`--- ${h[0]} : 4 paquets transmis, 0 reçu, <span class="t-err">100 % de perte</span>`);
        return ecrire('<span class="t-gris">→ panne simulée en cours : regarde la Supervision ou la Baie (open supervision)</span>');
      }
      for (let n = 1; n <= 4; n++) {
        await attendre(reduit ? 0 : 360);
        ecrire(`64 octets de ${h[1]} : icmp_seq=${n} ttl=${ext ? 117 : 64} temps=<span class="t-ok">${ms(ext)} ms</span>`);
      }
      ecrire(`--- ${h[0]} : 4 paquets transmis, 4 reçus, <span class="t-ok">0 % de perte</span>`);
      if (cible.toLowerCase().startsWith("stage")) ecrire('<span class="t-info">→ Connexion établie. Il ne manque que votre proposition : tape <b>open contact</b>.</span>');
    },
    ipconfig() {
      ecrire(`Carte Ethernet labo :
  Adresse IPv4 . . : 192.168.10.50 <span class="t-gris">(DHCP)</span>
  Masque . . . . . : 255.255.255.0
  Passerelle . . . : 192.168.10.1 <span class="t-gris">(R1)</span>
  Serveur DNS  . . : 192.168.10.10 <span class="t-gris">(SRV-AD)</span>
  Domaine  . . . . : sio.local`);
    },
    async traceroute(args) {
      const cible = (args[0] || "8.8.8.8").toLowerCase();
      const h = HOTES[cible];
      if (!h) return ecrire(`traceroute : ${esc(cible)} : nom ou service inconnu`, "t-err");
      ecrire(`traceroute vers ${h[0]} (${h[1]}), 30 sauts max`);
      const interne = h[1].startsWith("192.168");
      const sauts = interne ? [`${h[0]} (${h[1]})`] : ["r1.sio.local (192.168.10.1)", "* * *   <span class=\"t-gris\">(box du FAI : ne répond pas)</span>", `${h[0]} (${h[1]})`];
      for (let i = 0; i < sauts.length; i++) {
        await attendre(reduit ? 0 : 420);
        ecrire(` ${i + 1}  ${sauts[i]}${sauts[i].startsWith("*") ? "" : `  <span class="t-ok">${ms(!interne && i > 0)} ms</span>`}`);
      }
    },
    async nmap() {
      ecrire("Démarrage de Nmap sur 192.168.10.0/24 (256 adresses)…");
      await attendre(reduit ? 0 : 900);
      const labo = window.AhmedOS.labo;
      const lignes = [["r1", "R1         192.168.10.1     22/ssh"], ["sw1", "SW1        192.168.10.2     22/ssh"], ["srv-ad", "SRV-AD     192.168.10.10    53/dns 389/ldap 445/smb"],
        ["srv-web", "SRV-WEB    192.168.10.20    22/ssh 80/http 443/https"], ["glpi", "GLPI       192.168.10.30    22/ssh 80/http 443/https"], ["pc-ahmed", "PC-AHMED   192.168.10.50    aucun"]]
        .filter(([id]) => !labo || id === "pc-ahmed" || labo.etat(id) === "up");
      ecrire(`<b>HÔTE       ADRESSE IP       PORTS OUVERTS</b>\n${lignes.map((l) => l[1]).join("\n")}\n<span class="t-ok">${lignes.length} hôtes actifs</span>${lignes.length < 6 ? ` <span class="t-err">· ${6 - lignes.length} hors ligne</span>` : ""} · simulation de mon labo`);
    },
    visite() { ecrire("Lancement de la visite guidée…", "t-gris"); demarrerVisite(); },
    date() { ecrire(new Date().toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" })); },
    echo(args) { ecrire(esc(args.join(" "))); },
    history() { ecrire(histo.map((h, i) => `${String(i + 1).padStart(3)}  ${esc(h)}`).join("\n") || "(vide)"); },
    clear() { sortie.innerHTML = ""; },
    exit() { fermer("terminal"); },
    async sudo(args) {
      const d = args.join(" ").toLowerCase();
      if (!/embauche|recrute|hire|stage/.test(d)) return ecrire("sudo : mot de passe incorrect 😉 essaie <b>sudo embauche-moi</b>", "t-err");
      ecrire("[sudo] mot de passe pour recruteur : ********");
      await attendre(reduit ? 0 : 600); ecrire('Vérification de la motivation… <span class="t-ok">100 %</span>');
      await attendre(reduit ? 0 : 500); ecrire('Vérification du sérieux… <span class="t-ok">OK</span>');
      await attendre(reduit ? 0 : 500); ecrire('<b>Accès accordé.</b> Ouverture de Contact…');
      await attendre(reduit ? 0 : 500); ouvrir("contact");
    },
    rm() { ecrire("rm : permission refusée. Ce portfolio est protégé 😉", "t-err"); },
  };
  const ALIAS = { aide: "help", "?": "help", ouvrir: "open", start: "open", ip: "ipconfig", ifconfig: "ipconfig", tracert: "traceroute", cls: "clear", quit: "exit", fastfetch: "neofetch", apropos: "neofetch" };

  async function executer(brut, auto) {
    const cmd = String(brut || "").trim();
    ecrire(invite + esc(cmd));
    if (!cmd) return;
    histo.push(cmd);
    posH = histo.length;
    const [verbe, ...args] = cmd.split(/\s+/);
    const v = verbe.toLowerCase();
    const f = C[ALIAS[v] || v];
    if (!f) return ecrire(`commande introuvable : ${esc(verbe)} · tape <b>help</b>`, "t-err");
    entree.disabled = true;
    try { await f(args); } finally {
      entree.disabled = false;
      if (!auto && !fenetres.terminal.hidden) entree.focus({ preventScroll: true });
      termCorps.scrollTop = termCorps.scrollHeight;
    }
  }
  async function taper(cmd) {
    if (fenetres.terminal.hidden) return;
    entree.value = "";
    for (const c of cmd) { entree.value += c; await attendre(reduit ? 0 : 60); }
    await attendre(reduit ? 0 : 250);
    entree.value = "";
    await executer(cmd, true);
  }
  formT.addEventListener("submit", (e) => { e.preventDefault(); const v = entree.value; entree.value = ""; executer(v); });
  entree.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      if (!histo.length) return;
      e.preventDefault();
      posH = Math.max(0, Math.min(histo.length, posH + (e.key === "ArrowUp" ? -1 : 1)));
      entree.value = histo[posH] || "";
    } else if (e.key === "Tab") {
      const mots = entree.value.split(" "), dernier = mots[mots.length - 1].toLowerCase();
      if (!dernier) return;
      const choix = (mots.length === 1 ? Object.keys(C).concat(Object.keys(ALIAS)) : Object.keys(APPS).concat(Object.keys(HOTES))).filter((m) => m.startsWith(dernier));
      if (choix.length) { e.preventDefault(); mots[mots.length - 1] = choix[0]; entree.value = mots.join(" ") + (choix.length === 1 ? " " : ""); }
    }
  });
  termCorps.addEventListener("click", () => { if (!String(getSelection())) entree.focus({ preventScroll: true }); });

  /* =====================================================================
     Visite guidée
     ===================================================================== */
  const VISITE = ["profil", "parcours", "competences", "realisations", "netlab", "stages", "veille", "radar", "contact"];
  const barreV = $(".visite");
  let etape = -1;
  function demarrerVisite() {
    if (html.classList.contains("vue-doc")) vueDoc(false);
    allerEtape(0);
  }
  function allerEtape(i) {
    if (i < 0) return;
    if (i >= VISITE.length) return finVisite(true);
    if (etape >= 0 && VISITE[etape] !== VISITE[i]) fermer(VISITE[etape]);
    etape = i;
    ouvrir(VISITE[i], { mode: "visite" });
    barreV.hidden = false;
    $(".v-etape", barreV).textContent = `${i + 1}/${VISITE.length} · ${NOMS[VISITE[i]]}`;
    $(".v-prec", barreV).disabled = i === 0;
    $(".v-suiv", barreV).textContent = i === VISITE.length - 1 ? "Terminer ✓" : "Suivant ›";
    if (!reduit && i === 0) barreV.animate([{ transform: "translate(-50%, 30px)", opacity: 0 }, { transform: "translateX(-50%)", opacity: 1 }], { duration: 420, easing: "cubic-bezier(.2, 1.2, .35, 1)" });
  }
  function finVisite(complete) {
    etape = -1;
    barreV.hidden = true;
    if (complete) notifier({ titre: "Visite terminée", texte: "Merci pour la visite ! Une proposition de stage ? L’app Contact est ouverte.", action: () => ouvrir("contact") });
  }
  $(".v-prec", barreV).addEventListener("click", () => allerEtape(etape - 1));
  $(".v-suiv", barreV).addEventListener("click", () => allerEtape(etape + 1));
  $(".v-fin", barreV).addEventListener("click", () => finVisite(false));

  /* =====================================================================
     Version document
     ===================================================================== */
  function vueDoc(active) {
    html.classList.toggle("vue-doc", active);
    fermerMenus();
    if (active) {
      finVisite(false);
      scrollTo(0, 0);
      history.replaceState(null, "", location.pathname + "?doc");
    } else {
      history.replaceState(null, "", location.pathname);
      if (!mobile.matches && fenetres.bienvenue.hidden) ouvrir("bienvenue", { mode: "accueil", sansHash: true, sansFocus: true });
    }
  }

  /* =====================================================================
     Démarrage
     ===================================================================== */
  const boot = $("#boot");
  const forcer = /[?&]boot\b/.test(location.search);
  const doitDemarrer = boot && !reduit && !html.classList.contains("vue-doc") && (forcer || !memo.lire("ahmedos-boot", true));
  async function demarrage() {
    if (!doitDemarrer) { html.classList.remove("demarrage"); return; }
    memo.ecrire("ahmedos-boot", "1", true);
    if (forcer) history.replaceState(null, "", location.pathname + location.hash);
    html.classList.add("demarrage");
    let passe = false;
    const passer = () => { passe = true; };
    $(".boot-passer", boot).addEventListener("click", passer);
    boot.addEventListener("click", passer);
    addEventListener("keydown", passer, { once: true });
    const post = $("#post");
    const etape = async (ms) => { if (!passe) await attendre(ms); };
    const LIGNES = [
      ["AhmedOS BIOS v26.12 · édition BTS SIO", ""],
      ["Copyright (C) 2026 Ahmed Bouziani", "gris"],
      ["", ""],
      ["Processeur ........ BTS SIO · option SISR (CNED)", "ok"],
      ["Mémoire ........... Bac STI2D · L1 Maths-Info", "ok"],
      ["Réseau ............ 192.168.10.0/24 · VLAN 10", "ok"],
      ["Langues ........... anglais B2 · arabe A1", "ok"],
      ["Stage ............. mai → août · 4 à 5 semaines", "encours"],
    ];
    for (const [t, etat] of LIGNES) {
      if (passe) break;
      const l = document.createElement("div");
      l.innerHTML = esc(t) + (etat === "ok" ? ' <span class="ok">[ OK ]</span>' : etat === "encours" ? ' <span class="encours">[ EN RECHERCHE ]</span>' : "") || "&nbsp;";
      if (etat === "gris") l.className = "gris";
      post.appendChild(l);
      await attendre(t ? 110 : 50);
    }
    await etape(260);

    // Ouverture de session sur le domaine (façon Windows + Active Directory)
    const maintenant = new Date();
    const [hh, mm] = maintenant.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }).split(":");
    $("#bs-h").innerHTML = `${hh}<i>:</i>${mm}`;
    $("#bs-d").textContent = maintenant.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }) + " · SIO.LOCAL";
    const ecran = $(".boot-session", boot);
    const posDans = (el) => { const a = el.getBoundingClientRect(), b = ecran.getBoundingClientRect(); return [a.left - b.left + a.width / 2, a.top - b.top + a.height / 2]; };
    boot.classList.add("flash");
    await etape(140);
    boot.classList.add("session");
    await etape(420);
    // Ctrl + Alt + Suppr, comme sur un poste du domaine
    for (const k of $$(".bs-touches kbd", boot)) { if (passe) break; k.classList.add("appui"); await attendre(110); }
    await etape(380);
    boot.classList.add("carte");
    await etape(620);
    const points = $("#bs-points");
    for (let i = 0; i < 10 && !passe; i++) {
      const p = document.createElement("b");
      p.textContent = "•";
      points.appendChild(p);
      await attendre(62);
    }
    // la souris vient cliquer sur la flèche
    const souris = $(".bs-souris", boot), go = $(".bs-go", boot);
    if (!passe) {
      const [x, y] = posDans(go);
      const dep = [x + 26, y + 130]; // la souris monte depuis le bas de la carte
      souris.style.opacity = "1";
      await souris.animate([{ transform: `translate(${dep[0]}px, ${dep[1]}px)` }, { transform: `translate(${x - 4}px, ${y - 6}px)` }], { duration: 480, easing: "cubic-bezier(.3, .7, .2, 1)", fill: "forwards" }).finished;
      souris.animate([{ scale: 1 }, { scale: 0.82 }, { scale: 1 }], { duration: 220 });
      setTimeout(() => { souris.style.opacity = "0"; }, 260);
    }
    boot.classList.add("valide", "auth");
    await etape(420);
    // Kerberos puis stratégies de groupe, cochées une à une
    const etapes = $$(".bs-gpo li", boot), domaine = $(".bs-domaine span", boot);
    // barre de progression en blocs (façon installateur) + pourcentage
    const cases = Array.from({ length: 22 }, () => { const c = document.createElement("i"); $(".bs-barre", boot).appendChild(c); return c; });
    const pct = $(".bs-pct", boot);
    let rempli = 0, cible = 0;
    const remplir = () => {
      if (rempli < cible) { cases[rempli].classList.add("on"); rempli++; }
      pct.textContent = Math.round((rempli / cases.length) * 100) + " %";
      if (rempli < cases.length && !passe) requestAnimationFrame(() => setTimeout(remplir, 28));
    };
    const progression = (k) => { cible = Math.round(k * cases.length); };
    remplir();
    const DUREES = ["41 ms", "0,28 s", "12 ms", "0,61 s"];
    boot.classList.add("domaine");
    souris.style.opacity = "0";
    for (let i = 0; i < etapes.length && !passe; i++) {
      etapes[i].classList.add("encours");
      progression((i + 0.5) / etapes.length);
      if (i === 0) {
        await attendre(620);
        domaine.textContent = "Connecté au domaine sio.local · DC : SRV-AD";
        boot.classList.add("trouve");
        boot.classList.remove("auth");
        boot.classList.add("authentifie");
      } else await attendre(i === etapes.length - 1 ? 460 : 300);
      etapes[i].classList.replace("encours", "fait");
      const t = document.createElement("em");
      t.textContent = DUREES[i];
      etapes[i].appendChild(t);
      progression((i + 1) / etapes.length);
    }
    if (!passe) {
      await attendre(180); // le temps que la barre finisse de se remplir
      $(".bs-titre span", boot).textContent = "Bienvenue, Ahmed ✓";
      boot.classList.add("bienvenue");
    }
    await etape(600);

    // le rideau remonte et dévoile le bureau, qui fait sa mise au point en dessous
    boot.classList.add("rideau");
    html.classList.add("revele");
    setTimeout(() => html.classList.remove("demarrage"), passe ? 450 : 850);
    setTimeout(() => html.classList.remove("revele"), 1400);
    await attendre(passe ? 60 : 160);
  }

  function entrerBureau() {
    html.classList.add("pret");
    majEtat();
    const hash = decodeURIComponent(location.hash.slice(1));
    const cibleHash = fenetres[hash] ? hash : null;
    if (html.classList.contains("vue-doc")) {
      if (cibleHash) setTimeout(() => fenetres[cibleHash].scrollIntoView(), 60);
      return;
    }
    const d = reduit ? 0 : 1;
    const notifStage = () => notifier({ titre: "Nouveau message", texte: "Ahmed recherche un stage de 4 à 5 semaines en systèmes et réseaux, entre mai et août.", action: () => ouvrir("stages") });
    if (mobile.matches) {
      if (cibleHash && cibleHash !== "bienvenue") setTimeout(() => ouvrir(cibleHash, { sansHash: true }), 350 * d);
      setTimeout(notifStage, 1500 * d);
      return;
    }
    const W = innerWidth, H = innerHeight;
    setTimeout(() => ouvrir("bienvenue", { mode: "accueil", sansHash: true, sansFocus: true }), 140 * d);
    const A = accueil();
    if (A.vitrine) { // les apps phares s'ouvrent d'elles-mêmes
      setTimeout(() => ouvrir("radar", { mode: "accueil", sansHash: true, sansFocus: true }), 380 * d);
      setTimeout(() => ouvrir("supervision", { mode: "accueil", sansHash: true, sansFocus: true }), 620 * d);
    } else if (A.libre >= 400) {
      setTimeout(() => {
        ouvrir("terminal", { mode: "accueil", sansHash: true, sansFocus: true });
        setTimeout(() => taper("neofetch"), 650 * d);
      }, 360 * d);
    }
    if (!A.vitrine && A.libre >= 520 && H >= 760 && !cibleHash) setTimeout(() => ouvrir("competences", { mode: "accueil", sansHash: true, sansFocus: true }), 580 * d);
    if (cibleHash) setTimeout(() => ouvrir(cibleHash, { sansHash: true }), 800 * d);
    setTimeout(() => { if (fenetres.bienvenue && !fenetres.bienvenue.hidden && !cibleHash) premierPlan(fenetres.bienvenue); }, 900 * d);
    setTimeout(notifStage, 2300 * d);
    setTimeout(() => notifier({ titre: "Nouveau : NetLab", texte: "Mon mini simulateur réseau : câble, configure et pingue ton propre réseau.", action: () => ouvrir("netlab") }), 6000 * d);
  }

  mobile.addEventListener("change", () => {
    disposerIcones();
    $$(".fenetre").forEach((f) => { if (!mobile.matches && !f.hidden && !f.dataset.place) placer(f); });
    majEtat();
  });
  let attenteIcones = 0;
  addEventListener("resize", () => {
    clearTimeout(attenteIcones);
    attenteIcones = setTimeout(disposerIcones, 150);
    if (mobile.matches) return;
    const W = bureau.clientWidth, H = bureau.clientHeight;
    $$(".fenetre").forEach((f) => {
      if (f.hidden || !f.dataset.place) return;
      if (f.offsetLeft > W - 90) f.style.left = Math.max(8, W - f.offsetWidth - 8) + "px";
      if (f.offsetTop > H - 70) f.style.top = Math.max(0, H - 200) + "px";
      f.style.maxHeight = Math.max(260, H - f.offsetTop - 108) + "px";
    });
  });

  // Petite interface pour les applications de apps.js
  window.AhmedOS = {
    ouvrir, fermer, notifier, ecrire,
    lancer(cmd) { ouvrir("terminal"); executer(cmd, true); },
    commande(nom, f) { C[nom] = f; },
    estMobile: () => mobile.matches,
    reduit,
  };

  demarrage().then(entrerBureau);
})();
