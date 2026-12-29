# Mon Artisan — PWA test pour iPhone

Version **web installable** de Mon Artisan, en secours pour les testeurs iPhone
(celle/celui qui n'a pas encore l'application iOS). C'est **la même application
côté parcours client** — accueil, catégories, recherche d'artisans, fiche
artisan, demande/commande, messages, favoris, notifications, profil — mais
en version web, installable sur l'écran d'accueil via Safari, comme une app.

> Branche : `main`. Ce dossier est autonome : aucun build nécessaire.

## Ce qu'elle contient

| Fichier | Rôle |
|---|---|
| `index.html` | Coquille de l'application (SPA légère, aucun framework) |
| `manifest.webmanifest` | Nom, couleurs et icônes pour l'installation sur l'écran d'accueil |
| `sw.js` | Service worker : mise en cache, fonctionnement hors-ligne |
| `offline.html` | Page affichée sans connexion |
| `css/styles.css` | Design mobile repris de la charte Flutter (#1A3C6E / #C0392B) |
| `js/data.js` | Catégories, métiers et villes réels de l'app + artisans d'exemple |
| `js/config.js` | Configuration (branchement backend ultérieur) |
| `js/app.js` | Écrans et navigation de la version test |
| `icons/` | Icônes générées depuis `assets/images/app_icon.png` de l'app |

Les 13 catégories, les 163 métiers et les 77 villes/quartiers sont repris
**directement** de `lib/core/constants/metiers_data.dart` et
`lib/core/constants/villes_benin.dart` : on parcourt exactement la même
classification que dans l'app mobile.

## Mode « test » actuel (important)

La configuration Firebase n'est pas dans le dépôt (les fichiers natifs
`google-services.json` / `GoogleService-Info.plist` ne sont pas versionnés),
donc cette PWA tourne pour l'instant en **démonstration sur l'appareil** :

- les artisans affichés sont des **exemples réalistes** (données de test) ;
- commandes, favoris, messages, avis et profil sont conservés dans le
  navigateur du testeur (localStorage), **rien n'est envoyé à un artisan réel** ;
- la connexion de test accepte e-mail + mot de passe (≥ 6 caractères) ou le
  code SMS de démonstration affiché à l'écran ;
- le parcours complet peut être testé, y compris l'avancement d'une commande
  (boîte « Simulation » sur la fiche commande) et la notation de l'artisan.

Pour la connecter ensuite aux vraies données (même backend que Flutter :
Firebase Auth + Firestore), créer une *Web app* dans la console Firebase,
renseigner `firebase` dans `js/config.js`, puis adapter la couche données
de `js/app.js`. Les écrans et les parcours ne changent pas.

## Tester en local

```bash
cd pwa
python3 -m http.server 8000
# puis ouvrir http://localhost:8000 sur l'ordinateur,
# et http://<IP-de-l'ordinateur>:8000 sur l'iPhone (même réseau Wi-Fi)
```

Le service worker et l'installation exigent **HTTPS** (ou localhost) :
en test sur iPhone via l'IP locale, la PWA fonctionne, mais le bouton
d'installation du navigateur peut être limité — utiliser l'URL HTTPS
publique ci-dessous pour le vrai test d'installation.

## Publier (GitHub Pages)

Un workflow `.github/workflows/deploy-pwa.yml` est fourni à la racine du
dépôt. Pour activer la publication :

1. GitHub → dépôt → **Settings → Pages** → *Build and deployment* →
   **Source : GitHub Actions**.
2. La PWA est alors en ligne à l'adresse du dépôt, par exemple :
   `https://jean13-png.github.io/mon-artisan/`

Alternative à tout moment : héberger ce dossier `pwa/` tel quel sur
n'importe quel hébergeur statique en HTTPS (Netlify, Vercel, VPS Hostinger,
domaine du projet…). Aucune étape de build.

## Installation sur iPhone (message pour les testeurs)

1. Ouvrir le lien de la PWA dans **Safari** sur l'iPhone.
2. Touchez **Partager** (le bouton ⬆️ en bas de Safari).
3. Touchez **« Sur l'écran d'accueil »**, puis **« Ajouter »**.
4. L'icône **Mon Artisan** apparaît sur l'écran d'accueil : l'app s'ouvre
   en plein écran, comme l'application mobile.

Sur Android/Chrome, un bouton « Installer » apparaît dès que le navigateur
le propose.

## Limites connues de la version test

- Pas de photos réelles d'artisans (initiales colorées) ni de carte :
  la géolocalisation affichée est indicative (ville/quartier + distance).
- Pas de paiement réel : le résumé commission 10 % est informatif ;
  le vrai paiement FedaPay reste celui de l'app mobile.
- Les messages avec les artisans sont simulés (réponses automatiques de test)
  pour permettre de tester le parcours complet.

## Mise à jour production — PHP + Firestore réel (InfinityFree)

Le backend PHP de `pwa/api/` est maintenant fourni : il lit les secrets
dans un `.env` serveur, interroge la **vraie base Firestore** de l'app
Flutter (collection `artisans` pour le catalogue public filtré côté
serveur, collection `commandes` pour les demandes web) et gère FedaPay
(creation de transaction, génération du lien, vérification serveur,
callback et webhook signé) avec bascule sandbox/live par variable.

La PWA appelle `api/artisans.php` au démarrage : si l'API répond, les
artisans affichés sont les vrais artisans validés de Firestore et les
commandes sont enregistrées dans la base réelle ; sinon (aperçu local,
API non configurée), elle retombe sur les données de démonstration
intégrées pour ne jamais bloquer un testeur.

Déploiement complet (domaine, DNS, `.env`, compte de service Firebase,
secrets GitHub, webhook FedaPay) : voir **[DEPLOY_INFINITYFREE.md](DEPLOY_INFINITYFREE.md)**.
