<?php
/**
 * api/account.php — actions compte (session Firebase requise, sauf forgot)
 *   POST {action:forgot, email}                    -> email de réinitialisation réel
 *   GET  ?action=profile                           -> profil à jour
 *   POST {action:update-profile, nom, prenom, telephone, ville, quartier, position?}
 *   POST {action:change-password, currentPassword, newPassword}
 *   POST {action:report, artisanId, details}       -> signalement (collection signalements)
 *   GET  ?action=export                            -> copie complète des données du compte
 *   POST {action:delete-account, password, confirmation:"SUPPRIMER"}
 *        -> suppression réelle : vérification du mot de passe, puis favoris,
 *           notifications, conversations, profil, profil artisan, compte Auth ;
 *           les commandes sont anonymisées (conservation légale/comptable).
 */
require_once __DIR__ . '/auth.php';

ma_auth_require_config();

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$input = $method === 'POST' ? ma_json_input() : [];
$action = trim((string) ($input['action'] ?? ($_GET['action'] ?? '')));

// --- Mot de passe oublié :aucune session requise, réponse générique. ---
if ($action === 'forgot') {
    if ($method !== 'POST') {
        ma_json_response(['ok' => false, 'error' => 'Méthode non autorisée', 'code' => 'method_not_allowed'], 405);
    }
    $email = strtolower(trim((string) ($input['email'] ?? '')));
    if (!preg_match('/^[^\s@]+@[^\s@]+\.[^\s@]+$/', $email)) {
        ma_json_response(['ok' => false, 'error' => 'Email invalide', 'code' => 'validation'], 422);
    }
    // Le resultat est volontairement le meme que le compte existe ou non.
    ma_http_json(
        'POST',
        'https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=' . rawurlencode(ma_web_api_key()),
        [],
        ['requestType' => 'PASSWORD_RESET', 'email' => $email]
    );
    ma_json_response(['ok' => true]);
}

[$uid, $email] = ma_auth_require();
[$docId, $profile] = ma_profile_of($uid, $email);
if ($profile === null) {
    ma_json_response(['ok' => false, 'error' => 'Profil utilisateur introuvable. Contactez le support.', 'code' => 'profile_not_found'], 403);
}

if ($action === 'profile' && $method === 'GET') {
    ma_json_response(['ok' => true, 'user' => ma_user_public($uid, $profile, $email)]);
}

if ($action === 'update-profile' && $method === 'POST') {
    $nom = trim((string) ($input['nom'] ?? ''));
    $prenom = trim((string) ($input['prenom'] ?? ''));
    $telephone = trim((string) ($input['telephone'] ?? ''));
    $ville = trim((string) ($input['ville'] ?? ''));
    $quartier = trim((string) ($input['quartier'] ?? ''));
    $errors = [];
    if (mb_strlen($nom) < 2) $errors[] = 'Nom invalide';
    if (mb_strlen($prenom) < 2) $errors[] = 'Prénom invalide';
    if (strlen(preg_replace('/\D+/', '', $telephone)) < 8) $errors[] = 'Numéro de téléphone invalide';
    if ($ville === '') $errors[] = 'Ville manquante';
    if ($quartier === '') $errors[] = 'Quartier manquant';
    if ($errors !== []) {
        ma_json_response(['ok' => false, 'error' => implode(' ; ', $errors), 'code' => 'validation'], 422);
    }
    $patch = [
        'nom' => $nom,
        'prenom' => $prenom,
        'telephone' => $telephone,
        'ville' => $ville,
        'quartier' => $quartier,
        'updatedAt' => ma_fs_now(),
    ];
    $pos = $input['position'] ?? null;
    if (is_array($pos) && isset($pos['lat'], $pos['lng']) && is_numeric($pos['lat']) && is_numeric($pos['lng'])) {
        $patch['position'] = ma_geopoint_value($pos['lat'], $pos['lng']);
    }
    ma_fs_patch('users/' . $docId, $patch);
    // Synchroniser les coordonnées publiques du profil artisan lié.
    $art = ma_artisan_profile_by_user($uid);
    if ($art !== null) {
        $ap = [
            'nom' => $nom,
            'prenom' => $prenom,
            'telephone' => $telephone,
            'ville' => $ville,
            'quartier' => $quartier,
            'updatedAt' => ma_fs_now(),
        ];
        if (isset($patch['position'])) {
            $ap['position'] = $patch['position'];
        }
        ma_fs_patch('artisans/' . $art[0], $ap);
    }
    $fresh = ma_fs_get('users/' . $docId) ?? $profile;
    ma_json_response(['ok' => true, 'user' => ma_user_public($uid, $fresh, $email)]);
}

