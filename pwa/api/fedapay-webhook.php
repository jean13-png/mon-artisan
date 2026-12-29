<?php
/**
 * POST api/fedapay-webhook.php
 * Réception des webhooks FedaPay. Vérifie la signature
 * X-FEDAPAY-SIGNATURE (HMAC-SHA256, secret du point de terminaison),
 * puis revérifie toujours la transaction via l'API avant d'agir.
 * Configurez cette URL dans le dashboard FedaPay (mode test, puis live).
 */
require_once __DIR__ . '/fedapay.php';
require_once __DIR__ . '/firestore.php';

ma_require_method('POST');

$raw = (string) file_get_contents('php://input');
$payload = json_decode($raw, true);
if (!is_array($payload)) {
    ma_json_response(['ok' => false, 'error' => 'Payload invalide'], 400);
}

$cfg = ma_fedapay_config();
$signature = $_SERVER['HTTP_X_FEDAPAY_SIGNATURE'] ?? null;
if ($cfg['webhook_secret'] !== '') {
    if (!ma_fedapay_verify_signature($raw, is_string($signature) ? $signature : null, $cfg['webhook_secret'])) {
        ma_json_response(['ok' => false, 'error' => 'Signature invalide'], 400);
    }
} elseif ($cfg['secret'] === '') {
    ma_config_missing_response(ma_fedapay_missing());
}

// Transaction réelle relue via l'API (source de vérité).
$eventTx = ma_fedapay_extract_transaction($payload);
$transactionId = (string) ($eventTx['id'] ?? '');
if ($transactionId === '') {
    ma_json_response(['ok' => true, 'ignored' => 'no_transaction_id']);
}

[$status, $tx] = ma_fedapay_retrieve($transactionId);
if ($status < 200 || $status >= 300) {
    ma_json_response(['ok' => false, 'error' => 'Transaction introuvable'], 502);
}
$txStatus = (string) ($tx['status'] ?? '');

// Retrouver la commande liée : ref:<id> dans la description créée par initiate.
$commandeId = '';
if (preg_match('/ref:([A-Za-z0-9_-]{6,})/', (string) ($tx['description'] ?? ''), $m)) {
    $commandeId = $m[1];
}

$updated = false;
if ($commandeId !== '' && ma_firestore_config_missing() === []) {
    $order = ma_fs_get('commandes/' . $commandeId);
    if ($order !== null) {
        $amountOk = empty($order['montant']) || (int) round((float) $order['montant']) === (int) ($tx['amount'] ?? -1);
        if ($txStatus === 'approved' && $amountOk) {
            $updated = ma_fs_patch('commandes/' . $commandeId, [
                'paiementStatut' => 'bloque',
                'fedapayTransactionId' => $transactionId,
                'updatedAt' => ma_fs_now(),
            ]);
        } elseif ($txStatus === 'refunded') {
            $updated = ma_fs_patch('commandes/' . $commandeId, [
                'paiementStatut' => 'rembourse',
                'fedapayTransactionId' => $transactionId,
                'updatedAt' => ma_fs_now(),
            ]);
        }
    }
}

ma_json_response(['ok' => true, 'transactionId' => $transactionId, 'status' => $txStatus, 'commandeUpdated' => $updated]);
