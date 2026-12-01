# AhmedOS · Portfolio BTS SIO SISR

Portfolio d'Ahmed Bouziani présenté comme un système d'exploitation : démarrage animé, bureau, fenêtres déplaçables, dock, menus, notifications et terminal interactif.

## Ce qu'on peut faire

- **Bureau** : cliquer sur une icône ou dans le dock ouvre l'application (Profil, Parcours, Compétences, Réalisations, Stages, Veille, Contact).
- **Fenêtres** : déplacer par la barre de titre, réduire dans le dock, agrandir (double-clic sur la barre), fermer avec `Échap`.
- **Terminal** : `help`, `neofetch`, `open competences`, `ping srv-ad`, `ping stage`, `ipconfig`, `traceroute`, `nmap`, `sudo embauche-moi`…
- **Visite guidée** : bouton « Lancer la visite » (ou menu Aide).
- **Version document** : menu AhmedOS → « Version document », ou l'adresse `index.html?doc` (tout le contenu sur une seule page, pratique pour le jury et l'impression).
- **Liens directs** : `index.html#competences`, `#parcours`, `#contact`… ouvrent directement la fenêtre.
- **Revoir le démarrage** : menu AhmedOS → « Redémarrer… » ou `index.html?boot`.
- Sur téléphone, le bureau devient un écran d'accueil et chaque application s'ouvre en plein écran.

## Fichiers

- `index.html` : contenu et fenêtres
- `style.css` : direction artistique (néo-brutalisme rétro)
- `os.js` : démarrage, gestion des fenêtres, dock, menus, terminal, visite guidée
- logos SVG et PDF (CV, fiche métier) à la racine

## Publier avec GitHub Pages

Le site ne nécessite ni compilation ni dépendances. Dans **Settings → Pages**, choisir **Deploy from a branch**, la branche `main` et le dossier `/ (root)`. Seules les polices viennent de Google Fonts.
