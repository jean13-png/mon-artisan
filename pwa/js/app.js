/* Mon Artisan — PWA test iPhone (même parcours client que l'app Flutter)
 * ---------------------------------------------------------------------
 * Version "secours" pour les testeurs iPhone : le même parcours que
 * l'application mobile (accueil, recherche, catégories, profil
 * artisan, commande, messages, favoris, notifications), en web
 * installable sur l'écran d'accueil via Safari.
 *
 * Données : js/data.js (catégories/métiers/villes réels de l'app +
 * artisans d'exemple). Les actions du testeur (commandes, favoris,
 * messages, profil, avis) sont conservées sur l'appareil
 * (localStorage). Aucune donnée réelle n'est envoyée sur un serveur.
 */
(function () {
  "use strict";

  var DATA = window.MONARTISAN_DATA || { categories: {}, villes: {}, artisans: [] };
  var CONFIG = window.MONARTISAN_CONFIG || {};
  var CATEGORIES = Object.keys(DATA.categories);
  var VILLES = Object.keys(DATA.villes);
  var ARTISANS = DATA.artisans || [];
  var API_AVAILABLE = false; // true quand api/artisans.php répond (données Firestore réelles)
  var COMMISSION_RATE = 0.10; // comme dans l'app Flutter (10 %)

  /* ---------------- État local (sur l'appareil du testeur) ---------------- */
  var STORE_KEY = "monartisanPwa.v1";
  var state = {
    session: false,
    profile: { prenom: "", nom: "", email: "", tel: "+229 ", ville: "Cotonou" },
    favorites: [],
    orders: [],
    chats: {}, // artisanId -> [{from:"me"|"them"|"sys", text, time}]
    notifications: [], // {id, icon, titre, texte, lien, lu, date}
    settings: { notifs: true },
    installDismissedAt: 0
  };

  function loadState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var saved = JSON.parse(raw);
      if (saved && typeof saved === "object") {
        state = Object.assign(state, saved);
        state.profile = Object.assign(state.profile, saved.profile || {});
        state.settings = Object.assign(state.settings, saved.settings || {});
      }
    } catch (e) { /* stockage indisponible : on continue en mémoire */ }
    if (!state.notifications || !state.notifications.length) {
      state.notifications = [{
        id: "bienvenue", icon: "👋", titre: "Bienvenue sur Mon Artisan (test iPhone)",
        texte: "Ceci est la version web de test. Explorez les artisans, envoyez une demande et dites-nous ce qui ne va pas !",
        lien: "#/home", lu: false, date: new Date().toISOString()
      }];
      saveState();
    }
  }
  function saveState() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  /* ---------------- Utilitaires ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtFCFA(n) {
    var v = Math.round(Number(n) || 0);
    return v.toLocaleString("fr-FR").replace(/ /g, " ") + " FCFA";
  }
  function normalize(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  }
  function initials(name) {
    return String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2)
      .map(function (w) { return w[0].toUpperCase(); }).join("") || "?";
  }
  var AVATAR_COLORS = ["#1A3C6E", "#C0392B", "#177245", "#7D4C00", "#5B2C6F", "#0E5A6D", "#8A3324", "#2E4057"];
  function avatarColor(name) {
    var sum = 0; var s = String(name || "");
    for (var i = 0; i < s.length; i++) sum += s.charCodeAt(i);
    return AVATAR_COLORS[sum % AVATAR_COLORS.length];
  }
  function avatarHTML(name) {
    return '<div class="avatar" style="background:' + avatarColor(name) + '">' + esc(initials(name)) + "</div>";
  }
  function distLabel(a) {
    return (a.distanceKm !== null && a.distanceKm !== undefined) ? " · à " + a.distanceKm + " km" : "";
  }
  function distValue(a) { return (a.distanceKm === null || a.distanceKm === undefined) ? 9999 : a.distanceKm; }
  function starsHTML(note) {
    var full = Math.round(Number(note) || 0), out = "";
    for (var i = 1; i <= 5; i++) out += '<span class="' + (i <= full ? "" : "off") + '">★</span>';
    return '<span class="stars" aria-label="Note ' + esc(note) + ' sur 5">' + out + "</span>";
  }
  function fmtDate(iso) {
    if (!iso) return "—";
    var d = new Date(iso);
    if (isNaN(d)) return esc(iso);
    return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
  }
  function fmtTime(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  }
  function nowISO() { return new Date().toISOString(); }
  function artisanById(id) {
    for (var i = 0; i < ARTISANS.length; i++) if (ARTISANS[i].id === id) return ARTISANS[i];
    return null;
  }
  function catIcon(cat) {
    var c = normalize(cat);
    if (c.indexOf("construction") > -1) return "🏗️";
    if (c.indexOf("topographie") > -1) return "🗺️";
    if (c.indexOf("electric") > -1 || c.indexOf("energie") > -1) return "⚡";
    if (c.indexOf("automobile") > -1) return "🚗";
    if (c.indexOf("couture") > -1) return "🧵";
    if (c.indexOf("coiffure") > -1) return "💇";
    if (c.indexOf("alimentation") > -1) return "🍞";
    if (c.indexOf("ameublement") > -1) return "🪑";
    if (c.indexOf("electronique") > -1) return "🔌";
    if (c.indexOf("communication") > -1) return "🎨";
    if (c.indexOf("artisanat d") > -1) return "🎭";
    if (c.indexOf("agriculture") > -1) return "🌾";
    return "🛠️";
  }
  function toast(msg) {
    var root = $("#toast-root");
    var el = document.createElement("div");
    el.className = "toast"; el.textContent = msg;
    root.appendChild(el);
    setTimeout(function () { el.remove(); }, 3400);
  }
  function addNotif(icon, titre, texte, lien) {
    state.notifications.unshift({ id: "n" + Date.now(), icon: icon, titre: titre, texte: texte, lien: lien || "", lu: false, date: nowISO() });
    saveState(); updateBadges();
  }

  /* Statuts repris de l'app Flutter (_getStatusText) */
  var STATUS_LABELS = {
    en_attente: "En attente", acceptee: "Acceptée", diagnostic_demande: "Diagnostic",
    diagnostic_paye: "Diag. payé", diagnostic_en_cours: "En diagnostic", diagnostic_valide: "Diag. validé",
    devis_envoye: "Devis reçu", devis_accepte: "Devis accepté", devis_post_diagnostic_envoye: "Devis final",
    en_cours: "En cours", terminee: "À valider", validee: "Terminée", annulee: "Annulée", refusee: "Refusée"
  };
  function statusLabel(s) { return STATUS_LABELS[s] || s || "En attente"; }
  function statusChip(s) {
    var cls = "warn";
    if (s === "acceptee" || s === "en_cours" || s === "devis_accepte") cls = "";
    if (s === "terminee" || s === "validee") cls = "ok";
    if (s === "annulee" || s === "refusee") cls = "red";
    return '<span class="chip ' + cls + '">' + esc(statusLabel(s)) + "</span>";
  }
  var PAIEMENT_LABELS = { en_attente: "En attente", bloque: "Bloqué en sécurité", debloque: "Débloqué", rembourse: "Remboursé" };

  /* ---------------- Composants ---------------- */
  function topbar(title, backHref) {
    return '<div class="topbar">' +
      (backHref ? '<a class="iconbtn" href="' + backHref + '" aria-label="Retour">←</a>' : "") +
      "<h1>" + esc(title) + "</h1></div>";
  }
  function isFav(id) { return state.favorites.indexOf(id) > -1; }
  function favButton(a) {
    var on = isFav(a.id);
    return '<button type="button" class="fav-btn' + (on ? " active" : "") + '" data-action="fav" data-id="' + a.id + '" aria-label="Ajouter aux favoris">' + (on ? "♥" : "♡") + "</button>";
  }
  function artisanCard(a) {
    return '<a class="card artisan-card" href="#/artisan/' + a.id + '" style="display:block;text-decoration:none;color:inherit">' +
      '<div class="row">' + avatarHTML(a.nom) +
      '<div class="grow">' +
      '<p class="art-name">' + esc(a.nom) + (a.verifie ? ' <span class="verif" title="Profil vérifié">✔</span>' : "") + "</p>" +
      '<p class="art-job">' + esc(a.metier) + "</p>" +
      '<p class="art-meta">📍 ' + esc(a.ville) + " · " + esc(a.quartier) +  + distLabel(a) + "</p>" +
      '<p class="art-meta">' + starsHTML(a.note) + ' <span class="note">' + a.note + "</span> (" + a.avis + " avis)</p>" +
      "</div>" + favButton(a) + "</div>" +
      '<div style="margin-top:8px">' + (a.dispo ? '<span class="chip ok">● Disponible</span>' : '<span class="chip off">Indisponible</span>') +
      ' <span class="chip">' + esc(a.categorie) + "</span></div></a>";
  }
  function emptyState(icon, titre, texte, btnHref, btnLabel) {
    return '<div class="empty"><div class="big">' + icon + "</div><h3>" + esc(titre) + "</h3><p>" + esc(texte) + "</p>" +
      (btnHref ? '<p><a class="btn btn-blue" style="width:auto;display:inline-flex" href="' + btnHref + '">' + esc(btnLabel) + "</a></p>" : "") + "</div>";
  }

  /* ---------------- Vues ---------------- */
  function viewHome() {
    var prenom = state.profile.prenom;
    var greeting = prenom ? "Bonjour " + prenom : "Bonjour";
    var cats = CATEGORIES.slice(0, 6).map(function (c) {
      return '<a class="cat-card" href="#/categorie/' + encodeURIComponent(c) + '" style="text-decoration:none;color:inherit">' +
        '<span class="cat-ico">' + catIcon(c) + "</span><span class=\"cat-name\">" + esc(c) + "</span>" +
        '<span class="cat-count">' + DATA.categories[c].length + " métiers</span></a>";
    }).join("");
    var proches = ARTISANS.filter(function (a) { return a.dispo; })
      .sort(function (x, y) { return distValue(x) - distValue(y); }).slice(0, 4)
      .map(artisanCard).join("");
    var activeOrder = state.orders.filter(function (o) { return o.statut !== "annulee" && o.statut !== "validee"; })[0];
    var popular = ["Maçon", "Électricien bâtiment", "Plombier", "Coiffeuse / Salon de coiffure femme", "Couturière / Styliste femme", "Mécanicien moto / zemidjan"];
    var chips = popular.map(function (m) {
      return '<a class="chip" style="text-decoration:none;padding:9px 14px;font-size:13.5px" href="#/resultats?metier=' + encodeURIComponent(m) + '">' + esc(m) + "</a>";
    }).join(" ");

    return '<div class="hero">' +
      '<p class="kicker">📍 ' + esc(state.profile.ville || "Bénin") + "</p>" +
      "<h1>" + esc(greeting) + " !</h1>" +
      '<p class="sub">Trouvez un artisan de confiance près de chez vous.</p>' +
      '<form class="searchbar" id="home-search"><span aria-hidden="true" style="color:#8A96A8">⌕</span>' +
      '<input type="search" name="q" placeholder="Maçon, coiffeur, mécanicien…" aria-label="Que cherchez-vous ?">' +
      '<button type="submit">Rechercher</button></form></div>' +

      '<div class="test-strip">' + (API_AVAILABLE ? "✓ <strong>Données réelles Mon Artisan</strong> — artisans chargés depuis la base Firestore via le serveur." : "🧪 <strong>Version test pour iPhone</strong> — les artisans présentés sont des exemples pour vos retours. Aucune commande réelle n’est envoyée.") + "</div>" +

      (activeOrder ? '<div class="section"><div class="section-head"><h2>Commande en cours</h2></div>' +
        orderCard(activeOrder) + "</div>" : "") +

      '<div class="section"><div class="section-head"><h2>Catégories</h2>' +
      '<a class="link-btn" href="#/categories" style="text-decoration:none">Voir tout</a></div>' +
      '<div class="cat-grid">' + cats + "</div></div>" +

      '<div class="section"><div class="section-head"><h2>Métiers populaires</h2></div>' +
      '<div class="tag-row">' + chips + "</div></div>" +

      '<div class="section"><div class="section-head"><h2>Artisans disponibles près de chez vous</h2>' +
      '<a class="link-btn" href="#/recherche" style="text-decoration:none">Voir tout</a></div>' + proches + "</div>" +
      '<div style="height:18px"></div>';
  }

  function viewCategories() {
    var cards = CATEGORIES.map(function (c) {
      return '<a class="cat-card" href="#/categorie/' + encodeURIComponent(c) + '" style="text-decoration:none;color:inherit">' +
        '<span class="cat-ico">' + catIcon(c) + "</span><span class=\"cat-name\">" + esc(c) + "</span>" +
        '<span class="cat-count">' + DATA.categories[c].length + " métiers</span></a>";
    }).join("");
    return topbar("Toutes les catégories", "#/home") +
      '<div class="section"><p class="hint" style="margin-top:0">Les 13 catégories du répertoire des artisans au Bénin.</p>' +
      '<div class="cat-grid">' + cards + "</div></div>";
  }

  function viewCategory(cat) {
    var metiers = DATA.categories[cat] || [];
    var list = metiers.map(function (m) {
      return '<a class="menu-row" href="#/resultats?metier=' + encodeURIComponent(m) + '" style="text-decoration:none;color:inherit">' +
        '<span class="ico">' + catIcon(cat) + "</span><span>" + esc(m) + '</span><span class="chev">›</span></a>';
    }).join("");
    var arts = ARTISANS.filter(function (a) { return a.categorie === cat; });
    return topbar(cat, "#/categories") +
      '<div class="section"><p class="hint" style="margin-top:0">' + metiers.length + " métiers dans cette catégorie.</p>" + list +
      (arts.length ? '<h2 style="font-size:17px;margin:20px 0 12px">Artisans dans cette catégorie</h2>' + arts.map(artisanCard).join("") : "") +
      "</div>";
  }

  function villeOptions(selected) {
    return '<option value="">Toutes les villes</option>' + VILLES.map(function (v) {
      return '<option value="' + esc(v) + '"' + (v === selected ? " selected" : "") + ">" + esc(v) + "</option>";
    }).join("");
  }
  function quartierOptions(ville) {
    var qs = (ville && DATA.villes[ville]) || [];
    return '<option value="">Tous les quartiers</option>' + qs.map(function (q) {
      return '<option value="' + esc(q) + '">' + esc(q) + "</option>";
    }).join("");
  }

  function viewSearch(params) {
    params = params || {};
    var catOpts = '<option value="">Toutes les catégories</option>' + CATEGORIES.map(function (c) {
      return '<option value="' + esc(c) + '"' + (c === params.categorie ? " selected" : "") + ">" + esc(c) + "</option>";
    }).join("");
    var rayon = params.rayon || 25;
    return topbar("Rechercher un artisan", "#/home") +
      '<form class="section" id="search-form">' +
      '<div class="field"><label for="sf-metier">Que cherchez-vous ?</label>' +
      '<input class="input" id="sf-metier" name="metier" value="' + esc(params.metier || "") + '" placeholder="Maçon, coiffeur, mécanicien…"></div>' +
      '<div class="field"><label for="sf-cat">Catégorie</label><select class="input" id="sf-cat" name="categorie">' + catOpts + "</select></div>" +
      '<div class="field"><label for="sf-ville">Ville</label><select class="input" id="sf-ville" name="ville">' + villeOptions(params.ville || "") + "</select></div>" +
      '<div class="field"><label for="sf-quartier">Quartier</label><select class="input" id="sf-quartier" name="quartier">' + quartierOptions(params.ville || "") + "</select>" +
      '<div class="help">Sélectionnez d’abord une ville pour voir ses quartiers.</div></div>' +
      '<div class="field"><label for="sf-rayon">Rayon de recherche : <span id="rayon-val">' + rayon + " km</span></label>" +
      '<input type="range" id="sf-rayon" name="rayon" min="1" max="100" step="1" value="' + rayon + '"></div>' +
      '<div class="switch-row"><span><strong>Disponibles uniquement</strong><br><span class="hint small">Artisans libres maintenant</span></span>' +
      '<label class="switch"><input type="checkbox" id="sf-dispo" name="dispo" ' + (params.dispo ? "checked" : "") + '><span class="track"></span></label></div>' +
      '<button class="btn btn-red" type="submit" style="margin-top:12px">Rechercher des artisans</button>' +
      "</form>" +
      '<div class="section"><p class="hint center">💡 Astuce : touchez une catégorie sur l’accueil pour parcourir les métiers un par un.</p></div>';
  }

  function filterArtisans(p) {
    var q = normalize(p.metier);
    return ARTISANS.filter(function (a) {
      if (q && normalize(a.metier).indexOf(q) === -1 && normalize(a.nom).indexOf(q) === -1) return false;
      if (p.categorie && a.categorie !== p.categorie) return false;
      if (p.ville && a.ville !== p.ville) return false;
      if (p.quartier && normalize(a.quartier).indexOf(normalize(p.quartier)) === -1) return false;
      if (p.rayon && a.distanceKm !== null && a.distanceKm !== undefined && a.distanceKm > Number(p.rayon)) return false;
      if (p.dispo === "1" && !a.dispo) return false;
      return true;
    }).sort(function (x, y) { return distValue(x) - distValue(y); });
  }

  function viewResults(params) {
    var results = filterArtisans(params);
    var chips = "";
    if (params.metier) chips += '<span class="chip">« ' + esc(params.metier) + " »</span> ";
    if (params.ville) chips += '<span class="chip">' + esc(params.ville) + "</span> ";
    if (params.rayon) chips += '<span class="chip">≤ ' + esc(params.rayon) + " km</span> ";
    var body = results.length ? results.map(artisanCard).join("")
      : emptyState("🔎", "Aucun artisan trouvé", "Essayez d’élargir le rayon ou de choisir une autre ville.", "#/recherche", "Modifier ma recherche");
    return topbar("Résultats", "#/recherche") +
      '<div class="section"><p style="margin:0 0 8px"><strong>' + results.length + " artisan(s)</strong> trouvé(s)</p>" +
      (chips ? '<div class="tag-row" style="margin-bottom:12px">' + chips + "</div>" : "") + body + "</div>";
  }

  function artisanReviews(a) {
    var seed = 0;
    for (var i = 0; i < a.id.length; i++) seed += a.id.charCodeAt(i);
    var pool = [
      { n: "Serge A.", t: "Travail propre et terminé dans les délais. Je recommande.", s: 5 },
      { n: "Carole M.", t: "Très professionnel, explique bien avant de commencer. Merci !", s: 5 },
      { n: "Idriss T.", t: "Bon rapport qualité-prix, je referai appel.", s: 4 },
      { n: "Prisca D.", t: "Ponctuel et de bons conseils. Résultat impeccable.", s: 5 }
    ];
    var out = [];
    for (var k = 0; k < 3; k++) {
      var r = pool[(seed + k) % pool.length];
      out.push('<div class="review"><p style="margin:0"><strong>' + r.n + "</strong> " + starsHTML(r.s) + "</p>" +
        '<p class="muted" style="margin:4px 0 0">' + r.t + "</p></div>");
    }
    return out.join("");
  }

  function viewArtisan(id) {
    var a = artisanById(id);
    if (!a) return topbar("Artisan", "#/home") + emptyState("😕", "Artisan introuvable", "Cet artisan n’existe plus dans la version test.", "#/home", "Retour à l’accueil");
    var similar = ARTISANS.filter(function (x) { return x.categorie === a.categorie && x.id !== a.id; }).slice(0, 2);
    return topbar(a.metier, "#/home") +
      '<div class="section">' +
      '<div class="card"><div class="row">' + avatarHTML(a.nom) +
      '<div class="grow"><p class="art-name">' + esc(a.nom) + (a.verifie ? ' <span class="chip ok">✔ Vérifié</span>' : "") + "</p>" +
      '<p class="art-job">' + esc(a.metier) + "</p>" +
      '<p class="art-meta">📍 ' + esc(a.ville) + " · " + esc(a.quartier) +  + distLabel(a) + "</p>" +
      "<p>" + starsHTML(a.note) + ' <span class="note">' + a.note + "</span> <span class=\"muted\">(" + a.avis + " avis)</span></p></div>" +
      favButton(a) + "</div>" +
      '<div style="margin-top:10px">' + (a.dispo ? '<span class="chip ok">● Disponible</span>' : '<span class="chip off">Indisponible momentanément</span>') +
      ' <span class="chip">' + a.commandes + " commandes réalisées</span></div></div>" +

      '<div class="btn-row"><a class="btn btn-red" href="#/commande-nouvelle?artisan=' + a.id + '">Commander</a>' +
      '<a class="btn btn-outline" href="#/chat/' + a.id + '">✉ Message</a></div>' +
      '<a class="btn btn-ghost" href="tel:' + esc(a.tel.replace(/\s/g, "")) + '">📞 Appeler l’artisan</a>' +

      '<div class="card"><h2 style="font-size:17px;margin:0 0 8px">À propos</h2><p style="margin:0">' + esc(a.desc) + "</p></div>" +
      '<div class="card"><h2 style="font-size:17px;margin:0 0 6px">Informations</h2>' +
      '<div class="kv"><span class="k">Expérience</span><span class="v">' + a.experience + " ans</span></div>" +
      '<div class="kv"><span class="k">Rayon d’action</span><span class="v">' + a.rayonKm + " km</span></div>" +
      '<div class="kv"><span class="k">Atelier / zone</span><span class="v">' + esc(a.atelier) + "</span></div>" +
      '<div class="kv"><span class="k">Catégorie</span><span class="v">' + esc(a.categorie) + "</span></div>" +
      (a.certifs && a.certifs.length ? '<p class="small muted" style="margin:10px 0 2px">Certifications</p><div class="tag-row">' +
        a.certifs.map(function (c) { return '<span class="chip ok">🎓 ' + esc(c) + "</span>"; }).join("") + "</div>" : "") +
      "</div>" +

      '<div class="card"><div class="row"><div class="grow"><h2 style="font-size:17px;margin:0">Avis des clients</h2></div>' +
      '<div>' + starsHTML(a.note) + ' <strong>' + a.note + "</strong></div></div>" + artisanReviews(a) + "</div>" +

      (similar.length ? '<h2 style="font-size:17px;margin:18px 0 4px">Artisans similaires</h2>' + similar.map(artisanCard).join("") : "") +
      "</div>";
  }

  function viewOrderNew(params) {
    var a = artisanById(params.artisan);
    if (!a) return topbar("Nouvelle demande", "#/home") + emptyState("😕", "Artisan introuvable", "Revenez à la liste des artisans pour choisir.", "#/recherche", "Rechercher");
    var today = new Date().toISOString().slice(0, 10);
    var hours = ["08:00", "09:00", "10:00", "11:00", "14:00", "15:00", "16:00", "17:00"].map(function (h) {
      return '<option value="' + h + '">' + h + "</option>";
    }).join("");
    return topbar("Nouvelle demande", "#/artisan/" + a.id) +
      '<form class="section" id="order-form" data-artisan="' + a.id + '">' +
      '<div class="card"><div class="row">' + avatarHTML(a.nom) +
      '<div class="grow"><p class="art-name">' + esc(a.nom) + "</p><p class=\"art-job\">" + esc(a.metier) + "</p>" +
      '<p class="art-meta">📍 ' + esc(a.ville) + " · " + esc(a.quartier) + "</p></div></div></div>" +

      '<div class="field"><label for="of-nom">Votre nom complet <span class="req">*</span></label>' +
      '<input class="input" id="of-nom" name="clientNom" required value="' + esc(((state.profile.prenom + " " + state.profile.nom) || "").trim()) + '" placeholder="Ex : Awa DOSSOU"></div>' +
      '<div class="field"><label for="of-tel">Votre téléphone <span class="req">*</span></label>' +
      '<input class="input" id="of-tel" name="clientTelephone" type="tel" inputmode="tel" required value="' + esc(state.profile.tel || "+229 ") + '" placeholder="+229 97 00 00 00"></div>' +
      '<div class="field"><label>Type d’intervention</label>' +
      '<div class="segmented" id="order-type-seg">' +
      '<button type="button" class="active" data-action="order-type" data-val="panne_connue">Panne connue</button>' +
      '<button type="button" data-action="order-type" data-val="diagnostic_requis">Diagnostic requis</button></div>' +
      '<input type="hidden" name="typeCommande" id="order-type" value="panne_connue"></div>' +

      '<div class="field"><label for="of-titre">Titre de la demande <span class="req">*</span></label>' +
      '<input class="input" id="of-titre" name="titre" required placeholder="Ex : Réparer une fuite sous l’évier"></div>' +
      '<div class="field"><label for="of-desc">Description du problème <span class="req">*</span></label>' +
      '<textarea class="input" id="of-desc" name="description" required placeholder="Décrivez le travail à faire, l’état actuel, ce qui a déjà été essayé…"></textarea></div>' +
      '<div class="field"><label for="of-ville">Ville <span class="req">*</span></label>' +
      '<select class="input" id="of-ville" name="ville" required>' + villeOptions(state.profile.ville || "") + "</select></div>" +
      '<div class="field"><label for="of-quartier">Quartier <span class="req">*</span></label>' +
      '<input class="input" id="of-quartier" name="quartier" required placeholder="Ex : Akpakpa, Godomey…"></div>' +
      '<div class="field"><label for="of-adresse">Adresse précise</label>' +
      '<input class="input" id="of-adresse" name="adresse" placeholder="Repère, rue, maison…"></div>' +
      '<div class="btn-row">' +
      '<div class="field grow"><label for="of-date">Date souhaitée <span class="req">*</span></label>' +
      '<input class="input" type="date" id="of-date" name="date" required min="' + today + '"></div>' +
      '<div class="field grow"><label for="of-heure">Heure</label><select class="input" id="of-heure" name="heure">' + hours + "</select></div></div>" +
      '<div class="field"><label for="of-montant">Montant estimé (FCFA)</label>' +
      '<input class="input" type="number" inputmode="numeric" min="0" id="of-montant" name="montant" placeholder="Optionnel — l’artisan confirmera par devis">' +
      '<div class="help">Commission Mon Artisan : 10 %. Le reste revient à l’artisan.</div></div>' +
      '<div id="montant-resume"></div>' +
      '<div class="field"><label for="of-photos">Photos (3 maximum)</label>' +
      '<input class="input" type="file" id="of-photos" name="photos" accept="image/*" multiple>' +
      '<div class="photos mt" id="photo-preview"></div><div class="help">' + (API_AVAILABLE ? "Les photos seront jointes à la demande dans une prochaine étape." : "Aperçu uniquement dans la version test : les photos restent sur votre appareil.") + '</div></div>' +
      '<p class="err" id="order-err" hidden></p>' +
      '<button class="btn btn-red" type="submit">Envoyer ma demande</button>' +
      '<p class="hint center">L’artisan confirmera sa disponibilité (réponse visée sous 24 h).</p>' +
      "</form>";
  }

  function orderCard(o) {
    var a = artisanById(o.artisanId);
    var name = a ? a.nom : "Artisan";
    var job = a ? a.metier : "";
    return '<a class="card list-item" href="#/commande/' + o.id + '" style="text-decoration:none;color:inherit">' +
      '<div class="row"><div class="grow">' +
      '<p class="art-name">' + esc(o.titre || name) + "</p>" +
      '<p class="art-job">' + esc(name) + (job ? " · " + esc(job) : "") + "</p>" +
      '<p class="art-meta">📍 ' + esc(o.ville) + " · " + esc(o.quartier) + " · " + fmtDate(o.date) + " à " + esc(o.heure || "") + "</p>" +
      "</div><div style=\"text-align:right\">" + statusChip(o.statut) +
      (o.montant ? '<p style="margin:6px 0 0"><strong>' + fmtFCFA(o.montant) + "</strong></p>" : "") +
      "</div></div></a>";
  }

  var ordersFilter = "tous";
  function viewOrders() {
    var filters = [["tous", "Toutes"], ["en_attente", "En attente"], ["en_cours", "En cours"], ["terminees", "Terminées"], ["annulee", "Annulées"]];
    var tabs = filters.map(function (f) {
      return '<button type="button" class="ftab' + (ordersFilter === f[0] ? " active" : "") + '" data-action="orders-filter" data-val="' + f[0] + '">' + f[1] + "</button>";
    }).join("");
    var list = state.orders.filter(function (o) {
      if (ordersFilter === "tous") return true;
      if (ordersFilter === "terminees") return o.statut === "terminee" || o.statut === "validee";
      if (ordersFilter === "en_cours") return ["acceptee", "en_cours", "diagnostic_en_cours", "devis_envoye", "devis_accepte"].indexOf(o.statut) > -1;
      return o.statut === ordersFilter;
    });
    var body = list.length ? list.map(orderCard).join("")
      : emptyState("▤", "Aucune commande ici", "Vos demandes envoyées aux artisans apparaîtront ici.", "#/recherche", "Trouver un artisan");
    return topbar("Mes commandes", "#/home") +
      '<div class="section" style="padding-bottom:0"><div class="tabs-scroll" style="padding:0 0 4px;margin:0 -18px;padding-left:18px;padding-right:18px">' + tabs + "</div></div>" +
      '<div class="section">' + body + "</div>";
  }

  function orderStage(o) {
    var map = { en_attente: 0, acceptee: 1, diagnostic_demande: 1, diagnostic_paye: 2, diagnostic_en_cours: 2, diagnostic_valide: 2, devis_envoye: 2, devis_accepte: 3, devis_post_diagnostic_envoye: 3, en_cours: 3, terminee: 4, validee: 5 };
    return (o.statut in map) ? map[o.statut] : 0;
  }

  function viewOrder(id) {
    var o = null;
    state.orders.forEach(function (x) { if (x.id === id) o = x; });
    if (!o) return topbar("Commande", "#/commandes") + emptyState("😕", "Commande introuvable", "Elle a peut-être été supprimée de cet appareil.", "#/commandes", "Mes commandes");
    var a = artisanById(o.artisanId);
    var stage = orderStage(o);
    var steps = ["Demande envoyée", "Acceptée par l’artisan", "Diagnostic / devis", "Prestation en cours", "Terminée", "Validée"];
    var timeline = steps.map(function (s, i) {
      var cls = i < stage ? "done" : (i === stage ? "now" : "");
      var mark = i < stage ? "✓" : (i + 1);
      return '<li class="' + cls + '"><span class="dot">' + mark + "</span><span>" + s + "</span></li>";
    }).join("");
    var cancelled = o.statut === "annulee" || o.statut === "refusee";

    var sim = "";
    if (!API_AVAILABLE && !cancelled && o.statut !== "validee") {
      sim = '<div class="sim-box"><strong>🧪 Simulation (version test)</strong>' +
        '<p class="small muted" style="margin:6px 0 10px">Sur un vrai téléphone, ces étapes viennent de l’artisan. Ici, avancez vous-même pour tester tout le parcours :</p><div class="btn-row">' +
        (o.statut === "en_attente" ? '<button type="button" class="btn btn-blue" data-action="sim-status" data-val="acceptee">Artisan accepte</button>' : "") +
        ((o.statut === "acceptee" || o.statut === "en_cours") ? '<button type="button" class="btn btn-blue" data-action="sim-status" data-val="terminee">Prestation terminée</button>' : "") +
        "</div></div>";
    }

    var rating = "";
    if (o.statut === "terminee" || o.statut === "validee") {
      var cur = o.noteClient || 0;
      var stars = [1, 2, 3, 4, 5].map(function (n) {
        return '<button type="button" data-action="rate" data-val="' + n + '" aria-label="' + n + ' étoile(s)" class="' + (n <= cur ? "on" : "") + '">★</button>';
      }).join("");
      rating = '<div class="card"><h2 style="font-size:17px;margin:0 0 6px">Noter l’artisan</h2>' +
        '<div class="rate-stars" id="rate-stars">' + stars + "</div>" +
        '<div class="field mt"><label for="rate-comment">Votre avis</label>' +
        '<textarea class="input" id="rate-comment" placeholder="Comment s’est passé la prestation ?">' + esc(o.commentaireClient || "") + "</textarea></div>" +
        (o.noteClient ? '<p class="chip ok">✔ Avis enregistré (' + o.noteClient + "/5)</p>" : "") +
        ' <button type="button" class="btn btn-blue mt" data-action="rate-save">Envoyer mon avis</button></div>';
    }

    return topbar("Détail de la commande", "#/commandes") +
      '<div class="section">' +
      '<div class="card center"><p style="margin:0 0 6px">' + statusChip(o.statut) + "</p>" +
      "<h2 style=\"font-size:19px;margin:0 0 4px\">" + esc(o.titre) + "</h2>" +
      '<p class="muted" style="margin:0">' + esc(a ? a.nom : "") + (a ? " · " + esc(a.metier) : "") + "</p></div>" +
      (cancelled ? "" : '<div class="card"><h2 style="font-size:17px;margin:0 0 6px">Suivi</h2><ul class="timeline">' + timeline + "</ul></div>") +
      '<div class="card"><div class="kv"><span class="k">Type</span><span class="v">' + (o.typeCommande === "diagnostic_requis" ? "Diagnostic requis" : "Panne connue") + "</span></div>" +
      '<div class="kv"><span class="k">Ville / Quartier</span><span class="v">' + esc(o.ville) + " · " + esc(o.quartier) + "</span></div>" +
      (o.adresse ? '<div class="kv"><span class="k">Adresse</span><span class="v">' + esc(o.adresse) + "</span></div>" : "") +
      '<div class="kv"><span class="k">Date souhaitée</span><span class="v">' + fmtDate(o.date) + " à " + esc(o.heure || "") + "</span></div>" +
      '<div class="kv"><span class="k">Envoyée le</span><span class="v">' + fmtDate(o.createdAt) + "</span></div>" +
      (o.photos && o.photos.length ? '<div class="kv"><span class="k">Photos jointes</span><span class="v">' + o.photos.length + "</span></div>" : "") +
      "</div>" +
      '<div class="card"><h2 style="font-size:17px;margin:0 0 6px">Description</h2><p style="margin:0">' + esc(o.description) + "</p></div>" +
      (o.montant ? '<div class="card"><h2 style="font-size:17px;margin:0 0 6px">Montants</h2>' +
        '<div class="kv"><span class="k">Montant de la prestation</span><span class="v">' + fmtFCFA(o.montant) + "</span></div>" +
        '<div class="kv"><span class="k">Commission Mon Artisan (10 %)</span><span class="v">' + fmtFCFA(o.commission || o.montant * COMMISSION_RATE) + "</span></div>" +
        '<div class="kv"><span class="k">Revenu de l’artisan</span><span class="v">' + fmtFCFA(o.montantArtisan || o.montant * (1 - COMMISSION_RATE)) + "</span></div>" +
        '<div class="kv"><span class="k">Paiement</span><span class="v">' + esc(PAIEMENT_LABELS[o.paiementStatut] || o.paiementStatut) + "</span></div>" +
        '<p class="hint small">En production, le paiement est bloqué en sécurité (séquestre) puis libéré à l’artisan après votre validation, au plus tard sous 7 jours.</p></div>' : "") +
      sim +
      (API_AVAILABLE && o.montant ? '<button type="button" class="btn btn-red" data-action="pay-fedapay" data-id="' + o.id + '" style="margin:12px 0">💳 Payer avec FedaPay (paiement bloqué en sécurité)</button>' : "") +
      '<div class="btn-row mt"><a class="btn btn-blue" href="#/chat/' + o.artisanId + '">✉ Message</a>' +
      (a ? '<a class="btn btn-outline" href="tel:' + esc(a.tel.replace(/\s/g, "")) + '">📞 Appeler</a>' : "") + "</div>" +
      rating +
      (!cancelled && o.statut !== "validee" ? '<button type="button" class="btn btn-ghost" data-action="cancel-order" style="color:var(--red)">Annuler cette commande</button>' : "") +
      "</div>";
  }

  function viewOrderSuccess(id) {
    var o = null;
    state.orders.forEach(function (x) { if (x.id === id) o = x; });
    if (!o) return topbar("Demande envoyée", "#/home") + emptyState("😕", "Commande introuvable", "", "#/home", "Retour à l’accueil");
    return topbar("Demande envoyée", "#/home") +
      '<div class="section"><div class="card center" style="padding:28px 18px">' +
      '<div style="font-size:54px">✅</div><h2 style="margin:8px 0 4px">Demande envoyée !</h2>' +
      '<p class="muted" style="margin:0">L’artisan confirmera sa disponibilité.</p></div>' +
      '<div class="card"><div class="kv"><span class="k">Artisan</span><span class="v">' + esc((artisanById(o.artisanId) || {}).nom || "") + "</span></div>" +
      '<div class="kv"><span class="k">Titre</span><span class="v">' + esc(o.titre) + "</span></div>" +
      '<div class="kv"><span class="k">Statut</span><span class="v">' + statusChip(o.statut) + "</span></div></div>" +
      '<a class="btn btn-blue" href="#/commande/' + o.id + '">Voir ma commande</a>' +
      '<div style="height:10px"></div><a class="btn btn-outline" href="#/chat/' + o.artisanId + '">✉ Écrire à l’artisan</a>' +
      '<p class="hint center mt">' + (API_AVAILABLE ? "Votre demande est enregistrée dans la base Mon Artisan." : "Version test : la demande reste sur cet appareil, aucun artisan réel n’est contacté.") + "</p></div>";
  }

  function viewFavorites() {
    var favs = state.favorites.map(artisanById).filter(Boolean);
    return topbar("Mes favoris", "#/home") +
      '<div class="section">' + (favs.length ? favs.map(artisanCard).join("")
        : emptyState("♡", "Aucun favori pour le moment", "Touchez le cœur sur la fiche d’un artisan pour le retrouver ici.", "#/recherche", "Découvrir des artisans")) + "</div>";
  }

  function viewChats() {
    var ids = Object.keys(state.chats);
    if (!ids.length) {
      return topbar("Messages", "#/home") + emptyState("✉", "Aucune conversation", "Écrivez à un artisan depuis sa fiche pour démarrer une conversation.", "#/recherche", "Trouver un artisan");
    }
    var items = ids.map(function (aid) {
      var a = artisanById(aid); if (!a) return "";
      var msgs = state.chats[aid] || [];
      var last = msgs[msgs.length - 1] || { text: "", time: nowISO() };
      return '<a class="card list-item" href="#/chat/' + aid + '" style="text-decoration:none;color:inherit"><div class="row">' + avatarHTML(a.nom) +
        '<div class="grow"><p class="art-name">' + esc(a.nom) + "</p>" +
        '<p class="art-job">' + esc(a.metier) + "</p>" +
        '<p class="art-meta" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(last.text) + "</p></div>" +
        '<span class="hint small">' + fmtTime(last.time) + "</span></div></a>";
    }).join("");
    return topbar("Messages", "#/home") + '<div class="section">' + items + "</div>";
  }

  function ensureChat(a) {
    if (!state.chats[a.id] || !state.chats[a.id].length) {
      state.chats[a.id] = [{
        from: "them", time: nowISO(),
        text: "Bonjour ! Merci pour votre message. Je suis " + a.nom.split(" ")[0] + ", " + a.metier.toLowerCase() + " à " + a.ville + ". Racontez-moi votre besoin, je vous réponds très vite."
      }];
      saveState();
    }
  }

  function viewChat(aid) {
    var a = artisanById(aid);
    if (!a) return topbar("Message", "#/chats") + emptyState("😕", "Conversation introuvable", "", "#/chats", "Mes messages");
    ensureChat(a);
    var msgs = state.chats[aid].map(function (m) {
      if (m.from === "sys") return '<div class="center"><span class="chip">' + esc(m.text) + "</span></div>";
      return '<div class="bubble ' + (m.from === "me" ? "me" : "them") + '">' + esc(m.text) + '<span class="time">' + fmtTime(m.time) + "</span></div>";
    }).join("");
    return '<div class="chat-wrap">' + topbar(a.nom, a.dispo ? "#/artisan/" + a.id : "#/chats") +
      '<div class="chat-messages" id="chat-messages">' + msgs + "</div>" +
      '<form class="chat-bar" id="chat-form" data-artisan="' + a.id + '">' +
      '<input type="text" name="text" placeholder="Écrivez votre message…" autocomplete="off" aria-label="Votre message">' +
      '<button type="submit" aria-label="Envoyer">➤</button></form></div>';
  }

  var AUTO_REPLIES = [
    "Bien reçu, merci ! Je vérifie mes disponibilités et je vous confirme très vite.",
    "Vous pouvez m’envoyer une photo du problème, ça m’aidera pour le devis.",
    "D’accord, je peux passer vous voir pour un premier diagnostic.",
    "Parfait, je vous prépare une proposition détaillée."
  ];
  function artisanAutoReply(a) {
    ensureChat(a);
    var msgs = state.chats[a.id];
    var myCount = msgs.filter(function (m) { return m.from === "me"; }).length;
    msgs.push({ from: "them", text: AUTO_REPLIES[(myCount - 1) % AUTO_REPLIES.length] || AUTO_REPLIES[0], time: nowISO() });
    saveState();
    if (location.hash === "#/chat/" + a.id) { render(); }
  }

  function viewNotifications() {
    var items = state.notifications.map(function (n) {
      var inner = '<div class="row"><div class="avatar" style="background:' + (n.lu ? "#8A96A8" : "#1A3C6E") + ';width:46px;height:46px;font-size:20px">' + esc(n.icon || "•") + "</div>" +
        '<div class="grow"><p class="art-name" style="font-size:15px">' + esc(n.titre) + "</p>" +
        '<p class="hint small" style="margin:2px 0 0">' + esc(n.texte) + '</p><p class="hint small" style="margin:2px 0 0">' + fmtDate(n.date) + " · " + fmtTime(n.date) + "</p></div>" +
        (n.lu ? "" : '<span style="width:10px;height:10px;border-radius:50%;background:var(--red);flex:none"></span>') + "</div>";
      return n.lien ? '<a class="card list-item" href="' + esc(n.lien) + '" style="text-decoration:none;color:inherit">' + inner + "</a>"
        : '<div class="card">' + inner + "</div>";
    }).join("");
    return topbar("Notifications", "#/home") +
      '<div class="section">' +
      (state.notifications.some(function (n) { return !n.lu; }) ? '<button type="button" class="btn btn-outline" data-action="notif-read-all" style="margin-bottom:14px">Tout marquer comme lu</button>' : "") +
      (state.notifications.length ? items : emptyState("🔔", "Aucune notification", "Vous serez prévenu ici dès qu’un artisan répond à une demande.", "#/home", "Retour à l’accueil")) +
      "</div>";
  }

  function viewProfile() {
    var p = state.profile;
    var head = '<div class="profile-head">' + avatarHTML((p.prenom + " " + p.nom).trim() || "Mon Artisan") +
      "<h2 style=\"margin:0\">" + esc(((p.prenom + " " + p.nom).trim()) || "Testeur Mon Artisan") + "</h2>" +
      '<p class="muted" style="margin:4px 0 0">' + esc(state.session ? (p.email || p.tel || "Compte test") : "Mode invité — connectez-vous pour tester la connexion") + "</p></div>";

    var rows = [
      ["▤", "Mes commandes", "#/commandes"],
      ["♡", "Mes favoris", "#/favoris"],
      ["✉", "Messages", "#/chats"],
      ["🔔", "Notifications", "#/notifications"],
      ["🛠", "Passer en mode Artisan", "#/espace-pro"],
      ["🤝", "Devenir Agent Mon Artisan", "#/espace-pro"],
      ["⚙", "Paramètres", "#/parametres"],
      ["🔒", "Politique de confidentialité", "#/legal/confidentialite"],
      ["📄", "Conditions générales d’utilisation", "#/legal/cgu"]
    ].map(function (r) {
      return '<a class="menu-row" href="' + r[2] + '" style="text-decoration:none;color:inherit"><span class="ico">' + r[0] + "</span><span>" + r[1] + '</span><span class="chev">›</span></a>';
    }).join("");

    return topbar("Profil", "#/home") +
      '<div class="section">' + head +
      (state.session
        ? '<form id="profile-form" class="card" style="margin-top:16px"><h2 style="font-size:17px;margin:0 0 12px">Modifier mon profil</h2>' +
          '<div class="field"><label for="pf-prenom">Prénom</label><input class="input" id="pf-prenom" name="prenom" value="' + esc(p.prenom) + '"></div>' +
          '<div class="field"><label for="pf-nom">Nom</label><input class="input" id="pf-nom" name="nom" value="' + esc(p.nom) + '"></div>' +
          '<div class="field"><label for="pf-tel">Téléphone</label><input class="input" id="pf-tel" name="tel" value="' + esc(p.tel) + '" inputmode="tel"></div>' +
          '<div class="field"><label for="pf-email">E-mail</label><input class="input" type="email" id="pf-email" name="email" value="' + esc(p.email) + '"></div>' +
          '<div class="field"><label for="pf-ville">Ville</label><select class="input" id="pf-ville" name="ville">' + villeOptions(p.ville || "") + "</select></div>" +
          '<button class="btn btn-blue" type="submit">Enregistrer</button></form>'
        : '<div class="card center" style="margin-top:16px"><p style="margin:0 0 12px">Connectez-vous pour tester l’accès au compte (e-mail ou SMS de démonstration).</p>' +
          '<a class="btn btn-red" href="#/connexion">Se connecter / S’inscrire</a></div>') +
      '<div style="margin-top:16px">' + rows + "</div>" +
      (state.session ? '<button type="button" class="menu-row danger" data-action="logout"><span class="ico">↩</span><span>Déconnexion</span></button>' : "") +
      '<p class="hint center small">Mon Artisan — version web test 1.0.0<br>Données conservées uniquement sur cet appareil.</p></div>';
  }

  function viewSettings() {
    return topbar("Paramètres", "#/profil") +
      '<div class="section">' +
      '<div class="card"><div class="switch-row"><span><strong>Notifications</strong><br><span class="hint small">Réponses des artisans, rappels de rendez-vous…</span></span>' +
      '<label class="switch"><input type="checkbox" id="set-notifs" ' + (state.settings.notifs ? "checked" : "") + '><span class="track"></span></label></div></div>' +
      '<div class="card"><h2 style="font-size:16px;margin:0 0 6px">Langue</h2><p class="muted small" style="margin:0">Français (d’autres langues du Bénin arrivent dans l’application mobile).</p></div>' +
      '<a class="menu-row" href="#/legal/confidentialite" style="text-decoration:none;color:inherit"><span class="ico">🔒</span><span>Politique de confidentialité</span><span class="chev">›</span></a>' +
      '<a class="menu-row" href="#/legal/cgu" style="text-decoration:none;color:inherit"><span class="ico">📄</span><span>Conditions d’utilisation</span><span class="chev">›</span></a>' +
      '<a class="menu-row" href="#/legal/mentions" style="text-decoration:none;color:inherit"><span class="ico">ℹ</span><span>Mentions légales</span><span class="chev">›</span></a>' +
      "</div>";
  }

  function viewLogin() {
    return topbar("Connexion", "#/profil") +
      '<div class="section">' +
      '<div class="center" style="padding:14px 0 6px"><div class="avatar" style="width:76px;height:76px;font-size:26px;margin:0 auto 10px;background:var(--blue)">MA</div>' +
      '<h2 style="margin:0">Bienvenue sur Mon Artisan</h2><p class="muted small">Version test iPhone — aucun e-mail ni SMS réel n’est envoyé.</p></div>' +
      '<div class="segmented" style="margin:14px 0"><button type="button" class="active" data-action="login-mode" data-val="email">E-mail</button>' +
      '<button type="button" data-action="login-mode" data-val="sms">SMS (test)</button></div>' +
      '<div id="login-zone"></div></div>';
  }

  function loginFormHTML(mode) {
    if (mode === "sms") {
      return '<form id="login-sms-form" class="card"><div class="field"><label for="li-tel">Numéro de téléphone</label>' +
        '<input class="input" id="li-tel" name="tel" type="tel" inputmode="tel" value="+229 " placeholder="+229 97 00 00 00"></div>' +
        '<button class="btn btn-red" type="submit">Recevoir le code (test)</button>' +
        '<div id="otp-zone" hidden><div class="test-strip" style="margin:14px 0 0">🧪 Code de démonstration : <strong>' + esc(CONFIG.demoOtpCode || "1234") + "</strong> (aucun SMS réel envoyé)</div>" +
        '<div class="field" style="margin-top:14px"><label for="li-code">Code reçu</label>' +
        '<input class="input" id="li-code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="1234"></div>' +
        '<button class="btn btn-blue" type="button" data-action="otp-verify">Vérifier et se connecter</button></div>' +
        '<p class="err" id="login-err" hidden></p></form>';
    }
    return '<form id="login-email-form" class="card">' +
      '<div class="field"><label for="li-email">Adresse e-mail</label>' +
      '<input class="input" id="li-email" name="email" type="email" autocomplete="email" placeholder="vous@exemple.com"></div>' +
      '<div class="field"><label for="li-pass">Mot de passe</label>' +
      '<input class="input" id="li-pass" name="password" type="password" autocomplete="current-password" placeholder="6 caractères minimum"></div>' +
      '<p class="err" id="login-err" hidden></p>' +
      '<button class="btn btn-red" type="submit">Se connecter / Créer un compte test</button>' +
      '<p class="hint center small">Comme dans l’app mobile : e-mail + mot de passe (compte de démonstration sur cet appareil).</p></form>';
  }

  function viewEspacePro() {
    return topbar("Espace professionnels", "#/profil") +
      '<div class="section">' +
      '<div class="card"><h2 style="font-size:18px;margin:0 0 8px">🛠 Mode Artisan</h2>' +
      '<p style="margin:0 0 10px">Dans l’application mobile, l’artisan complète son profil (métier, diplôme, CIP, photos d’atelier), reçoit des demandes, envoie des devis et est payé en sécurité.</p>' +
      '<div class="kv"><span class="k">Prestations initiales</span><span class="v">10 offertes</span></div>' +
      '<div class="kv"><span class="k">Recharge</span><span class="v">10 prestations · 1 000 FCFA</span></div>' +
      '<div class="kv"><span class="k">Commission plateforme</span><span class="v">10 %</span></div>' +
      '<p class="hint small">Cette PWA de secours pour iPhone est centrée sur le parcours client et testeur. L’espace artisan complet reste dans l’app Android (et bientôt iOS).</p></div>' +
      '<div class="card"><h2 style="font-size:18px;margin:0 0 8px">🤝 Agent Mon Artisan</h2>' +
      '<p style="margin:0">Les agents accompagnent les artisans sur le terrain (inscription, vérification des pièces, paiements) et suivent leurs clients. Vous êtes intéressé ? Signalez-le dans le groupe de test WhatsApp, l’équipe vous recontacte.</p></div>' +
      '<a class="btn btn-blue" href="#/home">Retour à l’accueil</a></div>';
  }

  function viewLegal(kind) {
    var titles = { confidentialite: "Politique de confidentialité", cgu: "Conditions générales d’utilisation", mentions: "Mentions légales" };
    var bodies = {
      confidentialite:
        "<h3>Données que nous traitons</h3><p>Compte (nom, téléphone, e-mail), localisation que vous partagez volontairement pour une intervention, photos jointes à une demande, historique de commandes et avis.</p>" +
        "<h3>À quoi elles servent</h3><p>Mettre le client en relation avec l’artisan choisi, organiser l’intervention, sécuriser le paiement (séquestre FedaPay) et lutter contre la fraude.</p>" +
        "<h3>Partage</h3><p>Seules les informations nécessaires à votre demande sont transmises à l’artisan concerné. Aucune donnée n’est vendue.</p>" +
        "<h3>Vos droits</h3><p>Vous pouvez demander l’accès, la rectification ou la suppression de vos données auprès de l’équipe Mon Artisan, conformément au Code du numérique du Bénin et aux orientations de l’APDP.</p>",
      cgu:
        "<h3>Objet du service</h3><p>Mon Artisan met en relation des clients et des artisans indépendants au Bénin. L’artisan reste seul responsable de la qualité et de la sécurité de la prestation.</p>" +
        "<h3>Prix et paiement</h3><p>Le prix est convenu entre le client et l’artisan (devis). En production, le paiement passe par FedaPay et est bloqué en sécurité jusqu’à la validation de la prestation par le client (libération au plus tard sous 7 jours). La commission de la plateforme est de 10 %.</p>" +
        "<h3>Annulation</h3><p>Une commande peut être annulée tant que la prestation n’a pas démarré. Les frais éventuellement engagés (déplacement, diagnostic) suivent les conditions affichées dans l’application.</p>" +
        "<h3>Avis et contenu</h3><p>Les avis publiés doivent décrire une expérience réelle. Mon Artisan peut retirer tout contenu manifestement abusif.</p>",
      mentions:
        "<h3>Éditeur</h3><p>Mon Artisan — plateforme de mise en relation entre clients et artisans au Bénin.</p>" +
        "<h3>Version présentée</h3><p>Ceci est la <strong>version web de test pour iPhone</strong> (PWA), destinée aux testeurs en attendant l’application iOS. Les artisans affichés sont des exemples de démonstration et les demandes restent sur l’appareil du testeur.</p>" +
        "<h3>Propriété intellectuelle</h3><p>La marque, les textes et les logos Mon Artisan sont protégés. Toute reproduction sans autorisation est interdite.</p>"
    };
    return topbar(titles[kind] || "Informations légales", "#/profil") +
      '<div class="section"><div class="card">' + (bodies[kind] || bodies.mentions) +
      '<p class="hint small">Résumé pour la phase de test — les textes officiels complets sont ceux publiés dans l’application mobile.</p></div></div>';
  }

  function viewOrderSuccessMount(id) { return viewOrderSuccess(id); }

  /* ---------------- Routeur ---------------- */
  var loginMode = "email";
  var viewEl = null;

  function parseHash() {
    var raw = (location.hash || "#/home").replace(/^#\/?/, "");
    var qIndex = raw.indexOf("?");
    var path = qIndex > -1 ? raw.slice(0, qIndex) : raw;
    var query = {};
    if (qIndex > -1) {
      new URLSearchParams(raw.slice(qIndex + 1)).forEach(function (v, k) { query[k] = v; });
    }
    var parts = path.split("/").filter(Boolean).map(function (s) {
      try { return decodeURIComponent(s); } catch (e) { return s; }
    });
    return { parts: parts, query: query };
  }

  function routeNameForTab(parts) {
    if (!parts.length || parts[0] === "home") return "home";
    if (["recherche", "resultats", "categories", "categorie", "artisan"].indexOf(parts[0]) > -1) return "search";
    if (["commandes", "commande"].indexOf(parts[0]) > -1) return "orders";
    if (["chats", "chat"].indexOf(parts[0]) > -1) return "chats";
    if (["profil", "parametres", "connexion", "espace-pro", "legal", "favoris"].indexOf(parts[0]) > -1) return "profile";
    return "";
  }

  function updateBadges() {
    var active = state.orders.filter(function (o) { return o.statut === "en_attente"; }).length;
    var unread = state.notifications.filter(function (n) { return !n.lu; }).length;
    var bo = $("#badge-orders"), bc = $("#badge-chats");
    if (bo) { bo.hidden = !active; bo.textContent = active; }
    if (bc) { bc.hidden = !unread; bc.textContent = unread; }
  }

  function render() {
    var parsed = parseHash();
    var p = parsed.parts, q = parsed.query;
    var html = "";
    var head0 = p[0] || "home";

    if (head0 === "home") html = viewHome();
    else if (head0 === "categories") html = viewCategories();
    else if (head0 === "categorie") html = viewCategory(p[1] || "");
    else if (head0 === "recherche") html = viewSearch(q);
    else if (head0 === "resultats") html = viewResults(q);
    else if (head0 === "artisan") html = viewArtisan(p[1]);
    else if (head0 === "commande-nouvelle") html = viewOrderNew(q);
    else if (head0 === "commandes") html = viewOrders();
    else if (head0 === "commande") html = viewOrder(p[1]);
    else if (head0 === "commande-envoyee") html = viewOrderSuccessMount(p[1]);
    else if (head0 === "favoris") html = viewFavorites();
    else if (head0 === "chats") html = viewChats();
    else if (head0 === "chat") html = viewChat(p[1]);
    else if (head0 === "notifications") html = viewNotifications();
    else if (head0 === "profil") html = viewProfile();
    else if (head0 === "parametres") html = viewSettings();
    else if (head0 === "connexion") html = viewLogin();
    else if (head0 === "espace-pro") html = viewEspacePro();
    else if (head0 === "legal") html = viewLegal(p[1] || "mentions");
    else html = viewHome();

    viewEl.innerHTML = html;
    viewEl.scrollTop = 0;

    var tab = routeNameForTab(p);
    $$(".tab").forEach(function (t) { t.classList.toggle("active", t.getAttribute("data-route") === tab); });
    updateBadges();

    if (head0 === "commande" && q.payment) {
      var payStatus = q.payment, payOid = p[1];
      if (payStatus === "approved") {
        state.orders.forEach(function (oo) { if (oo.id === payOid) oo.paiementStatut = "bloque"; });
        saveState();
      }
      var toastKey = "maPayToast:" + payOid + ":" + payStatus;
      try {
        if (!sessionStorage.getItem(toastKey)) {
          sessionStorage.setItem(toastKey, "1");
          setTimeout(function () {
            toast(payStatus === "approved" ? "Paiement confirmé ✓ (bloqué en sécurité jusqu’à votre validation)" : "Paiement non terminé (statut : " + payStatus + ")");
          }, 250);
        }
      } catch (e) {}
    }
    if (head0 === "connexion") {
      var zone = $("#login-zone");
      if (zone) zone.innerHTML = loginFormHTML(loginMode);
    }
    if (head0 === "chat") {
      var box = $("#chat-messages");
      if (box) box.scrollTop = box.scrollHeight;
    }
  }

  function navigate(hash) { location.hash = hash; }

  /* ---------------- Modales ---------------- */
  var pendingConfirm = null;
  function openModal(html) {
    $("#modal-root").innerHTML = '<div class="overlay" data-action="overlay"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>' + html + "</div></div>";
  }
  function closeModal() { $("#modal-root").innerHTML = ""; pendingConfirm = null; }
  function confirmModal(titre, texte, okLabel, actionVal) {
    openModal("<h2>" + esc(titre) + "</h2><p>" + esc(texte) + "</p>" +
      '<div class="btn-row"><button type="button" class="btn btn-outline" data-action="close-modal">Annuler</button>' +
      '<button type="button" class="btn btn-red" data-action="confirm-yes" data-val="' + esc(actionVal) + '">' + esc(okLabel) + "</button></div>");
  }

  /* ---------------- Installation PWA (iPhone Safari) ---------------- */
  var deferredInstall = null;
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferredInstall = e;
    showInstallBanner();
  });
  function isStandalone() {
    return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  }
  function isIOS() {
    var ua = navigator.userAgent || "";
    return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }
  function installDismissedRecently() {
    return state.installDismissedAt && (Date.now() - state.installDismissedAt) < 7 * 24 * 3600 * 1000;
  }
  function showInstallBanner() {
    var banner = $("#install-banner");
    if (!banner || isStandalone() || installDismissedRecently()) { if (banner) banner.hidden = true; return; }
    if (!isIOS() && !deferredInstall) { banner.hidden = true; return; }
    banner.hidden = false;
    banner.innerHTML = '<span style="font-size:22px">📱</span><span class="grow"><strong>Installez Mon Artisan</strong><br><span style="opacity:.85;font-size:13px">Comme une vraie application, directement sur votre écran d’accueil.</span></span>' +
      '<button type="button" data-action="install-open">Installer</button>' +
      '<button type="button" class="close" data-action="install-close" aria-label="Fermer">✕</button>';
  }
  function openInstallModal() {
    if (deferredInstall) {
      deferredInstall.prompt();
      deferredInstall.userChoice.then(function () { deferredInstall = null; showInstallBanner(); });
      return;
    }
    openModal("<h2>Installer Mon Artisan sur iPhone</h2>" +
      "<p>Dans <strong>Safari</strong> (sur votre iPhone) :</p>" +
      '<ol class="steps">' +
      "<li>Touchez le bouton <strong>Partager</strong> (<span aria-hidden=\"true\">⬆️</span>) en bas de l’écran.</li>" +
      "<li>Faites défiler, puis touchez <strong>« Sur l’écran d’accueil »</strong>.</li>" +
      "<li>Touchez <strong>« Ajouter »</strong> : l’icône Mon Artisan apparaît sur votre écran d’accueil, comme l’application.</li></ol>" +
      "<p>Ensuite, ouvrez Mon Artisan depuis cette icône : elle se lance en plein écran, même sans connexion.</p>" +
      '<button type="button" class="btn btn-blue" data-action="close-modal">Compris</button>');
  }

  /* ---------------- Événements ---------------- */
  document.addEventListener("click", function (e) {
    var tab = e.target.closest(".tab");
    if (tab) {
      var r = tab.getAttribute("data-route");
      var map = { home: "#/home", search: "#/recherche", orders: "#/commandes", chats: "#/chats", profile: "#/profil" };
      if (location.hash === map[r]) render(); else navigate(map[r]);
      return;
    }
    var el = e.target.closest("[data-action]");
    if (!el) return;
    var action = el.getAttribute("data-action");

    if (action === "overlay") { if (e.target === el) closeModal(); return; }
    if (action === "close-modal") { closeModal(); return; }
    if (action === "confirm-yes") {
      var kind = el.getAttribute("data-val");
      closeModal();
      if (kind === "logout") {
        state.session = false; saveState(); render();
        toast("Vous êtes déconnecté. À bientôt !");
      } else if (kind && kind.indexOf("cancel:") === 0) {
        var oid = kind.slice(7);
        state.orders.forEach(function (o) { if (o.id === oid) o.statut = "annulee"; });
        saveState(); render(); toast("Commande annulée.");
        addNotif("⚠", "Commande annulée", "Votre demande a été annulée dans la version test.", "#/commandes");
      }
      return;
    }
    if (action === "install-open") { openInstallModal(); return; }
    if (action === "install-close") {
      state.installDismissedAt = Date.now(); saveState();
      var b = $("#install-banner"); if (b) b.hidden = true;
      return;
    }
    if (action === "pay-fedapay") {
      var payId = el.getAttribute("data-id");
      var payOrder = null;
      state.orders.forEach(function (oo) { if (oo.id === payId) payOrder = oo; });
      if (!payOrder) return;
      try { localStorage.setItem("monartisanPwa.pendingOrder", payId); } catch (e) {}
      el.disabled = true; el.textContent = "Connexion à FedaPay…";
      fetch("api/fedapay-initiate.php", {
        method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({
          montant: payOrder.montant, commandeId: payOrder.id,
          clientNom: payOrder.clientNom || (((state.profile.prenom + " " + state.profile.nom) || "").trim()),
          clientTelephone: payOrder.clientTelephone || state.profile.tel || "",
          clientEmail: state.profile.email || ""
        })
      }).then(function (r) { return r.json(); }).then(function (d) {
        if (d && d.ok && d.paymentUrl) { location.href = d.paymentUrl; }
        else { toast("Paiement impossible : " + ((d && d.error) || "réseau")); render(); }
      }).catch(function () { toast("Paiement impossible : serveur injoignable"); render(); });
      return;
    }
    if (action === "fav") {
      e.preventDefault(); e.stopPropagation();
      var id = el.getAttribute("data-id");
      var i = state.favorites.indexOf(id);
      if (i > -1) { state.favorites.splice(i, 1); toast("Retiré des favoris"); }
      else { state.favorites.push(id); toast("Ajouté aux favoris ♥"); }
      saveState(); render();
      return;
    }
    if (action === "orders-filter") {
      ordersFilter = el.getAttribute("data-val");
      render();
      return;
    }
    if (action === "order-type") {
      $$("#order-type-seg button").forEach(function (b) { b.classList.toggle("active", b === el); });
      var inp = $("#order-type"); if (inp) inp.value = el.getAttribute("data-val");
      return;
    }
    if (action === "sim-status") {
      var val = el.getAttribute("data-val");
      var parts = parseHash().parts;
      state.orders.forEach(function (o) {
        if (o.id === parts[1]) {
          o.statut = val;
          if (val === "terminee") o.paiementStatut = "bloque";
        }
      });
      saveState(); render();
      toast(val === "terminee" ? "Prestation marquée comme terminée (test)" : "L’artisan a accepté (test)");
      addNotif("✔", val === "terminee" ? "Prestation terminée" : "Artisan disponible",
        val === "terminee" ? "Validez la prestation si tout est correct, puis notez l’artisan." : "L’artisan a confirmé votre demande (simulation test).",
        "#/commande/" + parts[1]);
      return;
    }
    if (action === "cancel-order") {
      var pp = parseHash().parts;
      confirmModal("Annuler cette commande ?", "L’artisan ne recevra plus votre demande. Dans la version test, la commande est simplement marquée « Annulée » sur cet appareil.", "Oui, annuler", "cancel:" + pp[1]);
      return;
    }
    if (action === "rate") {
      var n = Number(el.getAttribute("data-val"));
      var po = parseHash().parts;
      state.orders.forEach(function (o) { if (o.id === po[1]) o.noteClient = n; });
      saveState(); render();
      return;
    }
    if (action === "rate-save") {
      var pp2 = parseHash().parts;
      var cmt = $("#rate-comment");
      if (cmt) state.orders.forEach(function (o) { if (o.id === pp2[1]) o.commentaireClient = cmt.value.trim(); });
      state.orders.forEach(function (o) { if (o.id === pp2[1] && o.statut === "terminee") o.statut = "validee"; });
      saveState(); render();
      toast("Merci ! Avis enregistré ♥");
      return;
    }
    if (action === "notif-read-all") {
      state.notifications.forEach(function (n) { n.lu = true; });
      saveState(); render(); updateBadges();
      return;
    }
    if (action === "logout") {
      confirmModal("Se déconnecter ?", "Votre session de test sera fermée sur cet appareil. Vos commandes de test resteront dans l’historique local.", "Se déconnecter", "logout");
      return;
    }
    if (action === "login-mode") {
      loginMode = el.getAttribute("data-val");
      $$("[data-action='login-mode']").forEach(function (b) { b.classList.toggle("active", b === el); });
      var zone = $("#login-zone");
      if (zone) zone.innerHTML = loginFormHTML(loginMode);
      return;
    }
    if (action === "otp-verify") {
      var codeInput = $("#li-code");
      var telInput = $("#li-tel");
      var err = $("#login-err");
      var code = codeInput ? codeInput.value.trim() : "";
      if (code !== (CONFIG.demoOtpCode || "1234")) {
        if (err) { err.hidden = false; err.textContent = "Code incorrect. Dans la version test, utilisez le code affiché ci-dessus."; }
        return;
      }
      state.session = true;
      if (telInput && telInput.value.trim()) state.profile.tel = telInput.value.trim();
      if (!state.profile.prenom) state.profile.prenom = "Testeur";
      saveState();
      toast("Connexion réussie — bienvenue !");
      navigate("#/home");
      return;
    }
  });

  document.addEventListener("change", function (e) {
    if (e.target.id === "sf-ville") {
      var q = $("#sf-quartier");
      if (q) q.innerHTML = quartierOptions(e.target.value);
    }
    if (e.target.id === "set-notifs") {
      state.settings.notifs = e.target.checked; saveState();
      toast(e.target.checked ? "Notifications activées" : "Notifications désactivées");
    }
    if (e.target.id === "of-photos") {
      var preview = $("#photo-preview");
      if (!preview) return;
      preview.innerHTML = "";
      var files = Array.prototype.slice.call(e.target.files || []);
      if (files.length > 3) { toast("3 photos maximum"); files = files.slice(0, 3); }
      files.forEach(function (f) {
        var img = document.createElement("img");
        img.className = "photo-thumb"; img.alt = "Photo jointe";
        img.src = URL.createObjectURL(f);
        preview.appendChild(img);
      });
    }
  });

  document.addEventListener("input", function (e) {
    if (e.target.id === "sf-rayon") {
      var v = $("#rayon-val"); if (v) v.textContent = e.target.value + " km";
    }
    if (e.target.id === "of-montant") {
      var zone = $("#montant-resume");
      if (!zone) return;
      var m = Number(e.target.value) || 0;
      if (!m) { zone.innerHTML = ""; return; }
      zone.innerHTML = '<div class="card" style="background:var(--info-bg);border-color:#C6D4E8">' +
        '<div class="kv"><span class="k">Commission Mon Artisan (10 %)</span><span class="v">' + fmtFCFA(m * COMMISSION_RATE) + "</span></div>" +
        '<div class="kv"><span class="k">Revenu de l’artisan</span><span class="v">' + fmtFCFA(m * (1 - COMMISSION_RATE)) + "</span></div></div>";
    }
  });

  document.addEventListener("submit", function (e) {
    var form = e.target;

    if (form.id === "home-search") {
      e.preventDefault();
      var q = form.querySelector("[name=q]").value.trim();
      navigate(q ? "#/resultats?metier=" + encodeURIComponent(q) : "#/recherche");
      return;
    }
    if (form.id === "search-form") {
      e.preventDefault();
      var p = new URLSearchParams();
      ["metier", "categorie", "ville", "quartier"].forEach(function (k) {
        var v = form.elements[k] ? form.elements[k].value.trim() : "";
        if (v) p.set(k, v);
      });
      var rayon = form.elements["rayon"].value;
      if (rayon) p.set("rayon", rayon);
      if (form.elements["dispo"].checked) p.set("dispo", "1");
      navigate("#/resultats?" + p.toString());
      return;
    }
    if (form.id === "order-form") {
      e.preventDefault();
      var a = artisanById(form.getAttribute("data-artisan"));
      var titre = form.elements["titre"].value.trim();
      var desc = form.elements["description"].value.trim();
      var err = $("#order-err");
      if (!a || !titre || !desc) {
        if (err) { err.hidden = false; err.textContent = "Merci de remplir le titre et la description de votre demande."; }
        return;
      }
      var montant = Number(form.elements["montant"].value) || 0;
      if (API_AVAILABLE) {
        var payload = {
          artisanId: a.id, titre: titre, description: desc,
          typeCommande: form.elements["typeCommande"].value,
          ville: form.elements["ville"].value, quartier: form.elements["quartier"].value.trim(),
          adresse: form.elements["adresse"].value.trim(),
          dateIntervention: form.elements["date"].value, heureIntervention: form.elements["heure"].value,
          montant: montant,
          clientNom: form.elements["clientNom"].value.trim(),
          clientTelephone: form.elements["clientTelephone"].value.trim()
        };
        fetch("api/commandes.php", {
          method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify(payload)
        }).then(function (r) { return r.json(); }).then(function (data) {
          if (!data || !data.ok || !data.order) { throw new Error((data && data.error) || "Création refusée par le serveur"); }
          var ro = data.order;
          state.orders.unshift({
            id: ro.id, artisanId: a.id, titre: ro.titre, description: ro.description,
            typeCommande: ro.typeCommande, ville: ro.ville, quartier: ro.quartier, adresse: ro.adresse || "",
            date: payload.dateIntervention, heure: payload.heureIntervention,
            montant: ro.montant || montant, commission: ro.commission || 0, montantArtisan: ro.montantArtisan || 0,
            statut: ro.statut || "en_attente", paiementStatut: ro.paiementStatut || "en_attente",
            photos: [], createdAt: ro.createdAt || nowISO(),
            clientNom: payload.clientNom, clientTelephone: payload.clientTelephone,
            noteClient: 0, commentaireClient: ""
          });
          saveState();
          addNotif("▤", "Demande envoyée", "Votre demande « " + titre + " » a été envoyée à " + a.nom + ".", "#/commande/" + ro.id);
          navigate("#/commande-envoyee/" + ro.id);
        }).catch(function (e2) {
          if (err) { err.hidden = false; err.textContent = "Impossible d’enregistrer votre demande dans la base Mon Artisan (" + (e2.message || "réseau") + "). Vérifiez votre connexion puis réessayez."; }
        });
        return;
      }
      var photos = [];
      var pf = form.elements["photos"];
      if (pf && pf.files) Array.prototype.forEach.call(pf.files, function (f) { photos.push(f.name); });
      var order = {
        id: "cmd-" + Date.now(),
        artisanId: a.id,
        titre: titre,
        description: desc,
        typeCommande: form.elements["typeCommande"].value,
        ville: form.elements["ville"].value,
        quartier: form.elements["quartier"].value.trim(),
        adresse: form.elements["adresse"].value.trim(),
        date: form.elements["date"].value,
        heure: form.elements["heure"].value,
        montant: montant || null,
        commission: montant ? Math.round(montant * COMMISSION_RATE) : null,
        montantArtisan: montant ? Math.round(montant * (1 - COMMISSION_RATE)) : null,
        statut: "en_attente",
        paiementStatut: "en_attente",
        photos: photos.slice(0, 3),
        createdAt: nowISO(),
        noteClient: 0,
        commentaireClient: ""
      };
      state.orders.unshift(order);
      if (!state.chats[a.id]) {
        state.chats[a.id] = [{ from: "sys", text: "Votre demande a été envoyée à " + a.nom, time: nowISO() }];
      }
      saveState();
      addNotif("▤", "Demande envoyée", "Votre demande « " + titre + " » a été envoyée à " + a.nom + " (test).", "#/commande/" + order.id);
      navigate("#/commande-envoyee/" + order.id);
      return;
    }
    if (form.id === "chat-form") {
      e.preventDefault();
      var aa = artisanById(form.getAttribute("data-artisan"));
      var input = form.querySelector("[name=text]");
      var text = input.value.trim();
      if (!aa || !text) return;
      ensureChat(aa);
      state.chats[aa.id].push({ from: "me", text: text, time: nowISO() });
      saveState();
      input.value = "";
      render();
      setTimeout(function () { artisanAutoReply(aa); }, 1300);
      return;
    }
    if (form.id === "profile-form") {
      e.preventDefault();
      state.profile.prenom = form.elements["prenom"].value.trim();
      state.profile.nom = form.elements["nom"].value.trim();
      state.profile.tel = form.elements["tel"].value.trim();
      state.profile.email = form.elements["email"].value.trim();
      state.profile.ville = form.elements["ville"].value || state.profile.ville;
      saveState(); render();
      toast("Profil enregistré ✓");
      return;
    }
    if (form.id === "login-email-form") {
      e.preventDefault();
      var email = form.elements["email"].value.trim();
      var pass = form.elements["password"].value;
      var err2 = $("#login-err");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || pass.length < 6) {
        if (err2) { err2.hidden = false; err2.textContent = "Entrez un e-mail valide et un mot de passe de 6 caractères minimum (test)."; }
        return;
      }
      state.session = true;
      state.profile.email = email;
      if (!state.profile.prenom) {
        var part = email.split("@")[0].replace(/[._-]+/g, " ").split(" ")[0];
        state.profile.prenom = part ? part.charAt(0).toUpperCase() + part.slice(1) : "Testeur";
      }
      saveState();
      toast("Connexion réussie — bienvenue !");
      navigate("#/home");
      return;
    }
    if (form.id === "login-sms-form") {
      e.preventDefault();
      var tel = form.elements["tel"].value.trim();
      var err3 = $("#login-err");
      if (tel.replace(/\D/g, "").length < 8) {
        if (err3) { err3.hidden = false; err3.textContent = "Entrez votre numéro de téléphone (ex. +229 97 00 00 00)."; }
        return;
      }
      var zone = $("#otp-zone");
      if (zone) zone.hidden = false;
      var codeInp = $("#li-code");
      if (codeInp) codeInp.focus();
      return;
    }
  });

  function loadRemoteArtisans() {
    if (!window.fetch) return Promise.resolve();
    var ctrl = ("AbortController" in window) ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 6000) : null;
    return fetch("api/artisans.php", {
      headers: { "Accept": "application/json" },
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      if (timer) clearTimeout(timer);
      if (!r.ok) throw new Error("API indisponible");
      return r.json();
    }).then(function (data) {
      if (data && data.ok && Object.prototype.toString.call(data.artisans) === "[object Array]") {
        ARTISANS = data.artisans;
        API_AVAILABLE = true;
      }
    }).catch(function () { if (timer) clearTimeout(timer); });
  }

  /* ---------------- Démarrage ---------------- */
  loadState();
  viewEl = $("#view");
  if (!location.hash) location.hash = "#/home";
  window.addEventListener("hashchange", render);
  loadRemoteArtisans().then(function () { render(); showInstallBanner(); });

  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () { /* hors-ligne optionnel en test local */ });
    });
  }
})();
