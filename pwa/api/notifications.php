<?php
/**
 * api/notifications.php — notifications de l'utilisateur connecte
 *   GET  -> liste (plus recentes d'abord)
 *   POST {action:read-all|read-one|delete-one|delete-all, id?}
 * Meme collection « notifications » que l'app native.
 */
require_once __DIR__ . '/auth.php';

ma_auth_require_config();
[$uid, $email] = ma_auth_require();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

function ma_notif_public(string $id, array $f): array
{
    $data = isset($f['data']) && is_array($f['data']) ? $f['data'] : [];
    $lien = '';
    if (!empty($data['commandeId'])) {
        $lien = '#/commande/' . $data['commandeId'];
    } elseif (!empty($data['senderId'])) {
        $lien = '#/chat/' . $data['senderId'];
    }
    return [
        'id' => $id,
        'titre' => (string) ($f['titre'] ?? ''),
        'message' => (string) ($f['message'] ?? ''),
        'type' => (string) ($f['type'] ?? ''),
        'lien' => $lien,
        'commandeId' => (string) ($data['commandeId'] ?? ''),
        'read' => !empty($f['isRead']),
        'ts' => ma_ts_or_empty($f['createdAt'] ?? ''),
    ];
}

if ($method === 'GET') {
    $out = [];
    foreach (ma_fs_list('notifications', 300) as $doc) {
        if ((string) ($doc['fields']['userId'] ?? '') === $uid) {
            $out[] = ma_notif_public($doc['id'], $doc['fields']);
        }
    }
    usort($out, function ($a, $b) {
        return strcmp((string) $b['ts'], (string) $a['ts']);
    });
    ma_json_response(['ok' => true, 'notifications' => $out]);
}

if ($method !== 'POST') {
    ma_json_response(['ok' => false, 'error' => 'Méthode non autorisée', 'code' => 'method_not_allowed'], 405);
}

$input = ma_json_input();
$action = trim((string) ($input['action'] ?? ''));
$id = trim((string) ($input['id'] ?? ''));

$mine = [];
foreach (ma_fs_list('notifications', 300) as $doc) {
    if ((string) ($doc['fields']['userId'] ?? '') === $uid) {
        $mine[$doc['id']] = $doc['fields'];
    }
}

if ($action === 'read-all') {
    foreach (array_keys($mine) as $nid) {
        ma_fs_patch('notifications/' . $nid, ['isRead' => true]);
    }
    ma_json_response(['ok' => true]);
}
if ($action === 'delete-all') {
    foreach (array_keys($mine) as $nid) {
        ma_fs_delete('notifications/' . $nid);
    }
    ma_json_response(['ok' => true]);
}
if ($action === 'read-one' || $action === 'delete-one') {
    if ($id === '' || !isset($mine[$id])) {
        ma_json_response(['ok' => false, 'error' => 'Notification introuvable', 'code' => 'not_found'], 404);
    }
    if ($action === 'read-one') {
        ma_fs_patch('notifications/' . $id, ['isRead' => true]);
    } else {
        ma_fs_delete('notifications/' . $id);
    }
    ma_json_response(['ok' => true]);
}

ma_json_response(['ok' => false, 'error' => 'Action inconnue', 'code' => 'unknown_action'], 400);
