<?php
/**
 * GET api/fedapay-callback.php?id=…&commande_id=…
 * Point de retour FedaPay : revérifie la transaction côté serveur,
 * met à jour la commande si approuvée, puis redirige vers la PWA.
 * Le statut dans l'URL n'est jamais faire confiance : on interroge
 * toujours l'API FedaPay.
 */
require_once __DIR__ . '/fedapay.php';
require_once __DIR__ . '/firestore.php';

$transactionId = trim((string) ($_GET['id'] ?? ''));
$commandeId = trim((string) ($_GET['commande_id'] ?? ''));
$destination = ma_app_url() . '/';

if ($transactionId !== '' && ma_fedapay_missing() === []) {
    [$status, $tx] = ma_fedapay_retrieve($transactionId);
    if ($status >= 200 && $status < 300) {
        $txStatus = (string) ($tx['status'] ?? '');
        if ($commandeId !== '' && ma_firestore_config_missing() === []) {
            $order = ma_fs_get('commandes/' . $commandeId);
            if ($order !== null) {
                $amountOk = empty($order['montant']) || (int) round((float) $order['montant']) === (int) ($tx['amount'] ?? -1);
                if ($txStatus === 'approved' && $amountOk) {
                    ma_fs_patch('commandes/' . $commandeId, [
                        'paiementStatut' => 'bloque',
                        'fedapayTransactionId' => $transactionId,
                        'updatedAt' => ma_fs_now(),
                    ]);
                }
            }
        }
        $destination = ma_app_url() . '/#/commande/' . rawurlencode($commandeId) . '?payment=' . rawurlencode($txStatus);
    }
}

header('Location: ' . $destination, true, 302);
exit;
