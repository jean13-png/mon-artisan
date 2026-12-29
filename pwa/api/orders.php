<?php
/**
 * api/orders.php — commandes de l'utilisateur connecté (session requise)
 *   GET  ?scope=client|artisan   -> mes commandes (client) ou recues (artisan)
 *   POST {action, id, ...}       -> transitions metier, memes regles que le natif :
 *     cancel                       (client)  en_attente/acceptee/en_cours -> annulee
 *     validate {note, commentaire} (client)  acceptee/en_cours/terminee -> validee + avis
 *     accept / refuse / start / finish (artisan)
 *     send-devis {montantDevis, messageDevis}          -> devis_envoye
 *     validate-diagnostic (artisan)                    -> diagnostic_valide
 *     send-devis-post-diagnostic {montantDevis, ...}   -> devis_post_diagnostic_envoye
 * Chaque transition notifie l'autre partie dans sa collection notifications.
 */
require_once __DIR__ . '/auth.php';

ma_auth_require_config();
[$uid, $email] = ma_auth_require();
[$docId, $profile] = ma_profile_of($uid, $email);
$artisanProfile = ma_artisan_profile_by_user($uid);
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

function ma_order_or_404(string $id): array
{
    $f = ma_fs_get('commandes/' . $id);
    if ($f === null) {
        ma_json_response(['ok' => false, 'error' => 'Commande introuvable', 'code' => 'order_not_found'], 404);
    }
    return [$id, $f];
}
function ma_forbidden(): void
{
    ma_json_response(['ok' => false, 'error' => 'Action non autorisée', 'code' => 'forbidden'], 403);
}
function ma_artisan_user_of(array $commande): string
{
    $aid = (string) ($commande['artisanId'] ?? '');
    $art = $aid !== '' ? ma_fs_get('artisans/' . $aid) : null;
    return (string) ($art['userId'] ?? $aid);
}
function ma_free_artisan(string $artisanDocId, string $commandeId): void
{
    $art = $artisanDocId !== '' ? ma_fs_get('artisans/' . $artisanDocId) : null;
    if ($art === null || (string) ($art['commandeEnCours'] ?? '') !== $commandeId) {
        return;
    }
    $quota = isset($art['prestationsRestantes']) ? (int) $art['prestationsRestantes'] : 10;
    $now = ma_fs_now();
    ma_fs_patch('artisans/' . $artisanDocId, [
        'disponibilite' => $quota > 0,
        'commandeEnCours' => null,
        'raisonIndisponibilite' => $quota > 0 ? null : 'quota_atteint',
        'dateFinIndisponibilite' => $now,
        'updatedAt' => $now,
    ]);
}
function ma_order_done(string $id): void
{
    $f = ma_fs_get('commandes/' . $id);
    ma_json_response(['ok' => true, 'commande' => ma_order_public($id, $f ?? [])]);
}
function ma_require_artisan(): array
{
    global $artisanProfile;
    if ($artisanProfile === null) {
        ma_forbidden();
    }
    return $artisanProfile;
}

if ($method === 'GET' && !empty($_GET['id'])) {
    [$oid, $cmdF] = ma_order_or_404(trim((string) $_GET['id']));
    $isMine = (string) ($cmdF['clientId'] ?? '') === $uid
        || ($artisanProfile !== null && (string) ($cmdF['artisanId'] ?? '') === $artisanProfile[0]);
    if (!$isMine) {
        ma_forbidden();
    }
    ma_json_response(['ok' => true, 'commande' => ma_order_public($oid, $cmdF, true)]);
}

if ($method === 'GET') {
    $scope = (string) ($_GET['scope'] ?? 'client');
    $out = [];
    foreach (ma_fs_list('commandes', 300) as $doc) {
        $f = $doc['fields'];
        $match = $scope === 'artisan'
            ? ($artisanProfile !== null && (string) ($f['artisanId'] ?? '') === $artisanProfile[0])
            : ((string) ($f['clientId'] ?? '') === $uid);
        if ($match) {
            $out[] = ma_order_public($doc['id'], $f);
        }
    }
    usort($out, function ($a, $b) {
        return strcmp((string) $b['createdAt'], (string) $a['createdAt']);
    });
    ma_json_response(['ok' => true, 'scope' => $scope, 'commandes' => $out]);
}

if ($method !== 'POST') {
    ma_json_response(['ok' => false, 'error' => 'Méthode non autorisée', 'code' => 'method_not_allowed'], 405);
}

