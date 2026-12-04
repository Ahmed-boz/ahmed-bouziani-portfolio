/* AhmedOS : Radar, la veille sécurité en direct.
   Les bulletins du CERT-FR (ANSSI) sont récupérés toutes les 6 h par GitHub Actions
   (veille/certfr.py) et publiés sur la branche « veille-donnees ». */
(() => {
  "use strict";
  const OS = window.AhmedOS;
  const fen = document.getElementById("radar");
  if (!OS || !fen) return;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const html = document.documentElement;

  const SOURCES = [
    "https://raw.githubusercontent.com/Ahmed-boz/ahmed-bouziani-portfolio/veille-donnees/certfr.json",
    "veille/certfr.json", // copie de secours livrée avec le site
  ];
  const TOUR = 4; // durée d'un tour de balayage (s), comme dans le CSS

  // Outils de ma formation : un bulletin qui en parle est marqué « Mon labo »
  const LABO = [
    { nom: "Windows", re: /\bWindows\b/i, pourquoi: "mes postes Windows 11 et Windows Server" },
    { nom: "Active Directory", re: /Active Directory/i, pourquoi: "mon domaine Active Directory" },
    { nom: "Debian", re: /Debian/i, pourquoi: "mes serveurs Debian" },
    { nom: "Ubuntu", re: /Ubuntu/i, pourquoi: "mes machines Ubuntu" },
    { nom: "Cisco", re: /Cisco/i, pourquoi: "les équipements Cisco (IOS) de mes TP réseau" },
    { nom: "Apache", re: /Apache HTTP|\bhttpd\b/i, pourquoi: "mon serveur web Apache" },
    { nom: "MariaDB", re: /MariaDB|MySQL/i, pourquoi: "mes bases de données MariaDB" },
    { nom: "PHP", re: /\bPHP\b/, pourquoi: "les applications web en PHP (ma collection « Zoom sur la faille PHP »)" },
    { nom: "GLPI", re: /GLPI/i, pourquoi: "la gestion de parc et le support avec GLPI" },
    { nom: "OCS Inventory", re: /OCS ?Inventory/i, pourquoi: "l’inventaire du parc avec OCS Inventory" },
    { nom: "VirtualBox", re: /VirtualBox/i, pourquoi: "mes machines virtuelles VirtualBox" },
    { nom: "PowerShell", re: /PowerShell/i, pourquoi: "mes scripts PowerShell" },
    { nom: "OpenSSH", re: /OpenSSH/i, pourquoi: "l’administration à distance de mes serveurs Linux en SSH" },
  ];
  // Impacts annoncés dans le résumé du bulletin (du plus grave au moins grave)
  const IMPACTS = [
    { nom: "Code à distance", re: /ex[ée]cution de code (arbitraire )?à distance|ex[ée]cuter du code arbitraire à distance/i, g: 3 },
    { nom: "Élévation de privilèges", re: /[ée]l[ée]vation de privil[èe]ges/i, g: 2 },
    { nom: "Contournement", re: /contournement de la politique|contourner l.authentification/i, g: 2 },
    { nom: "Exécution de code", re: /ex[ée]cution de code arbitraire(?! à distance)/i, g: 2 },
    { nom: "Déni de service", re: /d[ée]ni de service/i, g: 1 },
    { nom: "Fuite de données", re: /atteinte à la confidentialit/i, g: 1 },
    { nom: "Intégrité", re: /atteinte à l.int[ée]grit/i, g: 1 },
    { nom: "Injection (XSS)", re: /XSS|injection de code indirecte/i, g: 1 },
  ];
  const TYPES = { alerte: "Alerte", avis: "Avis", actualite: "Bulletin" };
  const COULEURS = { alerte: "#FF5A5A", avis: "var(--jaune)", actualite: "var(--cyan)" };

  const liste = $(".rd-liste", fen), vide = $(".rd-vide", fen), etat = $(".rd-etat", fen);
  const champ = $(".rd-cherche input", fen), points = $(".rd-points", fen);
  let elements = [], filtre = "tout", majDonnees = null;

  /* ---------- Dates ---------- */
  const jour = (iso) => { const [a, m, j] = iso.split("-").map(Number); return new Date(a, m - 1, j); };
  const aujourdhui = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const age = (iso) => Math.round((aujourdhui() - jour(iso)) / 864e5);
  function quand(iso) {
    const n = age(iso);
    if (n <= 0) return "aujourd’hui";
    if (n === 1) return "hier";
    if (n < 7) return `il y a ${n} j`;
    return jour(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: n > 300 ? "numeric" : undefined });
  }
  function depuis(date) {
    const min = Math.max(0, Math.round((Date.now() - date) / 6e4));
    if (min < 2) return "à l’instant";
    if (min < 60) return `il y a ${min} min`;
    const h = Math.round(min / 60);
    if (h < 48) return `il y a ${h} h`;
    return `le ${date.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`;
  }

  /* ---------- Analyse d'un bulletin ---------- */
  function analyser(e) {
    const labo = e.type === "actualite" ? [] : LABO.filter((t) => t.re.test(e.titre));
    let impacts = IMPACTS.filter((i) => i.re.test(e.resume));
    if (impacts.some((i) => i.nom === "Code à distance")) impacts = impacts.filter((i) => i.nom !== "Exécution de code");
    const titre = e.type === "actualite" ? `Bulletin de la semaine n° ${+(e.id.match(/(\d+)$/) || [0, 0])[1]}` : e.titre;
    const gravite = e.type === "alerte" ? 3 : Math.max(0, ...impacts.map((i) => i.g));
    return { ...e, titre, labo, impacts, gravite };
  }

  /* ---------- Affichage ---------- */
  function ligne(e, i) {
    const puces = e.labo.map((t) => `<i class="p-labo">★ ${esc(t.nom)}</i>`).concat(e.impacts.slice(0, 2).map((x) => `<i class="p-impact g${x.g}">${esc(x.nom)}</i>`)).join("");
    const pourquoi = e.labo.length ? `<p class="bul-pourquoi"><b>★ Pourquoi ça me concerne :</b> ${esc(e.labo.map((t) => t.pourquoi).join(", "))}.</p>` : "";
    return `<li class="bul" data-type="${e.type}" data-id="${esc(e.id)}" style="--s:${COULEURS[e.type]}; --n:${Math.min(i, 14)}">
      <button class="bul-tete" type="button" aria-expanded="false">
        <span class="bul-meta"><span class="bul-type">${TYPES[e.type]}</span>${e.maj ? '<span class="bul-maj">MàJ</span>' : ""}<span class="bul-ref">${esc(e.id)}</span><span class="bul-date">${quand(e.date)}</span></span>
        <b class="bul-titre">${esc(e.titre)}</b>
        ${puces ? `<span class="bul-puces">${puces}</span>` : ""}
      </button>
      <div class="bul-detail" hidden>
        <p>${esc(e.resume)}</p>${pourquoi}
        <a class="bul-lien" href="${esc(e.lien)}" target="_blank" rel="noopener noreferrer">Lire le bulletin sur cert.cyber.gouv.fr ↗</a>
      </div>
    </li>`;
  }
  const garde = (e) => {
    if (filtre === "labo" && !e.labo.length) return false;
    if (filtre !== "tout" && filtre !== "labo" && e.type !== filtre) return false;
    const q = champ.value.trim().toLowerCase();
    return !q || (e.titre + " " + e.id + " " + e.resume).toLowerCase().includes(q);
  };
  function afficherListe() {
    const choix = elements.filter(garde);
    liste.innerHTML = choix.map(ligne).join("");
    vide.hidden = choix.length > 0;
  }
  function compter() {
    const n = { tout: elements.length, alerte: 0, avis: 0, actualite: 0, labo: 0 };
    elements.forEach((e) => { n[e.type]++; if (e.labo.length) n.labo++; });
    $$(".rd-filtres button", fen).forEach((b) => { $("span", b).textContent = n[b.dataset.filtre]; });
    const valeurs = {
      alertes: n.alerte,
      semaine: elements.filter((e) => e.type === "avis" && age(e.date) < 7).length,
      labo: n.labo,
    };
    $$("[data-cpt]", fen).forEach((b) => animerNombre(b, valeurs[b.dataset.cpt]));
    return valeurs;
  }
  function animerNombre(el, cible) {
    if (OS.reduit) { el.textContent = cible; return; }
    const t0 = performance.now(), duree = 900;
    const pas = (t) => {
      const k = Math.min(1, (t - t0) / duree);
      el.textContent = Math.round(cible * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(pas);
    };
    requestAnimationFrame(pas);
  }
  // Les points du radar : les bulletins récents (les plus récents près du centre).
  // Chaque point s'allume quand le balayage passe dessus.
  function dessinerRadar() {
    const recents = elements.filter((e) => e.type !== "actualite").slice(0, 16);
    points.innerHTML = recents.map((e, i) => {
      let h = 0;
      for (const c of e.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      const a = (i * 137.5 + (h % 23)) % 360; // angle d'or : points bien répartis
      const r = 12 + i / Math.max(1, recents.length - 1) * 30 + (h % 5);
      const x = 50 + r * Math.sin(a * Math.PI / 180), y = 50 - r * Math.cos(a * Math.PI / 180);
      const cls = e.type === "alerte" ? "alerte" : e.labo.length ? "labo" : "";
      return `<i class="rd-point ${cls}" style="left:${x.toFixed(1)}%; top:${y.toFixed(1)}%; animation-delay:${(a / 360 * TOUR - TOUR).toFixed(2)}s"></i>`;
    }).join("");
  }
  function majEtat() {
    if (!majDonnees) return;
    const vieux = Date.now() - majDonnees > 36 * 36e5;
    etat.classList.toggle("ancien", vieux);
    $("span", etat).innerHTML = `${vieux ? "Dernière synchro" : "Synchronisé"} ${depuis(majDonnees)} · <span class="rd-gris">actualisé toutes les 6 h par GitHub Actions</span>`;
  }

  /* ---------- Interactions ---------- */
  $(".rd-filtres", fen).addEventListener("click", (e) => {
    const b = e.target.closest("button[data-filtre]");
    if (!b) return;
    filtre = b.dataset.filtre;
    $$(".rd-filtres button", fen).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    afficherListe();
  });
  champ.addEventListener("input", afficherListe);
  liste.addEventListener("click", (e) => {
    const t = e.target.closest(".bul-tete");
    if (!t) return;
    const ouvert = t.getAttribute("aria-expanded") === "true";
    t.setAttribute("aria-expanded", String(!ouvert));
    t.nextElementSibling.hidden = ouvert;
  });

  /* ---------- Chargement ---------- */
  async function charger() {
    for (const url of SOURCES) {
      try {
        const r = await fetch(url, { cache: "no-cache" });
        if (!r.ok) continue;
        const d = await r.json();
        if (Array.isArray(d.elements) && d.elements.length) return d;
      } catch (e) { /* source suivante */ }
    }
    return null;
  }
  charger().then((d) => {
    if (!d) {
      etat.classList.add("ancien");
      $("span", etat).textContent = "Flux indisponible pour le moment.";
      vide.hidden = false;
      vide.innerHTML = 'Les bulletins n’ont pas pu être chargés. Ils restent consultables sur <a href="https://www.cert.cyber.gouv.fr/" target="_blank" rel="noopener noreferrer">cert.cyber.gouv.fr</a>.';
      return;
    }
    elements = d.elements.map(analyser);
    majDonnees = new Date(d.maj);
    afficherListe();
    const v = compter();
    dessinerRadar();
    majEtat();
    setInterval(majEtat, 60e3);

    // Bandeau de l'app Veille
    const resume = document.getElementById("vd-resume");
    if (resume) resume.textContent = `${v.alertes} alertes en cours, ${v.semaine} avis cette semaine, dont ${v.labo} qui touchent mon labo.`;

    // Pastille sur l'icône : bulletins « Mon labo » de la semaine
    const nouveaux = elements.filter((e) => e.labo.length && age(e.date) < 7);
    if (nouveaux.length) {
      $$('[data-ouvrir="radar"]').filter((b) => b.matches(".ic, .dock .app")).forEach((b) => {
        const p = document.createElement("span");
        p.className = "pastille";
        p.textContent = nouveaux.length;
        p.setAttribute("aria-label", `${nouveaux.length} nouveaux bulletins qui touchent mon labo`);
        b.appendChild(p);
      });
    }

    // Notification au démarrage (une fois par visite)
    let deja = false;
    try { deja = !!sessionStorage.getItem("ahmedos-radar"); sessionStorage.setItem("ahmedos-radar", "1"); } catch (e) { /* stockage indisponible */ }
    const cible = nouveaux[0] || elements.find((e) => e.type === "alerte" && age(e.date) < 7);
    if (cible && !deja && !html.classList.contains("vue-doc")) {
      const lancer = () => OS.notifier({
        titre: cible.labo.length ? `Radar · ★ ${cible.labo[0].nom}` : "Radar · Alerte CERT-FR",
        texte: `${cible.titre}${cible.labo.length ? " : ça touche mon labo." : ""}`,
        ico: "!", couleur: "#FF5A5A",
        action: () => { OS.ouvrir("radar"); ouvrirBulletin(cible.id); },
      });
      const attendrePret = () => (html.classList.contains("pret") ? setTimeout(lancer, OS.reduit ? 0 : 12000) : setTimeout(attendrePret, 400));
      attendrePret();
    }
  });
  function ouvrirBulletin(id) {
    const li = $(`.bul[data-id="${CSS.escape(id)}"]`, liste);
    if (!li) return;
    const t = $(".bul-tete", li);
    t.setAttribute("aria-expanded", "true");
    t.nextElementSibling.hidden = false;
    setTimeout(() => li.scrollIntoView({ block: "center", behavior: OS.reduit ? "auto" : "smooth" }), 200);
  }

  /* ---------- Terminal : veille ---------- */
  const commande = async (args) => {
    if (!elements.length) return OS.ecrire("veille : flux du CERT-FR pas encore chargé, réessaie dans un instant.", "t-err");
    const n = Math.min(12, Math.max(1, parseInt(args && args[0], 10) || 6));
    const tag = { alerte: '<span class="t-err">ALERTE</span>', avis: '<span class="t-info">AVIS  </span>', actualite: '<span class="t-cmd">BULL. </span>' };
    OS.ecrire(`<b>Veille CERT-FR</b> <span class="t-gris">· ${majDonnees ? "synchro " + esc(depuis(majDonnees)) : ""}</span>`);
    elements.slice(0, n).forEach((e) => {
      OS.ecrire(`${tag[e.type]} <span class="t-gris">${esc(e.date.slice(8, 10) + "/" + e.date.slice(5, 7))}</span>  ${esc(e.titre)}${e.labo.length ? ` <span class="t-ok">★ ${esc(e.labo.map((t) => t.nom).join(", "))}</span>` : ""}`);
    });
    OS.ecrire('<span class="t-gris">→ tout le détail dans l’app Radar (open radar) · veille 12 pour en voir plus</span>');
  };
  OS.commande("veille", commande);
  OS.commande("cert", commande);
})();
