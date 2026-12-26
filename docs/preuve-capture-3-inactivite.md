# Capture 3 — Inactivité, suspension et purge

## Règle implémentée dans le code

La tâche planifiée `reviewInactiveAccounts` s’exécute chaque jour à 00 h 15 (`Africa/Porto-Novo`). Elle envoie un avertissement à J+165 lorsque les notifications non essentielles sont autorisées. À J+180, elle place le compte en `pending_admin_review`. L’application laisse alors uniquement consulter la page de vérification et envoyer une demande de maintien; les règles Firestore et les fonctions callable refusent les opérations ordinaires du compte.

Un administrateur ayant validé le MFA peut :

- restaurer le compte sans pseudonymisation si le titulaire a confirmé vouloir continuer ;
- déclencher la pseudonymisation temporaire après la revue. Les profils privés, conversations et coordonnées liées sont retirés des collections actives. Les commandes et avis ne conservent que des champs opérationnels minimaux associés à un alias aléatoire.

Une copie contenant les données nécessaires à une restauration est stockée dans `inactive_account_recovery`. Les règles Firestore interdisent tout accès depuis les clients; les fonctions serveur l’utilisent via Admin SDK. Les personnes disposant de rôles privilégiés dans le projet Firebase/Google Cloud peuvent aussi accéder aux données selon leurs rôles IAM, qui doivent être limités et vérifiés. Les médias Cloudinary sont supprimés dès la pseudonymisation; une restauration rétablit les autres données et le compte, mais pas les médias. Pendant 60 jours, l’utilisateur peut demander une restauration, que l’administrateur doit approuver. Une demande déposée avant l’échéance ajoute un délai administratif maximal de 7 jours. La tâche `finalizeExpiredInactiveAccountRecoveries`, exécutée chaque heure (`Africa/Porto-Novo`), supprime à l’échéance la copie et le compte Firebase Authentication. Elle retire aussi le marqueur de rétention sur les commandes/avis conservés sous forme pseudonymisée. Un verrou contenant l’identifiant du compte empêche l’usage d’anciens jetons pendant au plus deux heures, puis est purgé par `purgeExpiredRetentionLocks`.

**Qualification importante :** durant les 60 jours, les données restent récupérables par l’administration. C’est une pseudonymisation réversible, pas une anonymisation irréversible. L’effacement définitif ne survient qu’à l’expiration de cette fenêtre. Si l’exigence APDP impose une anonymisation irréversible dès J+180, cette fenêtre de restauration doit être validée par l’APDP avant de déclarer ce point conforme.

## Où prendre les captures réelles

1. Tableau de bord admin → **Comptes inactifs** : montrer un compte de test dans l’état en attente, après déploiement des fonctions et des règles.
2. Après l’action admin de pseudonymisation, montrer le compte avec la date limite de restauration de 60 jours. Ne pas exposer de vrais noms, adresses e-mail, UID ou données de conversations.
3. La tâche planifiée doit aussi être vérifiée dans Firebase Console (Cloud Functions/Cloud Scheduler), car le code source seul ne prouve pas qu’elle est déployée et exécutée.

## Références dans le dépôt

- `functions/index.js` — `reviewInactiveAccounts`, `requestInactiveAccountReview`, `resolveInactiveAccountReview` et `finalizeExpiredInactiveAccountRecoveries`.
- `firestore.rules` — suspension des opérations ordinaires pour les comptes ayant un `retentionStatus` et accès client refusé à `inactive_account_recovery`.
- `lib/screens/shared/inactive_account_screen.dart` — écran de demande de maintien/restauration.
- `lib/screens/admin/inactive_accounts_screen.dart` — décisions administratives et date d’expiration de la restauration.
