# Configuration sécurisée de l’administration

## Créer le premier compte administrateur

1. Dans Firebase Console, créer un utilisateur dans **Authentication** avec une adresse e-mail contrôlée par l’organisation et un mot de passe unique, long et généré par un gestionnaire de mots de passe.
2. Créer le document `users/{UID}` correspondant dans Firestore. Ne pas inscrire de mot de passe, code MFA ou secret dans ce document.

Exemple de champs de profil (remplacer les valeurs fictives) :

```json
{
  "roles": ["admin"],
  "isAdmin": true,
  "nom": "Administrateur",
  "prenom": "Mon Artisan",
  "email": "admin@example.invalid",
  "telephone": "",
  "isActive": true,
  "passwordUpdatedAt": "<timestamp serveur>",
  "createdAt": "<timestamp serveur>",
  "updatedAt": "<timestamp serveur>"
}
```

Le compte admin doit être provisionné uniquement par une personne déjà autorisée dans Firebase Console. Ne pas transformer un compte utilisateur en administrateur depuis l’application.

## Authentification à deux facteurs (TOTP)

À la première connexion, l’administrateur est dirigé vers l’écran de configuration MFA :

1. Installer une application TOTP (Aegis, Google Authenticator, Microsoft Authenticator ou équivalent).
2. Ajouter un compte « Mon Artisan » avec la clé affichée par l’application.
3. Saisir le code à 6 chiffres pour valider l’enrôlement.

Les connexions ultérieures exigent un nouveau code TOTP ; la validation est valable au maximum 12 heures dans la session en cours. Les secrets MFA sont chiffrés côté Cloud Functions avec AES-256-GCM et la collection `admin_mfa` n’est pas accessible depuis les clients Firestore. En cas de perte du second facteur, un opérateur autorisé doit vérifier l’identité de l’administrateur, puis supprimer son document `admin_mfa/{UID}` et les champs `adminMfaVerifiedAuthTime` / `adminMfaVerifiedAt` du profil via Firebase Console. La prochaine connexion imposera un nouvel enrôlement.

Générer une clé de chiffrement de 32 octets et la configurer comme secret Firebase. Ne jamais la placer dans le dépôt, `.env`, une capture d’écran ou un ticket :

```sh
openssl rand -base64 32
firebase functions:secrets:set ADMIN_MFA_ENCRYPTION_KEY
```

À la seconde commande, coller la valeur générée dans l’invite privée de Firebase CLI.

## Suppression de compte et médias Cloudinary

L’écran **Confidentialité et données** demande une première confirmation, puis le mot de passe actuel et la saisie de `SUPPRIMER`. La Cloud Function exige une authentification récente, efface les documents liés, leurs sous-collections, les médias référencés sur les URLs Cloudinary standard et le compte Firebase Authentication. La trace d’audit de suppression est anonyme.

Avant le déploiement, créer ces secrets à partir du tableau **API Keys** du compte Cloudinary :

```sh
firebase functions:secrets:set CLOUDINARY_CLOUD_NAME
firebase functions:secrets:set CLOUDINARY_API_KEY
firebase functions:secrets:set CLOUDINARY_API_SECRET
```

L’effacement Cloudinary échoue de façon explicite si une suppression média échoue ; les documents Firestore et le compte Auth ne sont alors pas supprimés, afin de permettre une nouvelle tentative. Les médias doivent être enregistrés dans Firestore sous leurs URLs Cloudinary `res.cloudinary.com` pour être repérés. Ne pas publier de secrets Cloudinary dans l’application Flutter.

## Inactivité et rétention

La tâche planifiée avertit les comptes à J+165 et suspend l’accès à J+180 en plaçant le profil en attente de revue. Un utilisateur peut demander le maintien ou la restauration; la demande est signalée à l’administration. Un administrateur ayant validé le MFA peut restaurer le compte ou déclencher la pseudonymisation temporaire. Cette dernière retire les profils privés, conserve uniquement des champs opérationnels minimaux dans certaines commandes/avis, supprime immédiatement les médias Cloudinary et place les données sources dans une copie Firestore inaccessible aux clients selon les règles Firestore. Les administrateurs de projet disposant de rôles IAM privilégiés peuvent néanmoins accéder aux données; limiter et revoir ces rôles. Une restauration est possible pendant 60 jours à compter du déclenchement; une demande déposée avant l’échéance ajoute un délai de décision maximal de 7 jours. Les médias supprimés ne sont pas restaurés et devront être téléversés de nouveau. Ensuite une tâche planifiée supprime la copie et l’utilisateur Firebase Authentication. Pendant cette fenêtre, il s’agit d’une pseudonymisation réversible, pas d’une anonymisation irréversible. Un verrou d’identifiant pour invalider l’accès d’anciens jetons est conservé au plus deux heures après suppression. Aucun e-mail de rappel d’inactivité n’est configuré.

L’horodatage précis `lastActiveAt` et le jeton FCM sont purgés après 60 jours d’inactivité par la tâche quotidienne. Pour conserver l’échéance de revue, `activityReviewDueAt` (date cible dérivée) reste enregistrée jusqu’au traitement administratif.

Les journaux d’audit expirés au bout de 60 jours sont supprimés après confirmation d’un administrateur depuis **Journal de traçabilité**. La fonction vérifie le rôle admin et le second facteur avant toute suppression.

Les comptes administrateurs doivent renouveler leur mot de passe au moins tous les 90 jours. L’absence de `passwordUpdatedAt` est traitée comme un mot de passe expiré ; le renseigner via un outil d’administration fiable lors du provisionnement initial. Après revalidation du mot de passe actuel, l’application appelle `updateAdminPassword`, qui applique la politique côté serveur, change le mot de passe Firebase Authentication et écrit l’horodatage côté serveur. Les clients ne peuvent pas modifier directement ce champ Firestore.

Dans Firebase Console, activer et imposer la politique de mot de passe Firebase Authentication (longueur minimale 8, majuscule, minuscule, chiffre et caractère spécial, avec enforcement côté serveur). Les validateurs de l’application améliorent l’expérience mais ne remplacent pas cette configuration serveur.

Avant validation légale, vérifier dans les consoles Cloudinary et FedaPay leurs régions de traitement et conditions de transfert. La politique de confidentialité signale l’usage de Cloudinary pour les médias et le transfert limité d’identifiant/e-mail/téléphone vers FedaPay à l’initiative d’une recharge ; toute évolution de ces sous-traitants doit être reflétée dans les mentions légales et le consentement.

## Déploiement

Après configuration des secrets et vérification du projet Firebase actif :

```sh
firebase deploy --only functions,firestore:rules
```

Les règles à déployer sont celles de la racine du dépôt (`firestore.rules`). Ne pas remplacer ces règles par d’anciens exemples permissifs qui autorisent tous les utilisateurs connectés à lire les profils privés.

La première connexion MFA, la suppression d’un compte et la purge des journaux dépendent du déploiement des Cloud Functions et des règles. Vérifier également dans Firebase Console que les secrets listés ci-dessus sont disponibles pour les fonctions déployées.