if ($action === 'change-password' && $method === 'POST') {
    $current = (string) ($input['currentPassword'] ?? '');
    $new = (string) ($input['newPassword'] ?? '');
    if ($current === '' || strlen($new) < 6) {
        ma_json_response(['ok' => false, 'error' => 'Vérifiez les mots de passe saisis', 'code' => 'validation'], 422);
    }
    $loginEmail = $email !== '' ? $email : strtolower(trim((string) ($profile['email'] ?? '')));
    [$s1, $r1] = ma_http_json(
        'POST',
        'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' . rawurlencode(ma_web_api_key()),
        [],
        ['email' => $loginEmail, 'password' => $current, 'returnSecureToken' => true]
    );
    if ($s1 < 200 || $s1 >= 300) {
        ma_json_response(['ok' => false, 'error' => 'Mot de passe actuel incorrect', 'code' => 'wrong_current_password'], 401);
    }
    [$s2, $r2] = ma_http_json(
        'POST',
        'https://identitytoolkit.googleapis.com/v1/accounts:update?key=' . rawurlencode(ma_web_api_key()),
        [],
        ['idToken' => (string) ($r1['idToken'] ?? ''), 'password' => $new, 'returnSecureToken' => true]
    );
    if ($s2 < 200 || $s2 >= 300) {
        ma_json_response(['ok' => false, 'error' => 'Mot de passe trop faible', 'code' => 'validation'], 422);
    }
    ma_fs_patch('users/' . $docId, ['passwordUpdatedAt' => ma_fs_now(), 'updatedAt' => ma_fs_now()]);
    $expiresIn = isset($r2['expiresIn']) ? (int) $r2['expiresIn'] : 3600;
    ma_json_response([
        'ok' => true,
        'token' => ['idToken' => (string) ($r2['idToken'] ?? ''), 'expiresAt' => gmdate('c', time() + $expiresIn)],
    ]);
}

if ($action === 'report' && $method === 'POST') {
    $artisanId = trim((string) ($input['artisanId'] ?? ''));
    $details = trim((string) ($input['details'] ?? ''));
    if (mb_strlen($details) < 5) {
        ma_json_response(['ok' => false, 'error' => 'Veuillez décrire le problème (5 caractères minimum)', 'code' => 'validation'], 422);
    }
    [$rid, $raw] = ma_fs_create('signalements', [
        'reporterId' => $uid,
        'reporterEmail' => $email,
        'artisanId' => $artisanId,
        'details' => $details,
        'detailsProbleme' => $details,
        'statut' => 'nouveau',
        'createdAt' => ma_fs_now(),
    ]);
    if ($rid === '') {
        ma_json_response(['ok' => false, 'error' => 'Envoi impossible pour le moment', 'code' => 'firestore_error'], 502);
    }
    ma_json_response(['ok' => true, 'reportId' => $rid]);
}

