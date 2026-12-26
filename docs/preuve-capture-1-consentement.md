# Capture 1 — Consentement à la collecte et au transfert

## Comportement constaté

L’écran d’inscription présente deux cases décochées par défaut :

- acceptation des conditions d’utilisation et de la politique de confidentialité ;
- consentement explicite à la collecte des données, à leur hébergement sur l’infrastructure de Google LLC aux États-Unis et au traitement des médias par Cloudinary.

L’inscription est bloquée tant que les deux cases ne sont pas cochées. Le consentement, sa version (`v1.1-APDP-2026-677`) et son horodatage serveur sont enregistrés dans le document utilisateur. Les règles Firestore imposent les deux valeurs à `true`, la version attendue et un horodatage égal à l’heure de la requête.

## Où prendre les preuves

1. Dans l’application, ouvrir **Créer un compte** et faire apparaître les deux cases et leurs textes avant de valider l’inscription.
2. Pour prouver l’enregistrement, utiliser un compte de test et montrer dans Firebase Console les champs `consentGiven`, `dataTransferConsent`, `consentVersion` et `consentTimestamp`. Masquer l’e-mail, l’UID et toute autre donnée personnelle.

Ne pas créer un compte réel uniquement pour la capture et ne pas montrer de secret Firebase.

## Références dans le dépôt

- `lib/screens/auth/register_screen.dart` — cases décochées par défaut, blocage de l’inscription et texte de transfert.
- `lib/providers/auth_provider.dart` — écriture des consentements et de leur version dans le profil.
- `firestore.rules` — validation des champs et de l’horodatage à la création du profil.

La capture de l’écran montre le texte et le caractère obligatoire ; l’extrait Firebase Console ou les règles source complètent la preuve de traçabilité.
