/*
 * Configuration de la PWA Mon Artisan (version test iPhone)
 * ------------------------------------------------------------------
 * Mode actuel : "démo-test" — les données viennent de js/data.js
 * (artisans d'exemple) et les actions des testeurs (commandes,
 * favoris, messages, profil) sont conservées uniquement sur
 * l'appareil, dans le stockage local du navigateur.
 *
 * Pour brancher le vrai backend plus tard (même base que l'app
 * Flutter : Firebase Auth + Firestore), renseigner ici la config
 * Firebase Web (créer une "Web app" dans la console Firebase du
 * projet) puis adapter la couche données de js/app.js — les écrans
 * et les parcours testeurs, eux, ne changent pas.
 */
window.MONARTISAN_CONFIG = {
  version: "pwa-test-1.0.0",
  mode: "demo-test",
  apiBaseUrl: "",
  firebase: null,
  // Code de démonstration accepté par l'écran de connexion de test
  // (aucun SMS réel n'est envoyé dans la version test).
  demoOtpCode: "1234"
};
