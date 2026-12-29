<?php
/**
 * Mon Artisan — client FedaPay côté serveur (PHP pur, cURL)
 * ------------------------------------------------------------------
 * La clé secrète ne quitte jamais le serveur : le navigateur appelle
 * nos endpoints PHP, qui créent la transaction puis génèrent le lien
 * de paiement sécurisé. Sandbox : https://sandbox-api.fedapay.com/v1
 * Live : https://api.fedapay.com/v1 — bascule via FEDAPAY_MODE.
 */
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    http_response_code(404);
    exit;
}
require_once __DIR__ . '/config.php';

function ma_fedapay_mode(): string
{
    $mode = strtolower((string) (ma_env('FEDAPAY_MODE', 'sandbox') ?? 'sandbox'));
    return $mode === 'live' ? 'live' : 'sandbox';
}

function ma_fedapay_config(): array
{
    $mode = ma_fedapay_mode();
    $suffix = $mode === 'live' ? 'LIVE' : 'SANDBOX';
    return [
        'mode' => $mode,
        'secret' => (string) (ma_env('FEDAPAY_SECRET_KEY_' . $suffix, '') ?? ''),
        'public' => (string) (ma_env('FEDAPAY_PUBLIC_KEY_' . $suffix, '') ?? ''),
        'webhook_secret' => (string) (ma_env('FEDAPAY_WEBHOOK_SECRET_' . $suffix, ma_env('FEDAPAY_WEBHOOK_SECRET', '')) ?? ''),
        'base' => $mode === 'live'
            ? 'https://api.fedapay.com/v1'
            : 'https://sandbox-api.fedapay.com/v1',
    ];
}

function ma_fedapay_missing(): array
{
    $cfg = ma_fedapay_config();
    $missing = [];
    if ($cfg['secret'] === '') {
        $missing[] = 'FEDAPAY_SECRET_KEY_' . strtoupper($cfg['mode']);
    }
    return $missing;
}

function ma_fedapay_headers(string $secret): array
{
    return ['Authorization: Bearer ' . $secret];
}

/** Crée une transaction. Retourne [statusHttp, réponse décodée]. */
function ma_fedapay_create_transaction(array $params): array
{
    $cfg = ma_fedapay_config();
    $body = [
        'description' => mb_substr((string) ($params['description'] ?? 'Mon Artisan'), 0, 200),
        'amount' => (int) ($params['amount'] ?? 0),
        'currency' => ['iso' => 'XOF'],
    ];
    if (!empty($params['callback_url'])) {
        $body['callback_url'] = (string) $params['callback_url'];
    }
    $customer = (array) ($params['customer'] ?? []);
    $cust = [];
    if (!empty($customer['firstname'])) $cust['firstname'] = (string) $customer['firstname'];
    if (!empty($customer['lastname'])) $cust['lastname'] = (string) $customer['lastname'];
    if (!empty($customer['email'])) $cust['email'] = (string) $customer['email'];
    if (!empty($customer['phone'])) {
        $cust['phone_number'] = [
            'number' => (string) $customer['phone'],
            'country' => (string) ($customer['phone_country'] ?? 'bj'),
        ];
    }
    if ($cust !== []) {
        $body['customer'] = $cust;
    }
    [$status, $decoded] = ma_http_json('POST', $cfg['base'] . '/transactions', ma_fedapay_headers($cfg['secret']), $body);
    return [$status, $decoded];
}

/** Génère le lien de paiement sécurisé pour une transaction. */
function ma_fedapay_generate_url(string $transactionId): ?string
{
    $cfg = ma_fedapay_config();
    [$status, $decoded] = ma_http_json(
        'POST',
        $cfg['base'] . '/transactions/' . rawurlencode($transactionId) . '/token',
        ma_fedapay_headers($cfg['secret']),
        []
    );
    if ($status < 200 || $status >= 300) {
        return null;
    }
    return ma_find_url($decoded);
}

function ma_find_url($data): ?string
{
    if (is_string($data) && (strpos($data, 'https://') === 0)) {
        return $data;
    }
    if (!is_array($data)) {
        return null;
    }
    foreach (['url', 'payment_url', 'paymentUrl'] as $key) {
        if (!empty($data[$key]) && is_string($data[$key])) {
            return $data[$key];
        }
    }
    foreach ($data as $v) {
        $found = ma_find_url($v);
        if ($found !== null) {
            return $found;
        }
    }
    return null;
}

/** Récupère le statut réel d'une transaction (source de vérité). */
function ma_fedapay_retrieve(string $transactionId): array
{
    $cfg = ma_fedapay_config();
    [$status, $decoded] = ma_http_json(
        'GET',
        $cfg['base'] . '/transactions/' . rawurlencode($transactionId),
        ma_fedapay_headers($cfg['secret'])
    );
    return [$status, $decoded];
}

/**
 * Vérification de signature webhook FedaPay.
 * En-tête X-FEDAPAY-SIGNATURE au format t=<timestamp>,s=<hmac>
 * (HMAC-SHA256). On accepte le HMAC du corps brut ou de
 * « timestamp.corps brut », avec tolérance de 5 minutes si un
 * horodatage est présent. De plus, l'appelant revérifie toujours la
 * transaction via l'API avant d'agir.
 */
function ma_fedapay_verify_signature(string $rawBody, ?string $signatureHeader, string $secret): bool
{
    if ($secret === '' || $signatureHeader === null || $signatureHeader === '') {
        return false;
    }
    $timestamp = null;
    $sig = null;
    foreach (explode(',', $signatureHeader) as $part) {
        $kv = explode('=', trim($part), 2);
        if (count($kv) === 2) {
            if ($kv[0] === 't') $timestamp = $kv[1];
            if ($kv[0] === 's' || $kv[0] === 'v1') $sig = $kv[1];
        }
    }
    if ($sig === null) {
        $sig = trim($signatureHeader);
    }
    $candidates = [];
    $candidates[] = hash_hmac('sha256', $rawBody, $secret);
    if ($timestamp !== null) {
        $candidates[] = hash_hmac('sha256', $timestamp . '.' . $rawBody, $secret);
        if (is_numeric($timestamp) && abs(time() - (int) $timestamp) > 300) {
            // signature liée à l'horodatage mais horodatage trop vieux
            if (hash_equals($candidates[1], $sig)) {
                return false;
            }
        }
    }
    foreach ($candidates as $candidate) {
        if (hash_equals($candidate, $sig)) {
            return true;
        }
    }
    return false;
}

/** Extrait l'objet transaction d'un payload webhook FedaPay (formats tolérants). */
function ma_fedapay_extract_transaction(array $payload): array
{
    $candidates = [];
    if (isset($payload['data']['object']) && is_array($payload['data']['object'])) $candidates[] = $payload['data']['object'];
    if (isset($payload['data']) && is_array($payload['data'])) $candidates[] = $payload['data'];
    if (isset($payload['transaction']) && is_array($payload['transaction'])) $candidates[] = $payload['transaction'];
    if (isset($payload['object']) && is_array($payload['object'])) $candidates[] = $payload['object'];
    $candidates[] = $payload;
    foreach ($candidates as $c) {
        if (isset($c['id']) && (isset($c['status']) || isset($c['amount']))) {
            return $c;
        }
    }
    return $payload;
}
