<?php
/**
 * Mon Artisan — session Firebase partagée par les endpoints protégés.
 * ------------------------------------------------------------------
 * Le jeton d'identification Firebase (idToken) emis par auth-login.php /
 * auth-register.php est verifie aupres d'Identity Toolkit
 * (accounts:lookup), exactement comme le ferait le SDK de l'app native.
 * Aucune logique metier ici : uniquement l'identite, le profil public
 * et les helpers communs (notifications, commandes, artisans).
 */
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    http_response_code(404);
    exit;
}
require_once __DIR__ . '/firestore.php';

function ma_web_api_key(): string
{
    $k = trim((string) (ma_env('FIREBASE_WEB_API_KEY', '') ?? ''));
    if ($k === '') {
        $k = trim((string) (ma_env('FIREBASE_API_KEY', '') ?? ''));
    }
    return $k;
}

function ma_auth_config_missing(): array
{
    $missing = ma_firestore_config_missing();
    if (ma_web_api_key() === '') {
        $missing[] = 'FIREBASE_WEB_API_KEY';
    }
    return $missing;
}

function ma_auth_require_config(): void
{
    $missing = ma_auth_config_missing();
    if ($missing !== []) {
        ma_config_missing_response($missing);
    }
}

/** Verifie un idToken Firebase. Retourne [uid, email] ou null. */
function ma_auth_verify_token(?string $idToken): ?array
{
    $idToken = trim((string) $idToken);
    if ($idToken === '' || ma_web_api_key() === '') {
        return null;
    }
    [$status, $res] = ma_http_json(
        'POST',
        'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' . rawurlencode(ma_web_api_key()),
        [],
        ['idToken' => $idToken]
    );
    if ($status < 200 || $status >= 300 || empty($res['users'][0]['localId'])) {
        return null;
    }
    return [
        (string) $res['users'][0]['localId'],
        strtolower(trim((string) ($res['users'][0]['email'] ?? ''))),
    ];
}

function ma_bearer_token(): string
{
    $headers = [];
    if (function_exists('getallheaders')) {
        $h = getallheaders();
        if (is_array($h)) {
            $headers = $h;
        }
    }
    $auth = (string) ($headers['Authorization'] ?? ($headers['authorization'] ?? ''));
    if ($auth === '') {
        $auth = (string) ($_SERVER['HTTP_AUTHORIZATION'] ?? ($_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? ''));
    }
    if (stripos($auth, 'Bearer ') === 0) {
        return trim(substr($auth, 7));
    }
    return '';
}

/** Exige une session valide. Retourne [uid, email] ou termine en 401. */
function ma_auth_require(): array
{
    $me = ma_auth_verify_token(ma_bearer_token());
    if ($me === null) {
        ma_json_response(['ok' => false, 'error' => 'Session expirée. Reconnectez-vous.', 'code' => 'unauthorized'], 401);
    }
    return $me;
}

function ma_user_roles(array $profile): array
{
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
    return $roles === [] ? ['client'] : $roles;
}

function ma_user_position(array $profile): array
{
    $pos = $profile['position'] ?? null;
    if (is_array($pos)) {
        $lat = $pos['latitude'] ?? ($pos['lat'] ?? null);
        $lng = $pos['longitude'] ?? ($pos['lng'] ?? null);
        if ($lat !== null && $lng !== null) {
            return ['lat' => (float) $lat, 'lng' => (float) $lng];
        }
    }
    return ['lat' => null, 'lng' => null];
}

/** Profil public d'un utilisateur (memes champs que auth-login.php). */
function ma_user_public(string $uid, array $profile, string $emailFallback = ''): array
{
    $roles = ma_user_roles($profile);
    $primary = in_array('client', $roles, true) ? 'client'
        : (in_array('artisan', $roles, true) ? 'artisan' : $roles[0]);
    $pos = ma_user_position($profile);
    return [
        'id' => $uid,
        'role' => $primary,
        'roles' => $roles,
        'nom' => (string) ($profile['nom'] ?? ''),
        'prenom' => (string) ($profile['prenom'] ?? ''),
        'email' => strtolower(trim((string) ($profile['email'] ?? $emailFallback))),
        'telephone' => (string) ($profile['telephone'] ?? ($profile['phone'] ?? '')),
        'ville' => (string) ($profile['ville'] ?? ''),
        'quartier' => (string) ($profile['quartier'] ?? ''),
        'photoUrl' => (string) ($profile['photoUrl'] ?? ''),
        'metier' => (string) ($profile['metier'] ?? ''),
        'metierCategorie' => (string) ($profile['metierCategorie'] ?? ''),
        'lat' => $pos['lat'],
        'lng' => $pos['lng'],
    ];
}