$input = ma_json_input();
$action = trim((string) ($input['action'] ?? ''));
$id = trim((string) ($input['id'] ?? ($input['commandeId'] ?? '')));
if ($id === '') {
    ma_json_response(['ok' => false, 'error' => 'Commande manquante', 'code' => 'validation'], 422);
}
[$oid, $cmd] = ma_order_or_404($id);
$statut = (string) ($cmd['statut'] ?? '');
$clientId = (string) ($cmd['clientId'] ?? '');
$now = ma_fs_now();

if ($action === 'cancel') {
    if ($clientId !== $uid) ma_forbidden();
    if (!in_array($statut, ['en_attente', 'acceptee', 'en_cours'], true)) {
        ma_json_response(['ok' => false, 'error' => 'Cette commande ne peut plus être annulée', 'code' => 'invalid_transition'], 422);
    }
    ma_fs_patch('commandes/' . $oid, ['statut' => 'annulee', 'updatedAt' => $now]);
    ma_free_artisan((string) ($cmd['artisanId'] ?? ''), $oid);
    ma_notify(ma_artisan_user_of($cmd), 'Commande annulée', 'Le client a annulé la commande.', 'commande_annulee', ['commandeId' => $oid]);
    ma_order_done($oid);
}

if ($action === 'validate') {
    if ($clientId !== $uid) ma_forbidden();
    $note = isset($input['note']) ? (float) $input['note'] : null;
    $commentaire = trim((string) ($input['commentaire'] ?? ''));
    if ($note !== null && ($note < 1 || $note > 5)) {
        ma_json_response(['ok' => false, 'error' => 'Choisissez une note entre 1 et 5', 'code' => 'validation'], 422);
    }
    $isFirst = $statut !== 'validee';
    if ($isFirst && !in_array($statut, ['acceptee', 'en_cours', 'terminee'], true)) {
        ma_json_response(['ok' => false, 'error' => 'La commande doit être acceptée avant validation', 'code' => 'invalid_transition'], 422);
    }
    $avisExists = ma_fs_get('avis/' . $oid) !== null;
    if (!$isFirst && $avisExists) {
        ma_json_response(['ok' => false, 'error' => 'Cette prestation a déjà été notée', 'code' => 'already_rated'], 409);
    }
    $artisanDocId = (string) ($cmd['artisanId'] ?? '');
    $artisan = ma_fs_get('artisans/' . $artisanDocId);
    if ($artisan === null) {
        ma_json_response(['ok' => false, 'error' => 'Profil artisan introuvable', 'code' => 'artisan_not_found'], 404);
    }
    $quota = isset($artisan['prestationsRestantes']) ? (int) $artisan['prestationsRestantes'] : 10;
    if ($isFirst && $quota <= 0) {
        ma_json_response(['ok' => false, 'error' => 'Quota artisan invalide; contactez le support', 'code' => 'quota_invalid'], 422);
    }
    $patch = ['updatedAt' => $now];
    if ($isFirst) {
        $patch['statut'] = 'validee';
        $patch['paiementStatut'] = 'non_requis';
        $patch['dateValidationClient'] = $now;
        $patch['completedAt'] = $now;
    }
    if ($note !== null) {
        $patch['noteArtisan'] = $note;
        $patch['commentaireClient'] = $commentaire;
    }
    ma_fs_patch('commandes/' . $oid, $patch);
    if ($note !== null) {
        ma_fs_set('avis/' . $oid, [
            'commandeId' => $oid,
            'artisanId' => $artisanDocId,
            'clientId' => $uid,
            'note' => $note,
            'commentaire' => $commentaire,
            'isVisible' => true,
            'createdAt' => $now,
        ]);
    }
    $artPatch = ['updatedAt' => $now];
    if ($note !== null) {
        $nb = isset($artisan['nombreAvis']) ? (int) $artisan['nombreAvis'] : 0;
        $old = isset($artisan['noteGlobale']) ? (float) $artisan['noteGlobale'] : 0.0;
        $artPatch['nombreAvis'] = $nb + 1;
        $artPatch['noteGlobale'] = (($old * $nb) + $note) / ($nb + 1);
        $artPatch['lastReviewCommandeId'] = $oid;
    }
    if ($isFirst) {
        $quotaRestant = $quota - 1;
        $artPatch['prestationsRestantes'] = $quotaRestant;
        $artPatch['nombreCommandes'] = (isset($artisan['nombreCommandes']) ? (int) $artisan['nombreCommandes'] : 0) + 1;
        $artPatch['disponibilite'] = $quotaRestant > 0;
        $artPatch['commandeEnCours'] = null;
        $artPatch['raisonIndisponibilite'] = $quotaRestant > 0 ? null : 'quota_atteint';
        $artPatch['dateFinIndisponibilite'] = $now;
    }
    ma_fs_patch('artisans/' . $artisanDocId, $artPatch);
    if ($isFirst) {
        $restant = isset($artPatch['prestationsRestantes']) ? (int) $artPatch['prestationsRestantes'] : $quota;
        ma_notify(ma_artisan_user_of($cmd), 'Prestation validée',
            $restant > 0 ? 'Le client a terminé la prestation. Il vous reste ' . $restant . ' prestation(s).' : 'Quota atteint.',
            'prestation_validee', ['commandeId' => $oid, 'prestationsRestantes' => $restant]);
    }
    ma_order_done($oid);
}

