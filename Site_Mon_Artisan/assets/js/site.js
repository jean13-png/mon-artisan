(() => {
  const functionsUrl = 'https://us-central1-mon-artisan-6eccb.cloudfunctions.net';
  const menuToggle = document.querySelector('.menu-toggle');
  const navigation = document.querySelector('#main-nav');

  if (menuToggle && navigation) {
    menuToggle.addEventListener('click', () => {
      const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
      menuToggle.setAttribute('aria-expanded', String(!isOpen));
      menuToggle.setAttribute('aria-label', isOpen ? 'Ouvrir le menu' : 'Fermer le menu');
      menuToggle.innerHTML = `<i class="fa-solid ${isOpen ? 'fa-bars' : 'fa-xmark'}" aria-hidden="true"></i>`;
      navigation.classList.toggle('is-open', !isOpen);
    });

    navigation.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        menuToggle.setAttribute('aria-expanded', 'false');
        menuToggle.setAttribute('aria-label', 'Ouvrir le menu');
        menuToggle.innerHTML = '<i class="fa-solid fa-bars" aria-hidden="true"></i>';
        navigation.classList.remove('is-open');
      });
    });
  }

  const searchForm = document.querySelector('#artisan-search');
  const searchStatus = document.querySelector('#search-status');
  const resultsSection = document.querySelector('#search-results');
  const resultsContainer = document.querySelector('#artisan-results');
  const resultsCount = document.querySelector('#results-count');

  const setSearchStatus = (message, state = '') => {
    searchStatus.textContent = message;
    if (state) {
      searchStatus.dataset.state = state;
    } else {
      delete searchStatus.dataset.state;
    }
  };

  const addText = (parent, tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
  };

  const renderArtisan = (artisan) => {
    const card = document.createElement('article');
    card.className = 'artisan-result-card';

    const top = document.createElement('div');
    top.className = 'artisan-result-top';
    const photoUrl = typeof artisan.photoUrl === 'string' ? artisan.photoUrl : '';
    if (photoUrl.startsWith('https://')) {
      const photo = document.createElement('img');
      photo.className = 'artisan-result-photo';
      photo.src = photoUrl;
      photo.alt = `Photo de ${artisan.name || 'l’artisan'}`;
      photo.loading = 'lazy';
      photo.referrerPolicy = 'no-referrer';
      photo.addEventListener('error', () => {
        const avatar = document.createElement('span');
        avatar.className = 'artisan-result-avatar';
        avatar.textContent = (artisan.name || 'A').trim().charAt(0).toUpperCase();
        photo.replaceWith(avatar);
      }, { once: true });
      top.append(photo);
    } else {
      const avatar = document.createElement('span');
      avatar.className = 'artisan-result-avatar';
      avatar.textContent = (artisan.name || 'A').trim().charAt(0).toUpperCase();
      top.append(avatar);
    }

    const title = document.createElement('div');
    title.className = 'artisan-result-title';
    addText(title, 'h3', '', artisan.name || 'Artisan');
    addText(
      title,
      'p',
      '',
      [artisan.metier, artisan.category].filter(Boolean).join(' · ') || 'Professionnel',
    );
    if (artisan.verified === true) {
      const verified = addText(title, 'span', 'verified-label', 'Profil vérifié');
      const verifiedIcon = document.createElement('i');
      verifiedIcon.className = 'fa-solid fa-circle-check';
      verifiedIcon.setAttribute('aria-hidden', 'true');
      verified.prepend(verifiedIcon, document.createTextNode(' '));
    }
    top.append(title);
    card.append(top);

    const details = document.createElement('div');
    details.className = 'artisan-result-details';
    const location = document.createElement('span');
    location.className = 'artisan-result-location';
    const locationIcon = document.createElement('i');
    locationIcon.className = 'fa-solid fa-location-dot';
    locationIcon.setAttribute('aria-hidden', 'true');
    location.append(locationIcon, document.createTextNode(
      [artisan.quartier, artisan.city].filter(Boolean).join(', ') || 'Bénin',
    ));
    details.append(location);

    const rating = document.createElement('span');
    rating.className = 'artisan-result-rating';
    const ratingIcon = document.createElement('i');
    ratingIcon.className = 'fa-solid fa-star';
    ratingIcon.setAttribute('aria-hidden', 'true');
    rating.append(ratingIcon, document.createTextNode(
      artisan.reviewCount > 0
        ? `${Number(artisan.rating).toFixed(1)} (${artisan.reviewCount})`
        : 'Nouveau',
    ));
    details.append(rating);
    card.append(details);

    const experience = Number(artisan.experience) || 0;
    addText(
      card,
      'div',
      'artisan-result-experience',
      experience > 0
        ? `${experience} an${experience > 1 ? 's' : ''} d’expérience`
        : 'Profil professionnel',
    );
    return card;
  };

  if (searchForm && searchStatus && resultsSection && resultsContainer && resultsCount) {
    searchForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const query = document.querySelector('#search-query').value.trim();
      const city = document.querySelector('#search-city').value.trim();
      const submit = searchForm.querySelector('button[type="submit"]');

      if (!query && !city) {
        setSearchStatus('Saisissez un métier ou une ville pour lancer la recherche.', 'error');
        document.querySelector('#search-query').focus();
        return;
      }

      submit.disabled = true;
      submit.querySelector('span').textContent = 'Recherche...';
      setSearchStatus('Recherche des profils artisans disponibles...');
      resultsSection.hidden = true;

      try {
        const response = await fetch(`${functionsUrl}/searchPublicArtisans`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: { query, city } }),
        });
        let payload;
        try {
          payload = await response.json();
        } catch {
          throw new Error('Réponse de recherche invalide. Vérifiez que la fonction Firebase est déployée.');
        }
        if (!response.ok || payload.error) {
          throw new Error(payload.error?.message || 'La recherche est momentanément indisponible.');
        }

        const data = payload.result ?? payload.data;
        const artisans = Array.isArray(data?.artisans) ? data.artisans : [];
        resultsContainer.replaceChildren(...artisans.map(renderArtisan));
        resultsCount.textContent = `${artisans.length} profil${artisans.length === 1 ? '' : 's'}`;
        resultsSection.hidden = false;
        setSearchStatus(
          artisans.length
            ? 'Résultats issus des profils disponibles dans la base.'
            : 'Aucun profil disponible ne correspond à cette recherche.',
          'success',
        );
        resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (error) {
        setSearchStatus(
          error.message === 'Failed to fetch' || error instanceof TypeError
            ? 'Connexion à la base indisponible. Vérifiez le déploiement de la fonction de recherche.'
            : error.message,
          'error',
        );
      } finally {
        submit.disabled = false;
        submit.querySelector('span').textContent = 'Rechercher';
      }
    });
  }

  const revealItems = document.querySelectorAll('[data-reveal]');
  if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    revealItems.forEach((item) => item.classList.add('is-visible'));
    return;
  }

  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });

  revealItems.forEach((item) => revealObserver.observe(item));
})();
