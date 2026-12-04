/* AhmedOS : Supervision (façon Zabbix) et Baie du labo.
   Les deux apps partagent l'état du labo : une panne simulée dans l'une se voit
   dans l'autre, et aussi dans le terminal (ping, nmap). */
(() => {
  "use strict";
  const OS = window.AhmedOS;
  if (!OS) return;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const html = document.documentElement;
  const vueDoc = () => html.classList.contains("vue-doc");
  const visible = (f) => f && !f.hidden && !vueDoc() && document.visibilityState === "visible";
  // petit générateur pseudo-aléatoire stable (mêmes LED à chaque visite)
  let graine = 7;
  const alea = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };

  /* =====================================================================
     Le labo (mêmes machines que le terminal et NetLab)
     ===================================================================== */
  const SERVICES = { 22: "SSH", 53: "DNS", 80: "HTTP", 389: "LDAP", 443: "HTTPS", 445: "SMB" };
  const MACHINES = {
    r1: { nom: "R1", role: "Routeur · passerelle", os: "Cisco IOS", ip: "192.168.10.1", ports: [22], port: 1,
      desc: "Passerelle par défaut du réseau 192.168.10.0/24 : tout ce qui sort du labo passe par lui.", lien: "Gi0/0 → SW1 Fa0/1", cpu: 6, ram: 22, uptime: 41 },
    sw1: { nom: "SW1", role: "Switch d’accès", os: "Cisco IOS", ip: "192.168.10.2", ports: [22],
      desc: "Relie le routeur, les serveurs et les postes du VLAN 10.", lien: "Fa0/1 R1 · Fa0/2 SRV-AD · Fa0/3 SRV-WEB · Fa0/4 GLPI · Fa0/5 PC-AHMED", cpu: 4, ram: 18, uptime: 41 },
    "srv-ad": { nom: "SRV-AD", role: "Contrôleur de domaine", os: "Windows Server", ip: "192.168.10.10", ports: [53, 389, 445], port: 2,
      desc: "Gère le domaine sio.local : comptes, groupes, stratégies de groupe et résolution DNS.", lien: "Fa0 → SW1 Fa0/2", cpu: 14, ram: 52, uptime: 12 },
    "srv-web": { nom: "SRV-WEB", role: "Serveur web", os: "Debian · Apache · MariaDB", ip: "192.168.10.20", ports: [22, 80, 443], port: 3,
      desc: "Héberge les sites du labo avec Apache et leurs bases de données MariaDB.", lien: "Fa0 → SW1 Fa0/3", cpu: 18, ram: 38, uptime: 6 },
    glpi: { nom: "GLPI", role: "Gestion de parc et assistance", os: "Debian · GLPI", ip: "192.168.10.30", ports: [22, 80, 443], port: 4,
      desc: "Inventaire du matériel et suivi des tickets des utilisateurs.", lien: "Fa0 → SW1 Fa0/4", cpu: 9, ram: 33, uptime: 6 },
    "pc-ahmed": { nom: "PC-AHMED", role: "Poste d’administration", os: "Windows 11", ip: "192.168.10.50", ports: [], port: 5,
      desc: "Mon poste : c’est d’ici que j’administre les serveurs et que tourne la supervision.", lien: "Fa0 → SW1 Fa0/5", cpu: 11, ram: 47, uptime: 0.2, station: true },
  };
  const ORDRE = ["r1", "sw1", "srv-ad", "srv-web", "glpi", "pc-ahmed"];
  const BAIE = [
    { type: "patch", id: "patch", u: 1 },
    { type: "switch", id: "sw1", u: 1 },
    { type: "routeur", id: "r1", u: 1 },
    { type: "vide", u: 1 },
    { type: "serveur", id: "srv-ad", u: 2 },
    { type: "serveur", id: "srv-web", u: 2 },
    { type: "serveur", id: "glpi", u: 2 },
    { type: "vide", u: 2 },
  ];
  const debut = Date.now();
  ORDRE.forEach((id) => { MACHINES[id].depuis = debut - MACHINES[id].uptime * 864e5; });

  const pannes = new Set(), ecouteurs = [];
  const labo = {
    connu: (id) => id in MACHINES,
    etat(id) {
      if (pannes.has(id)) return "down";
      if (id !== "sw1" && id !== "pc-ahmed" && pannes.has("sw1")) return "injoignable";
      return "up";
    },
    basculer(id) {
      if (!MACHINES[id] || MACHINES[id].station) return;
      const panne = !pannes.has(id);
      if (panne) pannes.add(id); else { pannes.delete(id); MACHINES[id].depuis = Date.now(); }
      ecouteurs.forEach((f) => f(id, panne));
    },
    ecouter(f) { ecouteurs.push(f); },
  };
  OS.labo = labo;
  const etiquette = { up: "En ligne", down: "Hors ligne", injoignable: "Injoignable" };

  /* =====================================================================
     SUPERVISION
     ===================================================================== */
  const fenS = $("#supervision");
  const ouvertsS = new Map(); // problèmes en cours
  if (fenS) {
    const statut = $("#sv-statut"), voyant = $(".sv-voyant", fenS), journal = $(".sv-journal", fenS);
    const boutonPause = $(".sv-pause", fenS);
    let pause = false;
    const COULEUR = { ok: "#19C59A", lent: "#FFD23F", ko: "#FF5A5A" };

    // --- Sondes réelles (temps de réponse HTTP depuis le navigateur) ---
    const SONDES = [
      { id: "site", nom: "Mon portfolio", hote: "ahmed-boz.github.io", url: () => new URL("radar.js", location.href).href, opts: { method: "HEAD" } },
      { id: "github", nom: "GitHub", hote: "raw.githubusercontent.com", url: () => "https://raw.githubusercontent.com/Ahmed-boz/ahmed-bouziani-portfolio/veille-donnees/certfr.json", opts: { method: "HEAD" } },
      { id: "fonts", nom: "Google Fonts", hote: "fonts.gstatic.com", url: () => "https://fonts.gstatic.com/", opts: { mode: "no-cors" } },
      { id: "cloudflare", nom: "Cloudflare DNS", hote: "1.1.1.1", url: () => "https://1.1.1.1/cdn-cgi/trace", opts: { mode: "no-cors" } },
      { id: "certfr", nom: "CERT-FR", hote: "cert.cyber.gouv.fr", url: () => "https://www.cert.cyber.gouv.fr/favicon.ico", opts: { mode: "no-cors" } },
    ];
    SONDES.forEach((s) => { s.valeurs = []; s.ok = 0; s.total = 0; s.lent = 0; });
    $(".sv-sondes", fenS).innerHTML = SONDES.map((s) => `<article class="sv-sonde" data-id="${s.id}">
        <header><i class="sv-point"></i><b>${esc(s.nom)}</b></header><small>${esc(s.hote)}</small>
        <p class="sv-valeur"><b>…</b><span>ms</span></p>
        <canvas aria-hidden="true"></canvas>
        <footer><span>dispo <b data-v="dispo">—</b></span><span>moy. <b data-v="moy">—</b></span></footer>
      </article>`).join("");
    SONDES.forEach((s) => { s.el = $(`.sv-sonde[data-id="${s.id}"]`, fenS); });

    async function mesurer(s) {
      const ctrl = new AbortController(), minuteur = setTimeout(() => ctrl.abort(), 5000);
      const url = s.url(), t0 = performance.now();
      try {
        await fetch(url + (url.includes("?") ? "&" : "?") + "sonde=" + Date.now(), { ...s.opts, cache: "no-store", signal: ctrl.signal });
        return Math.max(1, Math.round(performance.now() - t0));
      } catch (e) { return null; } finally { clearTimeout(minuteur); }
    }
    function tracer(cv, valeurs, couleur) {
      const dpr = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) return;
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      const c = cv.getContext("2d");
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);
      const pts = valeurs.slice(-30), n = 30, pas = w / (n - 1), dx = (n - pts.length) * pas;
      const max = Math.max(120, ...pts.filter((v) => v != null)) * 1.2;
      const y = (v) => h - 2 - (v / max) * (h - 6);
      c.strokeStyle = "rgba(255,255,255,.08)"; c.lineWidth = 1;
      [0.33, 0.66].forEach((k) => { c.beginPath(); c.moveTo(0, Math.round(h * k) + 0.5); c.lineTo(w, Math.round(h * k) + 0.5); c.stroke(); });
      let segment = [];
      const fermer = () => {
        if (segment.length > 1) {
          c.beginPath(); segment.forEach(([x, yy], i) => (i ? c.lineTo(x, yy) : c.moveTo(x, yy)));
          c.lineTo(segment[segment.length - 1][0], h); c.lineTo(segment[0][0], h); c.closePath();
          c.fillStyle = couleur + "33"; c.fill();
          c.beginPath(); segment.forEach(([x, yy], i) => (i ? c.lineTo(x, yy) : c.moveTo(x, yy)));
          c.strokeStyle = couleur; c.lineWidth = 2; c.lineJoin = "round"; c.stroke();
        } else if (segment.length === 1) { c.fillStyle = couleur; c.fillRect(segment[0][0] - 1.5, segment[0][1] - 1.5, 3, 3); }
        segment = [];
      };
      pts.forEach((v, i) => {
        const x = dx + i * pas;
        if (v == null) { fermer(); c.fillStyle = COULEUR.ko; c.fillRect(x - 1.5, h - 7, 3, 7); } else segment.push([x, y(v)]);
      });
      fermer();
    }
    function peindreSonde(s) {
      const v = s.valeurs[s.valeurs.length - 1];
      const etat = v == null ? "ko" : v > 400 ? "lent" : "ok";
      s.el.dataset.etat = s.valeurs.length ? etat : "";
      $(".sv-valeur b", s.el).textContent = v == null ? (s.valeurs.length ? "DOWN" : "…") : v;
      $(".sv-valeur span", s.el).hidden = v == null;
      const bons = s.valeurs.filter((x) => x != null);
      $('[data-v="dispo"]', s.el).textContent = s.total ? Math.round((s.ok / s.total) * 100) + " %" : "—";
      $('[data-v="moy"]', s.el).textContent = bons.length ? Math.round(bons.reduce((a, b) => a + b, 0) / bons.length) + " ms" : "—";
      tracer($("canvas", s.el), s.valeurs, COULEUR[etat] || COULEUR.ok);
    }
    let mesureEnCours = false;
    async function sonder() {
      if (mesureEnCours || pause || !visible(fenS)) return;
      mesureEnCours = true;
      const res = await Promise.all(SONDES.map(mesurer));
      mesureEnCours = false;
      res.forEach((v, i) => {
        const s = SONDES[i];
        s.valeurs.push(v); if (s.valeurs.length > 60) s.valeurs.shift();
        s.total++; if (v != null) s.ok++;
        if (v == null) probleme(`net:${s.id}`, "haute", s.nom, `${s.hote} ne répond pas depuis ton navigateur`);
        else resoudre(`net:${s.id}`);
        s.lent = v != null && v > 600 ? s.lent + 1 : 0;
        if (s.lent >= 2) probleme(`lent:${s.id}`, "moyenne", s.nom, `Temps de réponse élevé (${v} ms)`);
        else if (v != null && v < 400) resoudre(`lent:${s.id}`);
        peindreSonde(s);
      });
      majStatut();
    }

    // --- Mon labo (simulation) ---
    $(".sv-hotes", fenS).innerHTML = ORDRE.map((id) => {
      const m = MACHINES[id];
      const checks = ["ICMP"].concat(m.ports.map((p) => SERVICES[p])).map((c) => `<i>${c}</i>`).join("");
      return `<div class="sv-hote" data-id="${id}">
        <span class="sv-badge"></span>
        <button class="sv-h-nom" type="button" data-voir="${id}" title="Voir dans la baie"><b>${m.nom}</b><small>${m.ip} · ${esc(m.role)}</small></button>
        <span class="sv-checks">${checks}</span>
        <span class="sv-jauges"><span class="sv-jauge" data-j="cpu"><i></i><em></em></span><span class="sv-jauge" data-j="ram"><i></i><em></em></span></span>
        <span class="sv-uptime"></span>
        ${m.station ? '<span class="sv-station">station de supervision</span>' : `<button class="sv-panne" type="button" data-panne="${id}"></button>`}
      </div>`;
    }).join("");
    const duree = (ms) => {
      const j = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5), mn = Math.floor((ms % 36e5) / 6e4), s = Math.floor((ms % 6e4) / 1e3);
      return j ? `${j} j ${h} h` : h ? `${h} h ${mn} min` : mn ? `${mn} min ${s} s` : `${s} s`;
    };
    function peindreHotes() {
      ORDRE.forEach((id) => {
        const m = MACHINES[id], el = $(`.sv-hote[data-id="${id}"]`, fenS), etat = labo.etat(id);
        el.dataset.etat = etat;
        $(".sv-badge", el).textContent = etat === "up" ? "UP" : etat === "down" ? "DOWN" : "ISOLÉ";
        ["cpu", "ram"].forEach((j) => {
          const g = $(`[data-j="${j}"]`, el), v = Math.round(m[j]);
          $("i", g).style.width = etat === "up" ? v + "%" : "0%";
          $("em", g).textContent = etat === "up" ? `${j.toUpperCase()} ${v} %` : `${j.toUpperCase()} —`;
          g.dataset.haut = etat === "up" && v > 80 ? "1" : "";
        });
        $(".sv-uptime", el).textContent = etat === "up" ? `up ${duree(Date.now() - m.depuis)}` : etat === "down" ? "aucune réponse" : "via SW1 : coupé";
        const b = $(".sv-panne", el);
        if (b) b.textContent = pannes.has(id) ? "🔧 Réparer" : "⚡ Panne";
      });
    }
    function simuler() {
      ORDRE.forEach((id) => {
        const m = MACHINES[id];
        m.cpu = Math.min(96, Math.max(2, m.cpu + (alea() - 0.5) * 9 + (id === "srv-web" && alea() < 0.06 ? 45 : 0) - (m.cpu > 60 ? 12 : 0)));
        m.ram = Math.min(92, Math.max(10, m.ram + (alea() - 0.5) * 2));
      });
      if (visible(fenS) && !pause) peindreHotes();
    }

    // --- Problèmes (journal façon Zabbix) ---
    const heure = () => new Date().toLocaleTimeString("fr-FR");
    function probleme(cle, gravite, hote, texte) {
      if (ouvertsS.has(cle)) return;
      const li = document.createElement("li");
      li.className = "sv-ev " + gravite;
      li.innerHTML = `<time>${heure()}</time><span class="sv-grav">${gravite === "haute" ? "Haute" : "Moyenne"}</span><b>${esc(hote)}</b><span class="sv-txt">${esc(texte)}</span><em>EN COURS</em>`;
      journal.prepend(li);
      $$(".sv-ev", journal).slice(30).forEach((x) => x.remove());
      ouvertsS.set(cle, { li, t0: Date.now() });
      majStatut();
    }
    function resoudre(cle) {
      const p = ouvertsS.get(cle);
      if (!p) return;
      ouvertsS.delete(cle);
      p.li.classList.add("resolu");
      $("em", p.li).textContent = `RÉSOLU · ${duree(Date.now() - p.t0)}`;
      majStatut();
    }
    function majStatut() {
      const n = ouvertsS.size;
      const total = SONDES.length + ORDRE.length;
      const ok = SONDES.filter((s) => s.valeurs.length && s.valeurs[s.valeurs.length - 1] != null).length + ORDRE.filter((id) => labo.etat(id) === "up").length;
      fenS.dataset.etat = n ? (Array.from(ouvertsS.values()).some((p) => p.li.classList.contains("haute")) ? "ko" : "lent") : "ok";
      statut.textContent = n ? `⚠ ${n} problème${n > 1 ? "s" : ""} en cours · ${ok}/${total} OK` : `Tout est au vert · ${ok}/${total} OK`;
      journal.classList.toggle("vide", !journal.children.length);
    }

    labo.ecouter((id, panne) => {
      const m = MACHINES[id];
      if (panne) {
        probleme(`labo:${id}`, "haute", m.nom, id === "r1" ? "Ne répond plus (ICMP) · plus d’accès à Internet" : `Ne répond plus (ICMP${m.ports.length ? ", " + m.ports.map((p) => SERVICES[p]).join(", ") : ""})`);
        if (id === "sw1") probleme("labo:dep", "moyenne", "Labo", "4 hôtes injoignables (dépendance : SW1)");
        if (!visible(fenS)) OS.notifier({ titre: "Supervision · Problème", texte: `${m.nom} ne répond plus. Clique pour suivre l’incident.`, ico: "!", couleur: "#FF5A5A", action: () => OS.ouvrir("supervision") });
      } else {
        resoudre(`labo:${id}`);
        if (id === "sw1") resoudre("labo:dep");
      }
      peindreHotes();
      majStatut();
    });

    // --- Ton poste (lu localement) ---
    const agent = $(".sv-agent", fenS);
    let fps = 0, images = 0, tFps = performance.now(), boucle = 0;
    function majAgent() {
      const c = navigator.connection, nav = performance.getEntriesByType("navigation")[0];
      const lignes = [
        ["Processeur", navigator.hardwareConcurrency ? `${navigator.hardwareConcurrency} cœurs logiques` : "—"],
        ["Mémoire", navigator.deviceMemory ? `${navigator.deviceMemory} Go ou plus` : "non communiquée"],
        ["Réseau", c && c.effectiveType ? `${c.effectiveType.toUpperCase()}${c.downlink ? ` · ~${c.downlink} Mb/s` : ""}${c.rtt ? ` · RTT ${c.rtt} ms` : ""}` : navigator.onLine ? "en ligne" : "hors ligne"],
        ["Écran", `${screen.width} × ${screen.height} · ×${Math.round((devicePixelRatio || 1) * 100) / 100}`],
        ["Page chargée en", nav && nav.duration ? `${Math.round(nav.duration)} ms` : "—"],
        ["Images / s", fps ? `${fps}` : "…"],
        ["Session", duree(performance.now())],
      ];
      agent.innerHTML = lignes.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("");
    }
    function compterImages(t) {
      images++;
      if (t - tFps >= 1000) { fps = Math.round((images * 1000) / (t - tFps)); images = 0; tFps = t; }
      boucle = visible(fenS) ? requestAnimationFrame(compterImages) : 0;
    }

    // --- Interactions ---
    fenS.addEventListener("click", (e) => {
      const p = e.target.closest("[data-panne]");
      if (p) return labo.basculer(p.dataset.panne);
      const v = e.target.closest("[data-voir]");
      if (v) { OS.ouvrir("baie"); choisirDansBaie(v.dataset.voir); }
    });
    boutonPause.addEventListener("click", () => {
      pause = !pause;
      boutonPause.setAttribute("aria-pressed", String(pause));
      boutonPause.textContent = pause ? "▶ Reprendre" : "⏸ Pause";
    });

    // --- Cycle de vie : on ne sonde que fenêtre ouverte ---
    const demarrer = () => {
      if (!visible(fenS)) return;
      peindreHotes(); majAgent(); majStatut();
      if (!boucle) { tFps = performance.now(); images = 0; boucle = requestAnimationFrame(compterImages); }
      sonder();
    };
    new MutationObserver(demarrer).observe(fenS, { attributes: true, attributeFilter: ["hidden"] });
    document.addEventListener("visibilitychange", demarrer);
    setInterval(sonder, 4000);
    setInterval(simuler, 2000);
    setInterval(() => { if (visible(fenS)) { majAgent(); if (!pause) { peindreHotes(); SONDES.forEach((s) => s.valeurs.length && tracer($("canvas", s.el), s.valeurs, COULEUR[s.el.dataset.etat] || COULEUR.ok)); } } }, 1000);
    peindreHotes(); majStatut();
    demarrer();
  }

  /* =====================================================================
     BAIE
     ===================================================================== */
  const fenB = $("#baie");
  let choisirDansBaie = () => {};
  if (fenB) {
    const unites = $(".bi-unites", fenB), cables = $(".bi-cables", fenB), scene = $(".bi-scene", fenB), fiche = $(".bi-fiche", fenB);
    const railG = $$(".bi-rail", fenB);
    let choisi = null;
    const led = (cls, d) => `<i class="bi-led ${cls}" style="--d:${(d || 0.4 + alea() * 1.1).toFixed(2)}s; --r:${(-alea() * 2).toFixed(2)}s"></i>`;
    const oreille = '<i class="bi-oreille"></i>';
    function unite(e) {
      if (e.type === "vide") return `<div class="bi-u bi-vide" style="--h:${e.u}">${oreille}<span class="bi-grille"></span>${oreille}</div>`;
      if (e.type === "patch") {
        return `<div class="bi-u bi-patch" style="--h:1">${oreille}<span class="bi-marque">BRASSAGE</span><span class="bi-rjs">${Array.from({ length: 24 }, (_, i) => `<i class="bi-rj" data-p="${i + 1}"></i>`).join("")}</span>${oreille}</div>`;
      }
      const m = MACHINES[e.id];
      let corps = "";
      if (e.type === "switch") {
        corps = `<span class="bi-marque">${m.nom}</span><span class="bi-ports">${Array.from({ length: 24 }, (_, i) => `<i class="bi-port${i < 5 ? " lien" : ""}" data-p="${i + 1}">${led("act")}</i>`).join("")}</span><span class="bi-leds">${led("sys", 0)}<small>SYS</small></span>`;
      } else if (e.type === "routeur") {
        corps = `<span class="bi-marque">${m.nom}</span><span class="bi-grille courte"></span><span class="bi-ports"><i class="bi-port lien" data-p="gi0">${led("act")}</i><i class="bi-port" data-p="gi1">${led("act")}</i></span><span class="bi-leds">${led("sys", 0)}<small>SYS</small></span>`;
      } else {
        corps = `<span class="bi-disques">${Array.from({ length: 4 }, () => `<i class="bi-disque">${led("disque", 0.15 + alea() * 0.5)}</i>`).join("")}</span><span class="bi-lcd"><b>${m.nom}</b><small>${m.ip}</small></span><span class="bi-grille"></span><span class="bi-leds">${led("sys", 0)}<i class="bi-bouton"></i></span>`;
      }
      return `<button class="bi-u bi-${e.type}" type="button" data-id="${e.id}" style="--h:${e.u}" aria-label="${esc(m.nom)} : ${esc(m.role)}">${oreille}${corps}${oreille}</button>`;
    }
    unites.innerHTML = BAIE.map(unite).join("");
    const totalU = BAIE.reduce((a, e) => a + e.u, 0);
    railG.forEach((r) => { r.innerHTML = Array.from({ length: totalU }, (_, i) => `<span>${totalU - i}</span>`).join(""); });

    // --- Câbles de brassage (dessinés par-dessus la façade) ---
    const COULEURS_CABLES = ["#FF6A3D", "#3CC8FF", "#FFD23F", "#19C59A", "#FF8FD2"];
    // position dans la scène, sans tenir compte des animations (transform) de la fenêtre
    function centre(el, ref) {
      let x = el.offsetWidth / 2, y = el.offsetHeight / 2;
      for (let n = el; n && n !== ref; n = n.offsetParent) {
        x += n.offsetLeft; y += n.offsetTop;
        if (n.offsetParent && n.offsetParent !== ref) { x += n.offsetParent.clientLeft; y += n.offsetParent.clientTop; }
      }
      return [x, y];
    }
    function dessinerCables() {
      if (!scene.offsetWidth) return;
      const W = scene.offsetWidth, H = scene.offsetHeight;
      cables.setAttribute("viewBox", `0 0 ${W} ${H}`);
      const liens = [[$('.bi-routeur [data-p="gi0"]', fenB), $('.bi-switch [data-p="1"]', fenB), "r1"]];
      for (let p = 2; p <= 5; p++) liens.push([$(`.bi-patch [data-p="${p + 3}"]`, fenB), $(`.bi-switch [data-p="${p}"]`, fenB), ORDRE[p]]);
      cables.innerHTML = liens.map(([a, b, id], i) => {
        if (!a || !b) return "";
        const [x1, y1] = centre(a, scene), [x2, y2] = centre(b, scene);
        const bas = Math.max(y1, y2) + 26 + i * 5;
        const d = `M${x1.toFixed(1)} ${y1.toFixed(1)} C${x1.toFixed(1)} ${bas} ${x2.toFixed(1)} ${bas} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
        return `<g class="bi-cable" data-id="${id}"><path d="${d}" stroke="#0B0A12" stroke-width="5.5"/><path d="${d}" stroke="${COULEURS_CABLES[i]}" stroke-width="3"/></g>`;
      }).join("");
      peindreBaie();
    }

    // --- États (pannes) ---
    function peindreBaie() {
      ORDRE.forEach((id) => {
        const etat = labo.etat(id);
        const el = $(`[data-id="${id}"]`, fenB);
        if (el) el.dataset.etat = etat;
        const m = MACHINES[id];
        if (m.port) {
          const port = $(`.bi-switch [data-p="${m.port}"]`, fenB);
          if (port) port.classList.toggle("lien", labo.etat("sw1") === "up" && !pannes.has(id));
        }
        const c = $(`.bi-cable[data-id="${id}"]`, cables);
        if (c) c.classList.toggle("mort", pannes.has(id) || pannes.has("sw1"));
        const lcd = el && $(".bi-lcd small", el);
        if (lcd) lcd.textContent = etat === "up" ? m.ip : etat === "down" ? "HORS LIGNE" : "LIEN ↓";
      });
      const gi0 = $('.bi-routeur [data-p="gi0"]', fenB);
      if (gi0) gi0.classList.toggle("lien", !pannes.has("r1") && !pannes.has("sw1"));
      if (choisi) remplirFiche(choisi);
    }
    labo.ecouter(peindreBaie);

    // --- Fiche de l'équipement choisi ---
    function accueilFiche() {
      fiche.innerHTML = `<p class="bi-sur">Baie 19″ · 12U</p>
        <h3>Mon labo en rack</h3>
        <p>Clique sur un équipement pour ouvrir sa fiche : rôle, adresse IP, services et câblage.</p>
        <ul class="bi-chiffres"><li><b>6</b> équipements</li><li><b>1</b> VLAN</li><li><b>5</b> liens</li></ul>
        <ul class="bi-legende"><li><i class="ok"></i>en ligne</li><li><i class="act"></i>activité</li><li><i class="ko"></i>panne</li></ul>
        <p class="bi-note">Mon labo tourne en machines virtuelles sous VirtualBox : je le représente ici comme une vraie baie, avec le même plan que dans NetLab.</p>
        <button class="bt bi-reboot" type="button">⟳ Redémarrer la baie</button>`;
    }
    function remplirFiche(id) {
      const m = MACHINES[id], etat = labo.etat(id);
      const pingable = ["r1", "sw1", "srv-ad", "srv-web", "glpi"].includes(id);
      fiche.innerHTML = `<p class="bi-sur">${esc(m.role)}</p>
        <h3>${m.nom} <span class="bi-etat" data-etat="${etat}">${etiquette[etat]}</span></h3>
        <p>${esc(m.desc)}</p>
        <dl class="bi-infos">
          <div><dt>Système</dt><dd>${esc(m.os)}</dd></div>
          <div><dt>Adresse IP</dt><dd>${m.ip} /24${id === "pc-ahmed" ? " (DHCP)" : ""}</dd></div>
          <div><dt>Passerelle</dt><dd>${id === "r1" ? "—" : "192.168.10.1 (R1)"}</dd></div>
          <div><dt>VLAN</dt><dd>10 · labo</dd></div>
          <div><dt>Câblage</dt><dd>${esc(m.lien)}</dd></div>
        </dl>
        ${m.ports.length ? `<p class="bi-services">${m.ports.map((p) => `<span><b>${p}</b>${SERVICES[p]}</span>`).join("")}</p>` : ""}
        <div class="bi-actions">
          ${pingable ? `<button class="bt bt-noir" type="button" data-act="ping">▶ ping ${id}</button>` : ""}
          ${m.station ? "" : `<button class="bt" type="button" data-act="panne">${pannes.has(id) ? "🔧 Réparer" : "⚡ Simuler une panne"}</button>`}
          <button class="bt" type="button" data-act="supervision">📈 Superviser</button>
          <button class="bt" type="button" data-act="netlab">NetLab</button>
        </div>
        <button class="bi-retour" type="button" data-act="retour">← Vue d’ensemble</button>`;
    }
    function choisir(id) {
      choisi = id;
      $$("[data-id].bi-u, .bi-pc", fenB).forEach((u) => u.classList.toggle("choisi", u.dataset.id === id));
      if (id) remplirFiche(id); else accueilFiche();
    }
    choisirDansBaie = (id) => setTimeout(() => choisir(id), 60);
    fenB.addEventListener("click", (e) => {
      const u = e.target.closest("button[data-id]");
      if (u) return choisir(u.dataset.id === choisi ? null : u.dataset.id);
      const a = e.target.closest("[data-act]");
      if (a) {
        const act = a.dataset.act;
        if (act === "ping") OS.lancer(`ping ${choisi}`);
        else if (act === "panne") labo.basculer(choisi);
        else if (act === "supervision") {
          OS.ouvrir("supervision");
          const ligne = $(`.sv-hote[data-id="${choisi}"]`);
          if (ligne) setTimeout(() => { ligne.scrollIntoView({ block: "center", behavior: OS.reduit ? "auto" : "smooth" }); ligne.classList.remove("flash"); void ligne.offsetWidth; ligne.classList.add("flash"); }, 250);
        } else if (act === "netlab") OS.ouvrir("netlab");
        else if (act === "retour") choisir(null);
        return;
      }
      if (e.target.closest(".bi-reboot")) demarrerBaie(true);
    });

    // --- Mise sous tension (à la première ouverture, puis sur demande) ---
    let allumee = false, sequence = 0;
    function demarrerBaie(forcer) {
      const els = $$(".bi-u, .bi-pc", fenB);
      if (OS.reduit || vueDoc()) { els.forEach((u) => u.classList.remove("eteint")); allumee = true; return; }
      if (allumee && !forcer) return;
      allumee = true;
      const ma = ++sequence;
      els.forEach((u) => { u.classList.add("eteint"); u.classList.remove("allume"); });
      cables.classList.add("eteint");
      els.forEach((u, i) => setTimeout(() => {
        if (ma !== sequence) return;
        u.classList.remove("eteint"); u.classList.add("allume");
        if (i === els.length - 1) cables.classList.remove("eteint");
      }, 350 + i * 230));
    }
    accueilFiche();
    const quandVisible = () => { if (!fenB.hidden || vueDoc()) { requestAnimationFrame(dessinerCables); demarrerBaie(false); } };
    new MutationObserver(quandVisible).observe(fenB, { attributes: true, attributeFilter: ["hidden"] });
    if ("ResizeObserver" in window) new ResizeObserver(() => dessinerCables()).observe(scene);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(dessinerCables);
    quandVisible();
  }
})();
