# Note de preuve — mesures de sécurité APDP

État vérifié dans le dépôt le 20 décembre 2026. Cette note décrit la configuration source ; elle ne remplace pas la vérification des services effectivement déployés.

## HTTPS

Le site est configuré pour Firebase Hosting dans `firebase.json`. Le domaine `https://mon-artisan-6eccb.web.app/` répond en HTTPS et renvoie un en-tête HSTS, mais le contrôle effectué le 20 décembre 2026 a retourné `HTTP/2 404`. Le chiffrement HTTPS du domaine est actif, mais cette réponse ne prouve pas qu’une version du site est actuellement publiée. Après déploiement, la capture doit montrer l’URL réelle de l’application et le cadenas du navigateur.

## Accès à l’administration et aux données

- `lib/core/routes/app_router.dart` réserve les routes d’administration aux comptes ayant le rôle `admin` et exige la validation MFA avant l’accès.
- `firestore.rules` limite la lecture des documents `users` à leur propriétaire ou à un administrateur dont la vérification MFA est encore valide. Les documents `audit_logs` sont lisibles par les administrateurs et ne sont pas modifiables depuis les clients.
- `firestore.rules` applique des règles d’accès Firestore ; aucune règle de pare-feu réseau distincte n’a été trouvée dans le dépôt. Ne pas présenter ces règles comme un pare-feu réseau.
- **Limite à vérifier :** la collection `artisans` est lisible par tout utilisateur authentifié et les documents créés par l’application y recopient le téléphone et l’adresse e-mail de l’artisan. Ces coordonnées ne sont pas accessibles sans authentification, mais leur lecture n’est pas limitée aux clients ayant une relation active avec l’artisan.

Pour la capture, vérifier aussi dans Firebase Console que les règles déployées correspondent bien à `firestore.rules`.

## Renouvellement des mots de passe et MFA

- `lib/providers/auth_provider.dart` considère expiré le mot de passe administrateur après 90 jours (ou si `passwordUpdatedAt` est absent) et force le parcours de changement.
- La fonction `updateAdminPassword` applique la politique et écrit l’horodatage côté serveur. Les règles Firestore empêchent le client de modifier directement `passwordUpdatedAt`.
- Le code applique des validateurs de robustesse ; l’application effective de la politique Firebase Authentication doit être confirmée dans la console du projet.
- Le second facteur TOTP est contrôlé à la connexion et les règles Firestore exigent une validation MFA récente.

Capture recommandée : écran de connexion MFA ou de renouvellement admin, extrait des règles Firestore déployées et page Firebase Authentication montrant la politique de mot de passe active.
