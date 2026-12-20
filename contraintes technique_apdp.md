# CAHIER DES CHARGES TECHNIQUE : MISE EN CONFORMITÉ APDP ("MON ARTISAN")

## 📌 CONTEXTE POUR L'AGENT IA
Tu agis en tant qu'ingénieur logiciel senior (Fullstack / Mobile / Sécurité).
L'application **"Mon Artisan"** (éditée par l'Établissement **HUGO SERVICES EB PLUS**, géré par **DOSSOU Hugues Senan**) vient de recevoir l'**Autorisation n° 2026-677/AT/APDP/DST/SC du 21 octobre 2026** (notifiée le 26 novembre 2026) de l'Autorité de Protection des Données Personnelles (APDP) du Bénin.

Pour que cette autorisation reste valide et obtenir le certificat de conformité dans le délai imparti de **2 mois**, tu dois implémenter dans le code source de l'application (Web & Mobile) et dans l'infrastructure backend (Firebase / Laravel / Next.js / React) toutes les exigences techniques décrites ci-dessous.

---

## 🎯 TÂCHE 1 : REVUE ADMINISTRATIVE DES COMPTES INACTIFS (J+180)
**Décision fonctionnelle validée :** à J+180, signaler le compte à l’administration pour examen. Aucune suppression automatique de compte n’est effectuée ; la suppression doit être confirmée par l’administrateur ou demandée par la personne concernée.

### Directives d'implémentation :
1. **Tracking d'activité (`lastActiveAt`) :**
   - Ajoute ou mets à jour un champ timestamp `lastActiveAt` sur chaque document utilisateur (`users` / `clients` / `artisans`) à chaque connexion, ouverture de session, recherche ou interaction significative.
2. **Tâche planifiée (Cron Job / Firebase Scheduled Cloud Function) :**
   - Exécuter le contrôle chaque jour et signaler à l’administration les comptes dont la dernière activité dépasse **180 jours**.
3. **Notification préventive ( recommandé à J-15) par mail et par notification en haut du telephone:**
   - Créer une notification dans l’application et une notification push lorsque le token FCM est disponible.
   - Aucun envoi d’e-mail d’inactivité n’est configuré.
4. **Revue à J+180 :**
   - Ajouter le compte à la liste de revue administrative et notifier l’espace admin.
   - Ne supprimer aucune donnée automatiquement. L’administrateur peut réinitialiser le compteur après vérification ; toute suppression d’un compte doit être explicitement confirmée.

---

## 🎯 TÂCHE 2 : MÉCANISME DE CONSENTEMENT EXPLICITE (INSCRIPTION & TRANSFERT)
**Exigence APDP (Points 3.b & 3.c) :** Proposer à l'utilisateur un document/mécanisme de consentement à la collecte (pop-up / page web / écran dédié) incluant la **libre expression du consentement au transfert de données vers l'étranger** (hébergement Cloud chez Google LLC aux États-Unis).

### Directives d'implémentation :
1. **Écran d'inscription (Clients & Artisans) :**
   - Ajoute **deux cases à cocher obligatoires** (non pré-cochées par défaut) avant de pouvoir valider le bouton d'inscription :
     - `[ ]` *"J'ai lu et j'accepte les Conditions Générales d'Utilisation et la Politique de Confidentialité de Mon Artisan."* (avec liens cliquables vers les textes complets).
     - `[ ]` *"J'accepte expressément la collecte de mes données personnelles, leur hébergement sécurisé sur les serveurs Cloud de Google LLC et le traitement de mes médias par Cloudinary, conformément à l'autorisation APDP n° 2026-677/AT/APDP/DST/SC."*
2. **Pop-up / Bannière de consentement sur le Web (Next.js / React) :**
   - Au premier chargement de l'interface web, affiche une modale/bannière claire demandant le consentement explicite pour les traces de connexion sécurisé  et cookies techniques/analytiques pour des mesures de sécurité et un bon fonctionnement.
