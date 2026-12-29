/*
 * Configuration cliente de la PWA Mon Artisan.
 * ------------------------------------------------------------------
 * Aucune clé secrète ici : seuls les réglages publics côté navigateur.
 * Les vraies clés (FedaPay secrète, compte de service Firebase…)
 * vivent uniquement dans le .env du serveur PHP (voir api/config.php).
 *
 * apiBaseUrl : "" = même origine que la PWA (cas InfinityFree :
 * le dossier pwa/ déployé dans htdocs embarque api/*.php).
 * Si api/artisans.php ne répond pas (aperçu local), la PWA retombe
 * automatiquement sur les données de démonstration intégrées.
 */
window.MONARTISAN_CONFIG = {
  version: "pwa-prod-1.0.0",
  apiBaseUrl: "",
  demoOtpCode: "1234"
};
