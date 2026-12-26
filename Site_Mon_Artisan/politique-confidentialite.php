<?php
$contactEmail = 'ydossou22@gmail.com';
?>
<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#12345b">
  <meta name="description" content="Politique de confidentialité du site et de l’application Mon Artisan au Bénin.">
  <title>Politique de confidentialité — Mon Artisan</title>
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
      <span class="section-kicker">Vos données, vos droits</span>
      <h1>Politique de confidentialité</h1>
      <p class="legal-intro">Cette politique explique comment Mon Artisan traite les données personnelles liées à son site public et à son application de mise en relation au Bénin.</p>

      <section>
        <h2>Responsable du traitement</h2>
        <p>Mon Artisan est éditée par HUGO SERVICES EB PLUS, représentée par son Gérant, DOSSOU Hugues Senan. Adresse : Abomey-Calavi, Quartier Cococodji. E-mail : <a href="mailto:<?= htmlspecialchars($contactEmail, ENT_QUOTES, 'UTF-8') ?>"><?= htmlspecialchars($contactEmail, ENT_QUOTES, 'UTF-8') ?></a>.</p>
        <p>Traitement autorisé par l’APDP du Bénin suivant la Délibération n° 2026-677/AT/APDP/DST/SC du 21 octobre 2026.</p>
      </section>

      <section>
        <h2>Données et finalités</h2>
        <p>Selon les fonctionnalités utilisées, l’application traite notamment les coordonnées de compte, les métiers, la localisation, les photos, les commandes, les avis, les traces nécessaires au service et le jeton technique FCM pour transmettre les notifications push. L’horodatage précis d’activité et ce jeton sont supprimés après 60 jours d’inactivité.</p>
        <p>Sur le site public, les profils artisans disponibles peuvent être présentés avec leur nom, photo de profil, métier et catégorie, ville et quartier, expérience, avis et statut de vérification. Le site ne reçoit ni n’affiche le téléphone, l’e-mail, l’identifiant du compte, la position GPS précise, les documents de vérification ou les données financières de l’artisan.</p>
        <p>Les résultats sont fournis par les profils professionnels enregistrés dans Mon Artisan. Pour contacter un artisan, utilisez l’application.</p>
      </section>

      <section>
        <h2>Hébergement et prestataires</h2>
        <p>Les données de l’application sont hébergées par Google/Firebase. Cloudinary traite les médias de profil. Lorsqu’un artisan lance une recharge dans l’application, les informations nécessaires à cette opération peuvent être communiquées à FedaPay.</p>
        <p>Pour afficher cette page, le site charge les polices Google Fonts et les ressources Tailwind CSS et Font Awesome depuis leurs CDN. Ces services reçoivent les requêtes nécessaires au chargement de ces ressources. Le site n’intègre pas de publicité ni d’outil de suivi analytique.</p>
      </section>

      <section>
        <h2>Conservation</h2>
        <p>Après 180 jours d’inactivité, l’accès au compte est suspendu et une revue administrative est ouverte. Si l’administration choisit la pseudonymisation, les données personnelles actives sont retirées ou remplacées et une copie de restauration protégée est conservée pendant 60 jours. Le titulaire peut demander une restauration pendant cette période; l’administration décide de la réactivation. Une demande déposée avant l’échéance ouvre un délai de traitement administratif de 7 jours. Les médias Cloudinary sont supprimés lors de la pseudonymisation et ne sont pas restaurés. À l’expiration, la copie et le compte Firebase Authentication sont supprimés définitivement. Un verrou technique limité à l’identifiant du compte est conservé au maximum deux heures pour l’expiration des jetons de connexion. Tant que la copie de restauration existe, le traitement est réversible et ne constitue pas une anonymisation irréversible. L’horodatage précis d’activité et le jeton FCM sont supprimés après 60 jours d’inactivité. Une échéance administrative dérivée est conservée pour déclencher la revue à J+180. Les journaux d’audit reçoivent une échéance de 60 jours et leur purge est déclenchée par une action d’administration protégée.</p>
      </section>

      <section>
        <h2>Vos droits</h2>
        <p>Vous pouvez demander l’accès, la rectification, la portabilité, l’opposition ou la suppression de vos données. Un artisan peut également demander la correction ou le retrait de son profil des résultats du site public.</p>
        <p>Écrivez à <a href="mailto:<?= htmlspecialchars($contactEmail, ENT_QUOTES, 'UTF-8') ?>"><?= htmlspecialchars($contactEmail, ENT_QUOTES, 'UTF-8') ?></a>. Les demandes liées au compte peuvent aussi être faites depuis la rubrique « Confidentialité et données » de l’application.</p>
      </section>
    </div>
  </main>

  <footer class="site-footer">
    <div class="site-container footer-bottom legal-footer">
      <span>© <?= (int)date('Y') ?> Mon Artisan. Tous droits réservés.</span>
      <a href="politique-cookies.php">Cookies et traces</a>
      <a href="index.php">Retour à l’accueil</a>
    </div>
  </footer>
</body>
</html>
