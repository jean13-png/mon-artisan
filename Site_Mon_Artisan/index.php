<?php
$siteName = 'Mon Artisan';
$contactPhone = '+229 01 97 33 89 31';
$whatsAppPhone = '2290197338931';
$contactEmail = 'ydossou22@gmail.com';
$year = date('Y');
$services = [
  ['name' => 'Électricité', 'summary' => 'Installation & dépannage', 'icon' => 'fa-plug', 'color' => 'blue'],
  ['name' => 'Plomberie', 'summary' => 'Réparation & entretien', 'icon' => 'fa-faucet-drip', 'color' => 'teal'],
  ['name' => 'Menuiserie', 'summary' => 'Bois & agencement', 'icon' => 'fa-hammer', 'color' => 'orange'],
  ['name' => 'Coiffure & beauté', 'summary' => 'Soins & mise en beauté', 'icon' => 'fa-scissors', 'color' => 'pink'],
  ['name' => 'Informatique', 'summary' => 'Ordinateurs & téléphones', 'icon' => 'fa-laptop-medical', 'color' => 'red'],
  ['name' => 'Maçonnerie', 'summary' => 'Construction & rénovation', 'icon' => 'fa-trowel-bricks', 'color' => 'green'],
];
?>
<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#12345b">
  <meta name="description" content="Trouvez un artisan de confiance près de chez vous au Bénin. Découvrez les métiers et contactez directement les professionnels avec Mon Artisan.">
  <title><?= htmlspecialchars($siteName, ENT_QUOTES, 'UTF-8') ?> — Les bons artisans, près de chez vous</title>
  <link rel="icon" type="image/png" href="assets/images/mon-artisan-icon.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css">
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      theme: {
        extend: {
          colors: {
            artisan: {
              navy: '#12345b',
              blue: '#1e4f83',
              red: '#d94a3a',
              cream: '#f7f6f2',
              ink: '#172333'
            }
          },
          fontFamily: {
            sans: ['DM Sans', 'sans-serif'],
            display: ['Manrope', 'sans-serif']
          }
        }
      }
    };
  </script>
  <link rel="stylesheet" href="assets/css/style.css">
