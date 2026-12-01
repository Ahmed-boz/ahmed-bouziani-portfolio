/* AhmedOS : applications du bureau (Photos, Calculatrice IP, Tickets, Démineur, Applications). */
(() => {
  "use strict";
  const OS = window.AhmedOS;
  if (!OS) return;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const MAIL = "rami.bouziani@icloud.com";

  /* =====================================================================
     Applications (lanceur) : se referme quand on lance une app
     ===================================================================== */
  $$(".lanceur-app").forEach((b) => b.addEventListener("click", () => OS.fermer("applications", { immediat: true })));

  /* =====================================================================
     Photos
     ===================================================================== */
  const fenPhotos = $("#photos");
  if (fenPhotos) {
    const vignettes = $$(".vignette[data-src]", fenPhotos);
    const nb = $(".photos-nb", fenPhotos);
    const vis = $(".visionneuse", fenPhotos), visImg = $("img", vis), visTitre = $("figcaption b", vis), visTexte = $("figcaption span", vis);
    let liste = vignettes, pos = 0;

    function filtrer(album) {
      $$(".album", fenPhotos).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.album === album)));
      $$(".grille-photos > li", fenPhotos).forEach((li) => { li.hidden = album !== "tout" && li.dataset.album !== album; });
      liste = vignettes.filter((v) => !v.closest("li").hidden);
      const aVenir = $$(".grille-photos > li.a-venir", fenPhotos).filter((li) => !li.hidden).length;
      nb.textContent = liste.length ? `${liste.length} photo${liste.length > 1 ? "s" : ""}` : `${aVenir} emplacements à venir`;
    }
    function afficher(i) {
      pos = (i + liste.length) % liste.length;
      const v = liste[pos];
      visImg.src = v.dataset.src;
      visImg.alt = $("img", v).alt;
      visTitre.textContent = $(".v-titre", v).textContent;
      visTexte.textContent = `${v.dataset.legende} · ${$(".v-date", v).textContent}`;
      vis.hidden = false;
      $(".vis-fermer", vis).focus({ preventScroll: true });
      if (!OS.reduit) visImg.animate([{ opacity: 0, transform: "scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "ease-out" });
    }
    function fermerVis() { vis.hidden = true; if (liste[pos]) liste[pos].focus({ preventScroll: true }); }

    $$(".album", fenPhotos).forEach((b) => b.addEventListener("click", () => filtrer(b.dataset.album)));
    vignettes.forEach((v) => v.addEventListener("click", () => { liste = vignettes.filter((x) => !x.closest("li").hidden); afficher(liste.indexOf(v)); }));
    $(".vis-prec", vis).addEventListener("click", () => afficher(pos - 1));
    $(".vis-suiv", vis).addEventListener("click", () => afficher(pos + 1));
    $(".vis-fermer", vis).addEventListener("click", fermerVis);
    vis.addEventListener("click", (e) => { if (e.target === vis) fermerVis(); });
    fenPhotos.addEventListener("keydown", (e) => {
      if (vis.hidden) return;
      if (e.key === "Escape") { e.preventDefault(); fermerVis(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); afficher(pos - 1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); afficher(pos + 1); }
    });
    filtrer("tout");
  }

  /* =====================================================================
     Calculatrice IP
     ===================================================================== */
  const ipVersInt = (s) => {
    const p = String(s).trim().split(".");
    if (p.length !== 4) return null;
    let n = 0;
    for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256 + +x; }
    return n >>> 0;
  };
  const intVersIp = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");
  const masqueDe = (c) => (c === 0 ? 0 : (0xFFFFFFFF << (32 - c)) >>> 0);
  function cidrDeMasque(m) {
    const n = ipVersInt(m);
    if (n === null) return null;
    const bits = n.toString(2).padStart(32, "0");
    return /^1*0*$/.test(bits) ? bits.indexOf("0") === -1 ? 32 : bits.indexOf("0") : null;
  }
  function analyser(texte, cidrParDefaut) {
    const t = String(texte).trim();
    const m = t.match(/^(\d{1,3}(?:\.\d{1,3}){3})(?:\s*(?:\/|\s)\s*(\d{1,2}|\d{1,3}(?:\.\d{1,3}){3}))?$/);
    if (!m) return { erreur: "Format attendu : 192.168.10.0/24 (ou une adresse et un masque)." };
    const ip = ipVersInt(m[1]);
    if (ip === null) return { erreur: "Adresse IP invalide : chaque nombre doit aller de 0 à 255." };
    let c = cidrParDefaut;
    if (m[2] !== undefined) {
      c = m[2].includes(".") ? cidrDeMasque(m[2]) : +m[2];
      if (c === null || c > 32) return { erreur: "Masque invalide : utilise un préfixe de /0 à /32 ou un masque comme 255.255.255.0." };
    }
    return { ip, c };
  }
  function calculer(ip, c) {
    const m = masqueDe(c), reseau = (ip & m) >>> 0, broadcast = (reseau | (~m >>> 0)) >>> 0;
    let premiere, derniere, hotes;
    if (c === 32) { premiere = derniere = ip; hotes = 1; }
    else if (c === 31) { premiere = reseau; derniere = broadcast; hotes = 2; }
    else { premiere = reseau + 1; derniere = broadcast - 1; hotes = 2 ** (32 - c) - 2; }
    return { ip, c, m, wildcard: (~m) >>> 0, reseau, broadcast, premiere, derniere, hotes };
  }
  function typeIp(ip) {
    const a = ip >>> 24, b = (ip >>> 16) & 255;
    if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return "privée (RFC 1918)";
    if (a === 127) return "boucle locale";
    if (a === 169 && b === 254) return "lien local (APIPA)";
    if (a === 100 && b >= 64 && b <= 127) return "partagée (CGNAT)";
    if (a >= 224 && a <= 239) return "multicast";
    if (a >= 240) return "réservée";
    if (a === 0) return "réseau « ce réseau »";
    return "publique";
  }
  const classe = (ip) => { const a = ip >>> 24; return a < 128 ? "A" : a < 192 ? "B" : a < 224 ? "C" : a < 240 ? "D" : "E"; };
  const nombre = (n) => n.toLocaleString("fr-FR");

  const fenCalc = $("#calc-ip");
  if (fenCalc) {
    const entree = $("#calc-entree"), plage = $("#calc-plage"), affCidr = $("#calc-cidr"), erreur = $("#calc-erreur");
    const res = $(".calc-res", fenCalc), bin = $(".calc-bin", fenCalc), choixN = $("#calc-n"), corpsTable = $(".calc-table tbody", fenCalc);
    function binaire(n, c) {
      const b = n.toString(2).padStart(32, "0");
      let h = "";
      for (let i = 0; i < 32; i++) {
        if (i && i % 8 === 0) h += '<i class="pt">.</i>';
        h += `<i class="${i < c ? "r" : "h"}">${b[i]}</i>`;
      }
      return h;
    }
    function maj(depuisPlage) {
      if (depuisPlage) {
        const base = entree.value.split(/[\/\s]/)[0];
        entree.value = `${base}/${plage.value}`;
      }
      const a = analyser(entree.value, +plage.value);
      if (a.erreur) { erreur.textContent = a.erreur; erreur.hidden = false; entree.setAttribute("aria-invalid", "true"); return; }
      erreur.hidden = true; entree.removeAttribute("aria-invalid");
      const r = calculer(a.ip, a.c);
      plage.value = r.c; affCidr.textContent = r.c;
      plage.style.setProperty("--p", (r.c / 32 * 100).toFixed(1) + "%");
      const lignes = [
        ["Adresse réseau", `${intVersIp(r.reseau)}/${r.c}`],
        ["Masque", `${intVersIp(r.m)}`],
        ["Masque inverse", intVersIp(r.wildcard)],
        ["Broadcast", r.c >= 31 ? "aucun" : intVersIp(r.broadcast)],
        ["Première adresse", intVersIp(r.premiere)],
        ["Dernière adresse", intVersIp(r.derniere)],
        ["Hôtes utilisables", nombre(r.hotes)],
        ["Type", `${typeIp(r.ip)} · classe ${classe(r.ip)}`],
      ];
      res.innerHTML = lignes.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("");
      bin.innerHTML = `<p><span>Adresse</span><code>${binaire(r.ip, r.c)}</code></p><p><span>Masque</span><code>${binaire(r.m, r.c)}</code></p><p class="calc-legende"><i class="r">1</i> partie réseau (${r.c} bits) · <i class="h">0</i> partie hôte (${32 - r.c} bits)</p>`;
      // découpage en sous-réseaux
      const n = +choixN.value, k = Math.log2(n), nc = r.c + k;
      if (nc > 30) { corpsTable.innerHTML = `<tr><td colspan="3" class="calc-vide">Impossible : le masque deviendrait /${nc}, trop long pour garder des hôtes.</td></tr>`; return; }
      const taille = 2 ** (32 - nc);
      let h = "";
      for (let i = 0; i < n; i++) {
        const net = (r.reseau + i * taille) >>> 0, bc = (net + taille - 1) >>> 0;
        h += `<tr><td><code>${intVersIp(net)}/${nc}</code></td><td><code>${intVersIp(net + 1)} → ${intVersIp(bc - 1)}</code></td><td><code>${intVersIp(bc)}</code></td></tr>`;
      }
      corpsTable.innerHTML = h;
    }
    entree.addEventListener("input", () => maj(false));
    plage.addEventListener("input", () => maj(true));
    choixN.addEventListener("change", () => maj(false));
    $$("[data-preset]", fenCalc).forEach((b) => b.addEventListener("click", () => { entree.value = b.dataset.preset; maj(false); }));
    maj(false);

    // Commande du terminal : ipcalc 172.16.5.4/20
    OS.commande("ipcalc", (args) => {
      const a = analyser(args.join(" ") || "192.168.10.0/24", 24);
      if (a.erreur) return OS.ecrire(`ipcalc : ${esc(a.erreur)}`, "t-err");
      const r = calculer(a.ip, a.c);
      OS.ecrire(`Réseau      <b>${intVersIp(r.reseau)}/${r.c}</b>
Masque      ${intVersIp(r.m)}
Broadcast   ${r.c >= 31 ? "aucun" : intVersIp(r.broadcast)}
Hôtes       ${intVersIp(r.premiere)} → ${intVersIp(r.derniere)} <span class="t-ok">(${nombre(r.hotes)})</span>
Type        ${typeIp(r.ip)} · classe ${classe(r.ip)}
<span class="t-gris">→ tape <b>open calc</b> pour la calculatrice complète</span>`);
    });
  }

  /* =====================================================================
     Tickets (façon GLPI) : le ticket part par la messagerie du visiteur
     ===================================================================== */
  const fenTk = $("#tickets");
  if (fenTk) {
    const form = $(".tk-form", fenTk), ok = $(".tk-ok", fenTk), err = $(".tk-erreur", fenTk), listeTk = $(".tk-liste", fenTk), nbTk = $(".nb-tk", fenTk);
    let numero = 1043;
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const d = new FormData(form);
      const titre = String(d.get("titre") || "").trim();
      if (!titre) { err.hidden = false; form.elements.titre.focus(); return; }
      err.hidden = true;
      const num = numero++;
      const type = d.get("type"), urgence = d.get("urgence"), nom = String(d.get("nom") || "").trim(), ent = String(d.get("entreprise") || "").trim();
      const desc = String(d.get("desc") || "").trim();
      const sujet = `[Ticket #${num}] ${titre}`;
      const corps = `Type : ${type}\nUrgence : ${urgence}\nDemandeur : ${nom || "non précisé"}${ent ? ` (${ent})` : ""}\n\n${desc || "(pas de description)"}\n\n— Ticket créé depuis AhmedOS, le portfolio d'Ahmed Bouziani`;
      location.href = `mailto:${MAIL}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}`;
      const li = document.createElement("li");
      li.innerHTML = `<span class="tk-num">#${num}</span><div><b>${esc(titre)}</b><small>${esc(type)} · urgence ${esc(String(urgence).toLowerCase())} · envoyé par ta messagerie</small></div><span class="tk-statut nouveau">Nouveau</span>`;
      listeTk.prepend(li);
      nbTk.textContent = listeTk.children.length;
      $(".tk-ok-num", ok).textContent = `Ticket #${num} créé`;
      form.hidden = true;
      ok.hidden = false;
      OS.notifier({ titre: `Ticket #${num} créé`, texte: "Ta messagerie s’ouvre : il ne reste qu’à envoyer le message." });
    });
    $("[data-tk=encore]", fenTk).addEventListener("click", () => { form.reset(); ok.hidden = true; form.hidden = false; form.elements.titre.focus(); });
  }

  /* =====================================================================
     Démineur
     ===================================================================== */
  const fenDm = $("#demineur");
  if (fenDm) {
    const NIVEAUX = { debutant: { l: 9, h: 9, m: 10 }, moyen: { l: 13, h: 13, m: 28 } };
    const grille = $(".dm-grille", fenDm), visage = $(".dm-visage", fenDm), affMines = $("#dm-mines"), affTemps = $("#dm-temps"), boutonDrapeau = $(".dm-drapeau", fenDm);
    let niv = NIVEAUX.debutant, cases = [], commence = false, fini = false, drapeaux = 0, ouvertes = 0, t0 = 0, minuteur = 0, modeDrapeau = false;
    const trois = (n) => (n < 0 ? "-" + String(Math.min(99, -n)).padStart(2, "0") : String(Math.min(999, n)).padStart(3, "0"));
    const voisins = (i) => {
      const x = i % niv.l, y = Math.floor(i / niv.l), v = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < niv.l && ny < niv.h) v.push(ny * niv.l + nx);
      }
      return v;
    };
    function nouvellePartie() {
      clearInterval(minuteur);
      commence = false; fini = false; drapeaux = 0; ouvertes = 0;
      cases = Array.from({ length: niv.l * niv.h }, () => ({ mine: false, n: 0, ouverte: false, drapeau: false }));
      grille.style.setProperty("--cols", niv.l);
      grille.innerHTML = cases.map((_, i) => `<button type="button" class="dm-case" data-i="${i}" aria-label="case masquée"></button>`).join("");
      visage.textContent = "🙂";
      affMines.textContent = trois(niv.m);
      affTemps.textContent = "000";
    }
    function placerMines(sauf) {
      const interdit = new Set([sauf, ...voisins(sauf)]);
      let n = 0;
      while (n < niv.m) {
        const i = Math.floor(Math.random() * cases.length);
        if (cases[i].mine || interdit.has(i)) continue;
        cases[i].mine = true; n++;
      }
      cases.forEach((c, i) => { c.n = voisins(i).filter((j) => cases[j].mine).length; });
    }
    function peindre(i) {
      const c = cases[i], b = grille.children[i];
      b.className = "dm-case" + (c.ouverte ? " ouverte" : "") + (c.drapeau ? " drapeau" : "") + (c.ouverte && c.n && !c.mine ? " n" + c.n : "");
      b.textContent = c.drapeau && !c.ouverte ? "🚩" : c.ouverte ? (c.mine ? "💣" : c.n || "") : "";
      b.setAttribute("aria-label", c.drapeau && !c.ouverte ? "drapeau" : c.ouverte ? (c.mine ? "mine" : c.n ? `${c.n} mines autour` : "vide") : "case masquée");
    }
    function ouvrirCase(i) {
      const pile = [i];
      while (pile.length) {
        const j = pile.pop(), c = cases[j];
        if (c.ouverte || c.drapeau) continue;
        c.ouverte = true; ouvertes++;
        peindre(j);
        if (!c.mine && c.n === 0) voisins(j).forEach((k) => { if (!cases[k].ouverte) pile.push(k); });
      }
    }
    function perdu(i) {
      fini = true; clearInterval(minuteur);
      visage.textContent = "😵";
      cases.forEach((c, j) => { if (c.mine) { c.ouverte = true; peindre(j); } });
      grille.children[i].classList.add("boum");
      if (!OS.reduit) grille.animate([{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "translateX(-3px)" }, { transform: "none" }], { duration: 360 });
    }
    function verifierVictoire() {
      if (ouvertes !== cases.length - niv.m) return;
      fini = true; clearInterval(minuteur);
      visage.textContent = "😎";
      cases.forEach((c, j) => { if (c.mine && !c.drapeau) { c.drapeau = true; peindre(j); } });
      affMines.textContent = "000";
      const t = Math.floor((performance.now() - t0) / 1000);
      OS.notifier({ titre: "Démineur gagné !", texte: `Grille terminée en ${t} s. Un vrai sang-froid d’admin réseau 😎` });
    }
    function jouer(i) {
      if (fini) return;
      const c = cases[i];
      if (modeDrapeau && !c.ouverte) return basculerDrapeau(i);
      if (c.drapeau) return;
      if (!commence) {
        placerMines(i); commence = true; t0 = performance.now();
        minuteur = setInterval(() => { affTemps.textContent = trois(Math.floor((performance.now() - t0) / 1000)); }, 250);
      }
      if (c.ouverte) { // ouverture rapide autour d'un chiffre
        if (!c.n) return;
        const autour = voisins(i);
        if (autour.filter((j) => cases[j].drapeau).length !== c.n) return;
        for (const j of autour) {
          if (cases[j].drapeau || cases[j].ouverte) continue;
          if (cases[j].mine) { cases[j].ouverte = true; peindre(j); return perdu(j); }
          ouvrirCase(j);
        }
        return verifierVictoire();
      }
      if (c.mine) { c.ouverte = true; peindre(i); return perdu(i); }
      ouvrirCase(i);
      verifierVictoire();
    }
    function basculerDrapeau(i) {
      const c = cases[i];
      if (fini || c.ouverte) return;
      c.drapeau = !c.drapeau;
      drapeaux += c.drapeau ? 1 : -1;
      affMines.textContent = trois(niv.m - drapeaux);
      peindre(i);
    }
    grille.addEventListener("click", (e) => { const b = e.target.closest(".dm-case"); if (b) jouer(+b.dataset.i); });
    grille.addEventListener("contextmenu", (e) => { const b = e.target.closest(".dm-case"); if (!b) return; e.preventDefault(); basculerDrapeau(+b.dataset.i); });
    grille.addEventListener("keydown", (e) => {
      const b = e.target.closest(".dm-case");
      if (!b) return;
      const i = +b.dataset.i, x = i % niv.l, y = Math.floor(i / niv.l);
      if (e.key === "f" || e.key === "F") { e.preventDefault(); basculerDrapeau(i); return; }
      const dep = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (dep) {
        e.preventDefault();
        const nx = Math.max(0, Math.min(niv.l - 1, x + dep[0])), ny = Math.max(0, Math.min(niv.h - 1, y + dep[1]));
        grille.children[ny * niv.l + nx].focus();
      }
    });
    grille.addEventListener("pointerdown", (e) => { if (!fini && e.button === 0 && e.target.closest(".dm-case:not(.ouverte)")) visage.textContent = "😮"; });
    addEventListener("pointerup", () => { if (!fini && visage.textContent === "😮") visage.textContent = "🙂"; });
    visage.addEventListener("click", nouvellePartie);
    $$("[data-niveau]", fenDm).forEach((b) => b.addEventListener("click", () => {
      niv = NIVEAUX[b.dataset.niveau];
      $$("[data-niveau]", fenDm).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      nouvellePartie();
    }));
    boutonDrapeau.addEventListener("click", () => { modeDrapeau = !modeDrapeau; boutonDrapeau.setAttribute("aria-pressed", String(modeDrapeau)); });
    nouvellePartie();
  }
})();