3. **Preuve de consentement en base de données (Traçabilité) :**
   - Lors de la création du compte, enregistre dans une collection `consents` ou dans le profil utilisateur :
     - `consentGiven: true`
     - `consentTimestamp: <Date/Heure exacte serveur>`
     - `consentVersion: "v1.1-APDP-2026-677"` (version actuelle, incluant la mention Cloudinary)
     - `dataTransferConsent: true`
     s'il exixte deja alors faut laisser, vérifie si pas deja implémenter

---

## 🎯 TÂCHE 3 : GESTION DES COOKIES ET TRACES DE CONNEXION (MAX 60 JOURS)
**Exigence APDP (Point 3.d) :** Informer les utilisateurs de la collecte des traces de connexion et des cookies, indiquer les finalités et limiter la durée de validité des cookies à **soixante (60) jours maximum**.

### Directives d'implémentation :
1. **Configuration des cookies (Web) :**
   - Audite tous les cookies générés par l'application (authentification, session, préférences, analytics).
   - Force explicitement l'attribut `Max-Age` ou `Expires` de tous les cookies à **60 jours maximum** (`60 * 24 * 60 * 60 = 5184000` secondes). Aucun cookie ne doit dépasser 60 jours.
2. **Purge des logs / traces de connexion :**
   - Si tu enregistres les adresses IP, logs de connexion ou références de terminal (`user-agent`, `deviceId`), configure une règle TTL (Time-To-Live) ou un Cron Job pour supprimer automatiquement ces logs techniques au bout de **60 jours** (et au maximum 6 mois en cas d'inactivité globale). Mais c'est l'admin de l'app qui valide la suppression, sinon , ils  restent là, et c'est quand admin valide que c'est supprimé, un bouton pour reinitialiser les compteur de ceux qui sont expiré
3. **Page d'information dédiée :**
   - Crée une section ou page `/politique-cookies` listant les cookies utilisés, leur finalité exacte (ex: maintien de session, sécurité) et leur durée de vie limitée à 60 jours.

---

## 🎯 TÂCHE 4 : MISE À JOUR DES MENTIONS LÉGALES & POLITIQUE DE CONFIDENTIALITÉ
**Exigence APDP (Point 3.c) :** Actualiser les textes légaux accessibles dans l'application (Web & Mobile) avec toutes les mentions obligatoires imposées par la délibération.

### Directives d'implémentation :
Crée ou mets à jour les vues `/mentions-legales` et `/politique-confidentialite` (accessibles depuis le footer web et les paramètres de l'application mobile) en y intégrant obligatoirement ces informations exactes :
1. **Identité du Responsable de traitement :**
   - Établissement **HUGO SERVICES EB PLUS**, représenté par son Gérant **Monsieur DOSSOU Hugues Senan**, situé à Abomey-Calavi, Quartier Cococodji (Tél : +229 01 97 33 89 31 / E-mail : ydossou22@gmail.com).
2. **Référence officielle de l'autorisation :**
   - Mentionner explicitement : *"Traitement autorisé par l'Autorité de Protection des Données Personnelles (APDP) du Bénin suivant la Délibération n° 2026-677/AT/APDP/DST/SC du 21 octobre 2026 (valable 2 ans)."*
3. **Données collectées & Finalités exclusives :**
   - Lister : nom, prénom(s), e-mail, téléphone, localisation géographique, photo de profil artisan, certificats (CQM), métiers, ville, adresse IP, traces de connexion, références du terminal.
   - Préciser que les données servent **uniquement** à : la mise en relation clients/artisans, la gestion des comptes, la vérification d'identité, l'amélioration du service et l'expérience utilisateur.
   - Préciser explicitement qu'aucune donnée n'est vendue ni utilisée à des fins commerciales par des tiers. Décrire les sous-traitants techniques nécessaires : Google/Firebase, Cloudinary pour les médias et FedaPay pour les recharges de prestations (identifiant du compte, e-mail et téléphone transmis au lancement d'une recharge).
4. **Transfert international :**
   - Informer que les données sont hébergées sur l'infrastructure Cloud de **Google LLC (États-Unis)**.
5. **Durées de conservation :**
   - Conservation limitée à **6 mois après la dernière activité** constatée sur la plateforme, et **60 jours** pour les cookies et traces de connexion.

---

## 🎯 TÂCHE 5 : INTERFACES POUR L'EXERCICE DES DROITS DES UTILISATEURS
**Exigence APDP (Point 3.e) :** Garantir aux personnes concernées les droits d'**accès**, de **portabilité**, d'**opposition**, de **rectification**, de **suppression** et d'**effacement / droit à l'oubli** (articles 437, 438, 440, 441 et 443 du Code du numérique), avec des modalités pratiques claires.

### Directives d'implémentation :
Dans l'espace **"Mon Compte / Confidentialité & Données"** de l'application mobile et web, implémente les fonctionnalités fonctionnelles suivantes :
1. **Droit d'accès & de rectification :**
   - Formulaire permettant à l'utilisateur de visualiser et modifier directement toutes ses informations personnelles.
2. **Droit à la portabilité (Export des données) :**
   - Ajoute un bouton **"Télécharger mes données personnelles"**.
   - Au clic, génère et télécharge un fichier structuré (`.json` ou `.csv` / `.pdf`) contenant l'intégralité des données du profil de l'utilisateur, son historique de prestations et ses devis.
3. **Droit d'opposition :**
   - Ajoute des interrupteurs (toggles) permettant de désactiver la géolocalisation en arrière-plan ou les notifications non essentielles.
4. **Droit à l'effacement / Droit à l'oubli (Suppression immédiate) :**
   - Ajoute un bouton rouge **"Supprimer définitivement mon compte et mes données"**.
   - Après double confirmation (mot de passe ou code OTP), déclenche la suppression immédiate et irréversible de toutes ses données personnelles dans la base de données et le stockage fichiers.
5. **Canal de contact direct :**
   - Affiche un formulaire ou lien `mailto:ydossou22@gmail.com` dédié aux demandes relatives aux données personnelles (réponse garantie sous délai légal).

---

## 🎯 TÂCHE 6 : RENFORCEMENT DE LA SÉCURITÉ & ADMINISTRATION (ART. 426)
**Exigence APDP (Points 4.a, 4.b, 4.e & 5.b) :** Sécuriser l'accès d'administration, imposer le renouvellement des mots de passe, journaliser les traitements et empêcher toute fuite de données.

### Directives d'implémentation :
1. **Politique de mots de passe forts & Renouvellement :**
   - Impose des mots de passe robustes (min. 8 caractères, majuscule, minuscule, chiffre, caractère spécial) lors de l'inscription.
   - **Pour les comptes Administrateurs :** Implémente une expiration forcée du mot de passe tous les **90 jours** (champ `passwordUpdatedAt`) obligeant l'administrateur à définir un nouveau mot de passe à la connexion, ainsi qu'une authentification à double facteur TOTP (code à usage unique d'une application d'authentification).
2. **Sécurisation des règles d'accès (Firestore Security Rules / API Guards) :**
   - Vérifie que les règles de base de données appliquent le **moindre privilège** : un utilisateur ne peut lire/écrire que ses propres données privées. Les numéros de téléphone privés ne doivent jamais être exposés publiquement dans les requêtes API non autorisées.
   - Restreins l'accès au dashboard d'administration (filtrage par rôle strict `isAdmin == true` vérifié côté serveur/règles Firebase).
3. **Journal d'audit / Registre technique (Article 435) :**
   - Crée une collection sécurisée `audit_logs` (accessible uniquement aux administrateurs en lecture seule) qui trace chaque action sensible : création de compte, export de données (portabilité), suppression manuelle ou automatique (purge 6 mois), accès admin, et modification de profil.

- [ ] La référence `Délibération n° 2026-677/AT/APDP/DST/SC du 21 octobre 2026` et le nom de l'entreprise `HUGO SERVICES EB PLUS` (Gérant : `DOSSOU Hugues Senan`) figurent bien dans les mentions légales et la politique de confidentialité.