/** Profil Firestore users/{uid} (avec repli par email si le doc n'est pas sous l'uid). */
function ma_profile_of(string $uid, string $email = ''): array
{
    $profile = ma_fs_get('users/' . $uid);
    if ($profile !== null) {
        return [$uid, $profile];
    }
    if ($email !== '') {
        foreach (ma_fs_list('users', 300) as $doc) {
            if (strtolower(trim((string) ($doc['fields']['email'] ?? ''))) === $email) {
                return [$doc['id'], $doc['fields']];
            }
        }
    }
    return [$uid, null];
}

/** Cree une notification Firestore (meme schema que l'app native). */
function ma_notify(string $userId, string $titre, string $message, string $type, array $data = []): void
{
    if ($userId === '') {
        return;
    }
    ma_fs_create('notifications', [
        'userId' => $userId,
        'titre' => $titre,
        'message' => $message,
        'type' => $type,
        'data' => $data,
        'isRead' => false,
        'createdAt' => ma_fs_now(),
    ]);
}

/** Premier profil artisan lie a un uid : [id, champs] ou null. */
function ma_artisan_profile_by_user(string $uid): ?array
{
    foreach (ma_fs_list('artisans', 300) as $doc) {
        if ((string) ($doc['fields']['userId'] ?? '') === $uid) {
            return [$doc['id'], $doc['fields']];
        }
    }
    return null;
}

function ma_ts_or_empty($v): string
{
    if (is_string($v)) {
        return $v;
    }
    if (is_array($v) && isset($v['timestampValue']) && is_string($v['timestampValue'])) {
        return $v['timestampValue'];
    }
    return '';
}

/** Commande au format attendu par la PWA (photos exclues sauf demande). */
function ma_order_public(string $id, array $f, bool $withPhotos = false): array
{
    $photos = [];
    if (isset($f['photos']) && is_array($f['photos'])) {
        $photos = array_values(array_filter($f['photos'], function ($p) {
            return is_string($p) && $p !== '';
        }));
    }
    $dateI = ma_ts_or_empty($f['dateIntervention'] ?? '');
    return [
        'id' => $id,
        'clientId' => (string) ($f['clientId'] ?? ''),
        'artisanId' => (string) ($f['artisanId'] ?? ''),
        'clientNom' => (string) ($f['clientContactNom'] ?? ''),
        'clientTelephone' => (string) ($f['clientContactTelephone'] ?? ''),
        'metier' => (string) ($f['metier'] ?? ''),
        'categorie' => (string) ($f['metierCategorie'] ?? ''),
        'titre' => (string) ($f['titre'] ?? ''),
        'description' => (string) ($f['description'] ?? ''),
        'adresse' => (string) ($f['adresse'] ?? ''),
        'ville' => (string) ($f['ville'] ?? ''),
        'quartier' => (string) ($f['quartier'] ?? ''),
        'date' => strlen($dateI) >= 10 ? substr($dateI, 0, 10) : '',
        'dateIntervention' => $dateI,
        'heure' => (string) ($f['heureIntervention'] ?? ''),
        'statut' => (string) ($f['statut'] ?? 'en_attente'),
        'typeCommande' => (string) ($f['typeCommande'] ?? 'panne_connue'),
        'montant' => isset($f['montant']) ? (float) $f['montant'] : 0.0,
        'montantDevis' => isset($f['montantDevis']) ? (float) $f['montantDevis'] : 0.0,
        'messageDevis' => (string) ($f['messageDevis'] ?? ''),
        'descriptionProbleme' => (string) ($f['descriptionProbleme'] ?? ''),
        'commission' => isset($f['commission']) ? (float) $f['commission'] : 0.0,
        'montantArtisan' => isset($f['montantArtisan']) ? (float) $f['montantArtisan'] : 0.0,
        'paiementStatut' => (string) ($f['paiementStatut'] ?? 'en_attente'),
        'photosCount' => count($photos),
        'photos' => $withPhotos ? $photos : [],
        'noteClient' => isset($f['noteArtisan']) ? (float) $f['noteArtisan'] : 0,
        'commentaireClient' => (string) ($f['commentaireClient'] ?? ''),
        'createdAt' => ma_ts_or_empty($f['createdAt'] ?? ''),
        'updatedAt' => ma_ts_or_empty($f['updatedAt'] ?? ''),
    ];
}

function ma_geopoint_value($lat, $lng): array
{
    return ['geoPointValue' => ['latitude' => (float) $lat, 'longitude' => (float) $lng]];
}
