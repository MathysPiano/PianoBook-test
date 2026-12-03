# PianoBook — service de partage de chants

Ce dossier contient le Worker qui stocke les chants partagés dans un bucket Cloudflare R2.

## Fonctionnement
- POST /api/share : reçoit un export PianoBook, crée un identifiant aléatoire et stocke le JSON.
- GET /api/share/<identifiant> : renvoie le chant pour import.
- Aucun compte destinataire n'est nécessaire.
- Les objets n'ont pas de date d'expiration. Ils restent stockés jusqu'à suppression manuelle.
- La taille maximale d'un partage est limitée à 8 Mo.

## Configuration à effectuer par un adulte responsable
1. Créer/configurer un compte Cloudflare conformément à ses conditions d'âge et de service.
2. Créer un bucket R2 nommé `pianobook-shares`.
3. Déployer `worker.js` comme Worker.
4. Ajouter un binding R2 nommé `PIANOBOOK_SHARES` vers le bucket `pianobook-shares`.
5. Ajouter un domaine/URL Worker HTTPS et le conserver pour la configuration de l'application.

Ne jamais mettre de clé API, mot de passe ou secret dans le dépôt GitHub ni dans une conversation.
Ne pas activer d'offre payante. R2 a un quota gratuit, mais le dépassement peut être facturé : surveiller l'utilisation et configurer les contrôles de dépenses disponibles. Les liens sont publics pour toute personne qui les reçoit ou à qui ils sont transférés.

## Intégration dans l'application
L'interface PianoBook-Test ne doit être connectée à ce Worker qu'après son déploiement et la vérification de son URL HTTPS. Remplacer alors le partage fichier par un POST vers /api/share et importer le JSON renvoyé par GET /api/share/<identifiant>.
