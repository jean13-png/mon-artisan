# Déploiement Mon Artisan sur InfinityFree (PHP + Firestore + FedaPay)

La PWA et son API PHP se déploient ensemble : le contenu du dossier `pwa/`
devient le `htdocs/` du site. Aucune étape de build, aucun Composer requis
(PHP pur + cURL, compatibles hébergement partagé).

## 1. Domaine

- **Test rapide** : le sous-domaine gratuit du compte (`*.kesug.com`,
  `*.infinityfreeapp.com`…) suffit pour valider, mais il peut intercaler
  une vérification navigateur gênante pour la PWA.
- **Production** : enregistre `monartisanapp.com`, ajoute-le dans
  InfinityFree (*Add Domain → Custom Domain → New Directory*), puis pointe
  le DNS chez le registrar : soit les nameservers InfinityFree affichés
  dans ton panneau, soit un `A` sur `@` vers l'IP du site + `CNAME` sur `www`.
  Demande ensuite le certificat SSL gratuit dans le panneau du domaine.
- L'option *New Directory* crée un dossier `mondomaine.com/htdocs/` propre :
  c'est ce qui permet de placer les secrets **hors de `htdocs/`**.

## 2. Arborescence serveur visée

```
<mondomaine.com>/                 (ou le compte, pour le sous-domaine gratuit)
├─ .env                           ← secrets, hors web (domaine perso)
├─ private/
│  └─ firebase-service-account.json   ← déposé par toi, jamais sur GitHub
└─ htdocs/                        ← contenu du dossier pwa/ du dépôt
   ├─ index.html  manifest.webmanifest  css/  js/  icons/
   ├─ .htaccess                    (bloque .env et private/)
   └─ api/                         (config.php, firestore.php, fedapay.php,
                                    artisans.php, commandes.php,
                                    fedapay-initiate.php, fedapay-verify.php,
                                    fedapay-callback.php, fedapay-webhook.php)
```

Sans domaine perso (dossier `htdocs/` seul) : mets `.env` et
`private/firebase-service-account.json` **dans** `htdocs/`. Le `.htaccess`
fourni bloque leur accès web — vérifie ensuite que
`https://ton-site/.env` renvoie bien 403/404 et jamais le contenu.

## 3. Secrets (à ne déposer que sur le serveur / GitHub Secrets)

Crée le fichier `.env` du serveur à partir de `pwa/.env.example` :

| Variable | Où la trouver |
|---|---|
| `APP_URL` | `https://ton-domaine` |
| `FEDAPAY_MODE` | `sandbox` pour les tests, puis `live` |
| `FEDAPAY_PUBLIC_KEY_SANDBOX` / `_LIVE` | Dashboard FedaPay → API Keys |
| `FEDAPAY_SECRET_KEY_SANDBOX` / `_LIVE` | Dashboard FedaPay → API Keys (🔒 serveur uniquement) |
| `FEDAPAY_WEBHOOK_SECRET_SANDBOX` / `_LIVE` | Dashboard FedaPay → Webhooks → révéler la clé du point de terminaison |
| `FIREBASE_PROJECT_ID` | Console Firebase → Paramètres du projet |
| `FIREBASE_API_KEY` | Console Firebase → Paramètres du projet → Vos apps (Web) ; à restreindre au domaine dans Google Cloud |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | `private/firebase-service-account.json` |

**Compte de service Firebase** : Console Firebase → *Paramètres du projet →
Comptes de service → Générer une nouvelle clé privée* (JSON). Téléverse ce
fichier toi-même dans le dossier `private/` du serveur (gestionnaire de
fichiers InfinityFree). Ne l'envoie jamais par chat, e-mail ou GitHub.

**Rotations** : en cas de doute sur une clé, régénère-la chez le fournisseur
et remplace uniquement le `.env` du serveur.

## 4. Déploiement automatique (GitHub Actions)

Le workflow `.github/workflows/deploy-infinityfree.yml` déploie `pwa/` en
FTP à chaque push sur `main` qui touche `pwa/`. Crée ces secrets dans
*GitHub → Settings → Secrets and variables → Actions* (valeurs saisies par
toi dans l'interface, jamais dans le code) :

- `FTP_HOST` : `ftpupload.net`
- `FTP_USERNAME` : ton identifiant FTP InfinityFree
- `FTP_PASSWORD` : ton mot de passe FTP **régénéré** (celui partagé en clair
  doit être considéré comme compromis et remplacé)
- `FTP_SERVER_DIR` : `htdocs/` (sous-domaine gratuit) ou
  `mondomaine.com/htdocs/` (domaine perso)
- `PRODUCTION_ENV` *(optionnel)* : le contenu complet du `.env` de production.
  S'il est présent, le workflow l'écrit sur le runner puis le téléverse ;
  sinon le `.env` déjà sur le serveur est conservé tel quel.

Déclenchement manuel possible : *Actions → Déployer sur InfinityFree →
Run workflow*.

## 5. FedaPay : mise en service

1. En sandbox : `FEDAPAY_MODE=sandbox` + clés `pk_sandbox_/sk_sandbox_`.
   Crée un webhook FedaPay (mode test) pointant vers
   `https://ton-domaine/api/fedapay-webhook.php`, et copie son secret dans
   `FEDAPAY_WEBHOOK_SECRET_SANDBOX`.
2. Teste une commande dans la PWA : *Payer avec FedaPay* → page FedaPay →
   retour sur la commande avec paiement « bloqué en sécurité ».
3. Passage live : crée le webhook en mode live (même URL), mets ses clés
   `pk_live_/sk_live_` + `FEDAPAY_WEBHOOK_SECRET_LIVE` dans le `.env`,
   puis `FEDAPAY_MODE=live`. Aucun code à changer.

Le statut n'est jamais cru sur parole depuis l'URL de retour : le serveur
revérifie chaque transaction via l'API FedaPay (callback, verify, webhook).

## 6. Vérifications après déploiement

- `https://ton-domaine/` : la PWA se charge (icône + nom « Mon Artisan »).
- `https://ton-domaine/api/artisans.php` : JSON `{"ok":true,…}` avec les
  artisans Firestore — ou `config_missing` listant les variables absentes
  (noms uniquement) tant que le `.env`/compte de service ne sont pas en place.
- `https://ton-domaine/.env` : doit renvoyer 403/404, jamais le contenu.
- iPhone Safari : *Partager → Sur l'écran d'accueil* → l'app se lance
  en plein écran depuis l'icône.

## Limites InfinityFree à connaître

Pas de SSH, pas de cron, pas de Composer sur le serveur : d'où le PHP pur
sans dépendances. Les tâches différées (relances, expiration de quota…)
viendront avec le VPS prévu au budget. En secours (API injoignable), la PWA
retombe sur ses données de démonstration locales pour ne jamais bloquer
un testeur.
