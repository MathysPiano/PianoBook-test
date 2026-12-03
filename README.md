# PianoBook

Application web progressive pour iPhone, avec catalogue local sauvegardé sur l'appareil.

## Mise en ligne pour l'ajouter à l'écran d'accueil
Publier les fichiers `index.html`, `manifest.json`, `sw.js` et `icon.svg` sur un hébergement HTTPS statique (par exemple GitHub Pages ou Netlify). Ouvrir ensuite l'URL dans Safari sur l'iPhone, toucher Partager → Sur l'écran d'accueil → Ajouter.

Les données sont stockées dans le navigateur de l'appareil (localStorage). Elles ne se synchronisent pas automatiquement entre appareils. Exporter une copie ou ajouter une fonction d'export avant usage intensif est recommandé.
