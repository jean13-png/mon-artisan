<?php
/**
 * api/favoris.php — favoris reels (collection « favoris », comme le natif)
 *   GET  -> { artisanIds: [...] }
 *   POST {action:toggle, artisanId} -> { favorited: bool }
 */
require_once __DIR__ . '/auth.php';

ma_auth_require_config();
[$uid, $email] = ma_auth_require();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    $ids = [];
    foreach (ma_fs_list('favoris', 300) as $doc) {
        if ((string) ($doc['fields']['clientId'] ?? '') === $uid) {
            $aid = (string) ($doc['fields']['artisanId'] ?? '');
            if ($aid !== '') {
                $ids[] = $aid;
            }
        }
    }
    ma_json_response(['ok' => true, 'artisanIds' => $ids]);
}

if ($method !== 'POST') {
    ma_json_response(['ok' => false, 'error' => 'Méthode non autorisée', 'code' => 'method_not_allowed'], 405);
}

$input = ma_json_input();
if (trim((string) ($input['action'] ?? '')) !== 'toggle') {
    ma_json_response(['ok' => false, 'error' => 'Action inconnue', 'code' => 'unknown_action'], 400);
}
$artisanId = trim((string) ($input['artisanId'] ?? ''));
if ($artisanId === '') {
    ma_json_response(['ok' => false, 'error' => 'Artisan manquant', 'code' => 'validation'], 422);
}
$existing = [];
foreach (ma_fs_list('favoris', 300) as $doc) {
    if ((string) ($doc['fields']['clientId'] ?? '') === $uid
        && (string) ($doc['fields']['artisanId'] ?? '') === $artisanId) {
        $existing[] = $doc['id'];
    }
}
if ($existing !== []) {
    foreach ($existing as $fid) {
        ma_fs_delete('favoris/' . $fid);
    }
    ma_json_response(['ok' => true, 'favorited' => false]);
}
[$fid, $raw] = ma_fs_create('favoris', [
    'clientId' => $uid,
    'artisanId' => $artisanId,
    'createdAt' => ma_fs_now(),
]);
if ($fid === '') {
    ma_json_response(['ok' => false, 'error' => 'Favori impossible pour le moment', 'code' => 'firestore_error'], 502);
}
ma_json_response(['ok' => true, 'favorited' => true]);
