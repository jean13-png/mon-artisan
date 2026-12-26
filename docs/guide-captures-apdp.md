# Guide pratique — préparer les captures APDP

Ce guide indique où aller et quoi afficher pour constituer les cinq preuves demandées. Les intitulés ci-dessous correspondent aux écrans et parcours présents dans Mon Artisan. Selon la taille de l’écran, prenez plusieurs images pour un même point plutôt que de réduire le texte au point de le rendre illisible.

## Avant de commencer

1. Utilisez de préférence un compte de test, sans vraies données personnelles. Ne montrez ni mot de passe, ni e-mail personnel, ni UID, ni conversation réelle.
2. Ouvrez la version actuelle de l’application et vérifiez qu’elle est bien déployée. La dernière vérification documentée de `https://mon-artisan-6eccb.web.app/` renvoyait une page 404 : vérifiez à nouveau avant de capturer. Une page 404 ou une adresse locale en `http://` ne prouve pas qu’un site public est disponible en HTTPS.
3. Faites une capture d’écran native de l’écran complet, avec le texte lisible. Sur le Web, gardez la barre d’adresse visible lorsque la capture concerne le HTTPS.
4. N’effectuez aucune suppression, pseudonymisation ou purge sur un compte réel pour fabriquer une preuve.

---

## Capture 1 — consentement au transfert Google LLC

**À afficher :** l’inscription et les deux consentements obligatoires, notamment le texte indiquant l’hébergement chez Google LLC aux États-Unis.

1. Depuis l’écran d’accueil non connecté, appuyez sur **Créer un compte** ou **S’inscrire**.
2. Choisissez **Client** ou **Artisan**.
3. Sur **Inscription Client** ou **Inscription Artisan**, faites défiler jusqu’aux cases de consentement.
4. Cadrez les deux cases décochées et leurs textes. Le texte relatif au transfert doit mentionner Google LLC, les États-Unis et l’autorisation APDP.
5. Ne cochez pas les cases et ne validez pas une inscription réelle pour cette capture. L’inscription est bloquée si les consentements obligatoires ne sont pas donnés.

**Fichier conseillé :** `01-consentement-google.png`

La capture de l’interface montre le texte et les cases obligatoires. Si l’APDP demande aussi une preuve de traçabilité, faites une capture séparée d’un compte de test dans Firebase Console montrant `consentGiven`, `dataTransferConsent`, `consentVersion` et `consentTimestamp`, en masquant l’e-mail et l’UID.

---

## Capture 2 — cookies, finalités et durée de 60 jours

Il est préférable de prendre deux images pour montrer à la fois la bannière et la politique complète.

### 2A. Bannière Web

1. Ouvrez la version Web dans une fenêtre de navigation privée, ou effacez les données locales du site de test afin que la bannière s’affiche de nouveau.
2. Rechargez l’application.
3. Cadrez le panneau **Cookies et traces techniques**, ses finalités (sécurité et gestion des comptes), la durée de conservation de 60 jours et les boutons de choix.
4. Ne choisissez pas « Accepter » ou « Refuser » avant la capture.

La bannière est affichée sur le Web uniquement. Sur mobile, le texte de la politique indique que l’application ne dépose pas de cookies Web.

### 2B. Politique et référence APDP

1. Dans l’application, ouvrez **Paramètres**.
2. Appuyez sur **Politique relative aux cookies**.
3. Capturez la partie **Résumé des durées** et les sections expliquant les finalités et les traces.
4. Faites défiler vers le bas jusqu’à **Site de l’APDP du Bénin** et capturez le lien **www.apdp.bj**. Si les deux sections ne tiennent pas sur un écran, prenez deux images.
5. Pour réafficher ensuite la bannière sur le Web : dans cette même politique, appuyez sur **Modifier mes préférences facultatives**, puis revenez à l’application.

**Fichiers conseillés :** `02a-banniere-cookies.png`, `02b-politique-cookies-apdp.png` (et `02c-reference-apdp.png` si nécessaire).

La préférence facultative expire après 60 jours. Les traitements nécessaires à l’authentification et à la sécurité restent actifs quel que soit le choix.

---

## Capture 3 — inactivité et purge après six mois

Ce point est une preuve technique : il ne s’agit pas d’un écran utilisateur ordinaire. Le code source décrit le calendrier, mais **ne prouve pas à lui seul que les tâches sont déployées et exécutées**.

### 3A. Montrer la règle dans le code

1. Ouvrez le dépôt dans VS Code.
2. Ouvrez `functions/index.js` avec `Ctrl+P`.
3. Recherchez `RETENTION_REVIEW_DAYS` et `INACTIVE_ACCOUNT_RECOVERY_DAYS`. Capturez les constantes indiquant 180 jours et la fenêtre de restauration de 60 jours.
4. Recherchez `exports.reviewInactiveAccounts` et capturez la tâche quotidienne qui déclenche la revue à J+180.
5. Recherchez `exports.finalizeExpiredInactiveAccountRecoveries` et capturez la tâche qui s’exécute toutes les 60 minutes et traite les copies arrivées à échéance.
6. Si ces éléments ne tiennent pas lisiblement dans une image, faites plusieurs captures ou capturez la fiche [preuve-capture-3-inactivite.md](./preuve-capture-3-inactivite.md), en complément du code.

**Fichiers conseillés :** `03a-regle-180-60-jours.png`, `03b-tache-de-purge.png`.

