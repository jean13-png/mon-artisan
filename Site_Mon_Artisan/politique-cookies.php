<?php
$contactEmail = 'ydossou22@gmail.com';
?>
<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#12345b">
  <meta name="description" content="Informations sur les cookies, le stockage local et les traces de connexion de Mon Artisan.">
  <title>Cookies et traces — Mon Artisan</title>
  <link rel="icon" type="image/png" href="assets/images/mon-artisan-icon.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css">
  <link rel="stylesheet" href="assets/css/style.css">
</head>
<body class="font-sans text-artisan-ink antialiased">
  <a class="skip-link" href="#contenu">Aller au contenu</a>
  <header class="site-header">
    <div class="site-container header-inner">
      <a class="brand" href="index.php" aria-label="Mon Artisan, accueil">
        <img src="assets/images/mon-artisan-icon.png" alt="" width="44" height="44">
        <span>Mon <strong>Artisan</strong><small>Le savoir-faire près de vous</small></span>
      </a>
      <a class="nav-cta" href="index.php">Retour au site <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>
    </div>
  </header>

  <main class="legal-page" id="contenu">
    <div class="site-container legal-page-inner">
      <span class="section-kicker">Information technique &amp; vie privée</span>
      <h1>Cookies et traces de connexion</h1>
      <p class="legal-intro">Cette page décrit les stockages et traces utilisés par le site public et l’application Mon Artisan, leurs finalités et les durées constatées dans le code.</p>

      <section>
        <h2>Site public</h2>
        <p>Le code PHP du site public ne configure pas de cookie applicatif, de session utilisateur ni d’outil publicitaire ou analytique. Le site charge toutefois des polices et des ressources depuis des services tiers (Google Fonts, Tailwind CSS et Font Awesome) ; ces fournisseurs reçoivent les requêtes nécessaires au chargement de leurs ressources. Leurs éventuelles traces techniques relèvent de leurs propres services.</p>
      </section>

      <section>
        <h2>Application mobile</h2>
        <p>L’application mobile ne dépose pas de cookies web. Elle utilise le stockage local nécessaire à son fonctionnement. La politique détaillée est également accessible depuis Paramètres → Politique relative aux cookies dans l’application.</p>
      </section>

      <section>
        <h2>Application Web : session et préférence locale</h2>
        <p>Firebase Authentication utilise une persistance de session du navigateur pour maintenir et sécuriser la connexion ; la session prend fin avec la session du navigateur. Aucun cookie publicitaire ou outil analytique tiers n’est configuré dans l’application.</p>
        <p>Le choix d’accepter ou de refuser les technologies facultatives est mémorisé dans le stockage local du navigateur pendant 60 jours maximum. Cette préférence n’est pas un cookie. Aucun cookie publicitaire ni outil analytique tiers n’est actuellement configuré ; les traitements essentiels à l’authentification, à la sécurité et au fonctionnement du service restent actifs quel que soit ce choix.</p>
      </section>

      <section>
        <h2>Traces d’activité du compte</h2>
        <p>L’horodatage précis de dernière activité et le jeton FCM utilisé pour les notifications push sont supprimés après 60 jours d’inactivité par une tâche quotidienne. Le code de l’application ne stocke volontairement ni adresse IP ni user-agent dans ce profil. Une échéance administrative dérivée est conservée pour déclencher la revue à J+180. À 180 jours, l’accès au compte est suspendu. Si l’administration choisit la pseudonymisation, les médias Cloudinary sont supprimés et une copie de restauration protégée demeure pendant 60 jours; le titulaire peut demander une restauration et l’administration décide. Une demande déposée avant l’échéance ouvre un délai de traitement de 7 jours. À l’expiration, la copie et les données personnelles qu’elle contient sont purgées définitivement. Un verrou contenant uniquement l’identifiant du compte est conservé au maximum deux heures pour l’expiration des jetons de connexion. Pendant la fenêtre de restauration, il s’agit d’une pseudonymisation réversible et non d’une anonymisation irréversible.</p>
      </section>

      <section>
        <h2>Journaux d’audit</h2>
        <p>Les journaux d’audit de l’application reçoivent une échéance de 60 jours. Dans le code actuel, leur suppression est déclenchée par une action d’administration protégée par le second facteur. Une éventuelle règle TTL configurée directement dans Firebase Console doit être vérifiée séparément.</p>
      </section>

      <section>
        <h2>Référence APDP</h2>
        <p>Cette information répond au point 3.d relatif aux cookies et aux traces de connexion. Consultez le site de l’<a href="https://www.apdp.bj/" target="_blank" rel="noopener noreferrer">Autorité de Protection des Données Personnelles du Bénin (www.apdp.bj)</a>. L’adresse d’un modèle précis n’a pas été confirmée.</p>
        <p>Pour toute question relative à vos données, écrivez à <a href="mailto:<?= htmlspecialchars($contactEmail, ENT_QUOTES, 'UTF-8') ?>"><?= htmlspecialchars($contactEmail, ENT_QUOTES, 'UTF-8') ?></a>.</p>
      </section>
    </div>
  </main>

  <footer class="site-footer">
    <div class="site-container footer-bottom legal-footer">
      <span>© <?= (int)date('Y') ?> Mon Artisan. Tous droits réservés.</span>
      <a href="politique-confidentialite.php">Confidentialité</a>
      <a href="index.php">Retour à l’accueil</a>
    </div>
  </footer>
</body>
</html>
