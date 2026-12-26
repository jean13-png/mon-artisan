# Capture 4 — Exercice des droits utilisateurs

## Interface disponible

Dans **Paramètres → Confidentialité et données personnelles**, l’utilisateur peut :

- consulter et rectifier son profil depuis **Modifier mon profil** ;
- télécharger un export JSON de ses données ;
- désactiver les notifications non essentielles ;
- demander l’exercice de ses droits par e-mail au responsable des données ;
- demander l’effacement définitif de son compte après confirmation de son identité.

La suppression est initiée par l’utilisateur, après une confirmation explicite, la saisie de `SUPPRIMER` et une réauthentification par mot de passe. Le serveur tente de supprimer les médias Cloudinary, les documents Firestore associés et le compte Firebase Authentication. Une erreur de suppression Cloudinary est signalée et interrompt l’effacement afin de permettre une nouvelle tentative.

Le réglage de notifications permet de s’opposer aux rappels et informations non essentiels ; il ne remplace pas une demande générale d’opposition au traitement. Pour cette demande ou toute autre demande de droits, l’écran ouvre un e-mail au responsable des données.

## Où prendre la preuve

Ouvrir **Paramètres → Confidentialité et données personnelles** et capturer les cartes de l’écran. Si elles ne tiennent pas sur un écran, prendre plusieurs captures en faisant défiler la page. Utiliser un compte de test et masquer toutes les données personnelles.

## Références dans le dépôt

- `lib/screens/shared/settings_screen.dart` — accès à l’écran depuis les paramètres.
- `lib/screens/shared/privacy_data_screen.dart` — accès/rectification, opposition et préférences, export, contact et effacement.
- `functions/index.js` — fonctions `exportPersonalData` et `deletePersonalAccount`.

La capture prouve l’existence des parcours dans l’application ; elle ne prouve pas qu’une demande par e-mail a été traitée.
