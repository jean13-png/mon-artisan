<?php
/**
 * Mon Artisan — accès Firestore côté serveur (PHP pur, sans Composer)
 * ------------------------------------------------------------------
 * Authentification par compte de service Google (JWT RS256 signé avec
 * openssl, échange contre un jeton OAuth2), puis appels REST
 * Firestore. Ce mécanisme contourne les règles Firestore : il ne doit
 * être utilisé que par les endpoints PHP, qui valident et filtrent
 * tout ce qu'ils exposent au client.
 *
 * Collections utilisées (les mêmes que l'app Flutter) :
 *   artisans, users, commandes, avis, notifications, metiers, villes
 */
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    http_response_code(404);
    exit;
}
require_once __DIR__ . '/config.php';

function ma_b64url_encode(string $data): string
{
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function ma_service_account(): array
{
    $htdocs = dirname(__DIR__);
    $domainDir = dirname($htdocs);
    $candidates = [];
    $custom = (string) (ma_env('FIREBASE_SERVICE_ACCOUNT_PATH', '') ?? '');
    if ($custom !== '') {
        $candidates[] = $custom;
        if ($custom[0] !== '/') {
            $candidates[] = $domainDir . '/' . $custom;
            $candidates[] = $htdocs . '/' . $custom;
        }
    }
    $candidates[] = $domainDir . '/private/firebase-service-account.json';
    $candidates[] = $htdocs . '/private/firebase-service-account.json';
    $candidates[] = $domainDir . '/firebase-service-account.json';

    foreach ($candidates as $file) {
        if (is_file($file) && is_readable($file)) {
            $json = json_decode((string) file_get_contents($file), true);
            if (is_array($json) && !empty($json['client_email']) && !empty($json['private_key'])) {
                return $json;
            }
        }
    }
    return [];
}

function ma_firestore_config_missing(): array
{
    $missing = [];
    if ((string) (ma_env('FIREBASE_PROJECT_ID', '') ?? '') === '') {
        $missing[] = 'FIREBASE_PROJECT_ID';
    }
    if (ma_service_account() === []) {
        $missing[] = 'FIREBASE_SERVICE_ACCOUNT (fichier introuvable ou invalide)';
    }
    return $missing;
}

function ma_service_account_token(): ?string
{
    static $token = null;
    if ($token !== null) {
        return $token !== '' ? $token : null;
    }
    $token = '';
    $sa = ma_service_account();
    if ($sa === []) {
        return null;
    }
    $now = time();
    $header = ma_b64url_encode(json_encode(['alg' => 'RS256', 'typ' => 'JWT']));
    $claims = ma_b64url_encode(json_encode([
        'iss' => $sa['client_email'],
        'scope' => 'https://www.googleapis.com/auth/datastore',
        'aud' => 'https://oauth2.googleapis.com/token',
        'iat' => $now,
        'exp' => $now + 3600,
    ]));
    $unsigned = $header . '.' . $claims;
    $signature = '';
    $key = openssl_pkey_get_private((string) $sa['private_key']);
    if ($key === false) {
        return null;
    }
    if (!openssl_sign($unsigned, $signature, $key, OPENSSL_ALGO_SHA256)) {
        return null;
    }
    $jwt = $unsigned . '.' . ma_b64url_encode($signature);

    $ch = curl_init('https://oauth2.googleapis.com/token');
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 25);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query([
        'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        'assertion' => $jwt,
    ]));
    $raw = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($status === 200 && is_string($raw)) {
        $decoded = json_decode($raw, true);
        if (is_array($decoded) && !empty($decoded['access_token'])) {
            $token = (string) $decoded['access_token'];
            return $token;
        }
    }
    return null;
}

function ma_firestore_base(): string
{
    $project = (string) (ma_env('FIREBASE_PROJECT_ID', '') ?? '');
    return 'https://firestore.googleapis.com/v1/projects/' . $project . '/databases/(default)/documents';
}

function ma_firestore_request(string $method, string $path, ?array $body = null): array
{
    $access = ma_service_account_token();
    if ($access === null) {
        return [503, ['error' => 'Jeton de service indisponible']];
    }
    [$status, $decoded] = ma_http_json(
        $method,
        ma_firestore_base() . '/' . ltrim($path, '/'),
        ['Authorization: Bearer ' . $access],
        $body
    );
    return [$status, $decoded];
}