if ($action === 'export' && $method === 'GET') {
    $commandes = [];
    foreach (ma_fs_list('commandes', 300) as $doc) {
        $f = $doc['fields'];
        if ((string) ($f['clientId'] ?? '') === $uid) {
            $commandes[] = ma_order_public($doc['id'], $f, true);
        }
    }
    $avis = [];
    foreach (ma_fs_list('avis', 300) as $doc) {
        if ((string) ($doc['fields']['clientId'] ?? '') === $uid) {
            $avis[] = ['id' => $doc['id']] + $doc['fields'];
        }
    }
    $favoris = [];
    foreach (ma_fs_list('favoris', 300) as $doc) {
        if ((string) ($doc['fields']['clientId'] ?? '') === $uid) {
            $favoris[] = (string) ($doc['fields']['artisanId'] ?? '');
        }
    }
    ma_json_response([
        'ok' => true,
        'exporteLe' => gmdate('c'),
        'profil' => ma_user_public($uid, $profile, $email),
        'commandes' => $commandes,
        'avis' => $avis,
        'favoris' => $favoris,
    ]);
}

if ($action === 'delete-account' && $method === 'POST') {
    $password = (string) ($input['password'] ?? '');
    $confirmation = trim((string) ($input['confirmation'] ?? ($input['confirmText'] ?? '')));
    if ($confirmation !== 'SUPPRIMER' || $password === '') {
        ma_json_response(['ok' => false, 'error' => 'Confirmation incomplète', 'code' => 'validation'], 422);
    }
    $loginEmail = $email !== '' ? $email : strtolower(trim((string) ($profile['email'] ?? '')));
    [$s1, $r1] = ma_http_json(
        'POST',
        'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' . rawurlencode(ma_web_api_key()),
        [],
        ['email' => $loginEmail, 'password' => $password, 'returnSecureToken' => true]
    );
    if ($s1 < 200 || $s1 >= 300) {
        ma_json_response(['ok' => false, 'error' => 'Mot de passe incorrect', 'code' => 'wrong_password'], 401);
    }
    // Données personnelles du compte.
    foreach (ma_fs_list('favoris', 300) as $doc) {
        if ((string) ($doc['fields']['clientId'] ?? '') === $uid) {
            ma_fs_delete('favoris/' . $doc['id']);
        }
    }
    foreach (ma_fs_list('notifications', 300) as $doc) {
        if ((string) ($doc['fields']['userId'] ?? '') === $uid) {
            ma_fs_delete('notifications/' . $doc['id']);
        }
    }
    foreach (ma_fs_list('chats', 300) as $doc) {
        $parts = $doc['fields']['participants'] ?? [];
        if (is_array($parts) && in_array($uid, array_map('strval', $parts), true)) {
            foreach (ma_fs_list('chats/' . $doc['id'] . '/messages', 300) as $m) {
                ma_fs_delete('chats/' . $doc['id'] . '/messages/' . $m['id']);
            }
            ma_fs_delete('chats/' . $doc['id']);
        }
    }
    foreach (ma_fs_list('commandes', 300) as $doc) {
        if ((string) ($doc['fields']['clientId'] ?? '') === $uid) {
            ma_fs_patch('commandes/' . $doc['id'], [
                'clientId' => 'compte-supprime',
                'clientContactNom' => 'Compte supprimé',
                'clientContactTelephone' => '',
                'clientContactPhotoUrl' => null,
                'updatedAt' => ma_fs_now(),
            ]);
        }
    }
    foreach (ma_fs_list('artisans', 300) as $doc) {
        if ((string) ($doc['fields']['userId'] ?? '') === $uid) {
            ma_fs_delete('artisans/' . $doc['id']);
        }
    }
    ma_fs_delete('users/' . $docId);
    // Compte Firebase Auth (suppression par l'utilisateur lui-meme).
    ma_http_json(
        'POST',
        'https://identitytoolkit.googleapis.com/v1/accounts:delete?key=' . rawurlencode(ma_web_api_key()),
        [],
        ['idToken' => (string) ($r1['idToken'] ?? '')]
    );
    ma_json_response(['ok' => true]);
}

ma_json_response(['ok' => false, 'error' => 'Action inconnue', 'code' => 'unknown_action'], 400);
