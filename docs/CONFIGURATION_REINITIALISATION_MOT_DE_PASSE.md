# Configurer les e-mails de réinitialisation Mon Artisan

L’application envoie les e-mails de réinitialisation en français. Firebase Auth conserve toutefois son modèle d’e-mail et son gestionnaire de lien par défaut tant que le modèle et l’URL d’action ne sont pas personnalisés dans la console.

## Publier le gestionnaire de lien personnalisé

Le fichier `web/password-reset.html` présente le formulaire de nouveau mot de passe aux couleurs de Mon Artisan et valide le code d’action Firebase avant d’accepter le nouveau mot de passe.

1. Construire la version Web : `flutter build web`.
2. Publier Hosting : `firebase deploy --only hosting --project mon-artisan-6eccb`.
3. Dans Firebase Console, ouvrir **Authentication > Settings > Authorized domains** et vérifier que `mon-artisan-6eccb.web.app` est autorisé.
4. Ouvrir **Authentication > Templates > Password reset**, personnaliser l’URL d’action avec :
   `https://mon-artisan-6eccb.web.app/password-reset.html`
5. Remplacer le corps du modèle par le contenu de `firebase/password_reset_email.html`, puis enregistrer.

L’URL d’action personnalisée Firebase ajoute les paramètres de vérification nécessaires au gestionnaire (`mode`, `oobCode` et `apiKey`). Ne pas retirer le placeholder `%LINK%` du modèle : il porte le lien sécurisé à usage unique.

Le nouveau mot de passe doit comporter au moins 8 caractères, une majuscule, une minuscule, un chiffre et un caractère spécial. La même règle est appliquée aux formulaires de création et de changement de mot de passe dans l’application.

Sans ces étapes dans la console Firebase et sans publication Hosting, les e-mails continueront d’utiliser l’ancien modèle et la page standard Firebase.
