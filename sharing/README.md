# PianoBook — service de partage de chants

Ce dossier contient le Worker de partage, prévu pour être hébergé par Cloudflare Workers et stocker les données dans R2.

## Fonctionnement prévu
- POST /api/share : reçoit un export PianoBook, valide les champs et crée un identifiant aléatoire.
- GET /api/share/<identifiant> : renvoie le chant uniquement tant que le lien n'a pas expiré.
- Les liens expirent strictement après 30 jours côté Worker. R2 reçoit aussi une date d'expiration.
- Taille maximale d'une requête : 8 Mio.
- Limites applicatives prévues : 20 partages par jour et 500 partages cumulés.
- Si la protection KV manque ou est indisponible, la création de partage est refusée (fail closed).

## Bindings nécessaires
1. R2 bucket binding nommé `PIANOBOOK_SHARES`, vers le bucket dédié `pianobook-shares`.
2. Workers KV namespace binding nommé `PIANOBOOK_LIMITS`, utilisé pour les compteurs.

Le Worker refuse les créations si le binding KV n'est pas configuré. Les compteurs KV sont des garde-fous applicatifs, pas un compteur de facturation exact ni une garantie contre les dépassements : les écritures concurrentes peuvent entraîner un léger dépassement des limites. Ils ne remplacent pas le suivi de facturation Cloudflare.

## Mise en service — à effectuer par un adulte responsable
1. Vérifier les conditions d'âge et de facturation Cloudflare.
2. Créer le bucket R2 privé `pianobook-shares`.
3. Créer un namespace Workers KV.
4. Déployer `worker.js` comme Worker.
5. Ajouter les deux bindings avec les noms exacts ci-dessus.
6. Configurer une règle de cycle de vie R2 supprimant les objets après 30 jours.
7. Configurer des alertes de consommation disponibles dans le tableau de bord.
8. Tester avec des données fictives avant de connecter l'application.

Ne jamais mettre de clé API, mot de passe, code de connexion ou secret dans le dépôt GitHub ou une conversation.

## Limites et coûts
Les quotas gratuits R2/Workers/KV et les conditions tarifaires peuvent évoluer. Les alertes ne bloquent pas les consommations. Les limites de ce Worker réduisent certains usages, mais ne garantissent pas une facture maximale de 0 € : elles ne constituent pas une protection complète contre les abus, les appels concurrents, ni la facturation d'autres ressources Cloudflare. Ne pas activer le service tant que l'adulte responsable n'a pas vérifié les tarifs, les moyens de paiement et les protections de facturation.

Les liens sont accessibles à toute personne qui les reçoit ou à qui ils sont transférés. Ne partager que des chants ne contenant pas d'informations personnelles.

## Intégration dans l'application
L'interface PianoBook-Test n'est pas encore connectée à ce Worker. Ne pas remplacer le partage fichier tant que le Worker n'est pas déployé, que ses bindings ne sont pas configurés et que les tests n'ont pas réussi.
