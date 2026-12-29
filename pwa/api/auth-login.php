<?php
/**
 * POST api/auth-login.php
 * Connexion PWA sur les VRAIS comptes de la base (même système que
 * l'app Flutter : Firebase Auth + profil Firestore « users »).
 *
 * Entrée JSON : { identifiant, password }
 *   - identifiant = email  -> vérification directe Firebase Auth
 *   - identifiant = téléphone -> on retrouve l'email dans le profil
 *     Firestore « users » (comparaison normalisée), puis Firebase Auth
 * Sortie : { ok:true, user:{...profil public...}, token:{idToken, expiresAt} }
 *          ou erreur générique (jamais d'indication sur l'existence du compte).
 *
 * Prérequis serveur (.env, jamais dans le code) :
 *   FIREBASE_PROJECT_ID, compte de service (voir firestore.php),
 *   FIREBASE_WEB_API_KEY (clé web publique du projet Firebase).
 */
require_once __DIR__ . '/firestore.php';

ma_require_method('POST');

$missing = ma_firestore_config_missing();
$webKey = trim((string) (ma_env('FIREBASE_WEB_API_KEY', '') ?? ''));
if ($webKey === '') {
    $webKey = trim((string) (ma_env('FIREBASE_API_KEY', '') ?? ''));
}
if ($webKey === '') {
    $missing[] = 'FIREBASE_WEB_API_KEY';
}
if ($missing !== []) {
    ma_config_missing_response($missing);
}

$input = ma_json_input();

// Champ piège anti-robots : doit rester vide.
if (!empty($input['website'])) {
    ma_json_response(['ok' => false, 'error' => 'Requête refusée'], 400);
}

$identifiant = trim((string) ($input['identifiant'] ?? ($input['email'] ?? ($input['telephone'] ?? ''))));
$password = (string) ($input['password'] ?? ($input['motDePasse'] ?? ''));
if ($identifiant === '' || $password === '') {
    ma_json_response(['ok' => false, 'error' => 'Identifiant ou mot de passe manquant', 'code' => 'validation'], 422);
}

function ma_auth_invalid_credentials(): void
{
    ma_json_response(['ok' => false, 'error' => 'Email ou mot de passe incorrect', 'code' => 'invalid_credentials'], 401);
}

/** Normalise un numéro béninois : retire +229 / 00229 et le 0 national. */
function ma_auth_phone_canon(string $value): string
{
    $d = preg_replace('/\D+/', '', $value);
    if (strlen($d) > 9 && strpos($d, '229') === 0) {
        $d = substr($d, 3);
    }
    if (strlen($d) > 9 && $d[0] === '0') {
        $d = substr($d, 1);
    }
    return $d;
}

function ma_auth_phone_match(string $a, string $b): bool
{
    $ca = ma_auth_phone_canon($a);
    $cb = ma_auth_phone_canon($b);
    if ($ca === '' || $cb === '') {
        return false;
    }
    if ($ca === $cb) {
        return true;
    }
    return strlen($ca) >= 8 && strlen($cb) >= 8 && substr($ca, -8) === substr($cb, -8);
}

$loginEmail = '';
$profileHint = null;
$hintId = '';
if (strpos($identifiant, '@') !== false) {
    $loginEmail = strtolower($identifiant);
} else {
    if (strlen(preg_replace('/\D+/', '', $identifiant)) < 8) {
        ma_auth_invalid_credentials();
    }
    // Retrouver l'email associé à ce téléphone dans les profils Firestore.
    foreach (ma_fs_list('users', 300) as $doc) {
        $f = $doc['fields'];
        $tel = (string) ($f['telephone'] ?? ($f['phone'] ?? ($f['tel'] ?? '')));
        if ($tel === '' || !ma_auth_phone_match($identifiant, $tel)) {
            continue;
        }
        $cand = strtolower(trim((string) ($f['email'] ?? '')));
        if (strpos($cand, '@') !== false) {
            $loginEmail = $cand;
            $profileHint = $f;
            $hintId = $doc['id'];
            break;
        }
    }
    if ($loginEmail === '') {
        ma_auth_invalid_credentials();
    }
}

