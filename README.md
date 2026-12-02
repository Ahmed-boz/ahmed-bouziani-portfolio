# AhmedOS · Portfolio BTS SIO SISR

Portfolio d'Ahmed Bouziani présenté comme un système d'exploitation : démarrage animé, bureau, fenêtres déplaçables, dock, menus, notifications et terminal interactif.

## Ce qu'on peut faire

- **Bureau** : cliquer sur une icône ou dans le dock ouvre l'application (Profil, Parcours, Compétences, Réalisations, Stages, Veille, Contact).
- **Fenêtres** : déplacer par la barre de titre, réduire dans le dock, agrandir (double-clic sur la barre), fermer avec `Échap`.
- **Terminal** : `help`, `neofetch`, `open competences`, `ping srv-ad`, `ping stage`, `ipconfig`, `traceroute`, `nmap`, `sudo embauche-moi`…
- **NetLab** : mini simulateur réseau inspiré de Packet Tracer. On ajoute des PC, serveurs, switchs et routeurs, on les câble, on configure l'adressage IP, puis `ping`, `tracert`, `ipconfig` et `arp -a` dans l'invite de commandes d'un PC. Les échanges ARP et ICMP sont animés et chaque échec est expliqué. Trois défis : premier réseau, deux réseaux avec un routeur, trouver la panne.
- **Autres apps** : Photos (galerie), Calculatrice IP (commande `ipcalc` aussi), Tickets façon GLPI, Démineur.
- **Bureau** : les icônes se déplacent (alignées sur une grille, position mémorisée) et se sélectionnent à plusieurs au lasso ou avec Ctrl/Cmd + clic, comme sur Windows. Menu Affichage → « Réorganiser les icônes » pour revenir à la disposition d'origine.
- **Visite guidée** : bouton « Lancer la visite » (ou menu Aide).
- **Version document** : menu AhmedOS → « Version document », ou l'adresse `index.html?doc` (tout le contenu sur une seule page, pratique pour le jury et l'impression).
- **Liens directs** : `index.html#competences`, `#parcours`, `#contact`… ouvrent directement la fenêtre.
- **Revoir le démarrage** : menu AhmedOS → « Redémarrer… » ou `index.html?boot`.
- Sur téléphone, le bureau devient un écran d'accueil et chaque application s'ouvre en plein écran.

## Fichiers

- `index.html` : contenu et fenêtres
- `style.css` : direction artistique (néo-brutalisme rétro)
- `os.js` : démarrage, gestion des fenêtres, icônes du bureau, dock, menus, terminal, visite guidée
- `apps.js` : Photos, Calculatrice IP, Tickets, Démineur
- `netlab.js` : le simulateur réseau NetLab
- `galerie/` : images de l'app Photos
- logos SVG et PDF (CV, fiche métier) à la racine

## Publier avec GitHub Pages

Le site ne nécessite ni compilation ni dépendances. Dans **Settings → Pages**, choisir **Deploy from a branch**, la branche `main` et le dossier `/ (root)`. Seules les polices viennent de Google Fonts.
