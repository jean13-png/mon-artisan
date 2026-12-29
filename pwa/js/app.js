/* Mon Artisan — PWA web, reproduction de l'app Flutter (même navigation :
 * Splash -> rôle -> connexion/inscription -> accueil client, puis écrans
 * poussés via AppBar bleue. Il n'y a PAS de barre d'onglets dans Flutter.)
 * Sources : lib/screens/**, lib/core/constants/**, lib/widgets/**
 * Données : js/data.js (catégories/métiers/villes réels de metiers_data.dart
 * + villes_benin.dart ; artisans = Firestore via api/ si dispo, sinon exemples).
 */
(function () {
  "use strict";

  var DATA = window.MONARTISAN_DATA || { categories: {}, villes: {}, artisans: [] };
  var CONFIG = window.MONARTISAN_CONFIG || {};
  var CATEGORIES = Object.keys(DATA.categories);
  var VILLES = Object.keys(DATA.villes);
  var ARTISANS = DATA.artisans || [];
  var API_AVAILABLE = false; // true quand api/artisans.php répond (Firestore réel)
  var COMMISSION_RATE = 0.10; // AppConstants.commissionRate

  /* ---------- Images & icônes des catégories (categoryImageUrl / categoryIcon) ---------- */
  var CAT_IMAGES = {
    "Construction & Bâtiment": "https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=400&q=80",
    "Topographie & Géométrie": "https://images.unsplash.com/photo-1581094794329-c8112a89af12?w=400&q=80",
    "Énergie & Électricité": "https://images.unsplash.com/photo-1621905251189-08b45d6a269e?w=400&q=80",
    "Automobile & Mécanique": "https://images.unsplash.com/photo-1530046339160-ce3e530c7d2f?w=400&q=80",
    "Couture, Textile & Mode": "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400&q=80",
    "Coiffure & Beauté": "https://images.unsplash.com/photo-1560066984-138daaa0c0e4?w=400&q=80",
    "Alimentation & Agroalimentaire": "https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?w=400&q=80",
    "Ameublement & Décoration": "https://images.unsplash.com/photo-1555041469-a586c61ea9db9?w=400&q=80",
    "Électronique, Informatique & Réparation": "https://images.unsplash.com/photo-1518770660439-4636190af475?w=400&q=80",
    "Communication Visuelle & Graphisme": "https://images.unsplash.com/photo-1561070791-2526d30994b5?w=400&q=80",
    "Artisanat d'Art & Culture Béninoise": "https://images.unsplash.com/photo-1578301978693-85fa9c0320b9?w=400&q=80",
    "Agriculture Artisanale & Élevage": "https://images.unsplash.com/photo-1500937386664-56d1dfef3854?w=400&q=80",
    "Autres Services Artisanaux": "https://images.unsplash.com/photo-1581578731548-c64695cc6952?w=400&q=80"
  };
  var CAT_ICONS = { // noms Material Icons (équivalents des Icons.* Flutter)
    "Construction & Bâtiment": "construction", "Topographie & Géométrie": "map",
    "Énergie & Électricité": "bolt", "Automobile & Mécanique": "directions_car",
    "Couture, Textile & Mode": "checkroom", "Coiffure & Beauté": "face",
    "Alimentation & Agroalimentaire": "restaurant", "Ameublement & Décoration": "chair",
    "Électronique, Informatique & Réparation": "devices", "Communication Visuelle & Graphisme": "palette",
    "Artisanat d'Art & Culture Béninoise": "museum", "Agriculture Artisanale & Élevage": "grass",
    "Autres Services Artisanaux": "handyman"
  };
  function catImage(cat) { return CAT_IMAGES[cat] || CAT_IMAGES["Construction & Bâtiment"]; }
  function catIcon(cat) { return CAT_ICONS[cat] || "work_outline"; }

  /* ---------- État local (appareil du testeur) ---------- */
  var STORE_KEY = "monartisanPwa.v2";
  var state = {
    user: null, // {nom, prenom, email, telephone, role, metier, ville, quartier}
    orders: [],
    chats: {}, // artisanId -> {messages:[{from,text,ts}], unread}
    notifications: [], // {id, titre, message, lien, read, ts}
    favorites: [],
    loc: { ville: "", quartier: "" },
    geo: null, // {lat, lng, ville, quartier} position GPS détectée
    cookieChoice: null,
    cookieChoiceAt: null,
    users: [],
    authToken: null, // jeton Firebase de la connexion serveur (api/auth-login.php)
    authTokenExpiresAt: null,
    installDismissedAt: 0,
    appInstalled: false, // true si l'app est installée (événement appinstalled / ouverture standalone)
    installPromptDismissedAt: 0 // refus du dialogue d'installation Chrome (24 h seulement)
  };
  var CONV_CACHE = []; // conversations serveur (api/discussion.php)
  var CHAT_MSGS = {}; // otherUserId -> messages serveur
  var CHAT_NAMES = {}; // otherUserId -> nom affiche
  var NOTIF_CACHE = null; // null = pas encore chargees
  var ARTISAN_ORDERS = null; // commandes recues en tant qu'artisan
  var SERVER_DATA_UID = null;
  var SERVER_LOADING = false;
  function saveState() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {} }
  function loadState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        state = Object.assign(state, JSON.parse(raw));
        state.orders = state.orders || [];
        state.favorites = state.favorites || []; state.loc = state.loc || { ville: "", quartier: "" };
        state.geo = state.geo || null;
        state.authToken = state.authToken || null;
        state.authTokenExpiresAt = state.authTokenExpiresAt || null;
        state.appInstalled = !!state.appInstalled;
        state.installPromptDismissedAt = state.installPromptDismissedAt || 0;
        return;
      }
    } catch (e) {}
    // Les données locales héritées de la v1 sont abandonnées : tout vient du serveur.
    try { localStorage.removeItem("monartisanPwa.v1"); } catch (e) {}
  }

  /* ---------- Utilitaires ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  var ICON_ALIASES = { verified_outlined: "verified" }; // absent de la police web Google
  function mi(name, size, color) {
    name = ICON_ALIASES[name] || name;
    var st = "";
    if (size) st += "font-size:" + size + "px;";
    if (color) st += "color:" + color + ";";
    return '<span class="mi" aria-hidden="true"' + (st ? ' style="' + st + '"' : "") + ">" + esc(name) + "</span>";
  }
  function normalize(s) {
    return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  }
  function fmtFCFA(n) {
    var v = Math.round(Number(n) || 0);
    return v.toLocaleString("fr-FR").replace(/ /g, " ") + " FCFA";
  }
  function nowISO() { return new Date().toISOString(); }
  function fmtDateLong(iso) {
    if (!iso) return "—";
    var d = new Date(iso); if (isNaN(d)) return esc(iso);
    return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
  }
  function fmtDateCourt(iso) { // format Flutter '${jour}/${mois}/${année}'
    if (!iso) return "—";
    var d = new Date(iso); if (isNaN(d)) return esc(iso);
    return d.getDate() + "/" + (d.getMonth() + 1) + "/" + d.getFullYear();
  }
  function fmtHeure(ts) {
    var d = new Date(ts); if (isNaN(d)) return "";
    return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  }
  function fmtRelative(ts) { // conversations/notifications : "à l'instant", "12:30", "Hier"
    var d = new Date(ts); if (isNaN(d)) return "";
    var diff = Date.now() - d.getTime();
    if (diff < 60000) return "à l'instant";
    var sameDay = d.toDateString() === new Date().toDateString();
    if (sameDay) return fmtHeure(ts);
    var yest = new Date(Date.now() - 86400000);
    if (d.toDateString() === yest.toDateString()) return "Hier";
    return d.getDate() + "/" + (d.getMonth() + 1);
  }
  function artisanById(id) {
    for (var i = 0; i < ARTISANS.length; i++) if (ARTISANS[i].id === id) return ARTISANS[i];
    return null;
  }
  function prenomUser() {
    if (state.user && state.user.prenom) return state.user.prenom;
    return "";
  }
  function nomCompletUser() {
    if (!state.user) return "";
    return ((state.user.prenom || "") + " " + (state.user.nom || "")).trim();
  }
  function toast(msg, isError) {
    var root = $("#toast-root");
    var el = document.createElement("div");
    el.className = "toast" + (isError ? " error" : "");
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(function () { el.remove(); }, 3400);
  }
  function unreadNotifCount() {
    var list = NOTIF_CACHE || [];
    return list.filter(function (n) { return !n.read; }).length;
  }
  function unreadMsgCount() {
    var t = 0;
    (CONV_CACHE || []).forEach(function (c) { t += (Number(c.unreadCount) || 0); });
    return t;
  }
  function isArtisanUser(u) {
    u = u || state.user;
    if (!u) return false;
    if (u.role === "artisan") return true;
    return Array.isArray(u.roles) && u.roles.indexOf("artisan") > -1;
  }

  /* ---------- Statuts (mêmes libellés/couleurs que Flutter) ---------- */
  var STATUS = {
    en_attente: ["En attente", "#F39C12"], acceptee: ["Acceptée", "#27AE60"],
    diagnostic_demande: ["Diagnostic", "#1A3C6E"], diagnostic_paye: ["Diag. payé", "#27AE60"],
    diagnostic_en_cours: ["En diagnostic", "#1A3C6E"], diagnostic_valide: ["Diag. validé", "#27AE60"],
    devis_envoye: ["Devis reçu", "#F39C12"], devis_accepte: ["Devis accepté", "#27AE60"],
    devis_post_diagnostic_envoye: ["Devis final", "#F39C12"],
    en_cours: ["En cours", "#1A3C6E"], terminee: ["À valider", "#F39C12"],
    validee: ["Terminée", "#27AE60"], annulee: ["Annulée", "#C0392B"], refusee: ["Refusée", "#C0392B"]
  };
  function statusInfo(s) { return STATUS[s] || [s || "En attente", "#757575"]; }
  function statusChip(s, uppercase) {
    var inf = statusInfo(s);
    var txt = uppercase ? inf[0].toUpperCase() : inf[0];
    return '<span class="status-chip" style="background:' + inf[1] + '1A;color:' + inf[1] + '">' + esc(txt) + "</span>";
  }
  var PAIEMENT_LABELS = { en_attente: "En attente", bloque: "Bloqué en sécurité", debloque: "Débloqué", rembourse: "Remboursé", non_requis: "Non requis" };
  function isTerminal(o) { return ["validee", "annulee", "refusee", "archivee"].indexOf(o.statut) > -1; }
  function isActiveOrder(o) { return !isTerminal(o); }

  /* ---------- Composants ---------- */
  function appBarBack(title, backHref, actionsHTML) {
    if (backHref === "BACK") backHref = "javascript:history.back()";
    return '<div class="appbar">' +
      '<a class="iconbtn ab-back" href="' + esc(backHref || "#/home") + '" aria-label="Retour">' + mi("arrow_back") + "</a>" +
      '<div class="ab-title">' + esc(title || "") + "</div>" +
      '<div class="ab-actions">' + (actionsHTML || "") + "</div></div>";
  }
  function badgeIcon(iconName, count, href, label) {
    return '<a class="badgewrap iconbtn" href="' + esc(href) + '" aria-label="' + esc(label) + '">' + mi(iconName) +
      (count > 0 ? '<span class="badgedot">' + (count > 99 ? "99+" : count) + "</span>" : "") + "</a>";
  }
  function catCard(cat) {
    var nb = (DATA.categories[cat] || []).length;
    return '<a class="cat-card" href="#/categorie/' + encodeURIComponent(cat) + '">' +
      '<div class="cat-circle">' + mi(catIcon(cat), 30, "rgba(26,60,110,.5)") +
      '<img loading="lazy" alt="" src="' + esc(catImage(cat)) + '" onerror="this.remove()"></div>' +
      '<div class="cat-name">' + esc(cat) + "</div>" +
      '<div class="cat-count">' + nb + " métier" + (nb > 1 ? "s" : "") + "</div></a>";
  }
  function avatar60(a) {
    var photo = a.photoUrl || "";
    return '<div class="ava60">' + mi("person", 30, a.dispo === false ? "#BDBDBD" : "#1A3C6E") +
      (photo ? '<img alt="" src="' + esc(photo) + '" onerror="this.remove()">' : "") +
      (a.dispo === false ? '<div class="block-ov">' + mi("block", 20, "#fff") + "</div>" : "") + "</div>";
  }
  function distChipHTML(a) {
    var d = a.distanceKm;
    if (d === null || d === undefined || isNaN(Number(d))) return "";
    var txt = Number(d) < 1 ? Math.round(Number(d) * 1000) + " m" : Number(d).toFixed(1) + " km";
    return '<span class="dist-chip">' + mi("directions_run", 10, "#1A3C6E") + esc(txt) + "</span>";
  }
  function artisanCard(a) {
    var dispo = a.dispo !== false;
    var nom = a.nom || "Artisan";
    var note = Number(a.note) || 0;
    return '<a class="artisan-card' + (dispo ? "" : " unavailable") + '" href="#/artisan/' + encodeURIComponent(a.id) + '">' +
      '<div class="ac-in">' + avatar60(a) +
      '<div class="ac-main">' +
        '<div class="ac-row1"><span class="ac-name">' + esc(nom) + "</span>" +
          '<span class="avail-dot"></span>' +
          (a.verifie ? mi("verified", 15, "#27AE60") : "") + "</div>" +
        '<div class="ac-row1"><span class="ac-job" style="flex:1">' + esc(a.metier || "") + "</span>" +
          (dispo ? "" : '<span class="indispo-tag">INDISPONIBLE</span>') + "</div>" +
        '<div class="ac-loc">' + mi("location_on", 14, "#757575") +
          '<span class="loc-txt">' + esc(a.ville || "") + " - " + esc(a.quartier || "") + "</span>" + distChipHTML(a) + "</div>" +
        '<div class="ac-note">' + mi("star", 14, "#F39C12") +
          "<span>" + note.toFixed(1) + " (" + (Number(a.avis) || 0) + " avis)</span><span class=\"sp\"></span>" +
          '<span class="ac-orders">' + mi("assignment_turned_in", 14, dispo ? "#1A3C6E" : "#BDBDBD") +
          (Number(a.commandes) || 0) + " commande" + ((Number(a.commandes) || 0) > 1 ? "s" : "") + "</span></div>" +
      "</div>" + mi("arrow_forward_ios", 16, "rgba(117,117,117,.85)") + "</div></a>";
  }
  function metierCard(nom, sub, href) {
    return '<a class="metier-card" href="' + esc(href) + '">' +
      '<span class="metier-ico">' + mi("work_outline", 24, "#1A3C6E") + "</span>" +
      '<span class="metier-main"><span class="metier-name">' + esc(nom) + "</span>" +
      '<span class="metier-sub" style="display:block">' + esc(sub) + "</span></span>" +
      mi("chevron_right", 28, "#1A3C6E") + "</a>";
  }
  function emptyCenter(iconName, titre, texte, btnHTML, big) {
    return '<div class="center-empty">' + mi(iconName, big ? 64 : 72, "#BDBDBD") +
      "<h3>" + esc(titre) + "</h3>" + (texte ? "<p>" + esc(texte) + "</p>" : "") + (btnHTML || "") + "</div>";
  }
  function field(label, innerHTML, errId) {
    return '<div class="field"><label>' + esc(label) + "</label>" + innerHTML +
      (errId ? '<div class="ferr" id="' + errId + '" hidden></div>' : "") + "</div>";
  }
  function textInput(idName, attrs, preIcon, type) {
    var pre = preIcon ? '<span class="pre-ico mi" aria-hidden="true">' + esc(preIcon) + "</span>" : "";
    var cls = "input" + (preIcon ? " has-pre" : "");
    return '<div class="inputwrap">' + pre +
      '<input class="' + cls + '" id="' + idName + '" name="' + idName + '" type="' + (type || "text") + '" ' + (attrs || "") + "></div>";
  }
  function eyeButton(targetId) {
    return '<button type="button" class="eye-btn" data-action="toggle-pass" data-target="' + esc(targetId) + '" aria-label="Afficher/masquer le mot de passe">' + mi("visibility_off", 24, "#3C3C41") + "</button>";
  }
  function villeSelect(idName, selected, placeholder) {
    var opts = '<option value="">' + esc(placeholder || "Sélectionner une ville") + "</option>" +
      VILLES.map(function (v) {
        return '<option value="' + esc(v) + '"' + (v === selected ? " selected" : "") + ">" + esc(v) + "</option>";
      }).join("");
    return '<select class="input" id="' + idName + '" name="' + idName + '">' + opts + "</select>";
  }
  function quartierOptions(ville, selected) {
    var qs = (DATA.villes[ville] || []);
    var out = '<option value="">' + (qs.length ? "Tous les quartiers" : "Sélectionnez d'abord une ville") + "</option>";
    qs.forEach(function (q) {
      out += '<option value="' + esc(q) + '"' + (q === selected ? " selected" : "") + ">" + esc(q) + "</option>";
    });
    return out;
  }
  function villeQuartierFields(prefix, villeSel, quartierSel, required) {
    return field(required ? "Ville *" : "Ville", villeSelect(prefix + "-ville", villeSel || "", required ? "Sélectionner votre ville" : "Toutes les villes"), prefix + "-ville-err") +
      field(required ? "Quartier *" : "Quartier",
        '<select class="input" id="' + prefix + '-quartier" name="' + prefix + '-quartier">' + quartierOptions(villeSel || "", quartierSel || "") + "</select>",
        prefix + "-quartier-err");
  }
  function showFieldErr(id, msg) {
    var el = document.getElementById(id);
    if (el) { el.textContent = msg || ""; el.hidden = !msg; }
  }

  /* ---------- Splash / Rôle / Auth (même rendu que Flutter) ---------- */
  function viewSplash() {
    return '<div class="splash"><img src="assets/images/app_icon.png" alt="Mon Artisan">' +
      '<div class="splash-foot"><div class="spinner"></div><div class="ver">Version 1.0</div></div></div>';
  }
  function viewRole() {
    return '<div class="scr"><img class="role-banner" src="assets/images/banner.jpg" alt="">' +
      '<div class="role-content">' +
      "<h1>Bienvenue sur Mon Artisan</h1>" +
      '<div class="sub">Choisissez votre profil pour continuer</div>' +
      '<div class="role-btns">' +
      '<a class="btn" href="#/register?role=client">Je suis un Client</a>' +
      '<a class="btn red" href="#/register?role=artisan">Je suis un Artisan</a>' +
      "</div>" +
      '<div class="role-login"><a class="linkbtn" href="#/login">Déjà inscrit ? Se connecter</a></div>' +
      "</div></div>";
  }
  function passwordField(idName, label, hint, attrs) {
    return '<div class="field"><label for="' + idName + '">' + esc(label) + "</label>" +
      '<div class="inputwrap"><span class="pre-ico mi" aria-hidden="true">lock_outline</span>' +
      '<input class="input has-pre" id="' + idName + '" name="' + idName + '" type="password" placeholder="' + esc(hint) + '" ' + (attrs || "") + ">" +
      eyeButton(idName) + "</div>" +
      '<div class="ferr" id="' + idName + '-err" hidden></div></div>';
  }
  function viewLogin() {
    return '<div class="appbar"><a class="iconbtn ab-back" href="#/role-selection" aria-label="Retour">' + mi("arrow_back") + "</a>" +
      '<div class="ab-title">' + "</div></div>" +
      '<div class="scr"><form class="auth-pad" id="login-form" novalidate>' +
      "<h1>Connexion</h1>" +
      '<div class="sub">Connectez-vous pour continuer</div>' +
      '<div style="height:32px"></div>' +
      field("Email ou Téléphone",
        '<div class="inputwrap"><span class="pre-ico mi" aria-hidden="true">person_outline</span>' +
        '<input class="input has-pre" id="li-id" name="identifiant" type="text" autocomplete="username" placeholder="Entrez votre email ou téléphone"></div>',
        "li-id-err") +
      '<div style="height:16px"></div>' +
      passwordField("li-pass", "Mot de passe", "Entrez votre mot de passe", 'autocomplete="current-password"') +
      '<div class="auth-right"><a class="linkbtn" style="font-size:12px;font-weight:600" href="#/forgot">Mot de passe oublié ?</a></div>' +
      '<div style="height:24px"></div>' +
      '<button class="btn" type="submit">Se connecter</button>' +
      '<div class="auth-switch"><span>Pas encore de compte ?&nbsp;</span>' +
      '<a class="linkbtn" href="#/register?role=client">S\'inscrire</a></div>' +
      "</form></div>";
  }
  function allMetiersList() {
    var out = [];
    CATEGORIES.forEach(function (c) {
      (DATA.categories[c] || []).forEach(function (m) { out.push({ nom: m, categorie: c }); });
    });
    return out;
  }
  function viewRegister(params) {
    var roleParam = (params && typeof params === "object") ? params.role : params;
    var role = roleParam === "artisan" ? "artisan" : "client";
    var isArtisan = role === "artisan";
    var datalist = isArtisan
      ? '<datalist id="metiers-list">' + allMetiersList().map(function (m) {
          return '<option value="' + esc(m.nom) + '">';
        }).join("") + "</datalist>" : "";
    return appBarBack(isArtisan ? "Inscription Artisan" : "Inscription Client", "#/role-selection") +
      '<div class="scr"><form class="auth-pad" id="register-form" data-role="' + role + '" novalidate>' +
      '<h2 class="h2 dark" style="font-weight:600">'.replace('class="h2 dark"', 'class="h2 dark"') + "Créez votre compte</h2>" +
      '<div class="body-s" style="margin-top:4px">Tous les champs sont obligatoires</div>' +
      '<div style="height:24px"></div>' +
      field("Nom *", textInput("reg-nom", 'placeholder="Entrez votre nom de famille" autocomplete="family-name"', "person_outline"), "reg-nom-err") +
      field("Prénom *", textInput("reg-prenom", 'placeholder="Entrez votre prénom" autocomplete="given-name"', "person_outline"), "reg-prenom-err") +
      field("Email *", textInput("reg-email", 'placeholder="exemple@email.com" type="email" autocomplete="email"', "mail_outline", "email"), "reg-email-err") +
      field("Téléphone *", textInput("reg-tel", 'placeholder="+229 01 XX XX XX XX" autocomplete="tel"', "phone_outlined", "tel"), "reg-tel-err") +
      villeQuartierFields("reg", "", "", true) +
      (isArtisan
        ? field("Votre métier *",
            '<div class="inputwrap"><span class="pre-ico mi" aria-hidden="true">work_outline</span>' +
            '<input class="input has-pre" id="reg-metier" name="metier" list="metiers-list" placeholder="Tapez un métier : Coiffeur, Plombier..."></div>' +
            '<div class="ferr" id="reg-metier-err" hidden></div>') + datalist
        : "") +
      passwordField("reg-pass", "Mot de passe *", "8 caractères, majuscule, minuscule, chiffre et symbole", 'autocomplete="new-password"') +
      passwordField("reg-pass2", "Confirmer le mot de passe *", "Retapez votre mot de passe", 'autocomplete="new-password"') +
      '<div style="height:16px"></div>' +
      '<label class="checkrow"><input type="checkbox" id="reg-cgu"><span>J’ai lu et j’accepte les ' +
      '<a href="#/legal/terms">Conditions Générales d’Utilisation</a> et la ' +
      '<a href="#/legal/privacy">Politique de Confidentialité</a> de Mon Artisan.</span></label>' +
      '<label class="checkrow"><input type="checkbox" id="reg-data"><span>J’accepte expressément la collecte de mes données personnelles et leur transfert pour hébergement sur l’infrastructure Cloud de Google LLC située aux États-Unis, ainsi que le traitement de mes médias par Cloudinary, conformément à l’autorisation APDP n° 2026-677/AT/APDP/DST/SC.</span></label>' +
      '<div class="ferr" id="reg-cgu-err" hidden></div>' +
      '<div class="ferr" id="reg-data-err" hidden></div>' +
      '<div style="height:20px"></div>' +
      '<button class="btn" type="submit">S\'inscrire</button>' +
      '<div class="auth-switch"><span>Déjà un compte ?&nbsp;</span>' +
      '<a class="linkbtn" href="#/login">Se connecter</a></div>' +
      "</form></div>";
  }
  function viewForgot() {
    return appBarBack("", "#/login") +
      '<div class="scr">' +
      '<div class="logo-card"><img src="assets/images/logo_mon_artisan.png" alt="Mon Artisan"></div>' +
      '<div class="logo-word">MON ARTISAN</div>' +
      '<div class="big-card"><form id="forgot-form" novalidate>' +
      mi("lock_reset", 34, "#1A3C6E") +
      '<h1 class="h1-styled" style="font-size:28px;font-weight:700;color:#1A3C6E;margin:18px 0 8px">Mot de passe oublié ?</h1>' +
      '<p class="body-m" style="margin:0 0 20px">Entrez votre adresse e-mail et nous vous enverrons un lien pour réinitialiser votre mot de passe.</p>' +
      '<div id="forgot-zone">' +
      field("Email", '<div class="inputwrap"><span class="pre-ico mi" aria-hidden="true">mail_outline</span>' +
        '<input class="input has-pre" id="fp-email" name="email" type="email" placeholder="exemple@email.com"></div>', "fp-email-err") +
      '<button class="btn mt8" type="submit">Envoyer le lien</button>' +
      "</div></form></div></div>";
  }
  function viewChangePassword() {
    return appBarBack("Changer le mot de passe", "#/settings") +
      '<div class="scr">' +
      '<div class="logo-card"><img src="assets/images/logo_mon_artisan.png" alt="Mon Artisan"></div>' +
      '<div class="logo-word">MON ARTISAN</div>' +
      '<div class="big-card"><form id="change-pass-form" novalidate>' +
      '<h2 class="h2" style="margin-bottom:8px">Sécurisez votre compte</h2>' +
      '<p class="body-m" style="margin:0 0 20px">Choisissez un nouveau mot de passe fort pour protéger votre compte.</p>' +
      '<div class="field"><label for="cp-old">Mot de passe actuel</label>' +
      '<div class="inputwrap"><input class="input" id="cp-old" name="ancien" type="password" placeholder="Saisissez votre mot de passe actuel"></div>' +
      '<div class="ferr" id="cp-old-err" hidden></div></div>' +
      passwordField("cp-new", "Nouveau mot de passe", "Saisissez votre nouveau mot de passe") +
      passwordField("cp-new2", "Confirmer le nouveau mot de passe", "Confirmez votre nouveau mot de passe") +
      '<button class="btn mt8" type="submit">Changer le mot de passe</button>' +
      "</form></div></div>";
  }

  /* ---------- Accueil client (HomeClientScreen Flutter) ---------- */
  var carouselTimer = null;
  var BANNERS = [
    { img: "assets/images/image1.jpg", title: "Des professionnels qualifiés", sub: "Trouvez les meilleurs artisans près de chez vous" },
    { img: "assets/images/image2.jpg", title: "Un service rapide", sub: "Contactez un artisan disponible près de chez vous" },
    { img: "assets/images/image3.jpg", title: "Besoin d'un dépannage ?", sub: "Nos artisans sont disponibles et à l'écoute" }
  ];
  function homeAppBar() {
    var items = "";
    items += '<button type="button" data-action="menu-go" data-val="edit-profile">' + mi("person_outline", 22, "#1A3C6E") + "Modifier mon profil</button>";
    items += '<button type="button" data-action="menu-go" data-val="orders">' + mi("history", 22, "#1A3C6E") + "Mes commandes</button>";
    if (isArtisanUser()) {
      items += '<button type="button" data-action="menu-go" data-val="artisan-home">' + mi("swap_horiz", 22, "#1A3C6E") + "Passer en mode Artisan</button>";
    }
    items += '<button type="button" data-action="menu-go" data-val="settings">' + mi("settings", 22, "#1A3C6E") + "Paramètres</button>";
    items += '<button type="button" class="danger" data-action="menu-go" data-val="logout">' + mi("logout", 22, "#C0392B") + "Déconnexion</button>";
    return '<div class="appbar">' +
      '<div class="ab-title no-back" style="padding-left:20px"><span class="logo-rich"><span class="lg-mon">Mon </span><span class="lg-art">Artisan</span></span></div>' +
      '<div class="ab-actions">' +
      badgeIcon("chat_bubble_outline", unreadMsgCount(), "#/conversations", "Messages") +
      badgeIcon("notifications_none", unreadNotifCount(), "#/notifications", "Notifications") +
      '<span class="popup-wrap"><button type="button" class="iconbtn" data-action="home-menu" aria-label="Menu">' + mi("menu") + "</button>" +
      '<span class="popup-menu" id="home-menu" hidden>' + items + "</span></span>" +
      "</div></div>";
  }
  function ongoingCard(o) {
    var a = artisanById(o.artisanId);
    var amt = Number(o.montant) > 0 ? Math.round(Number(o.montant)) + " F" : "";
    return '<a class="ongoing-card" href="#/commande/' + encodeURIComponent(o.id) + '">' +
      '<div class="ongoing-top">' + statusChip(o.statut, true) +
      (amt ? '<span class="ongoing-amt">' + esc(amt) + "</span>" : "") + "</div>" +
      '<div class="ongoing-job ellipsis">' + esc(o.metier || (a ? a.metier : "")) + "</div>" +
      '<div class="ongoing-desc">' + esc(o.description || "") + "</div>" +
      '<div class="ongoing-date">' + mi("access_time", 14, "#757575") +
      "<span>Prévu le " + fmtDateCourt(o.date) + "</span>" +
      '<span class="chev mi" aria-hidden="true">arrow_forward_ios</span></div></a>';
  }
  function viewHome() {
    var active = state.orders.filter(isActiveOrder);
    var locLine = "";
    if (state.loc.ville) {
      locLine = '<div class="loc-line" data-action="open-adv-search" role="button" aria-label="Modifier la localisation">' +
        mi("location_on", 16, "#fff") +
        '<span class="grow-t ellipsis">' + esc(state.loc.quartier ? state.loc.quartier + ", " + state.loc.ville : state.loc.ville) + "</span>" +
        mi("edit", 14, "#fff") + "</div>";
    }
    var slides = BANNERS.map(function (b) {
      return '<div class="car-slide"><img src="' + esc(b.img) + '" alt=""><div class="car-shade"></div>' +
        '<div class="car-txt"><p class="car-t">' + esc(b.title) + '</p><p class="car-s">' + esc(b.sub) + "</p></div></div>";
    }).join("");
    var ongoing = "";
    if (!active.length) {
      ongoing = '<div class="empty-order-card">' + mi("assignment", 48, "#757575") +
        "<p>Aucune commande pour le moment</p>" +
        '<a class="btn auto" href="#/search">Trouver un artisan</a></div>';
    } else {
      ongoing = '<div class="ongoing-row">' + active.map(ongoingCard).join("") + "</div>";
    }
    return homeAppBar() +
      '<div class="scr">' +
      '<div class="home-head">' +
        '<h1 class="greeting">Bonjour ' + esc(prenomUser() || "") + "</h1>" +
        '<p class="home-sub">Quel artisan cherchez-vous aujourd\'hui ?</p>' +
        '<form class="home-search" id="home-search-form">' +
          mi("search", 24, "rgba(117,117,117,.95)") +
          '<input name="q" type="text" placeholder="Maçon, coiffeur, mécanicien..." aria-label="Rechercher un artisan">' +
          '<button type="button" class="tune" data-action="open-adv-search" aria-label="Recherche avancée">' + mi("tune", 24, "#1A3C6E") + "</button>" +
        "</form>" + locLine +
      "</div>" +
      '<div class="carousel"><div class="car-track" id="car-track">' + slides + "</div></div>" +
      '<div class="sec-head" style="margin-top:28px"><h2>Nos catégories</h2>' +
        '<a class="linkbtn" href="#/categories">Voir tout</a></div>' +
      '<div class="cat-grid">' + CATEGORIES.slice(0, 4).map(catCard).join("") + "</div>" +
      '<div class="sec-head" style="margin-top:32px"><h2>Commandes en cours</h2>' +
        (active.length ? '<a class="linkbtn" href="#/commandes">Historique</a>' : "") + "</div>" +
      '<div style="margin-top:12px">' + ongoing + "</div>" +
      '<div style="height:32px"></div>' +
      "</div>";
  }
  function startCarousel() {
    stopCarousel();
    var track = $("#car-track");
    if (!track) return;
    var idx = 0;
    carouselTimer = setInterval(function () {
      var t = $("#car-track");
      if (!t) { stopCarousel(); return; }
      var slide = t.children[0];
      if (!slide) return;
      idx = (idx + 1) % t.children.length;
      t.scrollTo({ left: idx * (slide.offsetWidth + 16), behavior: "smooth" });
    }, 3000);
  }
  function stopCarousel() { if (carouselTimer) { clearInterval(carouselTimer); carouselTimer = null; } }

  /* ---------- Feuilles modales (showModalBottomSheet Flutter) ---------- */
  function openSheet(html, heightClass) {
    $("#sheet-root").innerHTML =
      '<div class="sheet-backdrop" data-action="sheet-backdrop"><div class="sheet ' + (heightClass || "") + '" role="dialog" aria-modal="true">' + html + "</div></div>";
  }
  function closeSheet() { $("#sheet-root").innerHTML = ""; }
  function sheetHead(title, resetAction) {
    return '<div class="sheet-handle"></div><div class="sheet-head"><div class="h3">' + esc(title) + "</div>" +
      (resetAction ? '<button type="button" class="linkbtn grey" data-action="' + resetAction + '">Réinitialiser</button>' : "") +
      "</div><div class=\"sheet-div\"></div>";
  }
  function openAdvancedSearch() {
    var html = sheetHead("Recherche avancée", "adv-reset") +
      '<div class="sheet-body"><form id="adv-search-form">' +
      field("Que cherchez-vous ?",
        '<div class="inputwrap"><span class="pre-ico mi" aria-hidden="true">search</span>' +
        '<input class="input has-pre" name="q" type="text" placeholder="Maçon, coiffeur, mécanicien..."></div>') +
      '<div style="height:20px"></div>' +
      field("Catégorie",
        '<div class="inputwrap"><span class="pre-ico mi" aria-hidden="true">category</span>' +
        '<input class="input has-pre" name="categorie" list="cat-list" placeholder="Tapez une catégorie..."></div>') +
      '<datalist id="cat-list">' + CATEGORIES.map(function (c) { return '<option value="' + esc(c) + '">'; }).join("") + "</datalist>" +
      '<div style="height:20px"></div>' +
      villeQuartierFields("adv", state.loc.ville || "", state.loc.quartier || "", false) +
      '<div style="height:4px"></div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center">' +
        '<span style="font-size:14px;font-weight:600">Rayon de recherche</span>' +
        '<span class="rayon-chip" id="rayon-val">10 km</span></div>' +
      '<input type="range" class="slider" name="rayon" value="10" min="1" max="100" step="1" aria-label="Rayon de recherche">' +
      '<div class="rayon-lbls"><span>1 km</span><span>100 km</span></div>' +
      '<div style="height:32px"></div>' +
      '<button class="btn" type="submit">' + mi("search", 20, "#fff") + "Rechercher des artisans</button>" +
      "</form></div>";
    openSheet(html, "h88");
  }

  /* ---------- Toutes les catégories (Rechercher un métier) ---------- */
  function allCatResultsHTML(q) {
    q = normalize(q);
    if (!q) {
      return '<div class="cat-grid" style="padding-top:20px">' + CATEGORIES.map(catCard).join("") + "</div>";
    }
    var res = [];
    CATEGORIES.forEach(function (c) {
      (DATA.categories[c] || []).forEach(function (m) {
        if (normalize(m).indexOf(q) > -1 || normalize(c).indexOf(q) > -1) res.push({ nom: m, categorie: c });
      });
    });
    if (!res.length) {
      return '<div style="padding:32px;text-align:center" class="body-m">Aucun métier trouvé</div>';
    }
    return '<div class="pad16">' + res.map(function (r) {
      return metierCard(r.nom, r.categorie, "#/search?metier=" + encodeURIComponent(r.nom));
    }).join("") + "</div>";
  }
  function viewAllCategories() {
    return appBarBack("Rechercher un métier", "#/home") +
      '<div style="display:flex;flex-direction:column;flex:1;min-height:0">' +
      '<div class="cat-search"><div class="cat-search-in">' + mi("search", 24, "#1A3C6E") +
      '<input id="allcat-q" type="text" placeholder="Ex: Plombier, Menuisier...">' +
      '<button type="button" class="clear hidden" id="allcat-clear" data-action="allcat-clear" aria-label="Effacer">' + mi("clear", 20, "#757575") + "</button>" +
      "</div></div>" +
      '<div class="scr" id="allcat-body">' + allCatResultsHTML("") + "</div></div>";
  }
  function refreshAllCat(q) {
    var body = $("#allcat-body");
    if (body) body.innerHTML = allCatResultsHTML(q);
    var clr = $("#allcat-clear");
    if (clr) clr.classList.toggle("hidden", !q);
  }

  /* ---------- Métiers d'une catégorie ---------- */
  function viewCategory(cat) {
    var metiers = DATA.categories[cat] || [];
    var titre = (cat || "").trim() || "Catégorie";
    if (!metiers.length) {
      return appBarBack(titre, "#/home") +
        '<div class="scr">' + emptyCenter("category", "Catégorie introuvable", "Choisissez une autre catégorie depuis l'accueil.") + "</div>";
    }
    var villeParam = state.loc.ville ? "&ville=" + encodeURIComponent(state.loc.ville) : "";
    return appBarBack(titre, "#/home") +
      '<div class="scr">' +
      '<div class="cat-banner"><img alt="" src="' + esc(catImage(cat)) + '" onerror="this.remove()">' +
        '<div class="cb-ov">' + mi(catIcon(cat), 36, "#fff") + '<span class="cb-t">' + esc(titre) + "</span></div></div>" +
      '<div style="padding:0 16px 24px">' + metiers.map(function (m) {
        return metierCard(m, "Voir les artisans", "#/search?metier=" + encodeURIComponent(m) + villeParam);
      }).join("") + "</div></div>";
  }

  /* ---------- Recherche d'artisans (SearchArtisanScreen) ---------- */
  var searchSort = "distance";
  var searchCtx = null;
  function searchScore(a, q, cat) {
    var score = 0;
    var mq = normalize(q), mm = normalize(a.metier), mc = normalize(a.categorie);
    if (mq) {
      if (mm === mq) score += 30;
      else if (mm.indexOf(mq) > -1) score += 20;
      else if (mc.indexOf(mq) > -1) score += 10;
      else if (normalize(mq).indexOf(mm) > -1 && mm.length > 2) score += 8;
    }
    if (cat && normalize(a.categorie) === normalize(cat)) score += 15;
    return score;
  }
  function filterArtisans(p) {
    var q = p.query || p.metier || "";
    var list = ARTISANS.filter(function (a) {
      if ((q || p.categorie) && searchScore(a, q, p.categorie) === 0) return false;
      if (p.ville && normalize(a.ville) !== normalize(p.ville)) return false;
      if (p.quartier && normalize(a.quartier) !== normalize(p.quartier)) return false;
      var rayon = Number(p.rayon) || 50;
      if (a.distanceKm !== null && a.distanceKm !== undefined && Number(a.distanceKm) > rayon) return false;
      return true;
    });
    list.forEach(function (a) { a._score = searchScore(a, q, p.categorie); });
    list.sort(function (x, y) {
      if (y._score !== x._score) return y._score - x._score;
      if (searchSort === "distance" && x.distanceKm != null && y.distanceKm != null) {
        return Number(x.distanceKm) - Number(y.distanceKm);
      }
      return (Number(y.note) || 0) - (Number(x.note) || 0);
    });
    return list;
  }
  function openSearchFilters() {
    if (!searchCtx) return;
    var c = searchCtx;
    var html = sheetHead("Filtres", "search-reset") +
      '<div class="sheet-body"><form id="search-filter-form">' +
      field("Ville", villeSelect("sf-ville", c.ville || "", "Toutes les villes")) +
      '<div style="height:0px"></div>' +
      field("Quartier", '<select class="input" id="sf-quartier" name="sf-quartier">' + quartierOptions(c.ville || "", c.quartier || "") + "</select>") +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px">' +
        '<span style="font-size:14px;font-weight:600">Rayon de recherche</span>' +
        '<span class="rayon-chip" id="sf-rayon-val">' + (c.rayon || 50) + ' km</span></div>' +
      '<input type="range" class="slider" name="rayon" value="' + (c.rayon || 50) + '" min="1" max="100" step="1" aria-label="Rayon de recherche">' +
      '<div class="rayon-lbls"><span>1 km</span><span>100 km</span></div>' +
      '<div style="height:24px"></div>' +
      '<button class="btn" type="submit">' + mi("tune", 20, "#fff") + "Appliquer les filtres</button>" +
      "</form></div>";
    openSheet(html, "h75");
  }
  function viewSearch(p) {
    var keyword = p.query || p.q || p.metier || "";
    var cat = p.categorie || "";
    var ville = p.ville || "";
    var quartier = p.quartier || "";
    var rayon = Number(p.rayon) || 50;
    searchCtx = { query: p.query || p.q || "", metier: p.metier || "", categorie: cat, ville: ville, quartier: quartier, rayon: rayon };
    var hasSearched = !!(keyword || cat || ville || quartier);
    var titre = (hasSearched && keyword) ? keyword : (cat || p.metier || p.query || p.q || "Tous les artisans");
    var actions = '<button type="button" class="iconbtn" data-action="open-search-filters" aria-label="Filtres">' + mi("tune") + "</button>";
    var chips = "";
    if (ville) {
      chips += '<span class="fchip">' + mi("location_on", 16, "#1A3C6E") + esc(ville) +
        '<button type="button" class="rm" data-action="chip-remove-ville" aria-label="Retirer la ville" style="border:0;background:none;padding:0;display:grid;place-items:center">' + mi("close", 14, "#1A3C6E") + "</button></span>";
    }
    if (quartier) {
      chips += '<span class="fchip">' + mi("home_work", 16, "#1A3C6E") + esc(quartier) +
        '<button type="button" class="rm" data-action="chip-remove-quartier" aria-label="Retirer le quartier" style="border:0;background:none;padding:0;display:grid;place-items:center">' + mi("close", 14, "#1A3C6E") + "</button></span>";
    }
    chips += '<span class="fchip">' + mi("straighten", 16, "#1A3C6E") + rayon + " km</span>";
    var body;
    if (!hasSearched) {
      body = '<div class="scr">' + emptyCenter("manage_search", "Que recherchez-vous ?",
        "Saisissez un métier ou un mot-clé, puis utilisez les filtres pour définir votre distance.") + "</div>";
    } else {
      var results = filterArtisans({ query: p.query || p.q || "", metier: p.metier || "", categorie: cat, ville: ville, quartier: quartier, rayon: rayon });
      var sortRow = '<div class="sort-row"><span class="lbl">Trier :</span>' +
        '<button type="button" class="sortchip' + (searchSort === "note" ? " selected" : "") + '" data-action="search-sort" data-val="note">Note</button>' +
        '<button type="button" class="sortchip' + (searchSort === "distance" ? " selected" : "") + '" data-action="search-sort" data-val="distance">Distance</button></div>';
      if (!results.length) {
        body = '<div class="scr"><div style="padding-top:8px">' + sortRow + "</div>" +
          emptyCenter("search_off", "Aucun artisan trouvé",
            "Essayez d'élargir le rayon de recherche\nou de modifier vos filtres.",
            '<button type="button" class="btn outline auto" data-action="search-widen">' + mi("refresh", 18, "#1A3C6E") + "Élargir la recherche</button>") + "</div>";
      } else {
        body = '<div class="scr"><div style="padding:8px 16px 0">' + sortRow + "</div>" +
          '<div class="pad16">' + results.map(artisanCard).join("") + "</div></div>";
      }
    }
    return appBarBack(titre, "#/home", actions) +
      '<div style="display:flex;flex-direction:column;flex:1;min-height:0">' +
      '<div class="search-top" style="padding:8px 16px 12px">' +
        '<form class="search-row" id="search-form">' +
          '<div class="search-field">' + mi("search", 24, "#3C3C41") +
          '<input name="keyword" type="text" value="' + esc(keyword) + '" placeholder="Mot-clé ou métier" aria-label="Mot-clé ou métier"></div>' +
          '<button type="submit" class="btn-round" aria-label="Rechercher">' + mi("arrow_forward", 20, "#fff") + "</button>" +
          '<button type="button" class="btn-round plain" data-action="search-my-location" aria-label="Actualiser ma position">' + mi("my_location", 24, "#1A3C6E") + "</button>" +
        "</form>" +
        '<div class="chips-row">' + chips + "</div>" +
      "</div>" + body + "</div>";
  }

  /* ---------- Profil artisan (ArtisanProfileScreen) ---------- */
  function statItem(iconName, value, label) {
    return '<span class="stat-item">' + mi(iconName, 20, "#1A3C6E") +
      '<span><span class="sv" style="display:block">' + esc(value) + '</span>' +
      '<span class="sl" style="display:block">' + esc(label) + "</span></span></span>";
  }
  function viewArtisan(id) {
    var a = artisanById(id);
    if (!a) {
      return appBarBack("Artisan", "#/home") + '<div class="scr">' +
        emptyCenter("person", "Artisan introuvable", "Revenez à la liste des artisans pour choisir.") + "</div>";
    }
    var photo = a.photoUrl || "";
    var rayonTxt = (a.rayonKm === null || a.rayonKm === undefined) ? "—" : String(Number(a.rayonKm));
    if (rayonTxt.indexOf(".") === -1 && rayonTxt !== "—") rayonTxt += ".0";
    var galerie = "";
    if (a.photos && a.photos.length) {
      galerie = '<div class="gap16"></div><section class="white-block"><h2 class="h3">Réalisations</h2>' +
        '<div class="galerie-row">' + a.photos.map(function (p) {
          return '<img src="' + esc(p) + '" alt="" onerror="this.remove()">';
        }).join("") + "</div></section>";
    }
    var certifs = "";
    if (a.certifs && a.certifs.length) {
      certifs = '<div class="gap16"></div><section class="white-block"><h2 class="h3">Certifications</h2>' +
        '<div style="height:12px"></div>' + a.certifs.map(function (c) {
          return '<div class="cert-row">' + mi("verified_outlined", 20, "#1A3C6E") + "<span>" + esc(c) + "</span></div>";
        }).join("") + "</section>";
    }
    return "<div style=\"display:flex;flex-direction:column;flex:1;min-height:0\">" +
      '<div class="scr">' +
      '<div class="profile-hero">' +
        '<a class="iconbtn hero-back" href="javascript:history.back()" aria-label="Retour">' + mi("arrow_back") + "</a>" +
        (photo ? '<img src="' + esc(photo) + '" alt="" onerror="this.remove()">' : "") +
        '<div class="hero-fallback">' + mi("person", 80, "#fff") + "</div></div>" +
      '<section class="white-block">' +
        '<div style="display:flex;align-items:flex-start;gap:12px">' +
          '<div style="flex:1;min-width:0"><h1 class="h2">' + esc(a.nom || "Artisan") + "</h1>" +
          '<div class="body-l" style="color:#1A3C6E;font-weight:600;margin-top:4px">' + esc(a.metier || "") + "</div></div>" +
          (a.verifie ? '<span class="verified-pill">' + mi("verified", 16, "#27AE60") + "Vérifié</span>" : "") +
        "</div>" +
        '<div class="rating-row">' + mi("star", 24, "#F39C12") +
          '<span class="note">' + (Number(a.note) || 0).toFixed(1) + "</span>" +
          '<span class="avis">(' + (Number(a.avis) || 0) + " avis)</span>" +
          '<span class="loc">' + mi("location_on", 16, "#757575") + "<span>" + esc(a.ville || "") + " - " + esc(a.quartier || "") + "</span></span></div>" +
        '<div class="stats-row">' +
          statItem("work_outline", String(Number(a.commandes) || 0), "Commandes") +
          statItem("access_time", String(Number(a.experience) || 0), "Ans d'exp.") +
          statItem("location_searching", rayonTxt, "km rayon") +
        "</div>" +
      "</section>" +
      '<div class="gap16"></div>' +
      '<section class="white-block"><h2 class="h3">À propos</h2>' +
        '<p class="body-m" style="color:#757575;line-height:1.5;margin-top:12px">' + esc(a.desc || "") + "</p></section>" +
      galerie + certifs +
      '<div class="gap16"></div>' +
      '<section class="white-block"><div style="display:flex;justify-content:space-between;align-items:center">' +
        '<h2 class="h3">Avis clients</h2>' +
        '<button type="button" class="linkbtn" style="font-weight:600" data-action="artisan-reviews">Voir tout</button></div>' +
        '<p class="body-m" style="color:#BDBDBD;margin-top:16px">Les avis seront affichés ici</p></section>' +
      '<div style="height:24px"></div>' +
      "</div>" +
      '<div class="bottombar">' +
        '<a class="round-ico-btn blue" href="tel:' + esc(String(a.tel || "").replace(/\s/g, "")) + '" aria-label="Appeler l\'artisan">' + mi("phone", 24, "#1A3C6E") + "</a>" +
        '<a class="round-ico-btn green" href="#/chat/' + encodeURIComponent(a.userId || a.id) + '" aria-label="Discuter avec l\'artisan">' + mi("chat_bubble_outline", 24, "#27AE60") + "</a>" +
        '<a class="btn" style="flex:1" href="#/commander/' + encodeURIComponent(a.id) + '">Commander</a>' +
      "</div></div>";
  }

  /* ---------- Type de commande (SelectCommandeTypeScreen, non branché dans Flutter) ---------- */
  function typeOptionCard(iconName, color, title, desc, features, badge, href) {
    return '<a class="type-card" href="' + esc(href) + '">' +
      '<div style="display:flex;align-items:center;gap:16px">' +
        '<span class="type-ico" style="background:' + color + '1A">' + mi(iconName, 32, color) + "</span>" +
        '<span style="flex:1;min-width:0"><span style="display:flex;align-items:center;gap:8px">' +
          '<span class="h3" style="flex:1">' + esc(title) + "</span>" +
          (badge ? '<span class="type-badge">' + esc(badge) + "</span>" : "") + "</span>" +
          '<span class="body-m" style="color:#757575;display:block;margin-top:4px">' + esc(desc) + "</span></span></div>" +
      '<div style="height:16px"></div>' +
      features.map(function (f) {
        return '<div class="feat-row">' + mi("check_circle", 18, "#27AE60") + "<span>" + esc(f) + "</span></div>";
      }).join("") + "</a>";
  }
  function viewSelectType(id) {
    var a = artisanById(id);
    if (!a) return appBarBack("Type de commande", "#/home") + '<div class="scr">' + emptyCenter("person", "Artisan introuvable") + "</div>";
    return appBarBack("Type de commande", "#/artisan/" + encodeURIComponent(a.id)) +
      '<div class="scr"><div class="pad24">' +
      '<div class="card" style="display:flex;align-items:center;gap:16px;padding:16px">' +
        avatar60(a) +
        '<div style="flex:1;min-width:0"><div class="body-l" style="font-weight:600">' + esc(a.nom || "Artisan") + "</div>" +
        '<div class="body-m" style="color:#1A3C6E;margin-top:4px">' + esc(a.metier || "") + "</div></div></div>" +
      '<div style="height:32px"></div>' +
      '<h1 class="h2 center">Choisissez le type de commande</h1>' +
      '<p class="body-m center" style="color:#757575;margin-top:8px">Sélectionnez l\'option qui correspond à votre situation</p>' +
      '<div style="height:32px"></div>' +
      typeOptionCard("build_circle", "#27AE60", "Je connais la panne",
        "Vous savez exactement quel est le problème et ce qu'il faut réparer",
        ["Description détaillée du problème", "L'artisan vous envoie un devis", "Paiement après acceptation du devis"], "",
        "#/commander/" + encodeURIComponent(a.id) + "?type=panne_connue") +
      '<div style="height:20px"></div>' +
      typeOptionCard("search", "#1A3C6E", "J'ai besoin d'un diagnostic",
        "Vous ne connaissez pas exactement le problème et avez besoin d'un diagnostic",
        ["Frais de déplacement calculés automatiquement", "Diagnostic sur place par l'artisan", "Devis détaillé après diagnostic", "Vous décidez ensuite de continuer ou non"], "Recommandé",
        "#/commander/" + encodeURIComponent(a.id) + "?type=diagnostic_requis") +
      '<div style="height:32px"></div>' +
      '<div class="warn-box">' + mi("info_outline", 24, "#F39C12") +
        '<div><div class="wt">Information importante</div>' +
        '<div class="wb">Tous les paiements passent par la plateforme pour votre sécurité. Ne payez jamais directement l\'artisan.</div></div></div>' +
      "</div></div>";
  }

  /* ---------- Nouvelle commande (CreateCommandeScreen) ---------- */
  function processStep(num, txt) {
    return '<div class="step-row"><span class="step-num">' + num + "</span>" +
      '<span class="step-txt" style="padding-top:2px">' + esc(txt) + "</span></div>";
  }
  function viewCreateCommande(id, params) {
    var a = artisanById(id);
    var type = params.type === "diagnostic_requis" ? "diagnostic_requis" : "panne_connue";
    if (!a) {
      return appBarBack("Nouvelle commande", "#/home") + '<div class="scr">' +
        emptyCenter("person", "Artisan introuvable") + "</div>";
    }
    return "<div style=\"display:flex;flex-direction:column;flex:1;min-height:0\">" +
      appBarBack("Nouvelle commande", "#/artisan/" + encodeURIComponent(a.id)) +
      '<div class="scr">' +
      '<div style="background:#fff;padding:16px;display:flex;align-items:center;gap:16px">' +
        avatar60(a) +
        '<div style="flex:1;min-width:0"><div class="body-l" style="font-weight:600">' + esc(a.nom || "Artisan") + "</div>" +
        '<div class="body-m" style="color:#1A3C6E;margin-top:4px">' + esc(a.metier || "") + "</div></div></div>" +
      '<div style="height:16px"></div>' +
      '<section class="white-block" style="padding:24px"><form id="order-form" data-artisan="' + esc(a.id) + '" data-type="' + type + '" novalidate>' +
        '<div style="display:flex;align-items:center;gap:12px">' + mi("build_circle", 28, "#27AE60") +
          '<h2 class="h3" style="flex:1">Détails de la commande</h2></div>' +
        '<div style="height:24px"></div>' +
        field("Que faut-il faire ?",
          '<textarea class="input" id="of-desc" name="description" rows="5" placeholder="Décrivez brièvement le travail à réaliser"></textarea>',
          "of-desc-err") +
        '<div style="height:16px"></div>' +
        field("Adresse d'intervention",
          '<div class="inputwrap"><span class="pre-ico mi" aria-hidden="true">location_on</span>' +
          '<input class="input has-pre" id="of-adresse" name="adresse" type="text" placeholder="Où doit intervenir l\'artisan ?"></div>',
          "of-adresse-err") +
        '<button type="button" class="linkbtn" data-action="detect-position" style="padding:0 0 8px">' + mi("my_location", 18, "#1A3C6E") + " Détecter ma position</button>" +
        '<div style="height:8px"></div>' +
        '<div class="body-m" style="font-weight:600;color:#757575">Date et heure souhaitées (optionnel)</div>' +
        '<div style="height:8px"></div>' +
        '<div class="date-row">' +
          '<label class="date-box"><span class="mi" aria-hidden="true">calendar_today</span>' +
            '<span style="flex:1;min-width:0"><span class="dl" style="display:block">Date</span>' +
            '<input type="date" id="of-date" name="date" aria-label="Date"></span></label>' +
          '<label class="date-box"><span class="mi" aria-hidden="true">access_time</span>' +
            '<span style="flex:1;min-width:0"><span class="dl" style="display:block">Heure</span>' +
            '<input type="time" id="of-heure" name="heure" aria-label="Heure"></span></label>' +
        "</div>" +
        '<div style="height:24px"></div>' +
        '<div class="info-box">' +
          '<div class="ib-title">' + mi("info_outline", 24, "#1A3C6E") + "<span>Comment ça marche</span></div>" +
          processStep("1", "L'artisan confirme sa disponibilité") +
          processStep("2", "Il réalise le travail") +
          '<div class="step-row" style="margin-bottom:0"><span class="step-num">3</span>' +
          '<span class="step-txt" style="padding-top:2px">Vous validez et le notez</span></div>' +
        "</div>" +
        '<div style="height:24px"></div>' +
        '<div class="body-m" style="font-weight:600;color:#1C1C1E">Photos du problème (optionnel)</div>' +
        '<div style="height:12px"></div>' +
        '<label class="photos-box" for="of-photos">' + mi("add_photo_alternate", 48, "#BDBDBD") +
          '<span class="pt" id="photo-count-txt" style="display:block">Ajouter des photos (max 3)</span></label>' +
        '<input type="file" id="of-photos" name="photos" accept="image/*" multiple class="hidden">' +
        '<div class="photo-thumbs" id="photo-preview"></div>' +
        '<div class="ferr" id="order-err" hidden></div>' +
        '<div style="height:100px"></div>' +
      "</form></section></div>" +
      '<div class="bottombar"><button class="btn" type="submit" form="order-form">Envoyer la demande</button></div>' +
      "</div>";
  }
  function showSuccessDialog(orderId) {
    $("#modal-root").innerHTML =
      '<div class="dialog-backdrop"><div class="dialog" role="alertdialog" aria-modal="true">' +
      '<div class="d-title">' + mi("check_circle", 32, "#27AE60") + "<span>Demande envoyée !</span></div>" +
      '<div class="d-body"><div class="bold">Votre demande a été envoyée à l\'artisan.</div>' +
      '<div style="height:12px"></div>' +
      '<div style="display:flex;gap:8px;align-items:center">' + mi("schedule", 20, "#757575") +
      "<span>L'artisan confirmera sa disponibilité.</span></div></div>" +
      '<div class="d-actions"><button type="button" class="d-ok" data-action="success-ok" data-id="' + esc(orderId) + '">OK</button></div>' +
      "</div></div>";
  }

  /* ---------- Espace artisan ---------- */
  function artisanAction(action, oid, extra) {
    var body = Object.assign({ action: action, id: oid }, extra || {});
    return apiPostJson("api/orders.php", body).then(function (res) {
      if (res.data && res.data.ok) {
        toast("Action enregistrée");
        Promise.all([loadArtisanOrders(), loadRemoteOrders()]).then(function () { render(); });
        return true;
      }
      if (res.status === 401) { sessionExpired(); location.hash = "#/role-selection"; return false; }
      toast((res.data && res.data.error) || "Action impossible", "error");
      return false;
    }).catch(function () { toast("Action impossible", "error"); return false; });
  }
  var ARTISAN_PENDING = null;
  function openArtisanDevisDialog(oid, mode) {
    var post = mode === "send-devis-post-diagnostic";
    openDialog(
      '<div class="dialog" role="dialog" aria-modal="true">' +
      '<div class="d-title"><span>' + (post ? "Devis après diagnostic" : "Envoyer un devis") + "</span></div>" +
      '<form id="artisan-devis-form" data-order="' + esc(oid) + '" data-mode="' + esc(mode) + '"><div class="d-body">' +
      '<label class="body-m" style="font-weight:600">Montant du devis (FCFA)</label>' +
      '<input class="input" type="number" min="1" name="montantDevis" required style="margin:8px 0 14px">' +
      (post
        ? '<label class="body-m" style="font-weight:600">Problème constaté</label>' +
          '<textarea class="input" name="descriptionProbleme" rows="3" style="margin:8px 0 14px" placeholder="Décrivez le problème identifié lors du diagnostic"></textarea>' +
          '<label class="body-m" style="font-weight:600">Justification du montant (optionnel)</label>' +
          '<textarea class="input" name="justificationMontant" rows="2" style="margin-top:8px" placeholder="Pièces, main-d’œuvre…"></textarea>'
        : '<label class="body-m" style="font-weight:600">Message pour le client (optionnel)</label>' +
          '<textarea class="input" name="messageDevis" rows="3" style="margin-top:8px" placeholder="Détails de la prestation proposée"></textarea>') +
      '</div><div class="d-actions"><button type="button" class="d-cancel" data-action="close-dialog">Annuler</button>' +
      '<button type="submit" class="d-ok">Envoyer le devis</button></div></form></div>'
    );
  }
  function artisanCmdCard(o) {
    var acts = "";
    if (o.statut === "en_attente") {
      acts += '<button type="button" class="btn green small" data-action="artisan-accept" data-id="' + esc(o.id) + '">Accepter</button>' +
              '<button type="button" class="btn outline-red small" data-action="artisan-refuse" data-id="' + esc(o.id) + '">Refuser</button>';
    } else if (o.statut === "acceptee") {
      acts += '<button type="button" class="btn green small" data-action="artisan-start" data-id="' + esc(o.id) + '">Démarrer</button>' +
              '<button type="button" class="btn outline small" data-action="artisan-devis" data-id="' + esc(o.id) + '">Envoyer un devis</button>';
    } else if (o.statut === "en_cours") {
      acts += '<button type="button" class="btn green small" data-action="artisan-finish" data-id="' + esc(o.id) + '">Terminer la prestation</button>' +
              '<button type="button" class="btn outline small" data-action="artisan-devis" data-id="' + esc(o.id) + '">Envoyer un devis</button>';
    } else if (o.statut === "diagnostic_demande") {
      acts += '<button type="button" class="btn green small" data-action="artisan-diag" data-id="' + esc(o.id) + '">Je suis sur place</button>';
    } else if (o.statut === "diagnostic_valide") {
      acts += '<button type="button" class="btn green small" data-action="artisan-devis-post" data-id="' + esc(o.id) + '">Envoyer le devis final</button>';
    } else if (o.statut === "devis_envoye" || o.statut === "devis_post_diagnostic_envoye") {
      acts += '<span class="body-m">Devis envoyé — en attente du client</span>';
    } else if (o.statut === "terminee") {
      acts += '<span class="body-m">En attente de la validation du client</span>';
    }
    var devis = Number(o.montantDevis) > 0
      ? '<div class="cmd-row">' + mi("receipt_long", 16, "#757575") + "<span>Devis : " + fmtFCFA(o.montantDevis) + "</span></div>" : "";
    var contact = '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
      (o.clientTelephone ? '<a class="btn light small" href="tel:' + esc(String(o.clientTelephone).replace(/\s/g, "")) + '">Appeler</a>' : "") +
      '<a class="btn light small" href="#/chat/' + encodeURIComponent(o.clientId || "") + '">Message au client</a></div>';
    return '<div class="cmd-card">' +
      '<div class="cmd-top"><span class="cmd-job ellipsis">' + esc(o.metier || o.titre || "Commande") + "</span>" +
      '<span class="status-chip noround" style="background:' + statusInfo(o.statut)[1] + '1A;color:' + statusInfo(o.statut)[1] + '">' + esc(statusInfo(o.statut)[0]) + "</span></div>" +
      '<div class="cmd-desc">' + esc(o.description || "") + "</div>" +
      '<div class="cmd-row">' + mi("person", 16, "#757575") + "<span>" + esc(o.clientNom || "Client") + "</span></div>" +
      '<div class="cmd-row">' + mi("location_on", 16, "#757575") + "<span>" + esc(o.ville || "") + " - " + esc(o.quartier || "") + "</span></div>" +
      '<div class="cmd-row tight">' + mi("calendar_today", 16, "#757575") + "<span>" + fmtDateCourt(o.date) + (o.heure ? " à " + esc(o.heure) : "") + "</span></div>" +
      devis +
      '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">' + acts + "</div>" +
      contact +
      "</div>";
  }
  function viewArtisanHome() {
    if (!isArtisanUser()) {
      return appBarBack("Espace artisan", "#/home") +
        '<div class="scr">' + emptyCenter("lock", "Espace artisan", "Ce compte n’a pas de profil artisan.") + "</div>";
    }
    if (ARTISAN_ORDERS === null) loadArtisanOrders();
    var list = ARTISAN_ORDERS || [];
    var nbNew = list.filter(function (o) { return ["en_attente", "diagnostic_demande"].indexOf(o.statut) > -1; }).length;
    var nbActive = list.filter(function (o) { return ["acceptee", "en_cours"].indexOf(o.statut) > -1; }).length;
    var nbDone = list.filter(function (o) { return ["terminee", "validee"].indexOf(o.statut) > -1; }).length;
    var u = state.user || {};
    var head = '<div style="background:#1A3C6E;color:#fff;padding:20px 16px 24px;border-radius:0 0 28px 28px">' +
      '<div style="font-size:20px;font-weight:700">Bonjour ' + esc(u.prenom || "") + "</div>" +
      '<div style="opacity:.85;font-size:13px;margin-top:4px">Voici vos demandes reçues</div>' +
      '<div style="display:flex;gap:10px;margin-top:16px">' +
      '<div style="flex:1;background:rgba(255,255,255,.14);border-radius:12px;padding:10px;text-align:center"><div style="font-size:20px;font-weight:800">' + nbNew + '</div><div style="font-size:11px">Nouvelles</div></div>' +
      '<div style="flex:1;background:rgba(255,255,255,.14);border-radius:12px;padding:10px;text-align:center"><div style="font-size:20px;font-weight:800">' + nbActive + '</div><div style="font-size:11px">En cours</div></div>' +
      '<div style="flex:1;background:rgba(255,255,255,.14);border-radius:12px;padding:10px;text-align:center"><div style="font-size:20px;font-weight:800">' + nbDone + '</div><div style="font-size:11px">Terminées</div></div>' +
      "</div></div>";
    var body = list.length
      ? '<div class="pad16">' + list.map(artisanCmdCard).join("") + "</div>"
      : emptyCenter("inbox", "Aucune commande reçue", "Vos demandes clients apparaîtront ici", "", true);
    return appBarBack("Espace artisan", "#/home") + '<div class="scr">' + head + body + '<div style="height:24px"></div></div>';
  }

  /* ---------- Mes commandes (CommandesHistoryScreen) ---------- */
  var ordersFilter = "Toutes";
  function cmdCard(o) {
    var a = artisanById(o.artisanId);
    var job = o.metier || (a ? a.metier : "");
    var footRight = "";
    if (["acceptee", "en_cours", "terminee"].indexOf(o.statut) > -1 && !o.noteClient) {
      footRight = '<button type="button" class="btn green small" data-action="order-finish" data-id="' + esc(o.id) + '">Travail terminé</button>';
    } else if ((o.statut === "validee" || o.paiementStatut === "debloque") && !o.noteClient) {
      footRight = '<button type="button" class="linkbtn" data-action="go-rate" data-id="' + esc(o.id) + '">Noter l\'artisan</button>';
    }
    var amt = Number(o.montant) > 0
      ? '<span class="cmd-amt">' + fmtFCFA(o.montant) + "</span>"
      : '<span class="cmd-amt warn">Prix à convenir avec l\'artisan</span>';
    return '<div class="cmd-card" data-action="open-order" data-id="' + esc(o.id) + '" role="link" tabindex="0">' +
      '<div class="cmd-top"><span class="cmd-job ellipsis">' + esc(job) + "</span>" +
      '<span class="status-chip noround" style="background:' + statusInfo(o.statut)[1] + '1A;color:' + statusInfo(o.statut)[1] + '">' + esc(statusInfo(o.statut)[0]) + "</span></div>" +
      '<div class="cmd-desc">' + esc(o.description || "") + "</div>" +
      '<div class="cmd-row">' + mi("location_on", 16, "#757575") + "<span>" + esc(o.ville || "") + " - " + esc(o.quartier || "") + "</span></div>" +
      '<div class="cmd-row tight">' + mi("calendar_today", 16, "#757575") +
        "<span>" + fmtDateCourt(o.date) + (o.heure ? " à " + esc(o.heure) : "") + "</span></div>" +
      '<div class="cmd-foot">' + amt + footRight + "</div></div>";
  }
  function filteredOrders() {
    return state.orders.filter(function (o) {
      if (ordersFilter === "En cours") {
        return ["en_attente", "diagnostic_demande", "devis_envoye", "devis_accepte", "acceptee", "en_cours"].indexOf(o.statut) > -1;
      }
      if (ordersFilter === "Terminées") return ["terminee", "validee"].indexOf(o.statut) > -1;
      if (ordersFilter === "Annulées") return ["annulee", "devis_refuse", "refusee"].indexOf(o.statut) > -1;
      return true;
    });
  }
  function viewOrders() {
    var chips = ["Toutes", "En cours", "Terminées", "Annulées"].map(function (f) {
      return '<button type="button" class="filchip' + (ordersFilter === f ? " selected" : "") + '" data-action="orders-filter" data-val="' + esc(f) + '">' + esc(f) + "</button>";
    }).join("");
    var list = filteredOrders();
    var body = list.length
      ? '<div class="pad16">' + list.map(cmdCard).join("") + "</div>"
      : emptyCenter("inbox", "Aucune commande", "Vos commandes apparaîtront ici", "", true);
    return appBarBack("Mes commandes", "#/home") +
      '<div style="display:flex;flex-direction:column;flex:1;min-height:0">' +
      '<div class="filter-bar">' + chips + "</div>" +
      '<div class="scr">' + body + "</div></div>";
  }

  /* ---------- Détail d'une commande (vue client) ---------- */
  function findOrder(id) {
    for (var i = 0; i < state.orders.length; i++) if (state.orders[i].id === id) return state.orders[i];
    return null;
  }
  function fetchOrderDetail(id) {
    if (CMD_DETAIL_LOADING[id]) return;
    CMD_DETAIL_LOADING[id] = true;
    apiAuth("api/orders.php?id=" + encodeURIComponent(id)).then(function (res) {
      CMD_DETAIL_LOADING[id] = false;
      if (res.data && res.data.ok && res.data.commande) {
        CMD_DETAIL_CACHE[id] = res.data.commande;
        render();
      }
    }).catch(function () { CMD_DETAIL_LOADING[id] = false; });
  }
  function viewOrder(id) {
    var o = findOrder(id) || CMD_DETAIL_CACHE[id] || null;
    if (!o) {
      if (state.authToken) fetchOrderDetail(id);
      return appBarBack("Détails de la commande", "#/commandes") +
        '<div class="scr">' + emptyCenter("assignment", "Chargement…", "Récupération de la commande en cours.") + "</div>";
    }
    var a = artisanById(o.artisanId);
    var diag = o.typeCommande === "diagnostic_requis"
      ? '<div style="background:#1A3C6E;padding:10px 16px;display:flex;align-items:center;justify-content:center;gap:8px;flex:none">' +
        mi("search", 18, "#fff") + '<span style="color:#fff;font-weight:700;font-size:14px;letter-spacing:1.2px">DIAGNOSTIC</span></div>' : "";
    var photos = "";
    if (o.photos && o.photos.length) {
      photos = '<div class="gap16"></div><section class="white-block"><h2 class="h3">Photos du problème</h2>' +
        '<div class="photo-thumbs">' + o.photos.map(function (p) {
          if (typeof p === "string" && (p.indexOf("data:image/") === 0 || p.indexOf("http") === 0)) {
            return '<div class="photo-thumb has-img"><img src="' + esc(p) + '" alt=""></div>';
          }
          return '<div class="photo-thumb" style="display:grid;place-items:center;background:#F5F5F5">' + mi("image", 28, "#BDBDBD") + "</div>";
        }).join("") + "</div></section>";
    }
    var waitBand = o.statut === "en_attente"
      ? '<div style="height:16px"></div><div class="wait-note">' + mi("schedule", 24, "#F39C12") +
        "<span>En attente de la confirmation de l’artisan</span></div>" : "";
    var devisBlock = "";
    if (Number(o.montantDevis) > 0) {
      devisBlock = '<div class="gap16"></div><section class="white-block"><h2 class="h3">Devis reçu</h2><div style="height:12px"></div>' +
        '<div class="kv-row"><span class="k">Montant du devis</span><span class="v" style="color:#1A3C6E;font-weight:700">' + fmtFCFA(o.montantDevis) + "</span></div>" +
        (o.messageDevis ? '<div class="kv-row"><span class="k">Message</span><span class="v">“' + esc(o.messageDevis) + '”</span></div>' : "") +
        (o.descriptionProbleme ? '<div class="kv-row"><span class="k">Diagnostic</span><span class="v">' + esc(o.descriptionProbleme) + "</span></div>" : "") +
        "</section>";
    }
    var actions = "";
    if (Number(o.montant) > 0 && o.paiementStatut === "en_attente") {
      actions += '<button type="button" class="btn red" data-action="pay-fedapay" data-id="' + esc(o.id) + '">' + mi("payments", 20, "#fff") + "Payer avec FedaPay (bloqué en sécurité)</button>";
    }
    if (["acceptee", "en_cours", "terminee"].indexOf(o.statut) > -1 && !o.noteClient) {
      actions += '<button type="button" class="btn green" data-action="order-finish" data-id="' + esc(o.id) + '">Travail terminé</button>';
    }
    if ((o.statut === "validee" || o.paiementStatut === "debloque") && !o.noteClient) {
      actions += '<a class="btn outline" href="#/rate/' + encodeURIComponent(o.id) + '">Noter l\'artisan</a>';
    }
    if (o.noteClient) {
      actions += '<div class="center body-m" style="color:#27AE60;font-weight:600">' + mi("check_circle", 18, "#27AE60") +
        " Avis enregistré (" + o.noteClient + "/5)" + (o.commentaireClient ? " — « " + esc(o.commentaireClient) + " »" : "") + "</div>";
    }
    actions += '<div style="display:flex;gap:12px">' +
      (a && a.tel ? '<a class="btn light" style="flex:1" href="tel:' + esc(String(a.tel).replace(/\s/g, "")) + '">' + mi("phone", 20, "#1A3C6E") + "Appeler</a>" : "") +
      '<a class="btn light" style="flex:1" href="#/chat/' + encodeURIComponent((a && a.userId) || o.artisanId) + '">' + mi("chat_bubble_outline", 20, "#1A3C6E") + "Message</a></div>";
    if (!isTerminal(o)) {
      actions += '<button type="button" class="btn outline-red" data-action="cancel-order" data-id="' + esc(o.id) + '">Annuler la commande</button>';
    }
    return "<div style=\"display:flex;flex-direction:column;flex:1;min-height:0\">" +
      appBarBack("Détails de la commande", "#/commandes") + diag +
      '<div class="scr">' +
      '<section class="white-block">' +
        '<div style="display:flex;align-items:center;gap:16px">' + (a ? avatar60(a) : "") +
          '<div style="flex:1;min-width:0"><div class="body-l" style="font-weight:600">' + esc(a ? (a.nom || "Artisan") : "Artisan") + "</div>" +
          '<div class="body-m" style="color:#1A3C6E;margin-top:4px">' + esc(o.metier || (a ? a.metier : "")) + "</div></div>" +
          statusChip(o.statut) + "</div>" + waitBand +
      "</section>" +
      '<div class="gap16"></div>' +
      '<section class="white-block"><h2 class="h3">Détails de la prestation</h2><div style="height:12px"></div>' +
        '<div class="kv-row"><span class="k">Statut</span><span class="v">' + esc(statusInfo(o.statut)[0]) + "</span></div>" +
        '<div class="kv-row"><span class="k">Type</span><span class="v">' + (o.typeCommande === "diagnostic_requis" ? "Diagnostic requis" : "Panne connue") + "</span></div>" +
        '<div class="kv-row"><span class="k">Localisation</span><span class="v">' + esc(o.ville || "") + " - " + esc(o.quartier || "") + "</span></div>" +
        (o.adresse ? '<div class="kv-row"><span class="k">Adresse</span><span class="v">' + esc(o.adresse) + "</span></div>" : "") +
        '<div class="kv-row"><span class="k">Intervention</span><span class="v">' + fmtDateCourt(o.date) + (o.heure ? " à " + esc(o.heure) : "") + "</span></div>" +
        '<div class="kv-row"><span class="k">Envoyée le</span><span class="v">' + fmtDateLong(o.createdAt) + "</span></div>" +
      "</section>" +
      '<div class="gap16"></div>' +
      '<section class="white-block"><h2 class="h3">Description</h2>' +
        '<p class="body-m" style="color:#757575;line-height:1.5;margin-top:12px">' + esc(o.description || "") + "</p></section>" +
      photos + devisBlock +
      (Number(o.montant) > 0
        ? '<div class="gap16"></div><section class="white-block"><h2 class="h3">Montants</h2><div style="height:12px"></div>' +
          '<div class="kv-row"><span class="k">Montant total</span><span class="v" style="color:#1A3C6E;font-weight:700">' + fmtFCFA(o.montant) + "</span></div>" +
          '<div class="kv-row"><span class="k">Paiement</span><span class="v">' + esc(PAIEMENT_LABELS[o.paiementStatut] || o.paiementStatut || "En attente") + "</span></div></section>"
        : "") +
      '<div style="height:24px"></div>' +
      "</div>" +
      '<div class="detail-actions">' + actions + "</div></div>";
  }

  /* ---------- Noter l'artisan (RateArtisanScreen) ---------- */
  var RATE_TEXTS = { 1: "Très insatisfait", 2: "Insatisfait", 3: "Moyen", 4: "Satisfait", 5: "Très satisfait" };
  function viewRate(orderId) {
    var o = findOrder(orderId);
    var a = o ? artisanById(o.artisanId) : null;
    var name = a ? (a.nom || "Artisan") : "Artisan";
    var stars = [1, 2, 3, 4, 5].map(function (n) {
      return '<button type="button" class="rate-star" data-action="rate-pick" data-val="' + n + '" aria-label="' + n + ' étoile(s)">' +
        '<span class="mi" style="font-size:48px">star_border</span></button>';
    }).join("");
    return appBarBack("Noter l'artisan", "#/commande/" + encodeURIComponent(orderId)) +
      '<div class="scr"><div class="pad24" style="display:flex;flex-direction:column;align-items:center">' +
      '<div style="height:24px"></div>' +
      '<div class="avatar-80">' + mi("person", 40, "#1A3C6E") + "</div>" +
      '<h1 class="h2" style="margin-top:16px;text-align:center">' + esc(name) + "</h1>" +
      '<p class="body-m center" style="margin-top:8px">Comment évaluez-vous cette prestation ?</p>' +
      '<div style="height:32px"></div>' +
      '<div id="rate-stars" style="display:flex;justify-content:center">' + stars + "</div>" +
      '<div id="rate-label" style="height:24px;margin-top:16px;font-size:16px;font-weight:600;color:#1A3C6E"></div>' +
      '<div style="height:8px"></div>' +
      '<form id="rate-form" data-order="' + esc(orderId) + '" style="width:100%" novalidate>' +
        '<section class="white-block" style="border-radius:12px;box-shadow:0 2px 8px rgba(0,0,0,.08);padding:16px;text-align:left">' +
          '<div class="body-m" style="font-weight:600;color:#1C1C1E;margin-bottom:12px">Commentaire (optionnel)</div>' +
          '<textarea class="input" name="commentaire" rows="5" maxlength="500" placeholder="Partagez votre expérience..."></textarea>' +
        "</section>" +
        '<div style="height:32px"></div>' +
        '<button class="btn" type="submit">Publier mon avis</button>' +
        '<div style="height:12px"></div>' +
        '<a class="btn" href="#/commandes" style="background:#fff;color:#1A3C6E;border:2px solid #1A3C6E;box-shadow:none">Passer, merci</a>' +
      "</form></div></div>";
  }

  /* ---------- Dialogues (AlertDialog Flutter) ---------- */
  function openDialog(html) { $("#modal-root").innerHTML = '<div class="dialog-backdrop">' + html + "</div>"; }
  function closeDialog() { $("#modal-root").innerHTML = ""; }
  function alertDialog(title, bodyHTML, actionsHTML, iconName) {
    return '<div class="dialog" role="alertdialog" aria-modal="true">' +
      '<div class="d-title">' + (iconName ? mi(iconName, 32, "#27AE60") : "") + "<span>" + esc(title) + "</span></div>" +
      '<div class="d-body">' + bodyHTML + "</div>" +
      '<div class="d-actions">' + actionsHTML + "</div></div>";
  }
  function confirmDialog(title, bodyText, cancelLabel, okLabel, okAction, okId, danger) {
    openDialog(alertDialog(title, "<p style=\"margin:0\">" + esc(bodyText) + "</p>",
      '<button type="button" class="d-cancel" data-action="close-dialog">' + esc(cancelLabel) + "</button>" +
      '<button type="button" class="' + (danger ? "d-danger" : "d-ok") + '" data-action="' + okAction + '"' +
      (okId ? ' data-id="' + esc(okId) + '"' : "") + ">" + esc(okLabel) + "</button>"));
  }

  /* ---------- Conversations (Messagerie) & Chat ---------- */
  function artisanByUserId(uid) {
    var found = null;
    ARTISANS.forEach(function (x) { if (!found && String(x.userId || "") === String(uid)) found = x; });
    return found;
  }
  function chatOtherName(otherId) {
    var art = artisanByUserId(otherId);
    if (art) return art.nom || "Artisan";
    if (CHAT_NAMES[otherId]) return CHAT_NAMES[otherId];
    var ord = (ARTISAN_ORDERS || []).concat(state.orders || []).filter(function (o) {
      return String(o.clientId || "") === String(otherId);
    })[0];
    if (ord && ord.clientNom) return ord.clientNom;
    var conv = (CONV_CACHE || []).filter(function (c) { return String(c.otherUserId) === String(otherId); })[0];
    return conv ? (conv.otherUserName || "Utilisateur") : "Utilisateur";
  }
  function loadMessages(otherId) {
    return apiAuth("api/discussion.php?action=messages&otherUserId=" + encodeURIComponent(otherId)).then(function (res) {
      if (res.status === 401) { sessionExpired(); location.hash = "#/role-selection"; return; }
      if (res.data && res.data.ok) {
        CHAT_MSGS[otherId] = res.data.messages || [];
        if (res.data.otherUserName) CHAT_NAMES[otherId] = res.data.otherUserName;
        loadConversations();
      }
    }).catch(function () {});
  }
  function viewChat(id) {
    var otherId = String(id || "");
    var art = artisanByUserId(otherId);
    var name = chatOtherName(otherId);
    var msgs = CHAT_MSGS[otherId];
    if (!msgs) { loadMessages(otherId); msgs = []; }
    var listHTML;
    if (!msgs.length) {
      listHTML = '<div class="center-empty" style="min-height:100%">' + mi("chat_bubble_outline", 64, "#BDBDBD") +
        "<h3>Aucun message</h3><p>Envoyez votre premier message à " + esc(name) + "</p></div>";
    } else {
      listHTML = msgs.map(function (m) {
        if (m.from === "sys") return '<div class="bubble sys">' + esc(m.text) + "</div>";
        var mine = m.from === "me";
        return '<div class="bubble ' + (mine ? "me" : "them") + '">' + esc(m.text) +
          '<span class="bt">' + fmtHeure(m.ts) + "</span></div>";
      }).join("");
    }
    var titleHTML = '<span style="display:flex;align-items:center;gap:12px;min-width:0">' +
      '<span style="width:36px;height:36px;border-radius:50%;background:rgba(255,255,255,.2);display:grid;place-items:center;flex:none">' + mi("person", 20, "#fff") + "</span>" +
      '<span style="font-size:16px;font-weight:600;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(name) + "</span></span>";
    var actions = '<button type="button" class="iconbtn" data-action="report-open" data-id="' + esc(art ? art.id : "") + '" aria-label="Signaler un problème">' + mi("report_problem", 24, "#fff") + "</button>";
    return "<div style=\"display:flex;flex-direction:column;flex:1;min-height:0\">" +
      '<div class="appbar"><a class="iconbtn ab-back" href="#/conversations" aria-label="Retour">' + mi("arrow_back") + "</a>" +
      '<div class="ab-title" style="text-align:left;padding-right:8px">' + titleHTML + "</div>" +
      '<div class="ab-actions">' + actions + "</div></div>" +
      '<div class="chat-scroll" id="chat-scroll">' + listHTML + "</div>" +
      '<form class="chat-inputbar" id="chat-form" data-other="' + esc(otherId) + '">' +
        '<span class="fieldwrap"><input name="text" type="text" placeholder="Écrivez un message..." aria-label="Écrivez un message..." autocomplete="off"></span>' +
        '<button type="submit" class="chat-send" aria-label="Envoyer">' + mi("send", 22, "#fff") + "</button>" +
      "</form></div>";
  }
  function openReportDialog(aid) {
    var a = artisanById(aid);
    openDialog(
      '<div class="dialog" role="alertdialog" aria-modal="true">' +
      '<div class="d-title"><span>Signaler un problème</span></div>' +
      '<form id="report-form" data-artisan="' + esc(aid) + '"><div class="d-body">' +
      "<p style=\"margin:0 0 12px\">Signaler un problème avec " + esc(a ? a.nom : "cet artisan") + " ? Décrivez le souci, notre équipe vous recontactera.</p>" +
      '<textarea class="input" name="details" rows="4" placeholder="Détails du problème..."></textarea>' +
      '<div class="ferr" id="report-err" hidden></div></div>' +
      '<div class="d-actions"><button type="button" class="d-cancel" data-action="close-dialog">Annuler</button>' +
      '<button type="submit" class="d-ok">Envoyer</button></div></form></div>'
    );
  }

  /* ---------- Notifications ---------- */
  function viewNotifications() {
    var notifs = NOTIF_CACHE || [];
    if (NOTIF_CACHE === null) loadNotifications();
    var actions = "";
    if (notifs.some(function (n) { return !n.read; })) {
      actions += '<button type="button" class="iconbtn" data-action="notif-read-all" aria-label="Tout marquer lu" title="Tout marquer lu">' + mi("done_all") + "</button>";
    }
    if (notifs.length) {
      actions += '<button type="button" class="iconbtn" data-action="notif-delete-all-open" aria-label="Tout supprimer" title="Tout supprimer">' + mi("delete_sweep") + "</button>";
    }
    var body;
    if (!notifs.length) {
      body = emptyCenter("notifications_none", "Aucune notification", "Vos notifications apparaîtront ici", "", true);
    } else {
      body = '<div class="pad16">' + notifs.map(function (n) {
        return '<div class="notif-card' + (n.read ? "" : " unread") + '" data-action="notif-open" data-id="' + esc(n.id) + '" role="link" tabindex="0">' +
          '<span class="notif-ico">' + mi(n.icon || "notifications_none", 22, "#1A3C6E") + "</span>" +
          '<span style="flex:1;min-width:0"><span class="notif-title" style="display:block">' + esc(n.titre) + "</span>" +
          '<span class="notif-msg" style="display:block">' + esc(n.message) + "</span>" +
          '<span class="notif-time" style="display:block">' + fmtRelative(n.ts) + "</span></span>" +
          '<button type="button" class="linkbtn grey" data-action="notif-delete" data-id="' + esc(n.id) + '" aria-label="Supprimer" style="padding:8px">' + mi("delete", 20, "#757575") + "</button>" +
          "</div>";
      }).join("") + "</div>";
    }
    return appBarBack("Notifications", "BACK", actions) + '<div class="scr">' + body + "</div>";
  }

  /* ---------- Modifier le profil ---------- */
  function viewEditProfile() {
    var u = state.user || { nom: "", prenom: "", telephone: "", ville: "", quartier: "" };
    return appBarBack("Modifier le profil", "BACK") +
      '<div class="scr"><form class="pad24" id="profile-form" novalidate>' +
      field("Nom", '<div class="inputwrap"><input class="input" id="pf-nom" name="nom" type="text" value="' + esc(u.nom || "") + '"></div>') +
      field("Prénom", '<div class="inputwrap"><input class="input" id="pf-prenom" name="prenom" type="text" value="' + esc(u.prenom || "") + '"></div>') +
      field("Téléphone", '<div class="inputwrap"><input class="input" id="pf-tel" name="telephone" type="tel" value="' + esc(u.telephone || "") + '"></div>') +
      '<h2 class="h3" style="margin:8px 0 12px">Localisation</h2>' +
      villeQuartierFields("prof", u.ville || "", u.quartier || "", false) +
      '<div class="ferr" id="pf-local-err" hidden></div>' +
      '<div style="height:32px"></div>' +
      '<button class="btn" type="submit">Enregistrer</button>' +
      "</form></div>";
  }

  /* ---------- Paramètres (SettingsScreen) ---------- */
  function setTile(iconName, title, sub, href, action, danger) {
    var inner = mi(iconName, 24, danger ? "#C0392B" : "#1A3C6E") +
      '<span style="flex:1;min-width:0"><span class="st-t" style="display:block">' + esc(title) + "</span>" +
      '<span class="st-s" style="display:block">' + esc(sub) + "</span></span>";
    if (href) return '<a class="set-tile' + (danger ? " danger" : "") + '" href="' + esc(href) + '">' + inner + "</a>";
    return '<button type="button" class="set-tile' + (danger ? " danger" : "") + '" data-action="' + esc(action) + '">' + inner + "</button>";
  }
  function setDivider() { return '<div class="set-divider"></div>'; }
  function viewSettings() {
    return appBarBack("Paramètres", "BACK") +
      '<div class="scr"><div style="padding-bottom:32px">' +
      '<div class="set-head">Compte</div>' +
      setTile("person_outline", "Modifier le profil", "Nom, prénom, téléphone, etc.", "#/edit-profile") +
      setTile("lock_outline", "Changer le mot de passe", "Modifier votre mot de passe", "#/change-password") +
      setDivider() +
      '<div class="set-head">Notifications</div>' +
      setTile("notifications_none", "Notifications", "Gérer vos notifications", "#/notifications") +
      setDivider() +
      '<div class="set-head">Confidentialité et sécurité</div>' +
      setTile("policy", "Mentions légales", "Responsable du traitement et autorisation APDP", "#/legal/legal") +
      setTile("privacy_tip", "Politique de confidentialité", "Voir notre politique", "#/legal/privacy") +
      setTile("description", "Conditions d'utilisation", "Lire les conditions", "#/legal/terms") +
      setTile("cookie", "Politique relative aux cookies", "Finalités, stockage et durées de conservation", "#/legal/cookies") +
      setTile("manage_accounts", "Confidentialité et données personnelles", "Accès, export et exercice de vos droits", "#/privacy-data") +
      setTile("mail_outline", "Contacter le responsable des données", "ydossou22@gmail.com", "mailto:ydossou22@gmail.com?subject=" + encodeURIComponent("Demande relative à mes données personnelles")) +
      setDivider() +
      '<div class="set-head">À propos</div>' +
      setTile("info_outline", "À propos de Mon Artisan", "Version 1.0.0", null, "about-open") +
      setTile("help_outline", "Aide et support", "Besoin d'aide ?", null, "support-toast") +
      setTile("build_circle", "Diagnostic installation", "Service Worker, manifeste, installation", null, "install-diag") +
      setDivider() +
      setTile("logout", "Déconnexion", "Se déconnecter de l'application", null, "logout-open", true) +
      "</div></div>";
  }
  function openAboutDialog() {
    openDialog(
      '<div class="dialog" role="dialog" aria-modal="true">' +
      '<div class="d-title"><span>À propos de Mon Artisan</span></div>' +
      '<div class="d-body" style="text-align:center">' +
      '<img src="assets/images/logo_mon_artisan.png" alt="Mon Artisan" style="width:120px;max-width:60%;margin:8px auto 16px;display:block">' +
      "<p style=\"margin:0\">Trouvez votre artisan en un clic.</p>" +
      "<p style=\"margin:12px 0 0\">Connectez clients et artisans au Bénin.</p>" +
      '<p class="body-s" style="margin-top:16px">Version 1.0.0</p></div>' +
      '<div class="d-actions"><button type="button" class="d-ok" data-action="close-dialog">OK</button></div></div>'
    );
  }

  /* ---------- Favoris (écran existant dans Flutter, hors route) ---------- */
  function viewFavorites() {
    var favs = state.favorites.map(artisanById).filter(Boolean);
    var body = favs.length
      ? '<div class="pad16">' + favs.map(artisanCard).join("") + "</div>"
      : emptyCenter("favorite_border", "Aucun favori", "Ajoutez des artisans à vos favoris", "", true);
    return appBarBack("Mes favoris", "#/home") + '<div class="scr">' + body + "</div>";
  }

  /* ---------- Écrans légaux (LegalInfoScreen Flutter, textes repris tels quels) ---------- */
  var LEGAL_COMMON = [
    ["Responsable du traitement", [
      "HUGO SERVICES EB PLUS, représenté par son Gérant Monsieur DOSSOU Hugues Senan.",
      "Adresse : Abomey-Calavi, Quartier Cococodji.",
      "Téléphone : +229 01 97 33 89 31.",
      "E-mail : ydossou22@gmail.com."
    ]],
    ["Autorisation APDP", [
      "Traitement autorisé par l’Autorité de Protection des Données Personnelles (APDP) du Bénin suivant la Délibération n° 2026-677/AT/APDP/DST/SC du 21 octobre 2026 (valable 2 ans)."
    ]]
  ];
  var LEGAL_DOCS = {
    privacy: {
      title: "Politique de confidentialité",
      sections: LEGAL_COMMON.concat([
        ["Données collectées", [
          "Selon les fonctionnalités utilisées, Mon Artisan traite le nom, les prénoms, l’adresse e-mail, le téléphone, la localisation géographique, la photo de profil, les certificats professionnels (CQM), les métiers, la ville, le quartier, les données de compte, les traces nécessaires au service et le jeton technique FCM pour les notifications push.",
          "Le code de l’application n’enregistre pas volontairement l’adresse IP ni l’identifiant matériel du terminal. Le jeton FCM est supprimé après 60 jours d’inactivité."
        ]],
        ["Finalités", [
          "Les données servent à la mise en relation des clients et artisans, à la gestion des comptes, à la vérification d’identité, à l’amélioration du service et de l’expérience utilisateur.",
          "Les profils artisans disponibles peuvent aussi apparaître dans les résultats du site public avec le nom, la photo de profil, le métier, la ville et le quartier, l’expérience, les avis et le statut de vérification. Le site ne publie pas le téléphone, l’e-mail, la position GPS précise ni les données financières de l’artisan.",
          "Les données ne sont pas vendues ni utilisées à des fins commerciales par des tiers, et ne sont pas interconnectées avec d’autres fichiers. Google/Firebase et Cloudinary traitent les données nécessaires à l’hébergement et aux médias. Lorsqu’un artisan lance une recharge de prestations, son identifiant de compte, son e-mail et son téléphone sont transmis à FedaPay pour traiter cette opération."
        ]],
        ["Transfert international", [
          "Les données principales sont hébergées sur l’infrastructure Cloud de Google LLC (États-Unis) ; les médias sont stockés par Cloudinary. Pour une recharge de prestations uniquement, les coordonnées nécessaires à l’opération sont communiquées à FedaPay. Le consentement au transfert Google et au traitement des médias Cloudinary est recueilli à l’inscription."
        ]],
        ["Conservation", [
          "Après 180 jours d’inactivité, l’accès au compte est suspendu et une revue administrative est ouverte. Si l’administration choisit la pseudonymisation, les données personnelles actives sont retirées ou remplacées et une copie de restauration protégée est conservée pendant 60 jours. Le titulaire peut demander une restauration pendant cette période; l’administration décide de la réactivation. Une demande déposée avant l’échéance ouvre un délai de traitement administratif de 7 jours. Les médias Cloudinary sont supprimés lors de la pseudonymisation et ne sont pas restaurés. À l’expiration, la copie et le compte Firebase Authentication sont supprimés définitivement. Un verrou technique limité à l’identifiant du compte est conservé au maximum deux heures pour l’expiration des jetons de connexion. Tant que la copie de restauration existe, le traitement est réversible et ne constitue pas une anonymisation irréversible. Les cookies de session web expirent à la fermeture de la session."
        ]],
        ["Vos droits et contact", [
          "Vous pouvez demander l’accès, la rectification, la portabilité, l’opposition ou la suppression de vos données en écrivant à ydossou22@gmail.com ou en utilisant la section « Confidentialité et données personnelles » dans les paramètres."
        ]]
      ])
    },
    terms: {
      title: "Conditions générales d’utilisation",
      sections: LEGAL_COMMON.concat([
        ["Objet du service", [
          "Mon Artisan facilite la mise en relation entre les clients et les artisans. Les utilisateurs s’engagent à fournir des informations exactes, à respecter les autres utilisateurs et à utiliser la plateforme conformément aux lois applicables.",
          "Les échanges et accords conclus entre utilisateurs restent sous leur responsabilité. La plateforme n’est pas partie à ces accords."
        ]],
        ["Compte utilisateur", [
          "Chaque utilisateur est responsable de la confidentialité de ses identifiants. Il peut demander l’accès, la rectification, l’export ou la suppression de ses données depuis les paramètres ou en écrivant à ydossou22@gmail.com."
        ]],
        ["Données personnelles", [
          "Les modalités de collecte et de traitement des données sont décrites dans la Politique de confidentialité accessible depuis les paramètres de l’application."
        ]]
      ])
    },
    cookies: {
      title: "Politique relative aux cookies",
      sections: [
        ["Résumé des durées", [
          "Choix relatif aux technologies facultatives sur le Web : 60 jours maximum dans le stockage local.",
          "Session Firebase Web : durée de la session du navigateur.",
          "Horodatage de dernière activité et jeton FCM de notification : supprimés après 60 jours d’inactivité. Une échéance de revue administrative est conservée pour le suivi à J+180."
        ]],
        ["Application mobile", [
          "L’application mobile ne dépose pas de cookies web. Elle utilise le stockage local nécessaire à son fonctionnement, notamment pour mémoriser certains choix d’utilisation."
        ]],
        ["Version Web : session et cookies", [
          "Firebase Authentication utilise le stockage de session du navigateur pour maintenir et sécuriser la connexion. La session est configurée pour la durée de la session du navigateur.",
          "Aucun cookie publicitaire ni outil analytique tiers n’est configuré dans l’application."
        ]],
        ["Préférence de la bannière", [
          "Votre choix d’accepter ou de refuser les technologies facultatives est conservé dans le stockage local du navigateur pendant 60 jours maximum. Cette préférence n’est pas un cookie.",
          "Aucun cookie publicitaire ni outil analytique tiers n’est actuellement configuré. Les traitements nécessaires à l’authentification, à la sécurité et au fonctionnement du service restent actifs quel que soit ce choix."
        ]],
        ["Traces de connexion et d’activité", [
          "Le profil contient l’horodatage précis de dernière activité (lastActiveAt), mis à jour lors de la connexion et de certaines interactions, ainsi qu’un jeton FCM nécessaire aux notifications push lorsque cette fonctionnalité est activée. Une tâche quotidienne supprime ces deux valeurs après 60 jours d’inactivité. Le code de l’application n’enregistre volontairement ni adresse IP ni user-agent dans ce profil.",
          "À 165 jours d’inactivité, un avertissement est envoyé lorsque les notifications non essentielles sont autorisées. À 180 jours, l’accès est suspendu et une décision administrative est demandée. Si l’administration pseudonymise le compte, une copie de restauration protégée est conservée pendant 60 jours : une restauration reste possible durant ce délai. Une demande déposée avant l’échéance ouvre un délai de traitement administratif de 7 jours. Les médias Cloudinary sont supprimés dès la pseudonymisation et ne sont pas restaurés. À l’expiration, le compte, les données personnelles sauvegardées et la copie sont supprimés définitivement. Un verrou technique limité à l’identifiant du compte est conservé au maximum deux heures pour l’expiration des jetons de connexion. La pseudonymisation temporaire n’est pas une anonymisation irréversible.",
          "Une échéance dérivée (activityReviewDueAt) est conservée pour déclencher la revue à J+180 après la purge de lastActiveAt. Les demandes de maintien ou de restauration sont examinées par l’administration."
        ]],
        ["Journaux d’audit", [
          "Les journaux d’audit reçoivent une échéance de 60 jours. Dans le code actuel, leur suppression est effectuée par une action d’administration protégée par le second facteur. Une éventuelle règle de suppression automatique configurée dans Firebase Console doit être vérifiée séparément."
        ]],
        ["Contrôle et référence APDP", [
          "Vous pouvez fermer votre session depuis l’application. Les cookies et données de site peuvent être supprimés depuis les paramètres du navigateur.",
          "Référence : point 3.d de l’autorisation APDP relative à l’information sur les cookies et les traces de connexion, leurs finalités et leurs durées de conservation."
        ]]
      ]
    },
    legal: {
      title: "Mentions légales",
      sections: [
        ["Éditeur", [
          "Mon Artisan est éditée par l’établissement HUGO SERVICES EB PLUS, représenté par son Gérant Monsieur DOSSOU Hugues Senan.",
          "Adresse : Abomey-Calavi, Quartier Cococodji.",
          "Téléphone : +229 01 97 33 89 31.",
          "E-mail : ydossou22@gmail.com."
        ]],
        ["Hébergement et autorisation", [
          "Les services applicatifs utilisent l’infrastructure Firebase/Google. Les données sont hébergées sur l’infrastructure Cloud de Google LLC (États-Unis).",
          "Traitement autorisé par l’Autorité de Protection des Données Personnelles (APDP) du Bénin suivant la Délibération n° 2026-677/AT/APDP/DST/SC du 21 octobre 2026 (valable 2 ans)."
        ]]
      ]
    }
  };
  function legalSectionHTML(title, paragraphs) {
    return '<section class="white-block" style="border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.08);padding:18px;margin-bottom:14px">' +
      '<h2 class="h3">' + esc(title) + "</h2>" +
      paragraphs.map(function (p) { return '<p class="body-m" style="margin-top:10px;line-height:1.5">' + esc(p) + "</p>"; }).join("") +
      "</section>";
  }
  function viewLegal(doc) {
    var d = LEGAL_DOCS[doc] || LEGAL_DOCS.privacy;
    var html = "";
    d.sections.forEach(function (s) { html += legalSectionHTML(s[0], s[1]); });
    if (doc === "cookies") {
      html += '<button type="button" class="metier-card" data-action="cookie-open" style="width:100%;text-align:left;border:0;font-family:inherit">' +
        '<span class="metier-ico">' + mi("tune", 24, "#1A3C6E") + "</span>" +
        '<span class="metier-main"><span class="metier-name">Modifier mes préférences facultatives</span>' +
        '<span class="metier-sub" style="display:block">Vous pouvez changer votre choix à tout moment.</span></span>' +
        mi("chevron_right", 24, "#757575") + "</button>";
      html += legalSectionHTML("Site de l’APDP du Bénin", [
        "Consultez les ressources publiques de l’Autorité de Protection des Données Personnelles. Vérifiez auprès de l’APDP le modèle précis à utiliser."
      ]).replace("</section>",
        '<div style="margin-top:8px"><a class="linkbtn" href="https://www.apdp.bj/" target="_blank" rel="noopener">' + mi("open_in_new", 18, "#1A3C6E") + " www.apdp.bj</a></div></section>");
    }
    return appBarBack(d.title, "BACK") +
      '<div class="scr"><div style="padding:20px">' + html +
      '<p class="body-s center" style="margin-top:12px">Dernière mise à jour : 26 décembre 2026</p>' +
      "</div></div>";
  }
  function viewPrivacyData() {
    return appBarBack("Confidentialité et données personnelles", "BACK") +
      '<div class="scr"><div style="padding:20px;display:flex;flex-direction:column;gap:14px">' +
      '<section class="white-block" style="border-radius:12px;padding:18px;box-shadow:0 1px 3px rgba(0,0,0,.08)">' +
        '<h2 class="h3">Accès et rectification</h2>' +
        '<div style="height:10px"></div>' +
        setTile("person_outline", "Modifier mon profil", "Nom, prénom, téléphone, localisation", "#/edit-profile") +
      "</section>" +
      '<section class="white-block" style="border-radius:12px;padding:18px;box-shadow:0 1px 3px rgba(0,0,0,.08)">' +
        '<h2 class="h3">Utilisation de la localisation</h2>' +
        '<p class="body-m" style="margin-top:10px;line-height:1.5">Votre localisation sert à trouver les artisans proches de vous et à préparer vos demandes. Vous pouvez la modifier à tout moment dans votre profil.</p>' +
        '<div style="height:6px"></div>' +
        setTile("location_on", "Réglages de localisation", "Modifier ma ville et mon quartier", "#/edit-profile") +
      "</section>" +
      '<section class="white-block" style="border-radius:12px;padding:18px;box-shadow:0 1px 3px rgba(0,0,0,.08)">' +
        '<h2 class="h3">Notifications non essentielles</h2>' +
        '<p class="body-m" style="margin-top:10px;line-height:1.5">Vous pouvez gérer vos notifications depuis les paramètres.</p>' +
        '<div style="height:6px"></div>' +
        setTile("notifications_none", "Notifications", "Gérer vos notifications", "#/notifications") +
      "</section>" +
      '<section class="white-block" style="border-radius:12px;padding:18px;box-shadow:0 1px 3px rgba(0,0,0,.08)">' +
        '<h2 class="h3">Télécharger mes données personnelles</h2>' +
        '<p class="body-m" style="margin-top:10px;line-height:1.5">Exportez une copie de vos données enregistrées sur cet appareil (profil, commandes, conversations, notifications).</p>' +
        '<div style="height:12px"></div>' +
        '<button type="button" class="btn outline auto" data-action="export-data">' + mi("download", 18, "#1A3C6E") + "Télécharger mes données</button>" +
      "</section>" +
      '<section class="white-block" style="border-radius:12px;padding:18px;box-shadow:0 1px 3px rgba(0,0,0,.08);border:1px solid rgba(192,57,43,.35)">' +
        '<h2 class="h3" style="color:#C0392B">Supprimer mon compte</h2>' +
        '<p class="body-m" style="margin-top:10px;line-height:1.5">Cette action efface votre profil et vos données sur cet appareil.</p>' +
        '<div style="height:12px"></div>' +
        '<button type="button" class="btn outline-red auto" data-action="delete-account-open">' + mi("delete", 18, "#C0392B") + "Effacer mon compte</button>" +
      "</section>" +
      "</div></div>";
  }

  /* ---------- Soumissions de formulaires ---------- */
  function fieldErr(id, msg) {
    var el = document.getElementById(id);
    if (el) { el.textContent = msg; el.hidden = !msg; }
    return !msg;
  }
  function valEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }
  function valPhone(v) { return (v.replace(/\D/g, "").length >= 8); }
  function digits(v) { return (v || "").replace(/\D+/g, ""); }

  function handleFormSubmit(e) {
    var form = e.target;
    var id = form.id;
    if (id === "login-form") {
      e.preventDefault();
      var loginId = form.elements.identifiant.value.trim();
      var pw = form.elements["li-pass"].value;
      var ok = true;
      ok = fieldErr("li-id-err", !loginId ? "Veuillez entrer votre email ou téléphone" : "") && ok;
      if (!pw) { fieldErr("li-pass-err", "Veuillez entrer votre mot de passe"); ok = false; }
      else if (pw.length < 6) { fieldErr("li-pass-err", "Le mot de passe doit contenir au moins 6 caractères"); ok = false; }
      else fieldErr("li-pass-err", "");
      if (!ok) return;
      loginWithServer(loginId, pw);
      return;
    }
    if (id === "register-form") {
      e.preventDefault();
      var f = form.elements;
      var ok2 = true;
      ok2 = fieldErr("reg-nom-err", f["reg-nom"].value.trim().length < 2 ? "Veuillez entrer votre nom" : "") && ok2;
      ok2 = fieldErr("reg-prenom-err", f["reg-prenom"].value.trim().length < 2 ? "Veuillez entrer votre prénom" : "") && ok2;
      ok2 = fieldErr("reg-email-err", !valEmail(f["reg-email"].value.trim()) ? "Veuillez entrer un email valide" : "") && ok2;
      ok2 = fieldErr("reg-tel-err", !valPhone(f["reg-tel"].value) ? "Veuillez entrer un numéro de téléphone valide" : "") && ok2;
      var pwErr = "";
      if (!f["reg-pass"].value) pwErr = "Veuillez entrer un mot de passe";
      else if (f["reg-pass"].value.length < 8) pwErr = "Le mot de passe doit contenir au moins 8 caractères";
      else if (!/[A-Z]/.test(f["reg-pass"].value) || !/[a-z]/.test(f["reg-pass"].value) || !/\d/.test(f["reg-pass"].value) || !/[^A-Za-z0-9]/.test(f["reg-pass"].value)) {
        pwErr = "Le mot de passe doit contenir une majuscule, une minuscule, un chiffre et un symbole";
      }
      ok2 = fieldErr("reg-pass-err", pwErr) && ok2;
      ok2 = fieldErr("reg-pass2-err", f["reg-pass"].value !== f["reg-pass2"].value ? "Les mots de passe ne correspondent pas" : "") && ok2;
      var type = form.getAttribute("data-role") || "client";
      if (type === "artisan") {
        ok2 = fieldErr("reg-metier-err", !f.metier.value.trim() ? "Veuillez sélectionner votre métier" : "") && ok2;
      }
      if (!document.getElementById("reg-cgu").checked) { fieldErr("reg-cgu-err", "Vous devez accepter les Conditions Générales d'Utilisation"); ok2 = false; }
      else fieldErr("reg-cgu-err", "");
      if (!document.getElementById("reg-data").checked) { fieldErr("reg-data-err", "Vous devez consentir au traitement de vos données personnelles"); ok2 = false; }
      else fieldErr("reg-data-err", "");
      if (!f["reg-ville"].value) { fieldErr("reg-ville-err", "Veuillez sélectionner votre ville"); ok2 = false; }
      else fieldErr("reg-ville-err", "");
      if (!f["reg-quartier"].value) { fieldErr("reg-quartier-err", "Veuillez sélectionner votre quartier"); ok2 = false; }
      else fieldErr("reg-quartier-err", "");
      if (!ok2) return;
      var metierCat = "";
      if (type === "artisan") {
        var metierVal = f.metier.value.trim();
        Object.keys(DATA.categories).forEach(function (c) {
          if ((DATA.categories[c] || []).indexOf(metierVal) > -1) metierCat = c;
        });
      }
      var nu = {
        id: "local-" + Date.now().toString(36),
        role: type === "artisan" ? "artisan" : "client",
        nom: f["reg-nom"].value.trim(), prenom: f["reg-prenom"].value.trim(),
        email: f["reg-email"].value.trim().toLowerCase(), telephone: digits(f["reg-tel"].value),
        password: f["reg-pass"].value,
        metier: type === "artisan" ? f.metier.value.trim() : "",
        metierCategorie: metierCat,
        ville: f["reg-ville"].value, quartier: f["reg-quartier"].value,
        createdAt: nowISO()
      };
      var regPayload = {
        role: type === "artisan" ? "artisan" : "client",
        nom: f["reg-nom"].value.trim(), prenom: f["reg-prenom"].value.trim(),
        email: f["reg-email"].value.trim().toLowerCase(),
        telephone: f["reg-tel"].value.trim(),
        ville: f["reg-ville"].value, quartier: f["reg-quartier"].value,
        metier: type === "artisan" ? f.metier.value.trim() : "",
        metierCategorie: metierCat,
        password: f["reg-pass"].value,
        consentGiven: document.getElementById("reg-cgu").checked,
        dataTransferConsent: document.getElementById("reg-data").checked,
        position: state.geo ? { lat: state.geo.lat, lng: state.geo.lng } : null
      };
      fetch("api/auth-register.php", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(regPayload)
      }).then(function (r) {
        return r.json().then(function (j) { return { s: r.status, j: j }; }, function () { return { s: r.status, j: null }; });
      }).then(function (res) {
        if (res.j && res.j.ok && res.j.user) {
          applyLoginUser(res.j.user, res.j.token || null, "Compte créé avec succès ! Bienvenue sur Mon Artisan");
          return;
        }
        var code = res.j ? res.j.code : "";
        if (code === "email_exists") fieldErr("reg-email-err", "Un compte existe déjà avec cet email. Connectez-vous.");
        else if (res.s === 503 || code === "config_missing") toast("Service d’inscription temporairement indisponible. Réessayez plus tard.", "error");
        else toast((res.j && res.j.error) || "Inscription impossible pour le moment. Réessayez plus tard.", "error");
      }).catch(function () {
        toast("Inscription impossible pour le moment. Réessayez plus tard.", "error");
      });
      return;
    }
    if (id === "forgot-form") {
      e.preventDefault();
      var em = form.elements.email.value.trim();
      if (!em) { fieldErr("fp-email-err", "Veuillez entrer votre email"); return; }
      if (em.indexOf("@") === -1) { fieldErr("fp-email-err", "Email invalide"); return; }
      fieldErr("fp-email-err", "");
      fetch("api/account.php", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "forgot", email: em })
      }).then(function (r) { return r.json().then(function (j) { return { s: r.status, j: j }; }, function () { return { s: r.status, j: null }; }); })
      .then(function (res) {
        if (res.j && res.j.ok) {
          var zone = document.getElementById("forgot-zone");
          if (zone) {
            zone.innerHTML =
              '<div style="display:flex;flex-direction:column;align-items:center;text-align:center">' +
              '<div style="width:120px;height:120px;border-radius:50%;background:rgba(39,174,96,.1);display:grid;place-items:center">' +
              mi("mark_email_read", 60, "#27AE60") + "</div>" +
              '<h2 class="h2" style="color:#27AE60;margin-top:32px">Email envoyé !</h2>' +
              '<p class="body-m" style="margin-top:16px">Nous avons envoyé un lien de réinitialisation à</p>' +
              '<p class="body-m" style="color:#1A3C6E;font-weight:700;margin-top:8px">' + esc(em) + "</p>" +
              '<div style="height:24px"></div>' +
              '<a class="btn" href="#/login">Retour à la connexion</a></div>';
          } else { location.hash = "#/login"; }
          return;
        }
        var msg = res.s === 503 ? "Service temporairement indisponible. Réessayez plus tard." : "Impossible d’envoyer l’email de récupération";
        fieldErr("fp-email-err", msg);
        toast(msg, "error");
      }).catch(function () {
        var msg2 = "Impossible d’envoyer l’email de récupération";
        fieldErr("fp-email-err", msg2);
        toast(msg2, "error");
      });
      return;
    }
    if (id === "change-pass-form") {
      if (!isAuthenticated()) { location.hash = "#/role-selection"; return; }
      e.preventDefault();
      var cf = form.elements;
      var ok3 = true;
      ok3 = fieldErr("cp-old-err", !cf.ancien.value ? "Veuillez entrer votre mot de passe actuel" : "") && ok3;
      var npw = "";
      if (!cf["cp-new"].value) npw = "Veuillez entrer un nouveau mot de passe";
      else if (cf["cp-new"].value.length < 8) npw = "Le mot de passe doit contenir au moins 8 caractères";
      else if (!/[A-Z]/.test(cf["cp-new"].value) || !/[a-z]/.test(cf["cp-new"].value) || !/\d/.test(cf["cp-new"].value) || !/[^A-Za-z0-9]/.test(cf["cp-new"].value)) {
        npw = "Le mot de passe doit contenir une majuscule, une minuscule, un chiffre et un symbole";
      }
      ok3 = fieldErr("cp-new-err", npw) && ok3;
      ok3 = fieldErr("cp-new2-err", cf["cp-new"].value !== cf["cp-new2"].value ? "Les mots de passe ne correspondent pas" : "") && ok3;
      if (!ok3) return;
      apiPostJson("api/account.php", {
        action: "change-password",
        currentPassword: cf.ancien.value,
        newPassword: cf["cp-new"].value
      }).then(function (res) {
        if (res.data && res.data.ok) {
          if (res.data.token && res.data.token.idToken) {
            state.authToken = res.data.token.idToken;
            state.authTokenExpiresAt = res.data.token.expiresAt || null;
          }
          state.user = Object.assign({}, state.user, { lastPasswordChangeAt: nowISO() });
          saveState();
          toast("Mot de passe modifié avec succès");
          history.back();
          return;
        }
        if (res.status === 401) {
          fieldErr("cp-old-err", "Mot de passe actuel incorrect");
          toast("Mot de passe actuel incorrect", "error");
          return;
        }
        toast((res.data && res.data.error) || "Modification impossible pour le moment", "error");
      }).catch(function () { toast("Modification impossible pour le moment", "error"); });
      return;
    }
    if (id === "adv-search-form") {
      e.preventDefault();
      var af = form.elements;
      var q = af.q.value.trim();
      var cat = af.categorie.value.trim();
      var ville = af["adv-ville"].value;
      var quartier = af["adv-quartier"].value;
      var rayon = Number(af.rayon.value) || 10;
      closeSheet();
      var p = new URLSearchParams();
      if (q) p.set("query", q);
      if (cat) p.set("categorie", cat);
      if (ville) p.set("ville", ville);
      if (quartier) p.set("quartier", quartier);
      p.set("rayon", String(rayon));
      location.hash = "#/search?" + p.toString();
      return;
    }
    if (id === "search-form") {
      e.preventDefault();
      // La barre de recherche est "en direct" (oninput) : ce submit est surtout
      // une sécurité (touche Entrée) — on recharge la vue avec le mot clé.
      var sv = form.elements.keyword.value.trim();
      var cur = parseRoute(location.hash);
      location.hash = buildSearchHash(Object.assign({}, cur.params, { query: sv }));
      return;
    }
    if (id === "home-search-form") {
      e.preventDefault();
      var hq = form.elements.q.value.trim();
      location.hash = hq ? "#/search?query=" + encodeURIComponent(hq) : "#/search";
      return;
    }
    if (id === "search-filter-form") {
      e.preventDefault();
      var sp = Object.assign({}, searchCtx || {});
      sp.ville = form.elements["sf-ville"].value;
      sp.quartier = form.elements["sf-quartier"].value;
      sp.rayon = form.elements.rayon.value;
      closeSheet();
      location.hash = buildSearchHash(sp);
      return;
    }
    if (id === "artisan-devis-form") {
      e.preventDefault();
      var dOid = form.getAttribute("data-order");
      var dMode = form.getAttribute("data-mode");
      var dMontant = Number(form.elements.montantDevis.value);
      if (!(dMontant > 0)) { toast("Montant du devis invalide", "error"); return; }
      var dBody = { action: dMode, id: dOid, montantDevis: dMontant };
      if (dMode === "send-devis") {
        dBody.messageDevis = form.elements.messageDevis.value.trim();
      } else {
        dBody.descriptionProbleme = form.elements.descriptionProbleme.value.trim();
        dBody.justificationMontant = form.elements.justificationMontant.value.trim();
        if (dBody.descriptionProbleme.length < 3) { toast("Décrivez le problème constaté", "error"); return; }
      }
      apiPostJson("api/orders.php", dBody).then(function (res) {
        if (res.data && res.data.ok) {
          closeDialog();
          toast("Devis envoyé au client");
          loadArtisanOrders().then(function () { render(); });
          return;
        }
        if (res.status === 401) { sessionExpired(); location.hash = "#/role-selection"; return; }
        toast((res.data && res.data.error) || "Envoi du devis impossible", "error");
      }).catch(function () { toast("Envoi du devis impossible", "error"); });
      return;
    }
    if (id === "delete-account-form") {
      e.preventDefault();
      var pw = form.elements.password.value;
      var cf2 = form.elements.confirmText.value.trim();
      if (cf2 !== "SUPPRIMER") { toast("Écrivez SUPPRIMER pour confirmer", "error"); return; }
      apiPostJson("api/account.php", { action: "delete-account", password: pw, confirmText: cf2 }).then(function (res) {
        if (res.data && res.data.ok) {
          closeDialog();
          try { localStorage.removeItem(STORE_KEY); } catch (e2) {}
          state = freshState(); saveState();
          SERVER_DATA_UID = null; CONV_CACHE = []; CHAT_MSGS = {}; NOTIF_CACHE = null; ARTISAN_ORDERS = null;
          toast("Compte supprimé définitivement");
          location.hash = "#/role-selection";
          return;
        }
        if (res.status === 401) { toast("Mot de passe incorrect", "error"); return; }
        toast((res.data && res.data.error) || "Suppression impossible", "error");
      }).catch(function () { toast("Suppression impossible", "error"); });
      return;
    }
    if (id === "chat-form") {
      e.preventDefault();
      var input = form.elements.text;
      var txt = input.value.trim();
      if (!txt) return;
      var otherId = form.getAttribute("data-other") || "";
      input.value = "";
      apiPostJson("api/discussion.php", { action: "send", otherUserId: otherId, message: txt }).then(function (res) {
        if (res.data && res.data.ok && res.data.message) {
          if (!CHAT_MSGS[otherId]) CHAT_MSGS[otherId] = [];
          CHAT_MSGS[otherId].push(res.data.message);
          render();
          var sc = document.getElementById("chat-scroll");
          if (sc) sc.scrollTop = sc.scrollHeight;
          loadConversations();
          return;
        }
        input.value = txt;
        if (res.status === 401) { sessionExpired(); location.hash = "#/role-selection"; return; }
        toast((res.data && res.data.error) || "Envoi impossible", "error");
      }).catch(function () { input.value = txt; toast("Envoi impossible", "error"); });
      return;
    }
    if (id === "report-form") {
      e.preventDefault();
      var details = form.elements.details.value.trim();
      if (details.length < 5) { fieldErr("report-err", "Veuillez décrire le problème (5 caractères minimum)"); return; }
      apiPostJson("api/account.php", {
        action: "report", artisanId: form.getAttribute("data-artisan"), details: details
      }).then(function (res) {
        if (res.data && res.data.ok) {
          closeDialog();
          toast("Signalement envoyé. Merci, notre équipe va examiner ce problème.");
          return;
        }
        if (res.status === 401) { sessionExpired(); location.hash = "#/role-selection"; return; }
        toast((res.data && res.data.error) || "Envoi impossible pour le moment", "error");
      }).catch(function () { toast("Envoi impossible pour le moment", "error"); });
      return;
    }
    if (id === "profile-form") {
      if (!isAuthenticated()) { location.hash = "#/role-selection"; return; }
      e.preventDefault();
      var pf = form.elements;
      var nom = pf.nom.value.trim(), prenom = pf.prenom.value.trim(), tel = pf.telephone.value.trim();
      if (nom.length < 2) { toast("Veuillez entrer votre nom", "error"); return; }
      if (prenom.length < 2) { toast("Veuillez entrer votre prénom", "error"); return; }
      if (!valPhone(tel)) { toast("Veuillez entrer un numéro de téléphone valide", "error"); return; }
      var ville = pf["prof-ville"].value, quartier = pf["prof-quartier"].value;
      if (!ville) { fieldErr("pf-local-err", "Veuillez sélectionner votre ville"); return; }
      if (!quartier) { fieldErr("pf-local-err", "Veuillez sélectionner votre quartier"); return; }
      apiPostJson("api/account.php", {
        action: "update-profile", nom: nom, prenom: prenom, telephone: tel,
        ville: ville, quartier: quartier,
        position: state.geo ? { lat: state.geo.lat, lng: state.geo.lng } : null
      }).then(function (res) {
        if (res.data && res.data.ok && res.data.user) {
          state.user = res.data.user;
          state.loc = { ville: ville, quartier: quartier };
          if (state.geo) { state.geo.ville = ville; state.geo.quartier = quartier; }
          saveState();
          toast("Profil mis à jour");
          history.back();
          return;
        }
        if (res.status === 401) { sessionExpired(); location.hash = "#/role-selection"; return; }
        toast((res.data && res.data.error) || "Mise à jour impossible pour le moment", "error");
      }).catch(function () { toast("Mise à jour impossible pour le moment", "error"); });
      return;
    }
    if (id === "order-form") {
      e.preventDefault();
      submitOrder(form);
      return;
    }
    if (id === "rate-form") {
      e.preventDefault();
      var orderId = form.getAttribute("data-order");
      var rating = Number(form.getAttribute("data-rating") || 0);
      var comment = form.elements.commentaire.value.trim();
      if (!rating) {
        toast("Veuillez sélectionner une note", "error");
        return;
      }
      apiPostJson("api/orders.php", {
        action: "validate", id: orderId, note: rating, commentaire: comment
      }).then(function (res) {
        if (res.data && res.data.ok) {
          toast("Merci pour votre avis !");
          location.hash = "#/commandes";
          loadRemoteOrders().then(function () { render(); });
          return;
        }
        if (res.status === 401) { sessionExpired(); location.hash = "#/role-selection"; return; }
        toast((res.data && res.data.error) || "Envoi de l’avis impossible", "error");
      }).catch(function () { toast("Envoi de l’avis impossible", "error"); });
      return;
    }
  }

  var CMD_DETAIL_CACHE = {};
  var CMD_DETAIL_LOADING = {};
  var photoFiles = [];
  function compressPhotoFile(f) {
    return new Promise(function (res) {
      var url = URL.createObjectURL(f);
      var img = new Image();
      img.onload = function () {
        try {
          var max = 1000, w = img.naturalWidth || 1000, h = img.naturalHeight || 1000;
          var scale = Math.min(1, max / Math.max(w, h));
          var canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
          res(canvas.toDataURL("image/jpeg", 0.75));
        } catch (e) { res(null); }
        URL.revokeObjectURL(url);
      };
      img.onerror = function () { URL.revokeObjectURL(url); res(null); };
      img.src = url;
    });
  }
  function handlePhotosInput(e) {
    var input = e.target;
    var files = Array.prototype.slice.call(input.files || []);
    var accepted = files.filter(function (f) { return f.type.indexOf("image/") === 0; });
    if (accepted.length < files.length) toast("Certaines photos ont été ignorées (format non pris en charge)", "error");
    var room = 3 - photoFiles.length;
    if (room <= 0) { toast("Maximum 3 photos par commande", "error"); input.value = ""; return; }
    var toAdd = accepted.slice(0, room);
    if (accepted.length > room) toast("Maximum 3 photos par commande", "error");
    Promise.all(toAdd.map(function (f) { return compressPhotoFile(f); })).then(function (urls) {
      urls.forEach(function (u) { if (u) photoFiles.push(u); });
      refreshPhotoPreview();
    });
    input.value = "";
  }
  function refreshPhotoPreview() {
    var wrap = document.getElementById("photo-preview");
    var txt = document.getElementById("photo-count-txt");
    if (txt) {
      txt.textContent = photoFiles.length
        ? photoFiles.length + " photo(s) · touchez pour en ajouter"
        : "Ajouter des photos (max 3)";
    }
    if (!wrap) return;
    wrap.innerHTML = photoFiles.map(function (u, i) {
      return '<div class="photo-thumb has-img"><img src="' + u + '" alt="">' +
        '<button type="button" class="photo-del" data-action="photo-remove" data-index="' + i + '" aria-label="Retirer la photo">' + mi("close") + "</button></div>";
    }).join("");
  }
  function submitOrder(form) {
    var artisanId = form.getAttribute("data-artisan");
    var typeCommande = form.getAttribute("data-type");
    var a = artisanById(artisanId);
    var desc = form.elements.description.value.trim();
    var adresse = form.elements.adresse.value.trim();
    var date = form.elements.date.value;
    var heure = form.elements.heure.value;
    var ok = true;
    fieldErr("order-err", "");
    if (desc.length < 3) { fieldErr("of-desc-err", "Veuillez décrire le travail à réaliser"); ok = false; }
    else fieldErr("of-desc-err", "");
    if (!ok) return;
    // Splash Flutter : full-screen loading (pas de dialog)
    var viewEl = $("#view");
    if (viewEl) {
      viewEl.style.pointerEvents = "none";
      viewEl.style.opacity = "0.85";
    }
    var client = state.user || {};
    var payload = {
      artisanId: artisanId,
      titre: a ? (a.metier || "Prestation") : "Prestation",
      description: desc,
      ville: state.loc.ville || client.ville || "Cotonou",
      quartier: state.loc.quartier || client.quartier || "",
      adresse: adresse,
      dateIntervention: date || new Date().toISOString().slice(0, 10),
      heureIntervention: heure || "",
      typeCommande: typeCommande,
      montant: 0,
      clientNom: ((client.prenom || "") + " " + (client.nom || "")).trim() || "Client MonArtisan",
      clientTelephone: client.telephone || "",
      clientEmail: client.email || "",
      position: state.geo ? { lat: state.geo.lat, lng: state.geo.lng } : null,
      photos: photoFiles.slice()
    };
    apiPostJson("api/commandes.php", payload).then(function (res) {
      viewEl.style.pointerEvents = "";
      viewEl.style.opacity = "";
      var jj = res.data;
      if (jj && jj.ok && (jj.commandeId || jj.order)) {
        var ord = jj.order || {};
        state.orders.unshift({
          id: jj.commandeId || ord.id,
          artisanId: artisanId, metier: ord.metier || payload.titre, categorie: ord.categorie || "",
          description: desc, ville: payload.ville, quartier: payload.quartier,
          adresse: adresse, date: ord.date || date || "", heure: ord.heure || heure || "",
          statut: ord.statut || (typeCommande === "diagnostic_requis" ? "diagnostic_demande" : "en_attente"),
          typeCommande: typeCommande, montant: ord.montant || 0,
          paiementStatut: ord.paiementStatut || "en_attente", createdAt: ord.createdAt || nowISO(),
          noteClient: 0, commentaireClient: "", photos: ord.photos || photoFiles.slice()
        });
        saveState();
        showSuccessDialog(state.orders[0].id);
        return;
      }
      if (res.status === 401) { sessionExpired(); location.hash = "#/role-selection"; return; }
      toast((jj && jj.error) || "Impossible d’envoyer la commande pour le moment. Réessayez plus tard.", "error");
    }).catch(function () {
      viewEl.style.pointerEvents = "";
      viewEl.style.opacity = "";
      toast("Impossible d’envoyer la commande pour le moment. Réessayez plus tard.", "error");
    });
  }

  /* ---------- Actions (clics) ---------- */
  var clickHandlers = {
    "eye-toggle": function (btn) {
      var targetId = btn.getAttribute("data-target");
      var input = document.getElementById(targetId);
      if (!input) return;
      var show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.innerHTML = mi(show ? "visibility_off" : "visibility", 22, "#757575");
    },
    "clear-search": function (btn) {
      var cur = parseRoute(location.hash);
      var np = Object.assign({}, cur.params);
      delete np.q; delete np.query; delete np.metier;
      location.hash = buildSearchHash(np);
    },
    "close-sheet": function () { closeSheet(); },
    "sheet-photo": function (btn) {
      var id = btn.getAttribute("data-id");
      closeSheet();
      location.hash = "#/artisan/" + encodeURIComponent(id);
    },
    "cat-tap": function (el, e) {
      var id = el.getAttribute("data-id");
      location.hash = "#/categorie/" + encodeURIComponent(id);
    },
    "metier-tap": function (el) {
      var metier = el.getAttribute("data-metier");
      location.hash = "#/search?metier=" + encodeURIComponent(metier);
    },
    "artisan-tap": function (el) {
      var id = el.getAttribute("data-id");
      location.hash = "#/artisan/" + encodeURIComponent(id);
    },
    "menu-open": function (btn, e) {
      e.stopPropagation();
      var root = document.getElementById("menu-root");
      var u = state.user;
      var items = "";
      items += '<button type="button" class="popup-item" data-action="m-profile">' + mi("edit", 20) + "Modifier mon profil</button>";
      items += '<button type="button" class="popup-item" data-action="m-orders">' + mi("assignment", 20) + "Mes commandes</button>";
      if (isArtisanUser(u)) items += '<button type="button" class="popup-item" data-action="m-mode">' + mi("work", 20) + "Passer en mode Artisan</button>";
      items += '<button type="button" class="popup-item" data-action="m-settings">' + mi("settings", 20) + "Paramètres</button>";
      items += '<button type="button" class="popup-item" data-action="m-logout">' + mi("logout", 20) + "Déconnexion</button>";
      root.innerHTML = '<div class="popup-backdrop" data-action="menu-close"></div><div class="popup-menu" role="menu">' + items + "</div>";
      var h = 48 * (items.match(/popup-item/g) || []).length;
      root.querySelector(".popup-menu").style.top = (btn.getBoundingClientRect().bottom + 4) + "px";
      root.style.setProperty("--h", h + "px");
    },
    "menu-close": function () { var r = document.getElementById("menu-root"); if (r) r.innerHTML = ""; },
    "m-profile": function () { clickHandlers["menu-close"](); location.hash = "#/edit-profile"; },
    "m-orders": function () { clickHandlers["menu-close"](); location.hash = "#/commandes"; },
    "m-settings": function () { clickHandlers["menu-close"](); location.hash = "#/settings"; },
    "m-logout": function () { clickHandlers["menu-close"](); openLogoutDialog(); },
    "m-mode": function () {
      clickHandlers["menu-close"]();
      location.hash = "#/artisan-home";
    },
    "logout-open": function () { openLogoutDialog(); },
    "close-dialog": function () { closeDialog(); },
    "success-ok": function (btn) {
      closeDialog();
      photoFiles = [];
      location.hash = "#/commandes";
    },
    "agree-go-back": function () {
      state.user = Object.assign({}, state.user, { agreedTerms: true, agreedPrivacy: true });
      saveState();
      history.back();
    },
    "orders-filter": function (btn) {
      ordersFilter = btn.getAttribute("data-val");
      render();
    },
    "open-order": function (el) {
      location.hash = "#/commande/" + encodeURIComponent(el.getAttribute("data-id"));
    },
    "order-finish": function (btn, e) {
      e.stopPropagation();
      location.hash = "#/rate/" + encodeURIComponent(btn.getAttribute("data-id"));
    },
    "order-finish-confirm": function (btn) {
      closeDialog();
      location.hash = "#/rate/" + encodeURIComponent(btn.getAttribute("data-id"));
    },
    "cancel-order": function (btn) {
      confirmDialog("Annuler la commande ?", "Voulez-vous vraiment annuler cette commande ?", "Non", "Oui, annuler", "cancel-order-confirm", btn.getAttribute("data-id"), true);
    },
    "cancel-order-confirm": function (btn) {
      var oid = btn.getAttribute("data-id");
      closeDialog();
      apiPostJson("api/orders.php", { action: "cancel", id: oid }).then(function (res) {
        if (res.data && res.data.ok) {
          toast("Commande annulée");
          loadRemoteOrders().then(function () {
            if (location.hash.indexOf("#/commande/") === 0) location.hash = "#/commandes";
            else render();
          });
          return;
        }
        if (res.status === 401) { sessionExpired(); location.hash = "#/role-selection"; return; }
        toast((res.data && res.data.error) || "Annulation impossible", "error");
      }).catch(function () { toast("Annulation impossible", "error"); });
    },
    "call-artisan": function (btn) {
      var a = artisanById(btn.getAttribute("data-id"));
      var tel = a && a.tel ? String(a.tel).replace(/\s/g, "") : "";
      if (tel) location.href = "tel:" + tel;
      else toast("Numéro de téléphone non disponible", "error");
    },
    "chat-artisan": function (btn) {
      var art = artisanById(btn.getAttribute("data-id"));
      location.hash = "#/chat/" + encodeURIComponent((art && art.userId) || btn.getAttribute("data-id"));
    },
    "order-artisan": function (btn) {
      location.hash = "#/commander/" + encodeURIComponent(btn.getAttribute("data-id")) + "?type=panne_connue";
    },
    "cmd-type": function (btn) {
      location.hash = "#/commander/" + encodeURIComponent(btn.getAttribute("data-id")) + "?type=" + encodeURIComponent(btn.getAttribute("data-type"));
    },
    "pay-fedapay": function (btn) {
      var ord = findOrder(btn.getAttribute("data-id"));
      if (!ord) return;
      var u = state.user || {};
      try { localStorage.setItem("monartisanPwa.pendingOrder", ord.id); } catch (e) {}
      toast("Redirection vers FedaPay…");
      fetch("api/fedapay-initiate.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          montant: Number(ord.montant) || 0,
          commandeId: ord.id,
          clientNom: ((u.prenom || "") + " " + (u.nom || "")).trim() || "Client",
          clientTelephone: u.telephone || "",
          clientEmail: u.email || ""
        })
      }).then(function (r) { return r.json(); }).then(function (d) {
        if (d && d.paymentUrl) { location.href = d.paymentUrl; }
        else { toast((d && d.error) || "Le paiement est momentanément indisponible.", "error"); }
      }).catch(function () { toast("Le paiement est momentanément indisponible.", "error"); });
    },
    "rate-pick": function (btn) {
      var val = Number(btn.getAttribute("data-val"));
      var form = document.getElementById("rate-form");
      if (form) form.setAttribute("data-rating", String(val));
      $$("#rate-stars .rate-star .mi").forEach(function (ico, idx) {
        ico.textContent = idx + 1 <= val ? "star" : "star_border";
      });
      var lbl = document.getElementById("rate-label");
      if (lbl) lbl.textContent = RATE_TEXTS[val] || "";
    },
    "go-rate": function (btn, e) {
      e.stopPropagation();
      location.hash = "#/rate/" + encodeURIComponent(btn.getAttribute("data-id"));
    },
    "fav-toggle": function (btn, e) {
      e.stopPropagation();
      var id = btn.getAttribute("data-id");
      var wasFav = state.favorites.indexOf(id) > -1;
      if (wasFav) state.favorites = state.favorites.filter(function (x) { return x !== id; });
      else state.favorites.push(id);
      saveState();
      toast(wasFav ? "Retiré des favoris" : "Ajouté aux favoris");
      render();
      apiPostJson("api/favoris.php", { action: "toggle", artisanId: id }).then(function (res) {
        if (res.data && res.data.ok && typeof res.data.favorited === "boolean") {
          var has = state.favorites.indexOf(id) > -1;
          if (res.data.favorited && !has) state.favorites.push(id);
          if (!res.data.favorited && has) state.favorites = state.favorites.filter(function (x) { return x !== id; });
          saveState();
          return;
        }
        if (res.status === 401) { sessionExpired(); location.hash = "#/role-selection"; return; }
        // Repli : restaurer l'état précédent.
        if (wasFav && state.favorites.indexOf(id) === -1) state.favorites.push(id);
        if (!wasFav) state.favorites = state.favorites.filter(function (x) { return x !== id; });
        saveState(); render();
        toast("Favori impossible pour le moment", "error");
      }).catch(function () {
        if (wasFav && state.favorites.indexOf(id) === -1) state.favorites.push(id);
        if (!wasFav) state.favorites = state.favorites.filter(function (x) { return x !== id; });
        saveState(); render();
        toast("Favori impossible pour le moment", "error");
      });
    },
    "detect-position": function () {
      var inp = document.getElementById("of-adresse");
      if (inp && inp.value.trim()) return;
      geolocate(function (pos) {
        if (inp) inp.value = (pos.quartier ? pos.quartier + ", " : "") + pos.ville;
        toast("Position détectée : " + pos.ville + (pos.quartier ? " - " + pos.quartier : ""));
      });
    },
    "photo-remove": function (btn) {
      var i = Number(btn.getAttribute("data-index"));
      photoFiles.splice(i, 1);
      refreshPhotoPreview();
    },
    "refresh-conv": function () {
      loadConversations().then(function () { render(); toast("Liste actualisée"); });
    },
    "conv-longpress": function (el, e) {
      if (el.getAttribute("data-long") !== "1") {
        e.preventDefault();
        el.setAttribute("data-long", "1");
        setTimeout(function () { el.removeAttribute("data-long"); }, 600);
        toast("Appui prolongé détecté — touchez à nouveau pour ouvrir");
        return;
      }
    },
    "report-open": function (btn) { openReportDialog(btn.getAttribute("data-id")); },
    "notif-read-all": function () {
      apiPostJson("api/notifications.php", { action: "read-all" }).then(function (res) {
        if (res.data && res.data.ok) {
          NOTIF_CACHE = null; loadNotifications().then(function () { render(); });
          toast("Toutes les notifications sont marquées comme lues");
          return;
        }
        toast("Action impossible", "error");
      }).catch(function () { toast("Action impossible", "error"); });
    },
    "notif-delete-all-open": function () {
      confirmDialog("Tout supprimer ?", "Voulez-vous vraiment supprimer toutes les notifications ?", "Annuler", "Tout supprimer", "notif-delete-all", null, true);
    },
    "notif-delete-all": function () {
      closeDialog();
      apiPostJson("api/notifications.php", { action: "delete-all" }).then(function (res) {
        if (res.data && res.data.ok) {
          NOTIF_CACHE = [];
          render();
          toast("Notifications supprimées");
          return;
        }
        toast("Suppression impossible", "error");
      }).catch(function () { toast("Suppression impossible", "error"); });
    },
    "notif-delete": function (btn, e) {
      e.stopPropagation();
      var id = btn.getAttribute("data-id");
      NOTIF_CACHE = (NOTIF_CACHE || []).filter(function (n) { return n.id !== id; });
      render();
      apiPostJson("api/notifications.php", { action: "delete-one", id: id }).then(function (res) {
        if (!(res.data && res.data.ok)) { NOTIF_CACHE = null; loadNotifications().then(function () { render(); }); }
      }).catch(function () { NOTIF_CACHE = null; loadNotifications().then(function () { render(); }); });
    },
    "notif-open": function (el, e) {
      if (e.target.closest && e.target.closest('[data-action="notif-delete"]')) return;
      var id = el.getAttribute("data-id");
      var n = (NOTIF_CACHE || []).filter(function (x) { return x.id === id; })[0];
      if (!n) return;
      n.read = true; render();
      apiPostJson("api/notifications.php", { action: "read-one", id: id });
      var dest = n.lien || n.target;
      if (dest) {
        if (dest.indexOf("#/chat/") === 0) loadMessages(dest.slice(7));
        location.hash = dest; return;
      }
      if (n.commandeId) { location.hash = "#/commande/" + encodeURIComponent(n.commandeId); return; }
      render();
    },
    "about-open": function () { openAboutDialog(); },
    "install-diag": function () { openInstallDiagnostic(); },
    "install-reset": function () {
      state.installDismissedAt = 0;
      state.installPromptDismissedAt = 0;
      state.appInstalled = false;
      saveState();
      closeDialog();
      checkInstallBanner();
      toast("État d'installation réinitialisé");
    },
    "install-reload": function () { location.reload(); },
    "support-toast": function () { toast("Aide : support@monartisan.bj"); },
    "export-data": function () {
      if (!state.authToken) { toast("Connectez-vous pour exporter vos données", "error"); return; }
      apiAuth("api/account.php?action=export").then(function (res) {
        if (!(res.data && res.data.ok)) { toast("Export impossible pour le moment", "error"); return; }
        var blob = new Blob([JSON.stringify(res.data.data, null, 2)], { type: "application/json" });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url; a.download = "monartisan-mes-donnees.json";
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
        toast("Données téléchargées");
      }).catch(function () { toast("Export impossible pour le moment", "error"); });
    },
    "delete-account-open": function () {
      openDialog(
        '<div class="dialog" role="dialog" aria-modal="true">' +
        '<div class="d-title"><span>Supprimer mon compte ?</span></div>' +
        '<form id="delete-account-form"><div class="d-body">' +
        '<p class="body-m" style="margin-bottom:12px">Cette action est <b>définitive</b> : votre compte et vos données personnelles seront supprimés.</p>' +
        '<label class="body-m" style="font-weight:600">Votre mot de passe</label>' +
        '<input class="input" type="password" name="password" required style="margin:8px 0 12px">' +
        '<label class="body-m" style="font-weight:600">Écrivez « SUPPRIMER » pour confirmer</label>' +
        '<input class="input" type="text" name="confirmText" required style="margin-top:8px">' +
        '</div><div class="d-actions"><button type="button" class="d-cancel" data-action="close-dialog">Annuler</button>' +
        '<button type="submit" class="d-ok" style="color:#C0392B">Supprimer définitivement</button></div></form></div>'
      );
    },
    "delete-account-confirm": function () {
      closeDialog();
      try { localStorage.removeItem(STORE_KEY); } catch (e) {}
      state = freshState(); saveState();
      toast("Compte effacé de cet appareil");
      location.hash = "#/role-selection";
    },
    "cookie-open": function () { bannerEl("cookie-banner").hidden = false; syncBannerOffsets(); },
    "cookie-accept": function () {
      state.cookieChoice = "accepted"; state.cookieChoiceAt = nowISO(); saveState();
      bannerEl("cookie-banner").hidden = true;
      syncBannerOffsets();
      toast("Merci !");
    },
    "cookie-refuse": function () {
      state.cookieChoice = "refused"; state.cookieChoiceAt = nowISO(); saveState();
      bannerEl("cookie-banner").hidden = true;
      syncBannerOffsets();
    },
    "install-dismiss": function () {
      state.installDismissedAt = nowISO(); saveState();
      bannerEl("install-banner").hidden = true;
    },
    "install-prompt": function () {
      if (deferredInstallPrompt) {
        try {
          var pr = deferredInstallPrompt.prompt();
          if (pr && pr.catch) pr.catch(function () {});
          deferredInstallPrompt.userChoice.then(function (choice) {
            deferredInstallPrompt = null;
            window.__maBpEvent = null;
            if (choice && choice.outcome === "dismissed") { state.installPromptDismissedAt = nowISO(); saveState(); }
            checkInstallBanner();
          });
        } catch (e) {
          deferredInstallPrompt = null;
          window.__maBpEvent = null;
          openInstallHelpDialog();
        }
      } else {
        openInstallHelpDialog();
      }
    },
    "logout-confirm": function () {
      closeDialog();
      sessionExpired();
      location.hash = "#/role-selection";
    }
  };
  function openInstallHelpDialog() {
    openDialog(alertDialog("Installer Mon Artisan",
      "<p style=\"margin:0 0 8px\">Touchez le menu <b>⋮</b> en haut à droite de Chrome, puis <b>« Installer l'application »</b>.</p>" +
      "<p style=\"margin:0 0 8px\">Si cette option est grisée, l'application est déjà installée : cherchez l'icône <b>Mon Artisan</b> sur votre écran d'accueil.</p>" +
      "<p style=\"margin:0\">Pour repartir de zéro : dans Paramètres → Applications, désinstallez la <b>version web</b> de Mon Artisan (s’il y a deux entrées, gardez l’APK native), puis rouvrez cette page dans Chrome.</p>",
      '<button type="button" class="d-ok" data-action="close-dialog">Compris</button>', "install_mobile"));
  }
  function openInstallDiagnostic() {
    var lines = [];
    lines.push("Navigateur : " + (navigator.userAgent || "").slice(0, 90));
    lines.push("HTTPS : " + (location.protocol === "https:" ? "oui" : "non (" + location.protocol + ")"));
    lines.push("Événement installation Chrome reçu : " + (window.__maBpFired ? "oui" : "non"));
    lines.push("Affichage : standalone=" + matchMedia("(display-mode: standalone)").matches + ", minimal-ui=" + matchMedia("(display-mode: minimal-ui)").matches + ", navigateur=" + matchMedia("(display-mode: browser)").matches);
    lines.push("App marquée installée : " + !!state.appInstalled);
    lines.push("Refus d'installation mémorisé le : " + (state.installDismissedAt || "jamais"));
    openDialog(alertDialog("Diagnostic installation", '<p style="margin:0;white-space:pre-wrap;font-size:13px" id="install-diag-txt">Analyse en cours…</p>',
      '<button type="button" data-action="install-reset" style="margin-right:8px">Réinitialiser</button>' +
      '<button type="button" data-action="install-reload" style="margin-right:8px">Recharger</button>' +
      '<button type="button" class="d-ok" data-action="close-dialog">Fermer</button>', "build"));
    var tasks = [];
    if ("serviceWorker" in navigator) {
      tasks.push(navigator.serviceWorker.getRegistrations().then(function (regs) {
        if (!regs.length) lines.push("Service Worker : AUCUN enregistré");
        regs.forEach(function (r) {
          var w = r.active || r.installing || r.waiting;
          lines.push("Service Worker : " + r.scope + " <- " + (w ? w.scriptURL + " (" + w.state + ")" : "aucun script"));
        });
        lines.push("Page contrôlée par le SW : " + !!navigator.serviceWorker.controller);
        if (window.__maSwError) lines.push("Erreur SW : " + window.__maSwError);
      }).catch(function (e) { lines.push("Service Worker : erreur " + e); }));
    } else lines.push("Service Worker : non supporté par ce navigateur");
    tasks.push(fetch("manifest.webmanifest").then(function (r) {
      lines.push("Manifeste HTTP : " + r.status + " (" + (r.headers.get("content-type") || "?") + ")");
      return r.json();
    }).then(function (m) {
      lines.push("Manifeste : " + (m.name || "?") + " | affichage " + (m.display || "?") + " | icônes " + ((m.icons || []).length));
    }).catch(function (e) { lines.push("Manifeste : ERREUR " + e); }));
    tasks.push(fetch("./index.html").then(function (r) {
      lines.push("URL de démarrage : HTTP " + r.status);
    }).catch(function (e) { lines.push("URL de démarrage : ERREUR " + e); }));
    tasks.push(fetch("icons/icon-512.png").then(function (r) {
      lines.push("Icône 512 : HTTP " + r.status + " (" + (r.headers.get("content-type") || "?") + ")");
    }).catch(function (e) { lines.push("Icône 512 : ERREUR " + e); }));
    tasks.push(fetch("manifest.webmanifest", { credentials: "omit" }).then(function (r) {
      lines.push("Manifeste sans cookies : HTTP " + r.status + " (" + (r.headers.get("content-type") || "?") + ")");
      return r.text();
    }).then(function (t) {
      lines.push("  début reçu : " + t.replace(/\s+/g, " ").slice(0, 40));
    }).catch(function (e) { lines.push("Manifeste sans cookies : ERREUR " + e); }));
    tasks.push(fetch("sw.js", { credentials: "omit" }).then(function (r) {
      lines.push("SW sans cookies : HTTP " + r.status + " (" + (r.headers.get("content-type") || "?") + ")");
    }).catch(function (e) { lines.push("SW sans cookies : ERREUR " + e); }));
    tasks.push(fetch("./index.html", { credentials: "omit", redirect: "manual" }).then(function (r) {
      lines.push("Démarrage sans cookies : HTTP " + r.status + (r.type === "opaqueredirect" ? " (redirection)" : ""));
    }).catch(function (e) { lines.push("Démarrage sans cookies : ERREUR " + e); }));
    if (navigator.getInstalledRelatedApps) tasks.push(navigator.getInstalledRelatedApps().then(function (apps) {
      lines.push("Apps liées installées détectées : " + apps.length);
    }).catch(function () {}));
    lines.push("Astuce : Chrome refuse la réinstallation si la version web (WebAPK) est encore enregistrée, même sans icône. Dans Paramètres → Applications, s’il y a DEUX entrées « Mon Artisan », désinstallez celle de la version web (gérée par Chrome) et gardez l’APK native, puis rouvrez cette page dans Chrome.");
    Promise.all(tasks).then(function () {
      var el = document.getElementById("install-diag-txt");
      if (el) el.textContent = lines.join("\n");
    });
  }
  function openLogoutDialog() {
    openDialog(alertDialog("Déconnexion", "<p style=\"margin:0\">Voulez-vous vraiment vous déconnecter ?</p>",
      '<button type="button" class="d-cancel" data-action="close-dialog">Annuler</button>' +
      '<button type="button" class="d-ok" data-action="logout-confirm">Déconnexion</button>'));
  }
  document.addEventListener("click", function (e) {
    var el = e.target.closest ? e.target.closest("[data-action]") : null;
    if (!el) return;
    var action = el.getAttribute("data-action");
    var handler = clickHandlers[action];
    if (handler) handler(el, e);
  });
  document.addEventListener("submit", handleFormSubmit);
  document.addEventListener("change", function (e) {
    var t = e.target;
    if (t.id === "of-photos") { handlePhotosInput(e); return; }
    if (t.id && t.id.indexOf("ville") > -1) {
      var prefix = t.id.replace("ville", "");
      var qSel = document.getElementById(prefix + "quartier");
      var qInp = document.getElementById(prefix + "quartier-input");
      if (qSel) fillQuartiers(qSel, t.value);
      if (qInp) qInp.value = "";
    }
  });
  document.addEventListener("input", function (e) {
    var t = e.target;
    if (t.id === "allcat-q") { refreshAllCat(t.value); return; }
    if (t.id === "search-input") {
      searchState.q = t.value;
      var list = document.getElementById("search-results");
      if (list) list.innerHTML = searchResultsHTML();
      return;
    }
    if (t.name === "rayon") {
      $$(".rayon-chip").forEach(function (ch) { ch.textContent = t.value + " km"; });
      return;
    }
    if (t.id === "chat-input-text") {
      var btn = document.querySelector(".chat-send .mi");
      if (btn) btn.textContent = t.value.trim() ? "send" : "mic";
    }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target.matches && e.target.matches(".cmd-card,.notif-card")) {
      var id = e.target.getAttribute("data-id");
      if (e.target.classList.contains("cmd-card")) location.hash = "#/commande/" + encodeURIComponent(id);
      else clickHandlers["notif-open"](e.target, e);
    }
    if (e.key === "Escape") { closeSheet(); closeDialog(); clickHandlers["menu-close"](); }
  });

  /* ---------- Routeur ---------- */
  function parseRoute(hash) {
    var raw = (hash || "").replace(/^#/, "") || "/";
    var qIndex = raw.indexOf("?");
    var path = qIndex > -1 ? raw.slice(0, qIndex) : raw;
    var params = {};
    if (qIndex > -1) {
      try {
        var sp = new URLSearchParams(raw.slice(qIndex + 1));
        sp.forEach(function (v, k) { params[k] = v; });
      } catch (e) {}
    }
    var seg = path.split("/").filter(Boolean).map(function (s) {
      try { return decodeURIComponent(s); } catch (e2) { return s; }
    });
    return { path: path, seg: seg, params: params };
  }
  function buildSearchHash(params) {
    var p = new URLSearchParams();
    ["q", "query", "metier", "categorie", "ville", "quartier", "rayon"].forEach(function (k) {
      if (params[k] !== undefined && params[k] !== null && params[k] !== "") p.set(k, String(params[k]));
    });
    var s = p.toString();
    return "#/search" + (s ? "?" + s : "");
  }
  /* ---------- Garde d'accès (équivalent du _guard Flutter) ----------
     Sans session active, seuls le splash, la sélection du rôle, la
     connexion, l'inscription, le mot de passe oublié et les pages
     légales sont accessibles. Tout le reste — accueil, recherche,
     commandes, chat, paramètres… — redirige vers la sélection du
     rôle, même si l'URL est tapée directement dans le navigateur. */
  var PUBLIC_SEGMENTS = ["", "role", "role-selection", "login", "register", "forgot", "legal"];
  function isAuthenticated() {
    var u = state.user;
    return !!(u && (u.id || u.email || u.telephone));
  }
  function render() {
    stopCarousel();
    var route = parseRoute(location.hash);
    var seg = route.seg;
    var html = "";
    var isAuth = false;
    if (!isAuthenticated() && PUBLIC_SEGMENTS.indexOf(seg[0] || "") === -1) {
      location.hash = "#/role-selection";
      html = viewSplash(); // affiché le temps de la redirection : jamais le contenu protégé
    }
    else if (!seg.length || seg[0] === "") html = viewSplash();
    else if (seg[0] === "role" || seg[0] === "role-selection") { html = viewRole(); isAuth = true; }
    else if (seg[0] === "login") { html = viewLogin(); isAuth = true; }
    else if (seg[0] === "register") { html = viewRegister((seg[1] || route.params.role) === "artisan" ? "artisan" : "client"); isAuth = true; }
    else if (seg[0] === "forgot") { html = viewForgot(); isAuth = true; }
    else if (seg[0] === "change-password") html = viewChangePassword();
    else if (seg[0] === "artisan-home") html = viewArtisanHome();
    else if (seg[0] === "home") html = viewHome();
    else if (seg[0] === "categories" || seg[0] === "all-categories") html = viewAllCategories();
    else if (seg[0] === "categorie") html = viewCategory(seg[1], route.params);
    else if (seg[0] === "search") html = viewSearch(route.params);
    else if (seg[0] === "artisan" && seg[2] === "avis") html = viewArtisanReviews(seg[1]);
    else if (seg[0] === "artisan") html = viewArtisan(seg[1]);
    else if (seg[0] === "commande-type") html = viewSelectType(seg[1], route.params);
    else if (seg[0] === "commander") html = viewCreateCommande(seg[1], route.params);
    else if (seg[0] === "commandes") html = viewOrders();
    else if (seg[0] === "commande") html = viewOrder(seg[1]);
    else if (seg[0] === "rate") html = viewRate(seg[1]);
    else if (seg[0] === "notifications") html = viewNotifications();
    else if (seg[0] === "conversations") html = viewConversations();
    else if (seg[0] === "chat") html = viewChat(seg[1]);
    else if (seg[0] === "settings") html = viewSettings();
    else if (seg[0] === "edit-profile") html = viewEditProfile();
    else if (seg[0] === "favoris") html = viewFavorites();
    else if (seg[0] === "legal") html = viewLegal(seg[1] || "privacy");
    else if (seg[0] === "privacy-data") html = viewPrivacyData();
    else {
      location.hash = isAuthenticated() ? "#/home" : "#/role-selection";
      html = viewSplash();
    }

    var view = $("#view");
    view.innerHTML = html;
    /* Focus management + scroll */
    view.scrollTop = 0;
    window.scrollTo(0, 0);
    document.title = document.title; /* keep */
    if (seg[0] === "home") startCarousel();
    /* Remplissage des listes de quartiers (ville/quartier) */
    document.querySelectorAll("select[data-quartiers-for]").forEach(function (sel) {
      fillQuartiers(sel, sel.getAttribute("data-quartiers-for"));
    });
    /* Post-render : restauration de la position du scroll chat */
    if (seg[0] === "chat") {
      var sc = document.getElementById("chat-scroll");
      if (sc) sc.scrollTop = sc.scrollHeight;
    }
    /* Navigation au clavier : accessibilité */
    if (isAuth) {
      var first = view.querySelector("input");
      if (first) setTimeout(function () { try { first.focus({ preventScroll: true }); } catch (e) {} }, 60);
    }
  }
  window.addEventListener("hashchange", render);
  window.addEventListener("popstate", render);

  /* ---------- Splash : 1,4 s puis redirection (Flutter : 2 s + session) ---------- */
  var splashTimer = null;
  function maybeInitFromSplash() {
    if (location.hash && location.hash !== "#" && location.hash !== "#/") return;
    splashTimer = setTimeout(function () {
      splashTimer = null;
      if (state.user) location.hash = "#/home";
      else location.hash = "#/role-selection";
    }, 1400);
  }

  /* ---------- Démarrage ---------- */
  function init() {
    loadState();
    render();
    loadRemoteArtisans();
    if (isAuthenticated() && state.authToken) {
      loadServerData(true);
      if (state.geo) refreshArtisanDistances();
    }
    /* Bannières */
    checkCookieBanner();
    if (typeof checkInstallBanner === "function") checkInstallBanner();
    setTimeout(function () { if (typeof checkInstallBanner === "function") checkInstallBanner(); }, 3000);
    if (location.search.indexOf("debug=install") > -1) setTimeout(function () { openInstallDiagnostic(); }, 1800);
    maybeInitFromSplash();
  }
  function checkCookieBanner() {
    var el = bannerEl("cookie-banner");
    if (!el) return;
    var expired = false;
    if (state.cookieChoice && state.cookieChoiceAt) {
      var age = Date.now() - new Date(state.cookieChoiceAt).getTime();
      expired = age > 60 * 24 * 3600 * 1000;
    } else expired = true;
    el.hidden = !expired;
    syncBannerOffsets();
  }

  /* ---------- API distante (artisans réels Firestore via API PHP) ---------- */
  var API_AVAILABLE = false;
  var REMOTE_TIMEOUT_MS = 6000;
  function loadRemoteArtisans() {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, REMOTE_TIMEOUT_MS);
    fetch("api/artisans.php", { signal: ctrl.signal })
      .then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.json(); })
      .then(function (data) {
        clearTimeout(timer);
        var list = (data && data.artisans) || (data && data.data) || [];
        if (!Array.isArray(list) || !list.length) return;
        var mapped = list.map(function (a) {
          return {
            id: String(a.id), nom: a.nom || "", metier: a.metier || "", categorie: a.categorie || "",
            ville: a.ville || "", quartier: a.quartier || "", distanceKm: a.distanceKm != null ? a.distanceKm : null,
            rayonKm: a.rayonKm != null ? Number(a.rayonKm) : 10,
            note: a.note != null ? Number(a.note) : null,
            avis: a.avis != null ? Number(a.avis) : 0,
            commandes: a.commandes != null ? Number(a.commandes) : 0,
            experience: a.experience != null ? Number(a.experience) : null,
            dispo: a.dispo !== false, verifie: a.verifie === true,
            certifs: a.certifs || 0, atelier: a.atelier || "", tel: a.tel || "",
            desc: a.desc || "", photoUrl: a.photoUrl || ""
          };
        });
        window.ARTISANS = mapped;
        API_AVAILABLE = true;
        render();
      })
      .catch(function () { clearTimeout(timer); /* repli catalogue local */ });
  }
  window.addEventListener("beforeunload", stopCarousel);

  /* ---------- PWA : service worker ---------- */
  var deferredInstallPrompt = null;
  if (window.__maBpEvent) deferredInstallPrompt = window.__maBpEvent; // capturé dans le <head> avant ce script
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferredInstallPrompt = e;
    window.__maBpEvent = e;
    window.__maBpFired = true;
    if (state.appInstalled) { state.appInstalled = false; saveState(); } // Chrome ne propose l'installation que si l'app n'est pas installée
    checkInstallBanner();
  });
  function syncBannerOffsets() {
    var ib = bannerEl("install-banner"), cb = bannerEl("cookie-banner");
    if (!ib) return;
    if (cb && !cb.hidden) ib.style.bottom = (cb.offsetHeight + 24) + "px";
    else ib.style.bottom = "";
  }
  window.addEventListener("resize", syncBannerOffsets);
  function checkInstallBanner() {
    var el = bannerEl("install-banner");
    if (!el) return;
    var dismissed = (state.installDismissedAt && (Date.now() - new Date(state.installDismissedAt).getTime() < 14 * 24 * 3600 * 1000)) ||
      (state.installPromptDismissedAt && (Date.now() - new Date(state.installPromptDismissedAt).getTime() < 24 * 3600 * 1000));
    var standalone = (window.matchMedia && (window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: minimal-ui)").matches)) || window.navigator.standalone === true;
    if (standalone && !state.appInstalled) { state.appInstalled = true; saveState(); } // ouverte depuis l'écran d'accueil = installée
    var eligible = !!deferredInstallPrompt || ("serviceWorker" in navigator && !!navigator.serviceWorker.controller);
    el.hidden = !(!standalone && !state.appInstalled && !dismissed && eligible);
    syncBannerOffsets();
  }
  window.addEventListener("appinstalled", function () {
    deferredInstallPrompt = null;
    state.appInstalled = true;
    saveState();
    checkInstallBanner();
  });
  if ("serviceWorker" in navigator) {
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (!hadController) { checkInstallBanner(); return; } // première installation : rien à recharger, mais le bandeau peut apparaître
      hadController = false;
      location.reload(); // une nouvelle version vient d'être publiée : l'appliquer immédiatement
    });
    navigator.serviceWorker.register("sw.js").catch(function (err) { window.__maSwError = String(err); });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  /* ---------- Fonctions d'appui (bannières, comptes locaux, localisation) ---------- */
  function bannerEl(id) { return document.getElementById(id); }
  function publicUser(u) {
    if (!u) return null;
    var c = Object.assign({}, u);
    delete c.password;
    return c;
  }
  function applyLoginUser(user, token, successMsg) {
    state.user = publicUser(user);
    state.authToken = (token && token.idToken) ? token.idToken : null;
    state.authTokenExpiresAt = token ? (token.expiresAt || null) : null;
    if (user.ville || user.quartier) {
      state.loc = { ville: user.ville || "", quartier: user.quartier || "" };
    }
    if (user.lat != null && user.lng != null && (Number(user.lat) !== 0 || Number(user.lng) !== 0)) {
      state.geo = { lat: Number(user.lat), lng: Number(user.lng), ville: user.ville || "", quartier: user.quartier || "", ts: nowISO() };
      refreshArtisanDistances();
    }
    saveState();
    SERVER_DATA_UID = null;
    toast(successMsg || "Connexion réussie");
    var roles = user.roles || [];
    if (roles.indexOf("artisan") > -1 && roles.indexOf("client") === -1) location.hash = "#/artisan-home";
    else location.hash = "#/home";
    loadServerData(true);
  }
  function authHeaders(extra) {
    var h = Object.assign({}, extra || {});
    if (state.authToken) h.Authorization = "Bearer " + state.authToken;
    return h;
  }
  function apiAuth(url, opts) {
    opts = opts || {};
    opts.headers = authHeaders(opts.headers);
    return fetch(url, opts).then(function (r) {
      return r.json().then(function (d) { return { status: r.status, data: d }; },
        function () { return { status: r.status, data: null }; });
    });
  }
  function apiPostJson(url, body) {
    return apiAuth(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  }
  function sessionExpired() {
    state.user = null; state.authToken = null; state.authTokenExpiresAt = null;
    SERVER_DATA_UID = null; CONV_CACHE = []; NOTIF_CACHE = null; ARTISAN_ORDERS = null;
    saveState();
  }
  function loadRemoteOrders() {
    return apiAuth("api/orders.php?scope=client").then(function (res) {
      if (res.status === 401) { sessionExpired(); return; }
      if (res.data && res.data.ok) { state.orders = res.data.commandes || []; saveState(); }
    }).catch(function () {});
  }
  function loadArtisanOrders() {
    return apiAuth("api/orders.php?scope=artisan").then(function (res) {
      if (res.status === 401) { sessionExpired(); return; }
      if (res.data && res.data.ok) { ARTISAN_ORDERS = res.data.commandes || []; }
    }).catch(function () {});
  }
  function loadFavorites() {
    return apiAuth("api/favoris.php").then(function (res) {
      if (res.data && res.data.ok) { state.favorites = res.data.artisanIds || []; saveState(); }
    }).catch(function () {});
  }
  function loadNotifications() {
    return apiAuth("api/notifications.php").then(function (res) {
      if (res.status === 401) { sessionExpired(); return; }
      if (res.data && res.data.ok) { NOTIF_CACHE = res.data.notifications || []; }
    }).catch(function () {});
  }
  function loadConversations() {
    return apiAuth("api/discussion.php?action=conversations").then(function (res) {
      if (res.status === 401) { sessionExpired(); return; }
      if (res.data && res.data.ok) {
        CONV_CACHE = res.data.conversations || [];
        CONV_CACHE.forEach(function (c) { if (c.otherUserId) CHAT_NAMES[c.otherUserId] = c.otherUserName || "Utilisateur"; });
      }
    }).catch(function () {});
  }
  function loadServerData(force) {
    if (!state.user || !state.authToken || SERVER_LOADING) return Promise.resolve();
    var uidMark = state.user.id || "";
    if (!force && SERVER_DATA_UID === uidMark) return Promise.resolve();
    SERVER_LOADING = true;
    var jobs = [loadRemoteOrders(), loadFavorites(), loadNotifications(), loadConversations()];
    if (isArtisanUser()) jobs.push(loadArtisanOrders());
    return Promise.all(jobs).then(function () {
      SERVER_LOADING = false;
      SERVER_DATA_UID = uidMark;
      render();
    });
  }
  // Vrais comptes de la base : le serveur vérifie le mot de passe auprès de
  // Firebase Auth (comme l'app native) puis renvoie le profil Firestore.
  function loginWithServer(loginId, pw) {
    var btn = document.querySelector('#login-form button[type="submit"]');
    var btnText = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "Connexion…"; }
    function loginError(msg) {
      if (btn) { btn.disabled = false; btn.textContent = btnText; }
      fieldErr("li-pass-err", msg);
      toast(msg, "error");
    }
    var ctrl = ("AbortController" in window) ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 15000) : null;
    fetch("api/auth-login.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifiant: loginId, password: pw }),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      return r.json().then(function (data) { return { status: r.status, data: data }; },
        function () { return { status: r.status, data: null }; });
    }).then(function (res) {
      if (timer) clearTimeout(timer);
      var data = res.data;
      if (data && data.ok && data.user) {
        applyLoginUser(data.user, data.token || null);
        return;
      }
      var code = data ? data.code : "";
      if (res.status === 503 || code === "config_missing") {
        loginError("Service de connexion temporairement indisponible. Réessayez plus tard.");
      } else if (code === "too_many_requests") {
        loginError("Trop de tentatives de connexion. Réessayez plus tard.");
      } else if (code === "user_disabled" || code === "account_disabled") {
        loginError("Ce compte a été désactivé");
      } else if (code === "profile_not_found") {
        loginError("Profil utilisateur introuvable. Contactez le support.");
      } else {
        loginError("Email/téléphone ou mot de passe incorrect");
      }
    }).catch(function () {
      if (timer) clearTimeout(timer);
      loginError("Service de connexion temporairement indisponible. Réessayez plus tard.");
    });
  }
  function freshState() {
    return {
      user: null, orders: [], favorites: [],
      loc: { ville: "", quartier: "" }, geo: null, cookieChoice: null, cookieChoiceAt: null,
      authToken: null, authTokenExpiresAt: null,
      installDismissedAt: 0, appInstalled: false, installPromptDismissedAt: 0
    };
  }
  function fillQuartiers(sel, ville) {
    if (!sel) return;
    var cur = sel.value;
    var list = (ville && DATA.villes[ville]) || [];
    var html = '<option value="">' + (list.length ? "Sélectionner votre quartier" : "Sélectionnez d'abord une ville") + "</option>";
    list.forEach(function (q) {
      html += '<option value="' + esc(q) + '"' + (q === cur ? " selected" : "") + ">" + esc(q) + "</option>";
    });
    sel.innerHTML = html;
  }
  function updateBadges() { render(); }
  function searchResultsHTML() {
    if (!searchCtx) return "";
    var res = filterArtisans(searchCtx);
    if (!res.length) {
      return emptyCenter("search_off", "Aucun artisan trouvé", "Essayez d'élargir le rayon de recherche ou de modifier vos filtres.");
    }
    return res.map(artisanCard).join("");
  }
  var VILLE_COORDS = {
    "Cotonou": [6.37, 2.43], "Abomey-Calavi": [6.45, 2.35], "Allada": [6.67, 2.15], "Kpomassè": [6.72, 1.98],
    "Ouidah": [6.38, 2.08], "Sô-Ava": [6.45, 2.40], "Toffo": [6.87, 2.06], "Tori-Bossito": [6.74, 2.18],
    "Zè": [6.92, 2.26], "Porto-Novo": [6.50, 2.61], "Adjarra": [6.55, 2.68], "Adjohoun": [6.70, 2.48],
    "Akpro-Missérété": [6.59, 2.43], "Avrankou": [6.55, 2.63], "Bonou": [6.72, 2.68], "Dangbo": [6.55, 2.60],
    "Sèmè-Kpodji": [6.38, 2.58], "Adja-Ouèrè": [6.99, 2.39], "Ifangni": [6.65, 2.67], "Kétou": [7.36, 2.60],
    "Pobè": [7.00, 2.67], "Sakété": [6.74, 2.66], "Abomey": [7.18, 1.99], "Agbangnizoun": [7.43, 1.83],
    "Bohicon": [7.18, 2.05], "Covè": [7.23, 2.02], "Djidja": [7.32, 1.96], "Ouinhi": [7.16, 2.30],
    "Zagnanado": [7.26, 2.02], "Za-Kpota": [7.22, 2.00], "Zogbodomey": [7.11, 1.93], "Bantè": [8.43, 1.87],
    "Dassa-Zoumè": [7.75, 2.19], "Glazoué": [8.00, 2.23], "Ouèssè": [8.25, 2.42], "Savalou": [7.93, 1.97],
    "Savè": [8.03, 2.49], "Athiémé": [6.58, 1.67], "Bopa": [6.60, 1.93], "Comè": [6.43, 1.88],
    "Grand-Popo": [6.28, 1.78], "Houéyogbé": [6.54, 1.81], "Lokossa": [6.72, 1.72], "Aplahoué": [6.95, 1.70],
    "Djakotomey": [6.73, 1.95], "Dogbo": [6.87, 1.78], "Klouékanmè": [6.98, 1.85], "Lalo": [7.10, 1.84],
    "Toviklin": [6.85, 1.80], "Parakou": [9.35, 2.63], "Bembèrèkè": [9.81, 2.67], "Kalalé": [10.30, 3.40],
    "N'Dali": [9.06, 2.44], "Nikki": [9.94, 3.21], "Pèrèrè": [9.48, 2.99], "Sinendé": [10.13, 2.95],
    "Tchaourou": [8.89, 2.60], "Banikoara": [11.30, 2.42], "Gogounou": [10.84, 2.86], "Kandi": [11.14, 2.94],
    "Karimama": [12.06, 3.19], "Malanville": [11.87, 3.38], "Ségbana": [10.70, 3.16], "Natitingou": [10.31, 1.38],
    "Boukoumbé": [10.15, 1.11], "Cobly": [10.60, 1.10], "Copargo": [9.88, 1.63], "Djougou": [9.71, 1.67],
    "Kérou": [10.89, 1.47], "Kouandé": [10.34, 1.69], "Matéri": [10.45, 1.06], "Péhunco": [10.23, 1.99],
    "Tanguiéta": [10.62, 1.27], "Toukountouna": [10.40, 1.28], "Bassila": [9.32, 1.66], "Ouaké": [9.53, 1.80]
  };
  function nearestVille(lat, lng) {
    var best = "Cotonou", bestD = Infinity;
    Object.keys(VILLE_COORDS).forEach(function (v) {
      var c = VILLE_COORDS[v];
      var d = (c[0] - lat) * (c[0] - lat) + (c[1] - lng) * (c[1] - lng);
      if (d < bestD) { bestD = d; best = v; }
    });
    var qs = DATA.villes[best] || [];
    return { ville: best, quartier: qs.length ? qs[0] : "" };
  }
  function haversineKm(lat1, lng1, lat2, lng2) {
    var R = 6371, dLat = (lat2 - lat1) * Math.PI / 180, dLng = (lng2 - lng1) * Math.PI / 180;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function refreshArtisanDistances() {
    var g = state.geo;
    if (!g || g.lat == null || g.lng == null) return;
    ARTISANS.forEach(function (a) {
      if (a.lat != null && a.lng != null) {
        a.distanceKm = haversineKm(g.lat, g.lng, Number(a.lat), Number(a.lng));
      }
    });
  }
  function geolocate(cb) {
    if (!navigator.geolocation) {
      toast("La localisation n'est pas disponible sur cet appareil.", "error");
      return;
    }
    navigator.geolocation.getCurrentPosition(function (pos) {
      var near = nearestVille(pos.coords.latitude, pos.coords.longitude);
      state.geo = { lat: pos.coords.latitude, lng: pos.coords.longitude, ville: near.ville, quartier: near.quartier, ts: nowISO() };
      saveState();
      refreshArtisanDistances();
      if (state.authToken) {
        apiPostJson("api/account.php", {
          action: "update-profile", position: { lat: pos.coords.latitude, lng: pos.coords.longitude },
          ville: near.ville, quartier: near.quartier
        }).catch(function () {});
      }
      cb({ ville: near.ville, quartier: near.quartier, lat: pos.coords.latitude, lng: pos.coords.longitude });
    }, function () {
      toast("Impossible de détecter votre position. Vérifiez les autorisations de localisation.", "error");
    }, { timeout: 10000, maximumAge: 60000 });
  }

  /* ---------- Avis de l'artisan (ArtisanReviewsScreen Flutter : placeholder) ---------- */
  var REVIEWS_CACHE = {};
  var REVIEWS_LOADING = {};
  function viewArtisanReviews(id) {
    var list = REVIEWS_CACHE[id] || [];
    if (REVIEWS_CACHE[id] === undefined && !REVIEWS_LOADING[id]) {
      REVIEWS_LOADING[id] = true;
      fetch("api/artisans.php?reviews=" + encodeURIComponent(id)).then(function (r) { return r.json(); }).then(function (d) {
        REVIEWS_LOADING[id] = false;
        if (d && d.ok) { REVIEWS_CACHE[id] = d.avis || []; render(); }
      }).catch(function () { REVIEWS_LOADING[id] = false; });
    }
    var stars = function (n) {
      var out = "";
      for (var i = 1; i <= 5; i++) out += mi("star", 16, i <= n ? "#F39C12" : "#BDBDBD");
      return out;
    };
    var body;
    if (!list.length) {
      body = REVIEWS_CACHE[id]
        ? emptyCenter("rate_review", "Aucun avis", "Cet artisan n’a pas encore d’avis client.")
        : '<div class="pad16"><p class="body-m">Chargement des avis…</p></div>';
    } else {
      body = '<div class="pad16">' + list.map(function (r) {
        return '<div class="cmd-card">' +
          '<div class="cmd-row">' + stars(Number(r.note) || 0) + "<span><b>" + (Number(r.note) || 0) + "/5</b></span></div>" +
          (r.commentaire ? '<div class="cmd-desc">' + esc(r.commentaire) + "</div>" : "") +
          '<div class="cmd-row tight">' + mi("calendar_today", 14, "#757575") + "<span>" + fmtDateCourt(r.createdAt) + "</span></div>" +
          "</div>";
      }).join("") + "</div>";
    }
    return appBarBack("Avis de l'artisan", "#/artisan/" + encodeURIComponent(id || "")) +
      '<div class="scr">' + body + "</div>";
  }

  /* ---------- Gestionnaires complémentaires ---------- */
  Object.assign(clickHandlers, {
    "toggle-pass": function (btn) {
      var input = document.getElementById(btn.getAttribute("data-target"));
      if (!input) return;
      var wasPassword = input.type === "password";
      input.type = wasPassword ? "text" : "password";
      btn.innerHTML = mi(wasPassword ? "visibility" : "visibility_off", 24, "#3C3C41");
    },
    "home-menu": function (btn, e) {
      e.stopPropagation();
      var m = document.getElementById("home-menu");
      if (m) m.hidden = !m.hidden;
    },
    "menu-go": function (btn) {
      var m = document.getElementById("home-menu");
      if (m) m.hidden = true;
      var v = btn.getAttribute("data-val");
      if (v === "edit-profile") location.hash = "#/edit-profile";
      else if (v === "orders") location.hash = "#/commandes";
      else if (v === "settings") location.hash = "#/settings";
      else if (v === "logout") openLogoutDialog();
      else if (v === "artisan-home") location.hash = "#/artisan-home";
    },
    "open-adv-search": function () { openAdvancedSearch(); },
    "open-search-filters": function () { openSearchFilters(); },
    "chip-remove-ville": function () {
      var p2 = Object.assign({}, parseRoute(location.hash).params);
      delete p2.ville; delete p2.quartier;
      location.hash = buildSearchHash(p2);
    },
    "chip-remove-quartier": function () {
      var p2 = Object.assign({}, parseRoute(location.hash).params);
      delete p2.quartier;
      location.hash = buildSearchHash(p2);
    },
    "search-sort": function (btn) { searchSort = btn.getAttribute("data-val"); render(); },
    "search-widen": function () {
      var p2 = Object.assign({}, parseRoute(location.hash).params);
      var r = Number(p2.rayon) || 50;
      if (r >= 50) { delete p2.ville; delete p2.quartier; }
      p2.rayon = "50";
      location.hash = buildSearchHash(p2);
    },
    "search-my-location": function () {
      geolocate(function (pos) {
        var p2 = Object.assign({}, parseRoute(location.hash).params);
        p2.ville = pos.ville; p2.quartier = pos.quartier;
        location.hash = buildSearchHash(p2);
        toast("Position détectée : " + pos.ville + (pos.quartier ? " - " + pos.quartier : ""));
      });
    },
    "allcat-clear": function () {
      var inp = document.getElementById("allcat-q");
      if (inp) { inp.value = ""; inp.focus(); }
      refreshAllCat("");
    },
    "artisan-reviews": function () {
      var id = parseRoute(location.hash).seg[1] || "";
      location.hash = "#/artisan/" + encodeURIComponent(id) + "/avis";
    },
    "sheet-backdrop": function (el, e) { if (e.target === el) closeSheet(); },
    "adv-reset": function () { openAdvancedSearch(); },
    "search-reset": function () {
      closeSheet();
      var p2 = Object.assign({}, searchCtx || {});
      p2.ville = ""; p2.quartier = ""; p2.rayon = "50";
      location.hash = buildSearchHash(p2);
    }
  });
  Object.assign(clickHandlers, {
    "artisan-accept": function (btn) {
      ARTISAN_PENDING = { action: "accept", id: btn.getAttribute("data-id") };
      confirmDialog("Accepter la commande ?", "Vous confirmez votre disponibilité pour cette intervention.", "Pas encore", "Accepter", "artisan-do", btn.getAttribute("data-id"));
    },
    "artisan-refuse": function (btn) {
      ARTISAN_PENDING = { action: "refuse", id: btn.getAttribute("data-id") };
      confirmDialog("Refuser la commande ?", "Le client sera informé que vous n’êtes pas disponible.", "Non", "Refuser", "artisan-do", btn.getAttribute("data-id"), true);
    },
    "artisan-finish": function (btn) {
      ARTISAN_PENDING = { action: "finish", id: btn.getAttribute("data-id") };
      confirmDialog("Terminer la prestation ?", "Le client pourra alors valider et vous noter.", "Pas encore", "Terminer", "artisan-do", btn.getAttribute("data-id"));
    },
    "artisan-do": function () {
      closeDialog();
      var pd = ARTISAN_PENDING;
      ARTISAN_PENDING = null;
      if (pd) artisanAction(pd.action, pd.id);
    },
    "artisan-start": function (btn) { artisanAction("start", btn.getAttribute("data-id")); },
    "artisan-diag": function (btn) { artisanAction("validate-diagnostic", btn.getAttribute("data-id")); },
    "artisan-devis": function (btn) { openArtisanDevisDialog(btn.getAttribute("data-id"), "send-devis"); },
    "artisan-devis-post": function (btn) { openArtisanDevisDialog(btn.getAttribute("data-id"), "send-devis-post-diagnostic"); }
  });
  document.addEventListener("click", function (e) {
    var m = document.getElementById("home-menu");
    if (m && !m.hidden && !(e.target.closest && e.target.closest(".popup-wrap"))) m.hidden = true;
  });



})();
