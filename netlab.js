/* NetLab : mini simulateur réseau intégré à AhmedOS (inspiré de Packet Tracer).
   On place des équipements, on les câble, on configure l'adressage IP, puis on pingue :
   les échanges ARP et ICMP circulent sur le plan, et chaque échec est expliqué. */
(() => {
  "use strict";
  const OS = window.AhmedOS;
  const fen = document.getElementById("netlab");
  if (!OS || !fen) return;
  const $ = (s, r = fen) => r.querySelector(s);
  const $$ = (s, r = fen) => Array.from(r.querySelectorAll(s));
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const NS = "http://www.w3.org/2000/svg";
  const reduit = OS.reduit;
  const attendre = (ms) => new Promise((r) => setTimeout(r, reduit ? 0 : ms));
  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  /* =====================================================================
     Adressage IP
     ===================================================================== */
  function ipInt(s) {
    const p = String(s || "").trim().split(".");
    if (p.length !== 4) return null;
    let n = 0;
    for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256 + +x; }
    return n >>> 0;
  }
  const intIp = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");
  function masqueInt(s) { // « 255.255.255.0 », « /24 » ou « 24 »
    s = String(s || "").trim();
    let c;
    if (/^\/?\d{1,2}$/.test(s)) c = +s.replace("/", "");
    else {
      const n = ipInt(s);
      if (n === null) return null;
      const b = n.toString(2).padStart(32, "0");
      if (!/^1*0*$/.test(b)) return null;
      c = b.indexOf("0") === -1 ? 32 : b.indexOf("0");
    }
    if (!(c >= 1 && c <= 32)) return null;
    return { c, m: (0xFFFFFFFF << (32 - c)) >>> 0 };
  }
  const reseau = (ip, m) => (ip & m) >>> 0;
  const memeReseau = (a, b, m) => reseau(a, m) === reseau(b, m);
  const masqueParDefaut = (ip) => { const a = ip >>> 24; return a < 128 ? "255.0.0.0" : a < 192 ? "255.255.0.0" : "255.255.255.0"; };

  /* =====================================================================
     Équipements et scénarios
     ===================================================================== */
  const TYPES = {
    pc: { lib: "PC", prefixe: "PC", ports: ["Fa0"], couleur: "#FFD23F", hote: true, ttl: 128 },
    serveur: { lib: "Serveur", prefixe: "SRV", ports: ["Fa0"], couleur: "#19C59A", hote: true, ttl: 128 },
    switch: { lib: "Switch", prefixe: "SW", ports: ["Fa0/1", "Fa0/2", "Fa0/3", "Fa0/4", "Fa0/5", "Fa0/6", "Fa0/7", "Fa0/8"], couleur: "#3B6BFF", hote: false },
    routeur: { lib: "Routeur", prefixe: "R", ports: ["Gi0/0", "Gi0/1", "Gi0/2"], couleur: "#FF6A3D", hote: false, routeur: true, ttl: 255 },
  };
  let etat = { equipements: [], cables: [] }, prochain = 0;
  const nouvelId = (p) => p + (++prochain);

  function creer(type, nom, x, y, conf = {}) {
    const ifaces = {};
    TYPES[type].ports.forEach((p) => { ifaces[p] = { ip: "", masque: "" }; });
    if (conf.ip) ifaces[TYPES[type].ports[0]] = { ip: conf.ip, masque: conf.masque || "255.255.255.0" };
    if (conf.ifaces) Object.entries(conf.ifaces).forEach(([p, ip]) => { ifaces[p] = { ip, masque: "255.255.255.0" }; });
    return { id: nouvelId("e"), type, nom, x, y, ifaces, passerelle: conf.gw || "" };
  }
  const relier = (a, pa, b, pb) => ({ id: nouvelId("c"), a: { eq: a.id, port: pa }, b: { eq: b.id, port: pb } });

  const SCENARIOS = {
    labo: {
      nom: "Mon labo",
      construire() {
        const r1 = creer("routeur", "R1", 480, 84, { ifaces: { "Gi0/0": "192.168.10.1" } });
        const sw = creer("switch", "SW1", 480, 236);
        const ad = creer("serveur", "SRV-AD", 160, 418, { ip: "192.168.10.10", gw: "192.168.10.1" });
        const web = creer("serveur", "SRV-WEB", 370, 440, { ip: "192.168.10.20", gw: "192.168.10.1" });
        const glpi = creer("serveur", "GLPI", 590, 440, { ip: "192.168.10.30", gw: "192.168.10.1" });
        const pc = creer("pc", "PC-AHMED", 800, 418, { ip: "192.168.10.50", gw: "192.168.10.1" });
        return { equipements: [r1, sw, ad, web, glpi, pc], cables: [relier(r1, "Gi0/0", sw, "Fa0/1"), relier(sw, "Fa0/2", ad, "Fa0"), relier(sw, "Fa0/3", web, "Fa0"), relier(sw, "Fa0/4", glpi, "Fa0"), relier(sw, "Fa0/5", pc, "Fa0")] };
      },
    },
    defi1: {
      nom: "Premier réseau",
      defi: { num: 1, src: "PC1", dst: "PC2",
        texte: "Relie PC1 et PC2 au switch avec l’outil Câble, donne-leur une adresse IP dans le même réseau, puis lance un ping de PC1 vers PC2.",
        indice: "Câbles : PC1 ↔ SW1 et PC2 ↔ SW1. Adresses : 192.168.1.1 pour PC1 et 192.168.1.2 pour PC2, masque 255.255.255.0." },
      construire() { return { equipements: [creer("pc", "PC1", 210, 380), creer("switch", "SW1", 480, 190), creer("pc", "PC2", 750, 380)], cables: [] }; },
    },
    defi2: {
      nom: "Deux réseaux",
      defi: { num: 2, src: "PC1", dst: "PC2",
        texte: "PC1 (192.168.1.0/24) doit pinguer PC2 (192.168.2.0/24). Configure les interfaces du routeur R1 et la passerelle des deux PC.",
        indice: "R1 : Gi0/0 = 192.168.1.1 et Gi0/1 = 192.168.2.1 (masque /24). Passerelle de PC1 = 192.168.1.1, passerelle de PC2 = 192.168.2.1." },
      construire() {
        const pc1 = creer("pc", "PC1", 120, 420, { ip: "192.168.1.10" }), sw1 = creer("switch", "SW1", 250, 250), r1 = creer("routeur", "R1", 480, 100);
        const sw2 = creer("switch", "SW2", 710, 250), pc2 = creer("pc", "PC2", 840, 420, { ip: "192.168.2.10" });
        return { equipements: [pc1, sw1, r1, sw2, pc2], cables: [relier(pc1, "Fa0", sw1, "Fa0/1"), relier(sw1, "Fa0/2", r1, "Gi0/0"), relier(r1, "Gi0/1", sw2, "Fa0/1"), relier(sw2, "Fa0/2", pc2, "Fa0")] };
      },
    },
    defi3: {
      nom: "Trouve la panne",
      defi: { num: 3, src: "PC1", dst: "SRV-WEB",
        texte: "PC1 n’arrive pas à joindre le serveur SRV-WEB. Lance un ping depuis PC1, lis le diagnostic et corrige la panne.",
        indice: "La requête arrive bien au serveur : c’est la réponse qui se perd. Regarde la passerelle de SRV-WEB, elle doit être l’adresse du routeur dans son réseau (192.168.20.1)." },
      construire() {
        const pc1 = creer("pc", "PC1", 120, 420, { ip: "192.168.10.50", gw: "192.168.10.1" }), sw1 = creer("switch", "SW1", 250, 250);
        const r1 = creer("routeur", "R1", 480, 100, { ifaces: { "Gi0/0": "192.168.10.1", "Gi0/1": "192.168.20.1" } });
        const sw2 = creer("switch", "SW2", 710, 250), web = creer("serveur", "SRV-WEB", 840, 420, { ip: "192.168.20.20", gw: "192.168.20.254" });
        return { equipements: [pc1, sw1, r1, sw2, web], cables: [relier(pc1, "Fa0", sw1, "Fa0/1"), relier(sw1, "Fa0/2", r1, "Gi0/0"), relier(r1, "Gi0/1", sw2, "Fa0/1"), relier(sw2, "Fa0/2", web, "Fa0")] };
      },
    },
    vide: { nom: "Plan vide", construire() { return { equipements: [], cables: [] }; } },
  };
  const ORDRE_DEFIS = ["defi1", "defi2", "defi3"];

  /* ---------- Accès au modèle ---------- */
  const trouver = (id) => etat.equipements.find((e) => e.id === id);
  const parNom = (nom) => etat.equipements.find((e) => e.nom.toLowerCase() === String(nom || "").toLowerCase());
  const cableSur = (id, port) => etat.cables.find((c) => (c.a.eq === id && c.a.port === port) || (c.b.eq === id && c.b.port === port));
  const autreBout = (c, id, port) => (c.a.eq === id && c.a.port === port ? c.b : c.a);
  const portLibre = (e) => TYPES[e.type].ports.find((p) => !cableSur(e.id, p));
  function mac(e, port) {
    const i = TYPES[e.type].ports.indexOf(port), n = parseInt(e.id.slice(1), 10) || 0;
    return ["00", "1A", "2B", (n & 255).toString(16), (i + 1).toString(16), ((n * 37 + i * 11) & 255).toString(16)].map((x) => x.padStart(2, "0").toUpperCase()).join(":");
  }
  function confIface(e, port) {
    const f = e && e.ifaces[port];
    if (!f) return null;
    const ip = ipInt(f.ip), m = masqueInt(f.masque);
    return ip === null || !m ? null : { ip, m: m.m, c: m.c };
  }
  function premiereIp(e) {
    for (const p of TYPES[e.type].ports) { const f = confIface(e, p); if (f) return f.ip; }
    return null;
  }
  function proprietaire(ipN) {
    for (const e of etat.equipements) for (const p of TYPES[e.type].ports) { const f = confIface(e, p); if (f && f.ip === ipN) return e; }
    return null;
  }
  const arp = new Map();
  const arpDe = (e) => { if (!arp.has(e.id)) arp.set(e.id, new Map()); return arp.get(e.id); };

  /* =====================================================================
     Simulation : domaine de diffusion, ARP, routage
     ===================================================================== */
  // Depuis une interface, on traverse les switchs : extrémités atteintes + arêtes (pour animer l'inondation ARP).
  function segment(id, port) {
    const fins = [], aretes = [];
    const c0 = cableSur(id, port);
    if (!c0) return { fins, aretes };
    const vus = new Set([id]);
    const file = [{ bout: autreBout(c0, id, port), chemin: [id], prof: 0 }];
    while (file.length) {
      const { bout, chemin, prof } = file.shift();
      const e = trouver(bout.eq);
      if (!e) continue;
      aretes.push({ de: chemin[chemin.length - 1], vers: e.id, prof });
      const ch = chemin.concat(e.id);
      if (e.type === "switch") {
        if (vus.has(e.id)) continue;
        vus.add(e.id);
        TYPES.switch.ports.forEach((p) => {
          if (p === bout.port) return;
          const c = cableSur(e.id, p);
          if (c) file.push({ bout: autreBout(c, e.id, p), chemin: ch, prof: prof + 1 });
        });
      } else fins.push({ eq: e.id, port: bout.port, chemin: ch });
    }
    return { fins, aretes };
  }

  // Achemine un paquet IP de l'équipement `src` vers l'adresse `dstN`.
  function acheminer(src, dstN, sens) {
    const etapes = [], sauts = [];
    let cur = src, ttl = 10;
    const echec = (erreur, conseil) => ({ ok: false, etapes, sauts, erreur, conseil, dernier: cur });
    while (ttl-- > 0) {
      if (TYPES[cur.type].ports.some((p) => { const f = confIface(cur, p); return f && f.ip === dstN; })) return { ok: true, etapes, sauts, dernier: cur };
      let port, f, saut;
      if (TYPES[cur.type].hote) {
        port = TYPES[cur.type].ports[0];
        f = confIface(cur, port);
        if (!f) return echec(`${cur.nom} n’a pas d’adresse IP valide.`, `Clique sur ${cur.nom} et donne-lui une adresse IP et un masque.`);
        if (memeReseau(f.ip, dstN, f.m)) saut = dstN;
        else {
          const gw = ipInt(cur.passerelle);
          if (gw === null) return echec(`${intIp(dstN)} n’est pas dans le réseau de ${cur.nom} (${intIp(reseau(f.ip, f.m))}/${f.c}) et ${cur.nom} n’a pas de passerelle par défaut.`, `Donne à ${cur.nom} une passerelle : l’adresse du routeur dans son réseau.`);
          if (!memeReseau(f.ip, gw, f.m)) return echec(`La passerelle ${intIp(gw)} de ${cur.nom} n’est pas dans son réseau (${intIp(reseau(f.ip, f.m))}/${f.c}).`, `La passerelle doit être une adresse du même réseau que ${cur.nom}.`);
          saut = gw;
        }
      } else if (TYPES[cur.type].routeur) {
        const sortie = TYPES.routeur.ports.map((p) => ({ p, f: confIface(cur, p) })).find((x) => x.f && memeReseau(x.f.ip, dstN, x.f.m));
        if (!sortie) return echec(`${cur.nom} n’a pas de route vers ${intIp(dstN)} : aucune de ses interfaces n’est dans ce réseau.`, `Configure une interface de ${cur.nom} dans le réseau de ${intIp(dstN)}.`);
        port = sortie.p; f = sortie.f; saut = dstN;
      } else return echec(`${cur.nom} est un switch : il ne crée pas de paquets IP.`, "Lance le ping depuis un PC ou un serveur.");
      if (!cableSur(cur.id, port)) return echec(`L’interface ${port} de ${cur.nom} n’est reliée à rien.`, `Relie ${cur.nom} au réseau avec l’outil Câble.`);
      const seg = segment(cur.id, port);
      const cible = seg.fins.find((x) => { const g = confIface(trouver(x.eq), x.port); return g && g.ip === saut; });
      const cache = arpDe(cur);
      if (!cache.has(saut) || !cible) {
        etapes.push({ type: "arp", aretes: seg.aretes, cible: cible ? cible.eq : null, texte: `${cur.nom} demande à tout le réseau : qui a ${intIp(saut)} ?` });
        if (!cible) {
          return echec(`Personne ne répond à l’ARP pour ${intIp(saut)} : aucun équipement relié à ${cur.nom} n’a cette adresse.`,
            saut === dstN ? "Vérifie l’adresse de destination et les câbles." : `Vérifie la passerelle de ${cur.nom} : elle doit correspondre à l’adresse du routeur.`);
        }
        const eC = trouver(cible.eq);
        etapes.push({ type: "arp-rep", chemin: cible.chemin.slice().reverse(), texte: `${eC.nom} répond : ${intIp(saut)} est à ${mac(eC, cible.port)}` });
        cache.set(saut, mac(eC, cible.port));
        arpDe(eC).set(f.ip, mac(cur, port));
      }
      const eC = trouver(cible.eq);
      etapes.push({ type: sens === "rep" ? "icmp-rep" : "icmp", chemin: cible.chemin, texte: `${cur.nom} → ${eC.nom} : ${sens === "rep" ? "echo reply (réponse)" : "echo request (ping)"}` });
      if (TYPES[eC.type].routeur) {
        const g = confIface(eC, cible.port);
        sauts.push({ id: eC.id, nom: eC.nom, ip: g ? intIp(g.ip) : "?" });
        cur = eC;
        continue;
      }
      if (TYPES[eC.type].ports.some((p) => { const h = confIface(eC, p); return h && h.ip === dstN; })) return { ok: true, etapes, sauts, dernier: eC };
      cur = eC;
      return echec(`${eC.nom} reçoit le paquet mais ce n’est pas un routeur : il ne le transmet pas.`, `La passerelle doit être l’adresse d’un routeur.`);
    }
    return echec("Le paquet tourne en boucle (TTL dépassé).", "Vérifie l’adressage des routeurs.");
  }

  /* =====================================================================
     Rendu du plan
     ===================================================================== */
  const plan = $(".nl-plan"), gCables = $(".nl-cables"), gEq = $(".nl-equipements"), gPaquets = $(".nl-paquets"), elastique = $(".nl-elastique");
  let selection = null, outil = "deplacer", depart = null, occupe = false, generation = 0;

  function sousTitre(e) {
    if (!TYPES[e.type].hote) return null;
    const f = confIface(e, "Fa0");
    return f ? { t: `${intIp(f.ip)}/${f.c}`, ok: true } : { t: "pas d’adresse IP", ok: false };
  }
  function rendre() {
    gCables.textContent = "";
    gEq.textContent = "";
    etat.cables.forEach((c) => {
      const A = trouver(c.a.eq), B = trouver(c.b.eq);
      if (!A || !B) return;
      const g = el("g", { class: "nl-cable" + (selection && selection.id === c.id ? " choisi" : ""), "data-id": c.id }, gCables);
      el("line", { x1: A.x, y1: A.y, x2: B.x, y2: B.y, class: "nl-cable-zone" }, g);
      el("line", { x1: A.x, y1: A.y, x2: B.x, y2: B.y, class: "nl-cable-trait" }, g);
      [[A, c.a.port, B], [B, c.b.port, A]].forEach(([E, port, F]) => {
        const lg = Math.hypot(F.x - E.x, F.y - E.y) || 1, ux = (F.x - E.x) / lg, uy = (F.y - E.y) / lg;
        el("circle", { cx: E.x + ux * 44, cy: E.y + uy * 44, r: 5, class: "nl-voyant" }, g);
        // étiquette du port : le long du câble, en évitant le nom de l'équipement (sous l'icône)
        let d = 60;
        while (d < lg * 0.45 && uy * d > 24 && uy * d < 92 && Math.abs(ux * d) < 84) d += 8;
        d = Math.min(d, lg * 0.45);
        const px = -uy >= 0 ? -uy : uy, py = -uy >= 0 ? ux : -ux;
        const f = E.ifaces[port], fin = TYPES[E.type].routeur && f && ipInt(f.ip) !== null ? " ." + f.ip.split(".").pop() : "";
        const t = el("text", { x: E.x + ux * d + px * 9, y: E.y + uy * d + py * 9 + 4, class: "nl-port", "text-anchor": px > 0.3 ? "start" : px < -0.3 ? "end" : "middle" }, g);
        t.textContent = port + fin;
      });
    });
    etat.equipements.forEach((e) => {
      const cls = ["nl-eq", "nl-" + e.type];
      if (selection && selection.id === e.id) cls.push("choisi");
      if (depart === e.id) cls.push("depart");
      const g = el("g", { class: cls.join(" "), "data-id": e.id, transform: `translate(${e.x} ${e.y})`, tabindex: "0", role: "button", "aria-label": `${e.nom}, ${TYPES[e.type].lib}` }, gEq);
      el("rect", { x: -56, y: -44, width: 112, height: 124, rx: 14, class: "nl-eq-halo" }, g);
      el("use", { href: "#nl-" + e.type, x: -40, y: -33, width: 80, height: 65, class: "nl-eq-icone", style: `color:${TYPES[e.type].couleur}` }, g);
      el("text", { x: 0, y: 53, class: "nl-eq-nom", "text-anchor": "middle" }, g).textContent = e.nom;
      const s = sousTitre(e);
      if (s) el("text", { x: 0, y: 69, class: "nl-eq-ip" + (s.ok ? "" : " sans"), "text-anchor": "middle" }, g).textContent = s.t;
    });
  }

  /* ---------- Animations ---------- */
  const centre = (id) => { const e = trouver(id); return e ? [e.x, e.y] : null; };
  function paquet(type) {
    const g = el("g", { class: "nl-paquet nl-p-" + type }, gPaquets);
    el("rect", { x: -13, y: -9, width: 26, height: 18, rx: 3 }, g);
    el("path", { d: "M-13 -9 L0 1.5 L13 -9" }, g);
    return g;
  }
  function trajet(g, a, b, duree) {
    return new Promise((fin) => {
      const t0 = performance.now();
      (function pas(t) {
        const k = Math.min(1, (t - t0) / duree), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        g.setAttribute("transform", `translate(${a[0] + (b[0] - a[0]) * e} ${a[1] + (b[1] - a[1]) * e})`);
        if (k < 1) requestAnimationFrame(pas); else fin();
      })(t0);
    });
  }
  const duree = (a, b, v) => Math.max(v > 1 ? 70 : 150, Math.hypot(b[0] - a[0], b[1] - a[1]) / (760 * v) * 1000);
  async function animerChemin(chemin, type, v) {
    const g = paquet(type);
    for (let i = 1; i < chemin.length; i++) {
      const a = centre(chemin[i - 1]), b = centre(chemin[i]);
      if (a && b) await trajet(g, a, b, duree(a, b, v));
    }
    g.remove();
  }
  async function animerInondation(et, v) {
    const niveaux = new Map();
    et.aretes.forEach((x) => { if (!niveaux.has(x.prof)) niveaux.set(x.prof, []); niveaux.get(x.prof).push(x); });
    for (const p of [...niveaux.keys()].sort((a, b) => a - b)) {
      await Promise.all(niveaux.get(p).map((x) => {
        const a = centre(x.de), b = centre(x.vers);
        if (!a || !b) return null;
        const g = paquet("arp");
        return trajet(g, a, b, duree(a, b, v)).then(() => {
          g.remove();
          const e = trouver(x.vers);
          if (e && e.type !== "switch") marquer(e.id, e.id === et.cible ? "ok" : "ignore");
        });
      }));
    }
  }
  async function animer(etapes, v = 1, log = true) {
    const gen = generation;
    for (const et of etapes) {
      if (gen !== generation) return;
      if (log) journal(et.texte, et.type);
      if (reduit) continue;
      if (et.type === "arp") await animerInondation(et, v);
      else await animerChemin(et.chemin, et.type, v);
    }
  }
  function marquer(id, type) {
    if (reduit) return;
    const e = trouver(id);
    if (!e) return;
    const g = el("g", { class: "nl-marque nl-m-" + type }, gPaquets);
    el("circle", { cx: e.x, cy: e.y, r: 48 }, g);
    el("text", { x: e.x + 38, y: e.y - 32, "text-anchor": "middle" }, g).textContent = type === "ok" ? "✓" : type === "echec" ? "✖" : "×";
    g.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: type === "echec" ? 2000 : 1000, easing: "ease-out" }).finished.then(() => g.remove(), () => g.remove());
  }
  function confettis(id) {
    const e = trouver(id);
    if (reduit || !e) return;
    const couleurs = ["#FF6A3D", "#FFD23F", "#19C59A", "#3B6BFF", "#FF8FD2", "#3CC8FF"];
    for (let i = 0; i < 26; i++) {
      const r = el("rect", { x: -5, y: -3.5, width: 10, height: 7, rx: 1.5, fill: couleurs[i % 6], stroke: "#141218", "stroke-width": 1.2 }, gPaquets);
      const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 90;
      r.animate([
        { transform: `translate(${e.x}px, ${e.y}px) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${e.x + Math.cos(a) * d}px, ${e.y + Math.sin(a) * d - 40}px) rotate(${Math.round(Math.random() * 720)}deg)`, opacity: 0 },
      ], { duration: 1100 + Math.random() * 600, easing: "cubic-bezier(.2, .8, .3, 1)" }).finished.then(() => r.remove(), () => r.remove());
    }
  }

  /* ---------- Journal des événements ---------- */
  const listeJournal = $(".nl-journal");
  const ETIQUETTES = { arp: "ARP", "arp-rep": "ARP", icmp: "ICMP", "icmp-rep": "ICMP", erreur: "ÉCHEC", ok: "OK", info: "INFO" };
  function journal(texte, type = "info") {
    const li = document.createElement("li");
    li.className = "t-" + type;
    li.dataset.tag = ETIQUETTES[type] || "INFO";
    li.textContent = texte;
    listeJournal.appendChild(li);
    while (listeJournal.children.length > 80) listeJournal.firstChild.remove();
    listeJournal.scrollTop = listeJournal.scrollHeight;
  }

  /* =====================================================================
     Panneau de propriétés et invite de commandes
     ===================================================================== */
  const panneauEl = $(".nl-panneau");
  const consoles = new Map();
  function routes(e) {
    const l = TYPES.routeur.ports.map((p) => {
      const f = confIface(e, p);
      return f ? `C  ${intIp(reseau(f.ip, f.m))}/${f.c}  connecté, ${p}${cableSur(e.id, p) ? "" : " (non câblée)"}` : null;
    }).filter(Boolean);
    return l.length ? l.join("\n") : "Aucune route : donne une adresse IP aux interfaces.";
  }
  function aideHTML() {
    const faits = defisFaits();
    return `<div class="nl-aide">
      <p class="nl-p-titre">Comment ça marche</p>
      <ol>
        <li>Ajoute des équipements avec <b>+ PC</b>, <b>+ Switch</b>, <b>+ Routeur</b>…</li>
        <li>Choisis l’outil <b>🔌 Câble</b>, puis clique sur deux équipements pour les relier.</li>
        <li>Clique sur un équipement pour régler son <b>adresse IP</b>, son <b>masque</b> et sa <b>passerelle</b>.</li>
        <li>Sur un PC, tape <code>ping</code> dans l’invite de commandes : les paquets ARP et ICMP circulent sur le plan.</li>
      </ol>
      <p class="nl-p-titre">Défis</p>
      <ul class="nl-liste-defis">${ORDRE_DEFIS.map((k) => `<li><button type="button" data-scenario="${k}">${faits.includes(SCENARIOS[k].defi.num) ? "✅" : "▢"} Défi ${SCENARIOS[k].defi.num} · ${esc(SCENARIOS[k].nom)}</button></li>`).join("")}</ul>
    </div>`;
  }
  function panneau() {
    if (!selection) { panneauEl.innerHTML = aideHTML(); return; }
    if (selection.type === "cable") {
      const c = etat.cables.find((x) => x.id === selection.id);
      if (!c) { selection = null; return panneau(); }
      const A = trouver(c.a.eq), B = trouver(c.b.eq);
      panneauEl.innerHTML = `<p class="nl-p-titre">Câble</p><p class="nl-cable-info"><b>${esc(A.nom)}</b> ${c.a.port}<br>↕<br><b>${esc(B.nom)}</b> ${c.b.port}</p>
        <p class="nl-note">Câble Ethernet : il relie physiquement deux interfaces.</p><button type="button" class="nl-suppr" data-nl="suppr">Supprimer le câble</button>`;
      return;
    }
    const e = trouver(selection.id);
    if (!e) { selection = null; return panneau(); }
    const T = TYPES[e.type];
    let h = `<div class="nl-p-tete"><svg aria-hidden="true" style="color:${T.couleur}"><use href="#nl-${e.type}"/></svg><div><input class="nl-nom" value="${esc(e.nom)}" maxlength="14" aria-label="Nom de l’équipement"><small>${T.lib}</small></div></div>`;
    if (T.hote) {
      const f = e.ifaces.Fa0;
      h += `<div class="nl-champs">
        <label>Adresse IP<input data-champ="ip" data-port="Fa0" value="${esc(f.ip)}" placeholder="192.168.1.10" inputmode="decimal" autocomplete="off" spellcheck="false"></label>
        <label>Masque<input data-champ="masque" data-port="Fa0" value="${esc(f.masque)}" placeholder="255.255.255.0 ou /24" autocomplete="off" spellcheck="false"></label>
        <label>Passerelle<input data-champ="passerelle" value="${esc(e.passerelle)}" placeholder="192.168.1.1" inputmode="decimal" autocomplete="off" spellcheck="false"></label>
      </div><p class="nl-erreur" role="alert" hidden></p>
      <div class="nl-console"><p class="nl-c-tete">Invite de commandes · ${esc(e.nom)}</p><div class="nl-c-sortie"></div>
        <form class="nl-c-form"><label class="nl-c-invite" for="nl-c-entree">${esc(e.nom)}&gt;</label><input id="nl-c-entree" class="nl-c-entree" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ping 192.168.10.1"></form></div>
      <div class="nl-raccourcis"></div>`;
    } else if (T.routeur) {
      h += `<p class="nl-p-titre">Interfaces</p>` + T.ports.map((p) => {
        const f = e.ifaces[p], c = cableSur(e.id, p), v = c ? trouver(autreBout(c, e.id, p).eq) : null;
        return `<fieldset class="nl-iface"><legend>${p} <span>${v ? "→ " + esc(v.nom) : "non câblée"}</span></legend>
          <label>IP<input data-champ="ip" data-port="${p}" value="${esc(f.ip)}" placeholder="192.168.1.1" inputmode="decimal" autocomplete="off" spellcheck="false"></label>
          <label>Masque<input data-champ="masque" data-port="${p}" value="${esc(f.masque)}" placeholder="/24" autocomplete="off" spellcheck="false"></label></fieldset>`;
      }).join("") + `<p class="nl-erreur" role="alert" hidden></p><p class="nl-p-titre">Table de routage</p><pre class="nl-routes">${esc(routes(e))}</pre>`;
    } else {
      h += `<p class="nl-p-titre">Ports</p><ul class="nl-ports">${T.ports.map((p) => {
        const c = cableSur(e.id, p), v = c ? trouver(autreBout(c, e.id, p).eq) : null;
        return `<li class="${v ? "on" : ""}"><b>${p}</b><span>${v ? esc(v.nom) : "libre"}</span></li>`;
      }).join("")}</ul><p class="nl-note">Un switch relie les équipements d’un même réseau. Il n’a pas besoin d’adresse IP pour fonctionner.</p>`;
    }
    h += `<button type="button" class="nl-suppr" data-nl="suppr">Supprimer ${esc(e.nom)}</button>`;
    panneauEl.innerHTML = h;
    if (T.hote) {
      const s = $(".nl-c-sortie", panneauEl);
      const lignes = consoles.get(e.id) || [`<span class="gris">Tape help pour voir les commandes.</span>`];
      s.innerHTML = lignes.map((l) => `<div>${l}</div>`).join("");
      s.scrollTop = s.scrollHeight;
      majRaccourcis(e);
    }
  }
  function majRaccourcis(e) {
    const zone = $(".nl-raccourcis", panneauEl);
    if (!zone) return;
    const cibles = etat.equipements.filter((x) => x.id !== e.id && premiereIp(x) !== null).slice(0, 5);
    zone.innerHTML = `<button type="button" data-cmd="ipconfig">ipconfig</button>` + cibles.map((x) => `<button type="button" data-cmd="ping ${intIp(premiereIp(x))}">ping ${esc(x.nom)}</button>`).join("");
  }
  function ecrireConsole(e, html, cls) {
    const ligne = cls ? `<span class="${cls}">${html}</span>` : html;
    const l = (consoles.get(e.id) || []).concat(ligne).slice(-150);
    consoles.set(e.id, l);
    if (selection && selection.id === e.id) {
      const s = $(".nl-c-sortie", panneauEl);
      if (s) { const d = document.createElement("div"); d.innerHTML = ligne; s.appendChild(d); s.scrollTop = s.scrollHeight; }
    }
  }

  /* ---------- Commandes ---------- */
  function resoudre(cible) {
    let n = ipInt(cible);
    if (n === null) { const d = parNom(cible); if (d) n = premiereIp(d); }
    return n;
  }
  function expliquer(r, sortie, retour) {
    sortie(`💡 ${retour ? "La requête arrive, mais la réponse ne revient pas. " : ""}${esc(r.erreur)}`, "conseil");
    sortie(`→ ${esc(r.conseil)}`, "conseil");
  }
  async function ping(e, cible, sortie) {
    const gen = generation, fini = () => gen !== generation;
    if (!cible) return sortie("Utilisation : ping [adresse IP ou nom]", "ko");
    const dstN = resoudre(cible);
    if (dstN === null) return sortie(`La requête Ping n’a pas pu trouver l’hôte ${esc(cible)}.`, "ko");
    const dst = intIp(dstN);
    sortie(`Envoi d’une requête « ping » sur ${dst} avec 32 octets de données :`);
    let recus = 0, diag = null;
    for (let n = 1; n <= 4; n++) {
      const premier = n === 1;
      if (fini()) return;
      const aller = acheminer(e, dstN, "req");
      if (!aller.ok) {
        if (premier) { await animer(aller.etapes, 1); marquer(aller.dernier.id, "echec"); journal(aller.erreur, "erreur"); diag = { r: aller, retour: false }; }
        const parti = aller.etapes.some((x) => x.type === "icmp");
        const src = confIface(e, "Fa0");
        sortie(parti ? "Délai d’attente de la demande dépassé." : `Réponse de ${src ? intIp(src.ip) : "0.0.0.0"} : Impossible de joindre l’hôte de destination.`, "ko");
        await attendre(premier ? 200 : 380);
        continue;
      }
      const src = confIface(e, "Fa0");
      const retour = acheminer(aller.dernier, src.ip, "rep");
      if (!retour.ok) {
        if (premier) {
          await animer(aller.etapes, 1);
          await animer(retour.etapes, 1);
          marquer(retour.dernier.id, "echec");
          journal("Retour impossible : " + retour.erreur, "erreur");
          diag = { r: retour, retour: true };
        }
        sortie("Délai d’attente de la demande dépassé.", "ko");
        await attendre(premier ? 200 : 380);
        continue;
      }
      await animer(aller.etapes, premier ? 1 : 7, premier);
      await animer(retour.etapes, premier ? 1 : 7, premier);
      if (fini()) return;
      if (premier) marquer(aller.dernier.id, "ok");
      recus++;
      sortie(`Réponse de ${dst} : octets=32 temps&lt;1ms TTL=${(TYPES[aller.dernier.type].ttl || 128) - retour.sauts.length}`, "ok");
    }
    if (fini()) return;
    sortie(`\nStatistiques Ping pour ${dst} :\n    Paquets : envoyés = 4, reçus = ${recus}, perdus = ${4 - recus} (perte ${(4 - recus) * 25} %)`);
    if (diag) expliquer(diag.r, sortie, diag.retour);
    if (recus) { journal(`Ping de ${e.nom} vers ${dst} réussi`, "ok"); verifierDefi(e, dstN); }
  }
  async function tracert(e, cible, sortie) {
    if (!cible) return sortie("Utilisation : tracert [adresse IP ou nom]", "ko");
    const dstN = resoudre(cible);
    if (dstN === null) return sortie(`Impossible de résoudre ${esc(cible)}.`, "ko");
    sortie(`Détermination de l’itinéraire vers ${intIp(dstN)} avec un maximum de 30 sauts :\n`);
    const gen = generation;
    const r = acheminer(e, dstN, "req");
    await animer(r.etapes, 1.3);
    if (gen !== generation) return;
    let n = 0;
    const ligne = (ip, nom, cls) => sortie(`  ${String(++n).padStart(2)}    &lt;1 ms   &lt;1 ms   &lt;1 ms   ${ip}  [${esc(nom)}]`, cls);
    r.sauts.forEach((s) => { if (!(r.ok && s.id === r.dernier.id)) ligne(s.ip, s.nom); });
    if (r.ok) ligne(intIp(dstN), r.dernier.nom, "ok");
    else { sortie(`  ${String(++n).padStart(2)}     *        *        *      Délai d’attente de la demande dépassé.`, "ko"); marquer(r.dernier.id, "echec"); expliquer(r, sortie, false); }
    sortie("\nItinéraire déterminé.");
  }
  function ipconfig(e, sortie) {
    const f = confIface(e, "Fa0"), gw = ipInt(e.passerelle);
    sortie(`Configuration IP de ${esc(e.nom)}\n\nCarte Ethernet Fa0 :\n   Adresse physique. . . . . . . : ${mac(e, "Fa0").replace(/:/g, "-")}\n   Adresse IPv4. . . . . . . . . : ${f ? intIp(f.ip) : "non configurée"}\n   Masque de sous-réseau . . . . : ${f ? intIp(f.m) : "—"}\n   Passerelle par défaut . . . . : ${gw !== null ? intIp(gw) : "aucune"}`);
  }
  function arpListe(e, sortie) {
    const c = arpDe(e);
    if (!c.size) return sortie("Aucune entrée ARP trouvée.");
    let h = "  Adresse Internet      Adresse physique      Type";
    c.forEach((m, ip) => { h += `\n  ${intIp(ip).padEnd(20)}  ${m.toLowerCase().replace(/:/g, "-")}     dynamique`; });
    sortie(h);
  }
  async function executer(e, brut) {
    const cmd = String(brut || "").trim();
    const gen = generation;
    const sortie = (h, c) => { if (gen === generation) ecrireConsole(e, h, c); };
    sortie(`${esc(e.nom)}&gt; ${esc(cmd)}`, "invite");
    if (!cmd) return;
    if (occupe) return sortie("Une simulation est déjà en cours…", "ko");
    const [v, ...args] = cmd.split(/\s+/), verbe = v.toLowerCase();
    occupe = true;
    fen.classList.add("nl-occupe");
    try {
      if (verbe === "ping") await ping(e, args.find((a) => !a.startsWith("-")), sortie);
      else if (verbe === "tracert" || verbe === "traceroute") await tracert(e, args[0], sortie);
      else if (verbe === "ipconfig" || verbe === "ifconfig") ipconfig(e, sortie);
      else if (verbe === "arp") arpListe(e, sortie);
      else if (verbe === "cls" || verbe === "clear") { consoles.set(e.id, []); const s = $(".nl-c-sortie", panneauEl); if (s) s.textContent = ""; }
      else if (verbe === "help" || verbe === "aide" || verbe === "?") sortie("Commandes : ipconfig · ping [ip ou nom] · tracert [ip ou nom] · arp -a · cls", "gris");
      else sortie(`« ${esc(v)} » n’est pas reconnu en tant que commande. Tape help.`, "ko");
    } finally {
      if (gen === generation) { occupe = false; fen.classList.remove("nl-occupe"); }
      const ent = $(".nl-c-entree", panneauEl);
      if (ent && selection && selection.id === e.id && document.activeElement === document.body) ent.focus({ preventScroll: true });
    }
  }

  /* =====================================================================
     Défis, sauvegarde, scénarios
     ===================================================================== */
  const bandeau = $(".nl-defi"), choixScenario = $(".nl-scenario");
  let scenario = "labo", defiIds = null;
  const defisFaits = () => { try { return JSON.parse(localStorage.getItem("netlab-defis") || "[]"); } catch (e) { return []; } };
  function majOptions() {
    const faits = defisFaits();
    $$("option", choixScenario).forEach((o) => {
      const S = SCENARIOS[o.value];
      if (S && S.defi) o.textContent = `Défi ${S.defi.num} · ${S.nom}${faits.includes(S.defi.num) ? " ✓" : ""}`;
    });
    choixScenario.value = scenario;
  }
  function majBandeau() {
    const S = SCENARIOS[scenario];
    bandeau.hidden = !S.defi;
    bandeau.classList.remove("reussi");
    $(".nl-suivant", bandeau).hidden = true;
    $(".nl-indice-texte", bandeau).hidden = true;
    $(".nl-indice", bandeau).hidden = false;
    if (!S.defi) return;
    $(".nl-defi-tag", bandeau).textContent = `Défi ${S.defi.num}/3`;
    $(".nl-defi-texte p", bandeau).textContent = S.defi.texte;
    $(".nl-indice-texte", bandeau).textContent = "Indice : " + S.defi.indice;
  }
  function verifierDefi(src, dstN) {
    const S = SCENARIOS[scenario];
    if (!S.defi || !defiIds || bandeau.classList.contains("reussi")) return;
    const dst = proprietaire(dstN);
    if (src.id !== defiIds.src || !dst || dst.id !== defiIds.dst) return;
    bandeau.classList.add("reussi");
    $(".nl-defi-tag", bandeau).textContent = "✓ Réussi";
    $(".nl-defi-texte p", bandeau).textContent = `Bravo ! ${src.nom} joint ${dst.nom}. Défi ${S.defi.num} terminé.`;
    $(".nl-indice-texte", bandeau).hidden = true;
    $(".nl-indice", bandeau).hidden = true;
    const i = ORDRE_DEFIS.indexOf(scenario);
    $(".nl-suivant", bandeau).hidden = i < 0 || i >= ORDRE_DEFIS.length - 1;
    const faits = defisFaits();
    if (!faits.includes(S.defi.num)) { faits.push(S.defi.num); try { localStorage.setItem("netlab-defis", JSON.stringify(faits)); } catch (e) { /* stockage indisponible */ } }
    majOptions();
    confettis(dst.id);
    OS.notifier({ titre: `Défi ${S.defi.num} réussi !`, texte: i < ORDRE_DEFIS.length - 1 ? "Bien joué. Le défi suivant t’attend dans NetLab." : "Tous les défis sont terminés : tu as l’œil d’un admin réseau." });
    if (!selection) panneau();
  }
  function sauver() {
    try { localStorage.setItem("netlab", JSON.stringify({ scenario, etat, prochain, defiIds })); } catch (e) { /* stockage indisponible */ }
  }
  function chargerScenario(nom) {
    const S = SCENARIOS[nom] || SCENARIOS.labo;
    scenario = SCENARIOS[nom] ? nom : "labo";
    generation++;
    occupe = false;
    fen.classList.remove("nl-occupe");
    gPaquets.textContent = "";
    prochain = 0;
    etat = S.construire();
    defiIds = S.defi ? { src: parNom(S.defi.src).id, dst: parNom(S.defi.dst).id } : null;
    arp.clear(); consoles.clear();
    selection = null; depart = null;
    afficherElastique(null);
    majBandeau(); majOptions(); sauver(); rendre(); panneau();
    listeJournal.textContent = "";
    journal(`Scénario chargé : ${S.nom}`, "info");
  }
  function restaurer() {
    try {
      const d = JSON.parse(localStorage.getItem("netlab") || "null");
      if (!d || !d.etat || !Array.isArray(d.etat.equipements) || !SCENARIOS[d.scenario]) return false;
      scenario = d.scenario; etat = d.etat; prochain = d.prochain || 100; defiIds = d.defiIds || null;
      majBandeau(); majOptions(); rendre(); panneau();
      journal(`Reprise de ton plan : ${SCENARIOS[scenario].nom}`, "info");
      return true;
    } catch (e) { return false; }
  }
  // après toute modification du réseau : on vide les caches ARP et on sauvegarde
  function changement(opts = {}) {
    arp.clear();
    sauver();
    rendre();
    if (opts.panneau !== false) panneau();
  }

  /* =====================================================================
     Interactions
     ===================================================================== */
  function choisir(sel) {
    selection = sel;
    rendre();
    panneau();
  }
  function nomLibre(type) {
    const p = TYPES[type].prefixe;
    let i = 1;
    while (parNom(p + i)) i++;
    return p + i;
  }
  function placeLibre() {
    for (let r = 0; r < 10; r++) {
      const n = Math.max(1, r * 6);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, x = Math.round(480 + Math.cos(a) * r * 86), y = Math.round(260 + Math.sin(a) * r * 72);
        if (x < 70 || x > 890 || y < 60 || y > 460) continue;
        if (etat.equipements.every((e) => Math.hypot(e.x - x, e.y - y) > 130)) return [x, y];
      }
    }
    return [480, 270];
  }
  function ajouter(type) {
    const [x, y] = placeLibre();
    const e = creer(type, nomLibre(type), x, y);
    etat.equipements.push(e);
    journal(`${e.nom} ajouté`, "info");
    selection = { type: "eq", id: e.id };
    changement();
    const n = gEq.querySelector(`[data-id="${e.id}"]`);
    if (n && !reduit) n.animate([{ opacity: 0, transform: `translate(${e.x}px, ${e.y - 18}px)` }, { opacity: 1, transform: `translate(${e.x}px, ${e.y}px)` }], { duration: 320, easing: "cubic-bezier(.2, 1.3, .35, 1)" });
  }
  function supprimerSelection() {
    if (!selection) return;
    if (selection.type === "cable") {
      const c = etat.cables.find((x) => x.id === selection.id);
      if (c) journal(`Câble ${trouver(c.a.eq).nom} ↔ ${trouver(c.b.eq).nom} supprimé`, "info");
      etat.cables = etat.cables.filter((x) => x.id !== selection.id);
    } else {
      const e = trouver(selection.id);
      if (e) journal(`${e.nom} supprimé`, "info");
      etat.cables = etat.cables.filter((c) => c.a.eq !== selection.id && c.b.eq !== selection.id);
      etat.equipements = etat.equipements.filter((x) => x.id !== selection.id);
      consoles.delete(selection.id);
    }
    selection = null;
    changement();
  }
  function afficherElastique(p) {
    const d = depart && trouver(depart);
    if (!p || !d) { elastique.style.display = "none"; return; }
    elastique.setAttribute("x1", d.x); elastique.setAttribute("y1", d.y);
    elastique.setAttribute("x2", p.x); elastique.setAttribute("y2", p.y);
    elastique.style.display = "";
  }
  function message(t) { journal(t, "erreur"); }
  function cliquerCable(e) {
    if (!depart) {
      if (!portLibre(e)) return message(`${e.nom} n’a plus de port libre.`);
      depart = e.id;
      rendre();
      return;
    }
    if (depart === e.id) { depart = null; afficherElastique(null); rendre(); return; }
    const A = trouver(depart);
    if (etat.cables.some((c) => (c.a.eq === A.id && c.b.eq === e.id) || (c.a.eq === e.id && c.b.eq === A.id))) { message(`${A.nom} et ${e.nom} sont déjà reliés.`); return; }
    const pa = portLibre(A), pb = portLibre(e);
    if (!pa) return message(`${A.nom} n’a plus de port libre.`);
    if (!pb) return message(`${e.nom} n’a plus de port libre.`);
    etat.cables.push({ id: nouvelId("c"), a: { eq: A.id, port: pa }, b: { eq: e.id, port: pb } });
    journal(`Câble branché : ${A.nom} ${pa} ↔ ${e.nom} ${pb}`, "info");
    depart = null;
    afficherElastique(null);
    changement({ panneau: !!selection && (selection.id === A.id || selection.id === e.id) });
  }
  function point(ev) {
    const p = plan.createSVGPoint();
    p.x = ev.clientX; p.y = ev.clientY;
    return p.matrixTransform(plan.getScreenCTM().inverse());
  }

  let glisse = null;
  plan.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    const n = ev.target.closest(".nl-eq"), c = ev.target.closest(".nl-cable");
    if (n) {
      const e = trouver(n.dataset.id), p = point(ev);
      glisse = { e, dx: p.x - e.x, dy: p.y - e.y, x0: ev.clientX, y0: ev.clientY, bouge: false, id: ev.pointerId };
      try { plan.setPointerCapture(ev.pointerId); } catch (e) { /* pointeur déjà relâché */ }
      ev.preventDefault();
    } else if (c) choisir({ type: "cable", id: c.dataset.id });
    else if (depart) { depart = null; afficherElastique(null); rendre(); }
    else if (selection) choisir(null);
  });
  plan.addEventListener("pointermove", (ev) => {
    if (depart && !glisse) afficherElastique(point(ev));
    if (!glisse || ev.pointerId !== glisse.id) return;
    if (!glisse.bouge && Math.hypot(ev.clientX - glisse.x0, ev.clientY - glisse.y0) < 5) return;
    glisse.bouge = true;
    const p = point(ev);
    glisse.e.x = Math.round(Math.min(904, Math.max(56, p.x - glisse.dx)));
    glisse.e.y = Math.round(Math.min(476, Math.max(48, p.y - glisse.dy)));
    rendre();
  });
  const finGlisse = (ev) => {
    if (!glisse || ev.pointerId !== glisse.id) return;
    const { e, bouge } = glisse;
    glisse = null;
    if (bouge) { sauver(); return; }
    if (ev.type === "pointercancel") return;
    if (outil === "cable") cliquerCable(e);
    else if (!selection || selection.id !== e.id) choisir({ type: "eq", id: e.id });
  };
  plan.addEventListener("pointerup", finGlisse);
  plan.addEventListener("pointercancel", finGlisse);
  plan.addEventListener("pointerleave", () => { if (depart) afficherElastique(null); });

  fen.addEventListener("keydown", (ev) => {
    const champ = ev.target.closest("input, select, textarea");
    const noeud = ev.target.closest && ev.target.closest(".nl-eq");
    if (ev.key === "Escape") {
      if (champ && panneauEl.contains(champ)) { champ.blur(); ev.preventDefault(); return; }
      if (depart) { depart = null; afficherElastique(null); rendre(); ev.preventDefault(); return; }
      if (selection) { choisir(null); ev.preventDefault(); return; }
      return;
    }
    if (champ) return;
    if ((ev.key === "Delete" || ev.key === "Backspace") && selection) { ev.preventDefault(); supprimerSelection(); return; }
    if (noeud && (ev.key === "Enter" || ev.key === " ")) {
      ev.preventDefault();
      const e = trouver(noeud.dataset.id);
      if (outil === "cable") cliquerCable(e); else choisir({ type: "eq", id: e.id });
      const n = gEq.querySelector(`[data-id="${e.id}"]`);
      if (n) n.focus();
      return;
    }
    const pas = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[ev.key];
    if (noeud && pas) {
      ev.preventDefault();
      const e = trouver(noeud.dataset.id);
      e.x = Math.min(904, Math.max(56, e.x + pas[0]));
      e.y = Math.min(476, Math.max(48, e.y + pas[1]));
      rendre(); sauver();
      const n = gEq.querySelector(`[data-id="${e.id}"]`);
      if (n) n.focus();
    }
  });

  /* ---------- Barre d'outils ---------- */
  $$(".nl-ajout").forEach((b) => b.addEventListener("click", () => ajouter(b.dataset.type)));
  $$(".nl-outil").forEach((b) => b.addEventListener("click", () => {
    outil = b.dataset.outil;
    $$(".nl-outil").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    plan.classList.toggle("mode-cable", outil === "cable");
    depart = null;
    afficherElastique(null);
    rendre();
    if (outil === "cable") journal("Outil Câble : clique sur deux équipements pour les relier (Échap pour annuler).", "info");
  }));
  choixScenario.addEventListener("change", () => chargerScenario(choixScenario.value));
  $(".nl-reset").addEventListener("click", () => chargerScenario(scenario));
  $(".nl-indice", bandeau).addEventListener("click", () => { const t = $(".nl-indice-texte", bandeau); t.hidden = !t.hidden; });
  $(".nl-suivant", bandeau).addEventListener("click", () => { const i = ORDRE_DEFIS.indexOf(scenario); if (i >= 0 && ORDRE_DEFIS[i + 1]) chargerScenario(ORDRE_DEFIS[i + 1]); });

  /* ---------- Panneau : champs, boutons, invite de commandes ---------- */
  panneauEl.addEventListener("change", (ev) => {
    const inp = ev.target, e = selection && selection.type === "eq" ? trouver(selection.id) : null;
    if (!e) return;
    if (inp.classList.contains("nl-nom")) {
      const v = inp.value.trim().slice(0, 14);
      if (!v) { inp.value = e.nom; return; }
      e.nom = v;
      changement({ panneau: false });
      const inv = $(".nl-c-invite", panneauEl);
      if (inv) inv.textContent = `${v}>`;
      return;
    }
    const champ = inp.dataset.champ;
    if (!champ) return;
    const v = inp.value.trim();
    let err = "";
    if (champ === "ip") {
      const n = v ? ipInt(v) : null;
      if (v && n === null) err = "Adresse IP invalide (exemple : 192.168.1.10).";
      e.ifaces[inp.dataset.port].ip = v;
      const mInp = panneauEl.querySelector(`[data-champ="masque"][data-port="${inp.dataset.port}"]`);
      if (n !== null && mInp && !mInp.value.trim()) { mInp.value = masqueParDefaut(n); e.ifaces[inp.dataset.port].masque = mInp.value; }
      const autre = n !== null && etat.equipements.find((x) => x.id !== e.id && TYPES[x.type].ports.some((p) => ipInt(x.ifaces[p].ip) === n));
      if (autre) err = `Attention : ${v} est déjà utilisée par ${autre.nom}.`;
    } else if (champ === "masque") {
      const m = v ? masqueInt(v) : null;
      if (v && !m) err = "Masque invalide (exemple : 255.255.255.0 ou /24).";
      if (m) inp.value = intIp(m.m);
      e.ifaces[inp.dataset.port].masque = m ? intIp(m.m) : v;
    } else if (champ === "passerelle") {
      if (v && ipInt(v) === null) err = "Passerelle invalide (exemple : 192.168.1.1).";
      e.passerelle = v;
    }
    inp.setAttribute("aria-invalid", String(!!err && !err.startsWith("Attention")));
    const pErr = $(".nl-erreur", panneauEl);
    if (pErr) { pErr.textContent = err; pErr.hidden = !err; }
    changement({ panneau: false });
    const r = $(".nl-routes", panneauEl);
    if (r) r.textContent = routes(e);
    majRaccourcis(e);
  });
  panneauEl.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && ev.target.matches("input[data-champ], .nl-nom")) { ev.preventDefault(); ev.target.blur(); }
  });
  panneauEl.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const e = selection && trouver(selection.id), inp = $(".nl-c-entree", panneauEl);
    if (!e || !inp || occupe) return;
    const v = inp.value;
    inp.value = "";
    executer(e, v);
  });
  panneauEl.addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.nl === "suppr") return supprimerSelection();
    if (b.dataset.scenario) return chargerScenario(b.dataset.scenario);
    if (b.dataset.cmd) {
      const e = selection && trouver(selection.id);
      if (e && !occupe) executer(e, b.dataset.cmd);
    }
  });

  /* ---------- Démarrage ---------- */
  if (!restaurer()) chargerScenario("labo");
})();