if ($action === 'accept') {
    [$artId, $art] = ma_require_artisan();
    if ((string) ($cmd['artisanId'] ?? '') !== $artId) ma_forbidden();
    if ($statut !== 'en_attente') {
        ma_json_response(['ok' => false, 'error' => 'Cette commande ne peut plus être acceptée', 'code' => 'invalid_transition'], 422);
    }
    $quota = isset($art['prestationsRestantes']) ? (int) $art['prestationsRestantes'] : 10;
    if ($quota <= 0) {
        ma_json_response(['ok' => false, 'error' => 'Votre quota est épuisé', 'code' => 'quota_exhausted'], 422);
    }
    if (empty($art['disponibilite']) || !empty($art['commandeEnCours'])) {
        ma_json_response(['ok' => false, 'error' => 'Vous avez déjà une intervention en cours', 'code' => 'artisan_busy'], 422);
    }
    ma_fs_patch('commandes/' . $oid, ['statut' => 'acceptee', 'acceptedAt' => $now, 'updatedAt' => $now]);
    ma_fs_patch('artisans/' . $artId, [
        'disponibilite' => false,
        'commandeEnCours' => $oid,
        'raisonIndisponibilite' => 'commande_en_cours',
        'dateDebutIndisponibilite' => $now,
        'prestationsRestantes' => $quota,
        'updatedAt' => $now,
    ]);
    ma_notify($clientId, 'Commande acceptée', 'Votre commande a été acceptée par l’artisan', 'commande_acceptee',
        ['commandeId' => $oid, 'metier' => (string) ($cmd['metier'] ?? '')]);
    ma_order_done($oid);
}

if ($action === 'refuse') {
    [$artId, $art] = ma_require_artisan();
    if ((string) ($cmd['artisanId'] ?? '') !== $artId) ma_forbidden();
    if ($statut !== 'en_attente') {
        ma_json_response(['ok' => false, 'error' => 'Cette demande ne peut plus être refusée', 'code' => 'invalid_transition'], 422);
    }
    ma_fs_patch('commandes/' . $oid, [
        'statut' => 'refusee',
        'motifRefus' => trim((string) ($input['raison'] ?? '')),
        'updatedAt' => $now,
    ]);
    ma_notify($clientId, 'Commande refusée', 'L’artisan n’est pas disponible pour votre demande.', 'commande_refusee', ['commandeId' => $oid]);
    ma_order_done($oid);
}

if ($action === 'start') {
    [$artId, $art] = ma_require_artisan();
    if ((string) ($cmd['artisanId'] ?? '') !== $artId) ma_forbidden();
    if ($statut !== 'acceptee') {
        ma_json_response(['ok' => false, 'error' => 'Commande non acceptée', 'code' => 'invalid_transition'], 422);
    }
    ma_fs_patch('commandes/' . $oid, ['statut' => 'en_cours', 'startedAt' => $now, 'updatedAt' => $now]);
    ma_notify($clientId, 'Intervention en cours', 'L’artisan a démarré l’intervention.', 'commande_en_cours', ['commandeId' => $oid]);
    ma_order_done($oid);
}

if ($action === 'finish') {
    [$artId, $art] = ma_require_artisan();
    if ((string) ($cmd['artisanId'] ?? '') !== $artId) ma_forbidden();
    if (!in_array($statut, ['acceptee', 'en_cours'], true)) {
        ma_json_response(['ok' => false, 'error' => 'Cette commande ne peut pas être terminée', 'code' => 'invalid_transition'], 422);
    }
    ma_fs_patch('commandes/' . $oid, ['statut' => 'terminee', 'completedAt' => $now, 'updatedAt' => $now]);
    ma_free_artisan($artId, $oid);
    ma_notify($clientId, 'Prestation terminée', 'L’artisan a terminé votre prestation. N’oubliez pas de le noter !', 'commande_terminee', ['commandeId' => $oid]);
    ma_order_done($oid);
}