/** Décode une valeur Firestore typée en valeur PHP simple. */
function ma_fs_decode($value)
{
    if (!is_array($value)) {
        return $value;
    }
    if (array_key_exists('stringValue', $value)) return (string) $value['stringValue'];
    if (array_key_exists('integerValue', $value)) return (int) $value['integerValue'];
    if (array_key_exists('doubleValue', $value)) return (float) $value['doubleValue'];
    if (array_key_exists('booleanValue', $value)) return (bool) $value['booleanValue'];
    if (array_key_exists('timestampValue', $value)) return (string) $value['timestampValue'];
    if (array_key_exists('nullValue', $value)) return null;
    if (array_key_exists('arrayValue', $value)) {
        $vals = $value['arrayValue']['values'] ?? [];
        $out = [];
        foreach ((array) $vals as $v) {
            $out[] = ma_fs_decode($v);
        }
        return $out;
    }
    if (array_key_exists('mapValue', $value)) {
        $fields = $value['mapValue']['fields'] ?? [];
        $out = [];
        foreach ((array) $fields as $k => $v) {
            $out[$k] = ma_fs_decode($v);
        }
        return $out;
    }
    if (array_key_exists('geoPointValue', $value)) {
        $g = (array) $value['geoPointValue'];
        return ['lat' => (float) ($g['latitude'] ?? 0), 'lng' => (float) ($g['longitude'] ?? 0)];
    }
    if (array_key_exists('referenceValue', $value)) return (string) $value['referenceValue'];
    $out = [];
    foreach ($value as $k => $v) {
        $out[$k] = ma_fs_decode($v);
    }
    return $out;
}

function ma_fs_decode_fields(array $fields): array
{
    $out = [];
    foreach ($fields as $k => $v) {
        $out[$k] = ma_fs_decode($v);
    }
    return $out;
}

function ma_fs_encode($value): array
{
    // Valeur déjà au format Firestore (timestamp, geoPoint…) : on la laisse telle quelle.
    if (is_array($value) && count($value) === 1) {
        $k = array_key_first($value);
        if (in_array($k, ['stringValue','integerValue','doubleValue','booleanValue','timestampValue','nullValue','arrayValue','mapValue','geoPointValue','referenceValue'], true)) {
            return $value;
        }
    }
    if (is_string($value)) return ['stringValue' => $value];
    if (is_bool($value)) return ['booleanValue' => $value];
    if (is_int($value)) return ['integerValue' => (string) $value];
    if (is_float($value)) return ['doubleValue' => $value];
    if ($value === null) return ['nullValue' => null];
    if (is_array($value)) {
        $isList = array_values($value) === $value;
        if ($isList) {
            $vals = [];
            foreach ($value as $v) {
                $vals[] = ma_fs_encode($v);
            }
            return ['arrayValue' => ['values' => $vals]];
        }
        $fields = [];
        foreach ($value as $k => $v) {
            $fields[$k] = ma_fs_encode($v);
        }
        return ['mapValue' => ['fields' => $fields]];
    }
    return ['stringValue' => (string) $value];
}

function ma_fs_encode_fields(array $data): array
{
    $fields = [];
    foreach ($data as $k => $v) {
        $fields[$k] = ma_fs_encode($v);
    }
    return $fields;
}

function ma_fs_now(): array
{
    return ['timestampValue' => gmdate('c')];
}

/** Liste les documents d'une collection. Retourne [id, champs décodés]. */
function ma_fs_list(string $collection, int $pageSize = 100): array
{
    [$status, $res] = ma_firestore_request('GET', $collection . '?pageSize=' . $pageSize);
    if ($status !== 200) {
        return [];
    }
    $out = [];
    foreach ((array) ($res['documents'] ?? []) as $doc) {
        $name = (string) ($doc['name'] ?? '');
        $parts = explode('/', $name);
        $out[] = [
            'id' => (string) end($parts),
            'fields' => ma_fs_decode_fields((array) ($doc['fields'] ?? [])),
        ];
    }
    return $out;
}

/** Récupère un document. Retourne ses champs décodés, ou null. */
function ma_fs_get(string $path): ?array
{
    [$status, $res] = ma_firestore_request('GET', $path);
    if ($status !== 200 || !isset($res['fields'])) {
        return null;
    }
    return ma_fs_decode_fields((array) $res['fields']);
}

/** Crée un document. Retourne [id, réponse brute décodée]. */
function ma_fs_create(string $collection, array $data): array
{
    [$status, $res] = ma_firestore_request('POST', $collection, ['fields' => ma_fs_encode_fields($data)]);
    if ($status !== 200) {
        return ['', $res];
    }
    $name = (string) ($res['name'] ?? '');
    $parts = explode('/', $name);
    return [(string) end($parts), $res];
}

/** Supprime un document. Retourne true si la suppression a réussi. */
function ma_fs_delete(string $path): bool
{
    [$status] = ma_firestore_request('DELETE', $path);
    return $status === 200;
}

/** Crée ou remplace un document à identifiant imposé (équivalent .doc(id).set()). */
function ma_fs_set(string $path, array $data): bool
{
    [$status] = ma_firestore_request('PATCH', $path, ['fields' => ma_fs_encode_fields($data)]);
    return $status === 200;
}

/** Met à jour des champs d'un document (patch simple, sans masque). */
function ma_fs_patch(string $path, array $data): bool
{
    // Sans updateMask, un PATCH Firestore REMPLACE tout le document :
    // on liste donc chaque champ pour ne mettre à jour que ce qui est fourni.
    $qs = [];
    foreach (array_keys($data) as $k) {
        $qs[] = 'updateMask.fieldPaths=' . rawurlencode((string) $k);
    }
    $suffix = $qs ? ('?' . implode('&', $qs)) : '';
    [$status] = ma_firestore_request('PATCH', $path . $suffix, ['fields' => ma_fs_encode_fields($data)]);
    return $status === 200;
}
