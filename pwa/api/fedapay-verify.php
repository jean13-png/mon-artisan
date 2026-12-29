<?php
/**
 * POST ou GET api/fedapay-verify.php
 * Revérifie une transaction FedaPay auprès de l'API (source de vérité)
 * — jamais le statut reçu dans l'URL du callback.
 * Paramètres : transactionId (ou id), commandeId (optionnel).
 * Si la transaction est approuvée et qu'une commande est liée :
 * paiementStatut = « bloque » (séquestre, comme dans l'app Flutter).
 */
require_once __DIR__ . '/fedapay.php';
require_once __DIR__ . '/firestore.php';

$missing = ma_fedapay_missing();
if ($missing !== []) {
    ma_config_missing_response($missing);
}

$transactionId = '';
$commandeId = '';
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
    $input = ma_json_input();
    $transactionId = trim((string) ($input['transactionId'] ?? ($input['id'] ?? '')));
    $commandeId = trim((string) ($input['commandeId'] ?? ''));
} else {
    $transactionId = trim((string) ($_GET['id'] ?? ($_GET['transactionId'] ?? '')));
    $commandeId = trim((string) ($_GET['commande_id'] ?? ''));
}
if ($transactionId === '') {
    ma_json_response(['ok' => false, 'error' => 'transactionId manquant', 'code' => 'missing_transaction'], 422);
}

[$status, $tx] = ma_fedapay_retrieve($transactionId);
if ($status < 200 || $status >= 300) {
    ma_json_response(['ok' => false, 'error' => 'Transaction introuvable chez FedaPay', 'code' => 'fedapay_not_found', 'status' => $status], 502);
}

$txStatus = (string) ($tx['status'] ?? '');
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

$cfg = ma_fedapay_config();
ma_json_response([
    'ok' => true,
    'mode' => $cfg['mode'],
    'transactionId' => $transactionId,
    'status' => $txStatus,
    'amount' => isset($tx['amount']) ? (int) $tx['amount'] : null,
    'commandeUpdated' => $updated,
]);