if ($action === 'send-devis') {
    [$artId, $art] = ma_require_artisan();
    if ((string) ($cmd['artisanId'] ?? '') !== $artId) ma_forbidden();
    if ($statut === 'devis_envoye' || isset($cmd['montantDevis'])) {
        ma_order_done($oid); // idempotent comme le natif
    }
    $montantDevis = isset($input['montantDevis']) ? (float) $input['montantDevis'] : 0.0;
    if ($montantDevis <= 0) {
        ma_json_response(['ok' => false, 'error' => 'Montant du devis invalide', 'code' => 'validation'], 422);
    }
    $commission = round($montantDevis * 0.10, 2);
    ma_fs_patch('commandes/' . $oid, [
        'montantDevis' => $montantDevis,
        'messageDevis' => trim((string) ($input['messageDevis'] ?? '')),
        'distanceKm' => isset($input['distanceKm']) ? (float) $input['distanceKm'] : null,
        'dateDevis' => $now,
        'statut' => 'devis_envoye',
        'commission' => $commission,
        'montantArtisan' => round($montantDevis - $commission, 2),
        'updatedAt' => $now,
    ]);
    ma_notify($clientId, 'Devis reçu !', 'L’artisan vous a envoyé un devis de ' . number_format($montantDevis, 0, ',', ' ') . ' FCFA', 'devis_recu',
        ['commandeId' => $oid, 'montantDevis' => $montantDevis]);
    ma_order_done($oid);
}

if ($action === 'validate-diagnostic') {
    [$artId, $art] = ma_require_artisan();
    if ((string) ($cmd['artisanId'] ?? '') !== $artId) ma_forbidden();
    if (!empty($cmd['diagnosticValideArtisan'])) {
        ma_order_done($oid);
    }
    ma_fs_patch('commandes/' . $oid, [
        'diagnosticValideArtisan' => true,
        'dateDiagnosticValide' => $now,
        'statut' => 'diagnostic_valide',
        'updatedAt' => $now,
    ]);
    ma_notify($clientId, 'Diagnostic effectué', 'L’artisan est arrivé et a effectué le diagnostic. Un devis vous sera envoyé prochainement.', 'diagnostic_valide', ['commandeId' => $oid]);
    ma_order_done($oid);
}

if ($action === 'send-devis-post-diagnostic') {
    [$artId, $art] = ma_require_artisan();
    if ((string) ($cmd['artisanId'] ?? '') !== $artId) ma_forbidden();
    if ($statut !== 'diagnostic_valide') {
        ma_json_response(['ok' => false, 'error' => 'Diagnostic non validé', 'code' => 'invalid_transition'], 422);
    }
    $montantDevis = isset($input['montantDevis']) ? (float) $input['montantDevis'] : 0.0;
    if ($montantDevis <= 0) {
        ma_json_response(['ok' => false, 'error' => 'Montant du devis invalide', 'code' => 'validation'], 422);
    }
    $commissionDevis = round($montantDevis * 0.10, 2);
    $diag = isset($cmd['montantDiagnostic']) ? (float) $cmd['montantDiagnostic'] : 0.0;
    ma_fs_patch('commandes/' . $oid, [
        'montantDevis' => $montantDevis,
        'descriptionProbleme' => trim((string) ($input['descriptionProbleme'] ?? '')),
        'justificationMontant' => trim((string) ($input['justificationMontant'] ?? '')),
        'statut' => 'devis_post_diagnostic_envoye',
        'montant' => $diag + $montantDevis,
        'commission' => (isset($cmd['commission']) ? (float) $cmd['commission'] : 0.0) + $commissionDevis,
        'montantArtisan' => (isset($cmd['montantArtisan']) ? (float) $cmd['montantArtisan'] : 0.0) + round($montantDevis - $commissionDevis, 2),
        'dateDevis' => $now,
        'updatedAt' => $now,
    ]);
    ma_notify($clientId, 'Devis reçu !', 'L’artisan vous a envoyé un devis de ' . number_format($montantDevis, 0, ',', ' ') . ' FCFA après diagnostic.', 'devis_post_diagnostic', ['commandeId' => $oid, 'montantDevis' => $montantDevis]);
    ma_order_done($oid);
}

ma_json_response(['ok' => false, 'error' => 'Action inconnue', 'code' => 'unknown_action'], 400);
