<?php
/**
 * api/discussion.php — messagerie (nom sans « chat » : InfinityFree bloque les fichiers « *chat* ») reelle (collection « chats », comme le natif)
 *   GET  ?action=conversations          -> mes conversations + non lus
 *   GET  ?action=messages&otherUserId=  -> messages avec cet utilisateur (marques lus)
 *   POST {action:send, otherUserId, message}
 * Le chatId est identique au natif : chat_<uids tries alphabetiquement>.
 */
require_once __DIR__ . '/auth.php';

ma_auth_require_config();
[$uid, $email] = ma_auth_require();
[$docId, $profile] = ma_profile_of($uid, $email);
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$input = $method === 'POST' ? ma_json_input() : [];
$action = trim((string) ($input['action'] ?? ($_GET['action'] ?? '')));

function ma_chat_id(string $a, string $b): string
{
    $ids = [$a, $b];
    sort($ids);
    return 'chat_' . $ids[0] . '_' . $ids[1];
}
function ma_display_name(string $uid, ?array $profile): string
{
    $name = trim((string) (($profile['prenom'] ?? '') . ' ' . ($profile['nom'] ?? '')));
    if ($name !== '') {
        return $name;
    }
    $u = ma_fs_get('users/' . $uid);
    if ($u !== null) {
        $name = trim((string) (($u['prenom'] ?? '') . ' ' . ($u['nom'] ?? '')));
        if ($name !== '') {
            return $name;
        }
    }
    return 'Utilisateur';
}
function ma_ensure_chat(string $chatId, string $otherId): array
{
    global $uid, $profile;
    $chat = ma_fs_get('chats/' . $chatId);
    if ($chat !== null) {
        return $chat;
    }
    $now = ma_fs_now();
    $data = [
        'participants' => [$uid, $otherId],
        'participantNames' => [
            $uid => ma_display_name($uid, $profile),
            $otherId => ma_display_name($otherId, null),
        ],
        'createdAt' => $now,
        'lastMessageAt' => $now,
        'lastMessage' => '',
    ];
    ma_fs_set('chats/' . $chatId, $data);
    return $data;
}

if ($action === 'conversations' && $method === 'GET') {
    $out = [];
    foreach (ma_fs_list('chats', 300) as $doc) {
        $f = $doc['fields'];
        $parts = isset($f['participants']) && is_array($f['participants']) ? array_map('strval', $f['participants']) : [];
        if (!in_array($uid, $parts, true)) {
            continue;
        }
        $other = '';
        foreach ($parts as $p) {
            if ($p !== $uid) {
                $other = $p;
                break;
            }
        }
        if ($other === '') {
            continue;
        }
        $unread = 0;
        foreach (ma_fs_list('chats/' . $doc['id'] . '/messages', 300) as $m) {
            if ((string) ($m['fields']['receiverId'] ?? '') === $uid && empty($m['fields']['isRead'])) {
                $unread++;
            }
        }
        $names = isset($f['participantNames']) && is_array($f['participantNames']) ? $f['participantNames'] : [];
        $out[] = [
            'chatId' => $doc['id'],
            'otherUserId' => $other,
            'otherUserName' => (string) ($names[$other] ?? ma_display_name($other, null)),
            'lastMessage' => (string) ($f['lastMessage'] ?? ''),
            'timestamp' => ma_ts_or_empty($f['lastMessageAt'] ?? ''),
            'unreadCount' => $unread,
        ];
    }
    usort($out, function ($a, $b) {
        return strcmp((string) $b['timestamp'], (string) $a['timestamp']);
    });
    ma_json_response(['ok' => true, 'conversations' => $out]);
}

if ($action === 'messages' && $method === 'GET') {
    $other = trim((string) ($_GET['otherUserId'] ?? ''));
    if ($other === '' || $other === $uid) {
        ma_json_response(['ok' => false, 'error' => 'Correspondant invalide', 'code' => 'validation'], 422);
    }
    $chatId = ma_chat_id($uid, $other);
    ma_ensure_chat($chatId, $other);
    $msgs = [];
    foreach (ma_fs_list('chats/' . $chatId . '/messages', 300) as $m) {
        $f = $m['fields'];
        $msgs[] = [
            'id' => $m['id'],
            'from' => (string) ($f['senderId'] ?? '') === $uid ? 'me' : 'them',
            'senderId' => (string) ($f['senderId'] ?? ''),
            'text' => (string) ($f['message'] ?? ''),
            'ts' => ma_ts_or_empty($f['timestamp'] ?? ''),
        ];
        if ((string) ($f['receiverId'] ?? '') === $uid && empty($f['isRead'])) {
            ma_fs_patch('chats/' . $chatId . '/messages/' . $m['id'], ['isRead' => true]);
        }
    }
    usort($msgs, function ($a, $b) {
        return strcmp((string) $a['ts'], (string) $b['ts']);
    });
    ma_json_response(['ok' => true, 'chatId' => $chatId, 'otherUserName' => ma_display_name($other, null), 'messages' => $msgs]);
}

if ($action === 'send' && $method === 'POST') {
    $other = trim((string) ($input['otherUserId'] ?? ''));
    $text = trim((string) ($input['message'] ?? ''));
    if ($other === '' || $other === $uid || $text === '') {
        ma_json_response(['ok' => false, 'error' => 'Message invalide', 'code' => 'validation'], 422);
    }
    if (ma_fs_get('users/' . $other) === null) {
        // Le correspondant peut etre identifie par son profil artisan.
        $found = false;
        foreach (ma_fs_list('artisans', 300) as $doc) {
            if ((string) ($doc['fields']['userId'] ?? '') === $other) {
                $found = true;
                break;
            }
        }
        if (!$found) {
            ma_json_response(['ok' => false, 'error' => 'Utilisateur introuvable', 'code' => 'user_not_found'], 404);
        }
    }
    $chatId = ma_chat_id($uid, $other);
    ma_ensure_chat($chatId, $other);
    $now = ma_fs_now();
    [$mid, $raw] = ma_fs_create('chats/' . $chatId . '/messages', [
        'senderId' => $uid,
        'receiverId' => $other,
        'message' => $text,
        'type' => 'text',
        'timestamp' => $now,
        'isRead' => false,
    ]);
    if ($mid === '') {
        ma_json_response(['ok' => false, 'error' => 'Envoi impossible pour le moment', 'code' => 'firestore_error'], 502);
    }
    ma_fs_patch('chats/' . $chatId, ['lastMessageAt' => $now, 'lastMessage' => $text]);
    ma_notify($other, 'Nouveau message', $text, 'nouveau_message', ['chatId' => $chatId, 'senderId' => $uid]);
    ma_json_response([
        'ok' => true,
        'message' => ['id' => $mid, 'from' => 'me', 'senderId' => $uid, 'text' => $text, 'ts' => gmdate('c')],
    ]);
}

ma_json_response(['ok' => false, 'error' => 'Action inconnue', 'code' => 'unknown_action'], 400);