### 3B. Vérifier les tâches déployées

1. Ouvrez la Google Cloud Console avec le projet Firebase de Mon Artisan.
2. Sélectionnez **Cloud Scheduler**.
3. Repérez les tâches correspondant à `reviewInactiveAccounts` et `finalizeExpiredInactiveAccountRecoveries`.
4. Capturez leurs noms, leur calendrier et leur état actif/réussi. Ne cliquez pas sur **Exécuter maintenant**.

**Fichier conseillé :** `03c-cloud-scheduler.png`

Si une tâche n’apparaît pas ou n’est pas active, ne présentez pas le code comme preuve d’une purge déjà opérationnelle : la fonction doit d’abord être déployée et son exécution vérifiée.

**Limite importante à signaler :** après la revue à J+180, la pseudonymisation est réversible pendant 60 jours. Ce n’est pas une anonymisation irréversible dès le sixième mois. La conformité de cette fenêtre de restauration doit être validée par l’APDP avant d’affirmer que l’exigence est satisfaite.

---

## Capture 4 — exercice des droits

1. Connectez-vous avec un compte de test.
2. Ouvrez **Paramètres**.
3. Appuyez sur **Confidentialité et données personnelles**.
4. Prenez une ou plusieurs captures montrant :
   - **Accès et rectification** et le bouton **Modifier mon profil** ;
   - **Télécharger mes données personnelles** pour la portabilité ;
   - **Notifications non essentielles** pour le réglage de préférence ;
   - **Demander l’exercice de mes droits** pour contacter le responsable des données ;
   - **Effacer définitivement mon compte** pour la demande de suppression.
5. Si vous voulez prouver le parcours d’export, appuyez sur **Télécharger mes données personnelles** avec le compte de test. Ne joignez pas le fichier JSON à la capture s’il contient des données personnelles.
6. Pour montrer le formulaire de contact, appuyez sur **Demander l’exercice de mes droits**. Vous pouvez capturer le brouillon de courriel, mais ne l’envoyez pas sans besoin réel.

**Fichiers conseillés :** `04a-droits-acces-export.png`, `04b-droits-contact-suppression.png`

Le réglage de notifications concerne les rappels non essentiels ; il ne remplace pas une demande générale d’opposition. Pour cette dernière, l’écran propose de contacter le responsable des données.

---

## Capture 5 — sécurité de base

Ce point rassemble des preuves distinctes. Ne présentez pas une règle Firestore comme un pare-feu réseau.

### 5A. HTTPS actif

1. Ouvrez l’URL publique actuellement déployée de Mon Artisan.
2. Vérifiez que la page de l’application se charge et que l’adresse commence par `https://`.
3. Capturez l’application avec la barre d’adresse et l’indicateur de connexion sécurisée du navigateur visibles.

**Fichier conseillé :** `05a-application-https.png`

Si le site affiche une erreur ou une page 404, cette capture ne prouve pas que l’application publiée est accessible en HTTPS. Corrigez/vérifiez le déploiement avant de soumettre cette preuve.

### 5B. Protection de l’administration

1. Dans l’application, connectez-vous avec un compte administrateur de test.
2. Capturez l’écran de vérification MFA ou le parcours imposant la vérification MFA avant l’accès aux pages d’administration.
3. Dans Firebase Console, ouvrez **Firestore Database → Règles** et capturez les règles déployées qui limitent l’accès des comptes et des journaux d’audit.
4. Vérifiez que les règles affichées correspondent à celles du dépôt avant la capture.

**Fichiers conseillés :** `05b-admin-mfa.png`, `05c-regles-firestore.png`

Les règles Firestore contrôlent les accès aux données ; elles ne constituent pas une preuve de pare-feu réseau. Si l’APDP demande spécifiquement un pare-feu, fournissez la configuration réseau réelle du service concerné ou demandez si les contrôles Firebase applicables sont acceptés.

### 5C. Renouvellement des mots de passe

1. Dans Firebase Console, ouvrez **Authentication → Paramètres** et vérifiez la politique de mot de passe réellement activée.
2. Si une politique serveur est configurée, capturez les exigences et leur état d’application.
3. Dans Mon Artisan, un compte administrateur de test peut montrer le parcours de renouvellement imposé. Capturez-le uniquement si l’application affiche effectivement l’écran.

**Fichier conseillé :** `05d-politique-mot-de-passe.png`

Le code source prévoit le renouvellement des mots de passe administrateur après 90 jours, mais la politique effective côté Firebase doit être vérifiée dans la console. Ne présentez pas une simple validation de formulaire de l’application comme preuve d’une politique serveur active.

---

## Liste de contrôle avant l’envoi

- [ ] Consentement Google LLC et cases obligatoires lisibles.
- [ ] Bannière Web et durée de 60 jours visibles.
- [ ] Politique cookies et lien APDP visibles.
- [ ] Règle J+180 et tâches de purge documentées ; état de déploiement vérifié.
- [ ] Parcours d’accès, rectification, export, contact/opposition et suppression visibles.
- [ ] HTTPS réellement actif sur l’application publiée.
- [ ] MFA, règles Firestore déployées et politique serveur de mot de passe vérifiées.
- [ ] Aucune donnée personnelle de vrai utilisateur ni aucun secret visible.
- [ ] Toute réserve est expliquée ; ne pas présenter une tâche non déployée, un domaine en erreur ou une pseudonymisation réversible comme preuve de purge/anonymisation irréversible.
