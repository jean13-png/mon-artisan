<?php
/**
 * POST api/auth-register.php
 * Inscription PWA sur les VRAIS comptes (meme schema que l'app native) :
 *   1. compte Firebase Auth cree via Identity Toolkit (accounts:signUp)
 *   2. document Firestore users/{uid} (UserModel.toFirestore + consentements)
 *   3. si role=artisan : document artisans/... (profil de base natif,
 *      verificationStatus=pending : visible apres validation admin)
 * Entree JSON : role, nom, prenom, email, telephone, ville, quartier,
 *               metier?, metierCategorie?, position?{lat,lng},
 *               consentGiven, dataTransferConsent, password
 */
require_once __DIR__ . '/auth.php';

ma_require_method('POST');
ma_auth_require_config();

$input = ma_json_input();
if (!empty($input['website'])) {
    ma_json_response(['ok' => false, 'error' => 'Requête refusée'], 400);
}

$role = trim((string) ($input['role'] ?? 'client'));
if ($role !== 'artisan') {
    $role = 'client';
}
$nom = trim((string) ($input['nom'] ?? ''));
$prenom = trim((string) ($input['prenom'] ?? ''));
$email = strtolower(trim((string) ($input['email'] ?? '')));
$telephone = trim((string) ($input['telephone'] ?? ''));
$ville = trim((string) ($input['ville'] ?? ''));
$quartier = trim((string) ($input['quartier'] ?? ''));
$metier = trim((string) ($input['metier'] ?? ''));
$metierCategorie = trim((string) ($input['metierCategorie'] ?? ''));
$password = (string) ($input['password'] ?? '');
$consentGiven = !empty($input['consentGiven']);
$dataTransferConsent = !empty($input['dataTransferConsent']);

$errors = [];
if (mb_strlen($nom) < 2) $errors[] = 'Nom invalide';
if (mb_strlen($prenom) < 2) $errors[] = 'Prénom invalide';
if (!preg_match('/^[^\s@]+@[^\s@]+\.[^\s@]+$/', $email)) $errors[] = 'Email invalide';
if (strlen(preg_replace('/\D+/', '', $telephone)) < 8) $errors[] = 'Numéro de téléphone invalide';
if ($ville === '') $errors[] = 'Ville manquante';
if ($quartier === '') $errors[] = 'Quartier manquant';
if ($role === 'artisan' && $metier === '') $errors[] = 'Métier manquant';
if (strlen($password) < 6) $errors[] = 'Mot de passe trop court (6 caractères minimum)';
if (!$consentGiven) $errors[] = 'Consentement requis';
if ($errors !== []) {
    ma_json_response(['ok' => false, 'error' => implode(' ; ', $errors), 'code' => 'validation'], 422);
}

$pos = $input['position'] ?? null;
$lat = 0.0;
$lng = 0.0;
if (is_array($pos) && isset($pos['lat'], $pos['lng']) && is_numeric($pos['lat']) && is_numeric($pos['lng'])) {
    $lat = (float) $pos['lat'];
    $lng = (float) $pos['lng'];
}
$geo = ma_geopoint_value($lat, $lng);
$now = ma_fs_now();

// 1) Compte Firebase Auth
[$status, $auth] = ma_http_json(
    'POST',
    'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' . rawurlencode(ma_web_api_key()),
    [],
    ['email' => $email, 'password' => $password, 'returnSecureToken' => true]
);
if ($status < 200 || $status >= 300) {
    $code = (string) (($auth['error']['message'] ?? ''));
    if ($code === 'EMAIL_EXISTS') {
        ma_json_response(['ok' => false, 'error' => 'Un compte existe déjà avec cet email. Connectez-vous.', 'code' => 'email_exists'], 409);
    }
    if ($code === 'WEAK_PASSWORD' || strpos($code, 'WEAK_PASSWORD') === 0) {
        ma_json_response(['ok' => false, 'error' => 'Mot de passe trop faible', 'code' => 'validation'], 422);
    }
    if ($code === 'INVALID_EMAIL') {
        ma_json_response(['ok' => false, 'error' => 'Email invalide', 'code' => 'validation'], 422);
    }
    ma_json_response(['ok' => false, 'error' => 'Inscription impossible pour le moment', 'code' => 'auth_unavailable'], 502);
}
$uid = (string) ($auth['localId'] ?? '');
if ($uid === '') {
    ma_json_response(['ok' => false, 'error' => 'Inscription impossible pour le moment', 'code' => 'auth_unavailable'], 502);
}

// 2) Profil utilisateur (UserModel.toFirestore + consentements APDP)
$userData = [
    'roles' => [$role],
    'nom' => $nom,
    'prenom' => $prenom,
    'telephone' => $telephone,
    'email' => $email,
    'photoUrl' => null,
    'ville' => $ville,
    'quartier' => $quartier,
    'position' => $geo,
    'createdAt' => $now,
    'updatedAt' => $now,
    'isActive' => true,
    'contratAccepte' => false,
    'dateAcceptationContrat' => null,
    'paiementInscription' => false,
    'agentParrainId' => null,
    'codeAgentParrain' => null,
    'datePaiementInscription' => null,
    'isBanned' => null,
    'bannedAt' => null,
    'isAgent' => false,
    'codePromoAgent' => null,
    'agentStatus' => null,
    'fcmToken' => null,
    'lastActiveAt' => $now,
    'consentGiven' => $consentGiven,
    'consentTimestamp' => $now,
    'consentVersion' => 'v1.1-APDP-2026-677',
    'dataTransferConsent' => $dataTransferConsent,
];
ma_fs_set('users/' . $uid, $userData);

// 3) Profil artisan de base (role=artisan, comme le natif)
if ($role === 'artisan') {
    ma_fs_create('artisans', [
        'userId' => $uid,
        'metier' => $metier !== '' ? $metier : 'Artisan',
        'metierCategorie' => $metierCategorie !== '' ? $metierCategorie : 'Autres Services Artisanaux',
        'description' => '',
        'experience' => 0,
        'disponibilite' => false,
        'rayonAction' => 10.0,
        'position' => $geo,
        'geohash' => '',
        'ville' => $ville,
        'quartier' => $quartier,
        'photos' => [],
        'certifications' => [],
        'noteGlobale' => 0.0,
        'nombreAvis' => 0,
        'nombreCommandes' => 0,
        'prestationsRestantes' => 10,
        'revenusTotal' => 0.0,
        'revenusDisponibles' => 0.0,
        'isVerified' => false,
        'verificationStatus' => 'pending',
        'isProfileComplete' => false,
        'diplome' => null,
        'cip' => null,
        'cipPhoto' => null,
        'atelierPhotos' => [],
        'atelierAdresse' => null,
        'nom' => $nom,
        'prenom' => $prenom,
        'photoUrl' => null,
        'telephone' => $telephone,
        'email' => $email,
        'createdAt' => $now,
        'updatedAt' => $now,
    ]);
}

$expiresIn = isset($auth['expiresIn']) ? (int) $auth['expiresIn'] : 3600;
$profile = ma_fs_get('users/' . $uid) ?? $userData;
ma_json_response([
    'ok' => true,
    'user' => ma_user_public($uid, $profile, $email),
    'token' => [
        'idToken' => (string) ($auth['idToken'] ?? ''),
        'expiresAt' => gmdate('c', time() + $expiresIn),
    ],
], 201);
