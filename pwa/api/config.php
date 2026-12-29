<?php
/**
 * Mon Artisan — configuration serveur (PHP, InfinityFree)
 * ------------------------------------------------------------------
 * Les secrets sont lus dans un fichier .env placé, par ordre :
 *   1. <dossier du domaine>/.env          (un niveau au-dessus de htdocs, recommandé)
 *   2. <dossier du domaine>/private/.env
 *   3. htdocs/.env                        (repli : accès web bloqué par .htaccess)
 * InfinityFree n'offre pas de variables d'environnement système et
 * putenv() y est désactivé : on parse donc le fichier en mémoire.
 * CE fichier ne contient aucun secret en dur. Ne jamais le committer
 * avec de vraies valeurs, et ne jamais l'exposer en réponse HTTP.
 */
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    http_response_code(404);
    exit;
}

function ma_env_file_candidates(): array
{
    $candidates = [];
    $custom = getenv('MONARTISAN_ENV_FILE');
    if ($custom && is_string($custom) && $custom !== '') {
        $candidates[] = $custom;
    }
    $htdocs = dirname(__DIR__);          // htdocs/
    $domainDir = dirname($htdocs);      // dossier du domaine (addon domain)
    $candidates[] = $domainDir . '/.env';
    $candidates[] = $domainDir . '/private/.env';
    $candidates[] = $htdocs . '/.env';
    $candidates[] = __DIR__ . '/.env';
    return $candidates;
}

function ma_env_all(): array
{
    static $cache = null;
    if ($cache !== null) {
        return $cache;
    }
    $cache = [];
    foreach (ma_env_file_candidates() as $file) {
        if (!is_file($file) || !is_readable($file)) {
            continue;
        }
        $lines = file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if ($lines === false) {
            continue;
        }
        foreach ($lines as $line) {
            $line = trim($line);
            if ($line === '' || $line[0] === '#') {
                continue;
            }
            $pos = strpos($line, '=');
            if ($pos === false) {
                continue;
            }
            $key = trim(substr($line, 0, $pos));
            $value = trim(substr($line, $pos + 1));
            if (strlen($value) >= 2) {
                $first = $value[0];
                $last = $value[strlen($value) - 1];
                if (($first === '"' && $last === '"') || ($first === "'" && $last === "'")) {
                    $value = substr($value, 1, -1);
                }
            }
            if ($key !== '' && !array_key_exists($key, $cache)) {
                $cache[$key] = $value;
            }
        }
        if ($cache !== []) {
            break; // premier fichier trouvé uniquement
        }
    }
    return $cache;
}

function ma_env(string $key, ?string $default = null): ?string
{
    $all = ma_env_all();
    return array_key_exists($key, $all) ? (string) $all[$key] : $default;
}

function ma_app_url(): string
{
    $url = (string) (ma_env('APP_URL', '') ?? '');
    if ($url !== '') {
        return rtrim($url, '/');
    }
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $host = (string) ($_SERVER['HTTP_HOST'] ?? 'localhost');
    return $scheme . '://' . $host;
}

function ma_json_response($data, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function ma_json_input(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function ma_require_method(string $method): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== $method) {
        ma_json_response(['ok' => false, 'error' => 'Méthode non autorisée', 'code' => 'method_not_allowed'], 405);
    }
}

function ma_config_missing_response(array $missing): void
{
    ma_json_response([
        'ok' => false,
        'error' => 'Configuration serveur incomplète',
        'code' => 'config_missing',
        'missing' => $missing, // noms des variables uniquement, jamais leurs valeurs
    ], 503);
}

/** Appel HTTP JSON générique (cURL). Retourne [statusHttp, tableauDécodé, brut]. */
function ma_http_json(string $method, string $url, array $headers = [], $body = null): array
{
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 25);
    curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 10);
    curl_setopt($ch, CURLOPT_USERAGENT, 'MonArtisan-PHP/1.0');
    $hdrs = [];
    foreach ($headers as $h) {
        $hdrs[] = $h;
    }
    if ($body !== null) {
        $json = json_encode($body, JSON_UNESCAPED_UNICODE);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $json);
        $hdrs[] = 'Content-Type: application/json';
    }
    if ($method === 'POST') {
        curl_setopt($ch, CURLOPT_CUSTOMREQUEST, 'POST');
    } elseif ($method !== 'GET') {
        curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
    }
    curl_setopt($ch, CURLOPT_HTTPHEADER, $hdrs);
    $raw = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);
    if ($raw === false) {
        return [0, ['error' => 'Appel réseau impossible: ' . $err], ''];
    }
    $decoded = json_decode((string) $raw, true);
    return [$status, is_array($decoded) ? $decoded : [], (string) $raw];
}