// Vérification du mot de passe auprès de Firebase Auth (comme l'app native).
[$status, $auth] = ma_http_json(
    'POST',
    'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' . rawurlencode($webKey),
    [],
    ['email' => $loginEmail, 'password' => $password, 'returnSecureToken' => true]
);
if ($status < 200 || $status >= 300) {
    $authCode = (string) (($auth['error']['message'] ?? '') );
    if (strpos($authCode, 'TOO_MANY_ATTEMPTS') === 0) {
        ma_json_response(['ok' => false, 'error' => 'Trop de tentatives. Réessayez plus tard.', 'code' => 'too_many_requests'], 429);
    }
    if ($authCode === 'USER_DISABLED') {
        ma_json_response(['ok' => false, 'error' => 'Ce compte a été désactivé', 'code' => 'user_disabled'], 403);
    }
    // EMAIL_NOT_FOUND / INVALID_PASSWORD / INVALID_LOGIN_CREDENTIALS :
    // réponse générique, on ne révèle pas si le compte existe.
    ma_auth_invalid_credentials();
}

$uid = (string) ($auth['localId'] ?? '');
if ($uid === '') {
    ma_json_response(['ok' => false, 'error' => 'Connexion impossible pour le moment', 'code' => 'auth_unavailable'], 502);
}

// Profil Firestore de l'utilisateur connecté (collection « users »).
$profile = ma_fs_get('users/' . $uid);
$profileDocId = $uid;
if ($profile === null && $profileHint !== null
    && ($hintId === $uid || strtolower(trim((string) ($profileHint['email'] ?? ''))) === $loginEmail)) {
    $profile = $profileHint;
    $profileDocId = $hintId;
}
if ($profile === null) {
    // Repli : profil retrouvé par email (document créé hors parcours natif,
    // donc pas forcément sous l'identifiant Firebase Auth).
    foreach (ma_fs_list('users', 300) as $doc) {
        $f = $doc['fields'];
        if (strtolower(trim((string) ($f['email'] ?? ''))) === $loginEmail) {
            $profile = $f;
            $profileDocId = $doc['id'];
            break;
        }
    }
}
if ($profile === null) {
    ma_json_response(['ok' => false, 'error' => 'Profil utilisateur introuvable. Contactez le support.', 'code' => 'profile_not_found'], 403);
}
if (!empty($profile['isBanned'])) {
    ma_json_response(['ok' => false, 'error' => 'Ce compte a été désactivé', 'code' => 'account_disabled'], 403);
}

$roles = [];
if (isset($profile['roles']) && is_array($profile['roles'])) {
    foreach ($profile['roles'] as $r) {
        $r = trim((string) $r);
        if ($r !== '') {
            $roles[] = $r;
        }
    }
} elseif (!empty($profile['role'])) {
    $roles[] = (string) $profile['role'];
}
if ($roles === []) {
    $roles = ['client'];
}
$primaryRole = in_array('client', $roles, true) ? 'client'
    : (in_array('artisan', $roles, true) ? 'artisan' : $roles[0]);

// Activité récente (best effort, comme le natif à la connexion).
ma_fs_patch('users/' . $profileDocId, ['lastActiveAt' => ma_fs_now()]);

$expiresIn = isset($auth['expiresIn']) ? (int) $auth['expiresIn'] : 3600;
ma_json_response([
    'ok' => true,
    'user' => [
        'id' => $uid,
        'role' => $primaryRole,
        'roles' => $roles,
        'nom' => (string) ($profile['nom'] ?? ''),
        'prenom' => (string) ($profile['prenom'] ?? ''),
        'email' => strtolower(trim((string) ($profile['email'] ?? $loginEmail))),
        'telephone' => (string) ($profile['telephone'] ?? ($profile['phone'] ?? '')),
        'ville' => (string) ($profile['ville'] ?? ''),
        'quartier' => (string) ($profile['quartier'] ?? ''),
        'photoUrl' => (string) ($profile['photoUrl'] ?? ''),
        'metier' => (string) ($profile['metier'] ?? ''),
        'metierCategorie' => (string) ($profile['metierCategorie'] ?? ''),
    ],
    'token' => [
        'idToken' => (string) ($auth['idToken'] ?? ''),
        'expiresAt' => gmdate('c', time() + $expiresIn),
    ],
]);