</head>
<body class="font-sans text-artisan-ink antialiased">
  <a class="skip-link" href="#contenu">Aller au contenu</a>

  <div class="topline">
    <div class="site-container flex items-center justify-between gap-4">
      <p><i class="fa-solid fa-location-dot" aria-hidden="true"></i> Une plateforme pensée pour les talents du Bénin</p>
      <a href="mailto:<?= htmlspecialchars($contactEmail, ENT_QUOTES, 'UTF-8') ?>">Une question ? <span>Écrivez-nous</span> <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>
    </div>
  </div>

  <header class="site-header" id="accueil">
    <div class="site-container header-inner">
      <a class="brand" href="#accueil" aria-label="Mon Artisan, accueil">
        <img src="assets/images/mon-artisan-icon.png" alt="" width="44" height="44">
        <span>Mon <strong>Artisan</strong><small>Le savoir-faire près de vous</small></span>
      </a>
      <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="main-nav" aria-label="Ouvrir le menu">
        <i class="fa-solid fa-bars" aria-hidden="true"></i>
      </button>
      <nav class="main-nav" id="main-nav" aria-label="Navigation principale">
        <a href="#recherche">Trouver un artisan</a>
        <a href="#metiers">Les métiers</a>
        <a href="#fonctionnement">Comment ça marche</a>
        <a href="#artisans">Espace artisan</a>
        <a class="nav-cta" href="#contact">Nous contacter <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>
      </nav>
    </div>
  </header>

  <main id="contenu">
    <section class="hero-section">
      <div class="hero-orb hero-orb-one" aria-hidden="true"></div>
      <div class="hero-orb hero-orb-two" aria-hidden="true"></div>
      <div class="site-container hero-grid">
        <div class="hero-copy" data-reveal>
          <div class="eyebrow"><span class="eyebrow-dot"></span> Le talent local, en toute simplicité</div>
          <h1>Les bons artisans,<br><span>près de chez vous.</span></h1>
          <p class="hero-description">Un souci à la maison ou un projet en tête ? Découvrez les professionnels de votre quartier et prenez contact simplement.</p>
          <div class="hero-actions">
            <a class="button button-primary" href="#metiers">Explorer les métiers <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>
            <a class="button button-secondary" href="#fonctionnement"><span class="play-icon"><i class="fa-solid fa-play" aria-hidden="true"></i></span> Comment ça marche</a>
          </div>
          <div class="hero-note">
            <span class="note-icon"><i class="fa-solid fa-handshake-angle" aria-hidden="true"></i></span>
            <span><strong>La bonne personne pour le bon service.</strong><small>Une mise en relation directe, sans détour.</small></span>
          </div>
        </div>
        <div class="hero-visual" data-reveal>
          <div class="hero-photo-wrap">
            <img class="hero-photo" src="assets/images/artisan-soudeur.jpeg" alt="Artisan béninois au travail dans son atelier">
            <div class="photo-shade"></div>
            <div class="photo-caption">
              <span class="caption-mark"><i class="fa-solid fa-screwdriver-wrench" aria-hidden="true"></i></span>
              <span><strong>Le geste juste.</strong><small>Le professionnel qu’il vous faut.</small></span>
            </div>
          </div>
          <div class="floating-card location-card">
            <span class="floating-icon location-icon"><i class="fa-solid fa-location-dot" aria-hidden="true"></i></span>
            <span><small>Votre quartier</small><strong>Votre artisan</strong></span>
            <i class="fa-solid fa-arrow-right card-arrow" aria-hidden="true"></i>
          </div>
          <div class="floating-card service-card">
            <span class="service-check"><i class="fa-solid fa-check" aria-hidden="true"></i></span>
            <span><strong>Des métiers variés</strong><small>Un savoir-faire à portée de main</small></span>
          </div>
          <div class="visual-dots" aria-hidden="true"></div>
        </div>
      </div>
      <div class="hero-bottom">
        <div class="site-container hero-bottom-inner">
          <span>Un service pour les besoins du quotidien</span>
          <div><i class="fa-solid fa-bolt" aria-hidden="true"></i> Dépannage <b></b> <i class="fa-solid fa-house" aria-hidden="true"></i> Maison <b></b> <i class="fa-solid fa-star" aria-hidden="true"></i> Bien-être</div>
        </div>
      </div>
    </section>

    <section class="directory-search" id="recherche">
      <div class="site-container directory-search-inner">
        <div class="directory-search-heading">
          <span class="search-mark"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i></span>
          <div>
            <h2>Trouvez un professionnel</h2>
            <p>Recherchez dans les profils artisans disponibles sur Mon Artisan.</p>
          </div>
        </div>
        <form class="directory-search-form" id="artisan-search">
          <label class="search-field">
            <span>Métier ou besoin</span>
            <span class="input-wrap"><i class="fa-solid fa-toolbox" aria-hidden="true"></i><input id="search-query" name="query" type="search" maxlength="80" placeholder="Ex. coiffure, maintenancier..." autocomplete="off"></span>
          </label>
          <label class="search-field">
            <span>Ville ou quartier <small>(facultatif)</small></span>
            <span class="input-wrap"><i class="fa-solid fa-location-dot" aria-hidden="true"></i><input id="search-city" name="city" type="search" maxlength="80" placeholder="Ex. Cotonou, Calavi..." autocomplete="address-level2"></span>
          </label>
          <button class="button button-primary search-submit" type="submit"><span>Rechercher</span><i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>
        </form>
        <p class="search-status" id="search-status" role="status" aria-live="polite"></p>
      </div>
    </section>

    <section class="search-results-section" id="search-results" hidden aria-labelledby="results-title">
      <div class="site-container">
        <div class="section-heading results-heading">
          <div>
            <span class="section-kicker">Résultats de recherche</span>
            <h2 id="results-title">Des artisans pour votre besoin</h2>
          </div>
          <span class="results-count" id="results-count"></span>
        </div>
        <div class="artisan-results-grid" id="artisan-results"></div>
        <p class="results-disclaimer">Les informations affichées viennent des profils professionnels. Pour contacter un artisan, utilisez l’application Mon Artisan.</p>
      </div>
    </section>

    <section class="intro-strip" aria-label="Les atouts de Mon Artisan">
      <div class="site-container intro-grid">
        <div><span class="intro-icon"><i class="fa-solid fa-people-group" aria-hidden="true"></i></span><span><strong>Des professionnels locaux</strong><small>Près de chez vous</small></span></div>
        <div><span class="intro-icon"><i class="fa-regular fa-comments" aria-hidden="true"></i></span><span><strong>Un contact direct</strong><small>Échangez simplement</small></span></div>
        <div><span class="intro-icon"><i class="fa-solid fa-compass" aria-hidden="true"></i></span><span><strong>Une recherche pratique</strong><small>Par métier et localisation</small></span></div>
      </div>
    </section>

    <section class="section services-section" id="metiers">
      <div class="site-container">
        <div class="section-heading" data-reveal>
          <div>
            <span class="section-kicker">Le bon savoir-faire</span>
            <h2>De quoi avez-vous besoin ?</h2>
            <p>Parcourez quelques métiers disponibles et trouvez le professionnel adapté à votre projet.</p>
          </div>
          <a class="text-link" href="#contact">Un autre métier ? <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>
        </div>
        <div class="services-grid">
          <?php foreach ($services as $service): ?>
            <?php
            $message = 'Bonjour, je recherche un artisan en ' . $service['name'] . ' via Mon Artisan.';
            $serviceUrl = 'https://wa.me/' . $whatsAppPhone . '?text=' . rawurlencode($message);
            ?>
            <a class="service-tile" href="<?= htmlspecialchars($serviceUrl, ENT_QUOTES, 'UTF-8') ?>" target="_blank" rel="noopener noreferrer" data-reveal>
              <span class="service-icon icon-<?= htmlspecialchars($service['color'], ENT_QUOTES, 'UTF-8') ?>"><i class="fa-solid <?= htmlspecialchars($service['icon'], ENT_QUOTES, 'UTF-8') ?>" aria-hidden="true"></i></span>
              <span class="service-copy"><strong><?= htmlspecialchars($service['name'], ENT_QUOTES, 'UTF-8') ?></strong><small><?= htmlspecialchars($service['summary'], ENT_QUOTES, 'UTF-8') ?></small></span>
              <i class="fa-solid fa-arrow-up-right-from-square tile-arrow" aria-hidden="true"></i>
            </a>
          <?php endforeach; ?>
        </div>
        <p class="services-footnote"><i class="fa-regular fa-circle-check" aria-hidden="true"></i> Les métiers affichés illustrent les catégories proposées. La disponibilité dépend de votre zone.</p>
      </div>
    </section>

    <section class="section how-section" id="fonctionnement">
      <div class="site-container">
        <div class="center-heading" data-reveal>
          <span class="section-kicker">Simple comme bonjour</span>
          <h2>Votre projet, en trois étapes.</h2>
          <p>Mon Artisan vous aide à passer de votre besoin à la bonne rencontre.</p>
        </div>
        <div class="steps-grid">
          <article class="step-card" data-reveal>
            <span class="step-number">01</span>
            <span class="step-icon"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i></span>
            <h3>Décrivez votre besoin</h3>
            <p>Choisissez le métier recherché et indiquez votre localisation.</p>
          </article>
          <div class="step-connector" aria-hidden="true"><i class="fa-solid fa-arrow-right"></i></div>
          <article class="step-card" data-reveal>
            <span class="step-number">02</span>
            <span class="step-icon"><i class="fa-regular fa-address-card" aria-hidden="true"></i></span>
            <h3>Découvrez les profils</h3>
            <p>Consultez les informations et les compétences des artisans.</p>
          </article>
          <div class="step-connector" aria-hidden="true"><i class="fa-solid fa-arrow-right"></i></div>
          <article class="step-card" data-reveal>
            <span class="step-number">03</span>
            <span class="step-icon"><i class="fa-regular fa-message" aria-hidden="true"></i></span>
            <h3>Prenez contact</h3>
            <p>Échangez directement avec le professionnel pour convenir de la suite.</p>
          </article>
        </div>
      </div>
    </section>

    <section class="artisan-section" id="artisans">
      <div class="site-container artisan-grid">
        <div class="artisan-visual" data-reveal>
          <div class="artisan-image-card">
            <img src="assets/images/artisan-soudeur.jpeg" alt="Un professionnel met son savoir-faire au service de ses clients" loading="lazy">
            <span class="artisan-photo-label"><i class="fa-solid fa-star" aria-hidden="true"></i> Votre métier mérite d’être vu</span>
          </div>
          <div class="artisan-sticker"><i class="fa-solid fa-toolbox" aria-hidden="true"></i><span>Votre savoir-faire<br><strong>a de la valeur.</strong></span></div>
        </div>
        <div class="artisan-copy" data-reveal>
          <span class="section-kicker section-kicker-light">Vous êtes artisan ?</span>
          <h2>Faites connaître votre métier.</h2>
          <p>Présentez vos compétences, partagez votre localisation et facilitez la prise de contact avec les personnes qui recherchent votre savoir-faire.</p>
          <ul class="artisan-benefits">
            <li><i class="fa-solid fa-circle-check" aria-hidden="true"></i> Mettez votre profil professionnel en valeur</li>
            <li><i class="fa-solid fa-circle-check" aria-hidden="true"></i> Présentez vos métiers et vos réalisations</li>
            <li><i class="fa-solid fa-circle-check" aria-hidden="true"></i> Échangez directement avec vos clients</li>
          </ul>
          <a class="button button-light" href="https://wa.me/<?= htmlspecialchars($whatsAppPhone, ENT_QUOTES, 'UTF-8') ?>?text=Bonjour%2C%20je%20souhaite%20en%20savoir%20plus%20sur%20Mon%20Artisan%20en%20tant%20qu%E2%80%99artisan." target="_blank" rel="noopener noreferrer">
            Rejoindre la communauté <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
          </a>
          <small class="artisan-contact-note">Contactez notre équipe pour découvrir les modalités d’inscription.</small>
        </div>
      </div>
    </section>

    <section class="section promise-section">
      <div class="site-container promise-grid">
        <div class="promise-copy" data-reveal>
          <span class="section-kicker">Plus qu’un service</span>
          <h2>Le talent d’ici,<br><span>au cœur de vos projets.</span></h2>
          <p>Mon Artisan rapproche les personnes qui ont un besoin des professionnels qui ont le savoir-faire. Une plateforme conçue pour valoriser les métiers et simplifier les rencontres.</p>
          <a class="text-link" href="#contact">Parlons de votre besoin <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>
        </div>
        <div class="promise-visual" data-reveal>
          <div class="promise-pattern" aria-hidden="true"></div>
          <div class="promise-card promise-card-main">
            <span class="promise-badge"><i class="fa-solid fa-location-dot" aria-hidden="true"></i></span>
            <div><small>À proximité</small><strong>La bonne adresse<br>pour votre projet.</strong></div>
            <div class="mini-map" aria-hidden="true">
              <span class="map-line map-line-one"></span><span class="map-line map-line-two"></span><span class="map-line map-line-three"></span>
              <i class="fa-solid fa-location-dot map-pin pin-one"></i><i class="fa-solid fa-location-dot map-pin pin-two"></i><i class="fa-solid fa-location-dot map-pin pin-three"></i>
            </div>
          </div>
          <div class="promise-float promise-float-one"><i class="fa-solid fa-lightbulb" aria-hidden="true"></i><span>Un projet ?<br><strong>Un pro à trouver.</strong></span></div>
          <div class="promise-float promise-float-two"><i class="fa-solid fa-comments" aria-hidden="true"></i><span>Un échange<br><strong>en toute simplicité.</strong></span></div>
        </div>
      </div>
    </section>

    <section class="faq-section">
      <div class="site-container faq-grid">
        <div class="faq-intro" data-reveal>
          <span class="section-kicker">On vous répond</span>
          <h2>Quelques questions<br>fréquentes.</h2>
          <p>Vous souhaitez en savoir plus ? Notre équipe est là pour vous guider.</p>
          <a href="mailto:<?= htmlspecialchars($contactEmail, ENT_QUOTES, 'UTF-8') ?>" class="text-link">Contacter l’équipe <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>
        </div>
        <div class="faq-list" data-reveal>
          <details>
            <summary>Comment trouver un artisan ? <i class="fa-solid fa-plus" aria-hidden="true"></i></summary>
            <p>Parcourez les métiers, recherchez un professionnel selon votre besoin et votre localisation, puis consultez son profil dans l’application Mon Artisan.</p>
          </details>
          <details>
            <summary>Comment se passe le contact avec l’artisan ? <i class="fa-solid fa-plus" aria-hidden="true"></i></summary>
            <p>La plateforme facilite la mise en relation. Vous échangez ensuite directement avec l’artisan pour préciser votre demande et organiser la prestation.</p>
          </details>
          <details>
            <summary>Je suis artisan : comment rejoindre Mon Artisan ? <i class="fa-solid fa-plus" aria-hidden="true"></i></summary>
            <p>Contactez l’équipe pour être accompagné dans la création de votre profil et découvrir les conditions d’inscription.</p>
          </details>
          <details>
            <summary>Mon métier n’apparaît pas dans la liste. Que faire ? <i class="fa-solid fa-plus" aria-hidden="true"></i></summary>
            <p>La liste présentée ici n’est qu’un aperçu. Écrivez-nous pour nous indiquer votre besoin ou votre métier.</p>
          </details>
        </div>
      </div>
    </section>

    <section class="contact-section" id="contact">
      <div class="site-container contact-inner" data-reveal>
        <div class="contact-icon"><i class="fa-regular fa-paper-plane" aria-hidden="true"></i></div>
        <div>
          <span class="section-kicker section-kicker-light">Besoin d’un renseignement ?</span>
          <h2>On est là pour vous.</h2>
          <p>Une question sur la plateforme ou votre inscription ? Écrivez à notre équipe.</p>
        </div>
        <a class="button button-light contact-button" href="mailto:<?= htmlspecialchars($contactEmail, ENT_QUOTES, 'UTF-8') ?>">
          Nous contacter <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
        </a>
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div class="site-container footer-main">
      <div class="footer-brand">
        <a class="brand brand-footer" href="#accueil">
          <img src="assets/images/mon-artisan-icon.png" alt="" width="44" height="44" loading="lazy">
          <span>Mon <strong>Artisan</strong><small>Le savoir-faire près de vous</small></span>
        </a>
        <p>La plateforme qui rapproche les talents locaux des besoins du quotidien.</p>
      </div>
      <div class="footer-links">
        <strong>Découvrir</strong>
        <a href="#metiers">Les métiers</a>
        <a href="#fonctionnement">Comment ça marche</a>
        <a href="#artisans">Espace artisan</a>
        <a href="politique-confidentialite.php">Confidentialité</a>
        <a href="politique-cookies.php">Cookies et traces</a>
      </div>
      <div class="footer-links">
        <strong>Nous contacter</strong>
        <a href="mailto:<?= htmlspecialchars($contactEmail, ENT_QUOTES, 'UTF-8') ?>"><?= htmlspecialchars($contactEmail, ENT_QUOTES, 'UTF-8') ?></a>
        <a href="tel:<?= htmlspecialchars(preg_replace('/\s+/', '', $contactPhone), ENT_QUOTES, 'UTF-8') ?>"><?= htmlspecialchars($contactPhone, ENT_QUOTES, 'UTF-8') ?></a>
        <a href="https://wa.me/<?= htmlspecialchars($whatsAppPhone, ENT_QUOTES, 'UTF-8') ?>" target="_blank" rel="noopener noreferrer">WhatsApp <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>
      </div>
    </div>
    <div class="site-container footer-bottom">
      <span>© <?= (int)$year ?> <?= htmlspecialchars($siteName, ENT_QUOTES, 'UTF-8') ?>. Tous droits réservés.</span>
      <span>Fait avec soin au Bénin <i class="fa-solid fa-heart" aria-hidden="true"></i></span>
    </div>
  </footer>

  <script src="assets/js/site.js" defer></script>
</body>
</html>
