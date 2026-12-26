# Capture 2 — Cookies et traces de connexion

## Objet

Cette fiche décrit le comportement trouvé dans le code de Mon Artisan et accompagne l’aperçu HTML [capture-2-cookies.html](../Site_Mon_Artisan/capture-2-cookies.html). Cet aperçu est une reconstitution documentaire, pas la capture à soumettre comme preuve de l’application. La vraie page est accessible dans l’application via **Paramètres → Politique relative aux cookies**.

## Résultats vérifiés

| Sujet | Comportement constaté dans le code |
| --- | --- |
| Affichage de la bannière | Le widget est monté autour de l’application, mais ne lit son état et n’affiche la bannière que sur Web (`kIsWeb`). Le texte indique que les traces techniques servent à la sécurité et à la gestion des comptes, et que `lastActiveAt` et le jeton de notification sont supprimés après 60 jours d’inactivité. Aucun cookie publicitaire ni outil analytique tiers n’est configuré, selon le texte du widget. |
| Session Web | Firebase Authentication est configuré avec `Persistence.SESSION` sur Web. Le code de l’application ne définit pas de cookie durable ni de durée `Max-Age`/`Expires`. |
| Choix facultatif | Les boutons « Accepter les facultatifs » et « Refuser les facultatifs » enregistrent le choix et son horodatage dans `SharedPreferences`. Sur Web, la dépendance `shared_preferences_web` 2.4.3 utilise `window.localStorage`. Le choix expire après 60 jours et peut être modifié depuis la politique cookies. Il porte sur les technologies facultatives ; aucun cookie publicitaire ou outil analytique tiers n’est actuellement configuré, et les traitements essentiels restent actifs. |
| Mobile | La bannière est conditionnée par `kIsWeb`; la politique dans les paramètres informe que l’application mobile ne dépose pas de cookies Web. Les préférences mobiles servent aussi à mémoriser des choix fonctionnels. |
| Trace d’activité / référence de terminal | `lastActiveAt` est écrit dans le profil Firestore lors de l’authentification, de l’inscription et d’autres activités. Le jeton FCM de notification est également associé au profil. La tâche quotidienne supprime ces deux champs après 60 jours d’inactivité. |
| Inactivité et restauration | Un avertissement est prévu à J+165 et l’accès est suspendu à J+180. Après décision admin, la pseudonymisation temporaire conserve une copie protégée pendant 60 jours; les médias Cloudinary sont supprimés au début de cette période. Une tâche planifiée purge ensuite la copie et le compte Auth. `activityReviewDueAt`, échéance dérivée, est conservée pour déclencher la revue après la purge de `lastActiveAt`. La copie récupérable signifie que la pseudonymisation n’est pas une anonymisation irréversible pendant ces 60 jours. |
| Journaux d’audit | Chaque journal reçoit un champ `expiresAt` à 60 jours. Le dépôt fournit une fonction callable de purge réservée à un administrateur ayant validé le MFA ; aucune purge planifiée n’a été relevée dans le code. Une éventuelle règle TTL configurée directement dans Firebase Console n’a pas été vérifiée. |
| Accès dans l’application | La page est accessible depuis les paramètres sur mobile et Web. La bannière Web propose aussi un bouton ouvrant cette page. |
| APDP | La politique cookies contient maintenant un lien vers `www.apdp.bj`. L’adresse d’un modèle précis n’a pas été confirmée. |

## Conclusion de conformité technique

La limite de 60 jours est appliquée au choix des technologies facultatives, à l’horodatage précis `lastActiveAt` et au jeton FCM. Une date cible dérivée (`activityReviewDueAt`) reste conservée jusqu’à la revue J+180. La copie de récupération temporaire est accessible uniquement au serveur via Admin SDK et doit être supprimée après 60 jours par `finalizeExpiredInactiveAccountRecoveries`. La purge des journaux d’audit expirés dépend d’une action d’administration dans le code ; une éventuelle règle TTL configurée hors dépôt reste à vérifier.

La bannière présente désormais un choix explicite pour les technologies facultatives et permet de le modifier depuis la politique cookies. Ce choix ne porte pas sur les traitements techniques essentiels à l’authentification et à la sécurité, qui restent actifs. La qualification juridique de ces traitements essentiels et la conformité à la demande distincte de consentement du point 2 restent à valider avant d’affirmer une conformité complète.

## Références dans le dépôt

- [lib/widgets/web_cookie_notice.dart](../lib/widgets/web_cookie_notice.dart) — choix des technologies facultatives, condition Web, durée de 60 jours, lien vers la politique et accès pour modifier les préférences.
- [lib/app.dart](../lib/app.dart) — intégration globale du widget et navigation vers la politique depuis la bannière Web.
- [lib/core/services/app_initialization.dart](../lib/core/services/app_initialization.dart) — lignes 17–19 : persistance de la session Firebase Web.
- [lib/screens/shared/legal_info_screen.dart](../lib/screens/shared/legal_info_screen.dart) — contenu de la politique cookies et lien APDP affichés dans l’application.
- [pubspec.yaml](../pubspec.yaml) — ligne 53 : dépendance `shared_preferences`.
- [pubspec.lock](../pubspec.lock) — lignes 1219–1226 : version Web verrouillée (`shared_preferences_web` 2.4.3).
- `shared_preferences_web` 2.4.3, `lib/shared_preferences_web.dart` — lignes 70–95 : lecture, suppression et écriture dans `window.localStorage` (dépendance résolue dans le cache Flutter local).
- [lib/providers/auth_provider.dart](../lib/providers/auth_provider.dart) — lignes 37–47, 174–184 et 206–213 : mise à jour de `lastActiveAt` et initialisation du profil.
- [functions/index.js](../functions/index.js) — constantes de rétention et tâche quotidienne : purge de `lastActiveAt` à 60 jours, échéance dérivée pour la revue J+180, avertissement et revue admin.
- [functions/index.js](../functions/index.js) — lignes 841–850 : création d’un journal d’audit avec échéance de 60 jours.
- [functions/index.js](../functions/index.js) — lignes 1515–1544 : suppression des journaux expirés après contrôle admin et MFA.
- [docs/ADMIN_SETUP.md](./ADMIN_SETUP.md) — lignes 60–64 : règle documentée de revue et purge.
- [lib/screens/shared/settings_screen.dart](../lib/screens/shared/settings_screen.dart) — accès à la politique cookies depuis les paramètres.

## Référence APDP

[Site de l’Autorité de Protection des Données Personnelles du Bénin — www.apdp.bj](https://www.apdp.bj/). Le lien figure dans la politique cookies de l’application. L’accès automatisé n’a pas permis de confirmer l’adresse d’un modèle précis.
