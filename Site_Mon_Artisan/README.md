# Site Mon Artisan

## Prévisualisation locale

Depuis la racine du dépôt :

```sh
php -S 127.0.0.1:8098 -t Site_Mon_Artisan
```

Ouvrir ensuite `http://127.0.0.1:8098/`. Arrêter le serveur avec `Ctrl+C` dans son terminal.

## Recherche en direct

Le formulaire appelle la Cloud Function callable `searchPublicArtisans` dans le projet Firebase `mon-artisan-6eccb`. La fonction doit être déployée avant que les résultats Firestore apparaissent :

```sh
firebase deploy --only functions:searchPublicArtisans --project mon-artisan-6eccb
```

La réponse ne contient que les informations publiques nécessaires à la fiche (nom, métier, ville/quartier, photo de profil, expérience, avis et statut de vérification). Les coordonnées privées, l’identifiant du compte, la position GPS précise et les données financières ne sont pas retournés.

Tailwind CSS, les polices et Font Awesome sont chargés par CDN. Pour une mise en production, compiler Tailwind en CSS statique.
