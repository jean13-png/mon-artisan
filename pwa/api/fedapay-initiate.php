<?php
/**
 * POST api/fedapay-initiate.php
 * Crée une transaction FedaPay (clé secrète côté serveur uniquement)
 * et retourne le lien de paiement sécurisé à ouvrir dans le navigateur.
 * JSON attendu : { montant, commandeId?, clientNom?, clientTelephone?, clientEmail? }
 */
require_once __DIR__ . '/fedapay.php';
require_once __DIR__ . '/firestore.php';

ma_require_method('POST');

$missing = ma_fedapay_missing();
if ($missing !== []) {
    ma_config_missing_response($missing);
}

$input = ma_json_input();
$commandeId = trim((string) ($input['commandeId'] ?? ''));
$amount = (int) round((float) ($input['montant'] ?? 0));
$order = null;

if ($commandeId !== '') {
    $missingFs = ma_firestore_config_missing();
    if ($missingFs !== []) {
        ma_config_missing_response($missingFs);
    }
    $order = ma_fs_get('commandes/' . $commandeId);
    if ($order !== null && !empty($order['montant'])) {
        // Le montant fait foi côté serveur (la commande), pas celui du client.
        $amount = (int) round((float) $order['montant']);
    }
}

if ($amount <= 0) {
    ma_json_response(['ok' => false, 'error' => 'Montant invalide', 'code' => 'invalid_amount'], 422);
}

$nomComplet = trim((string) ($input['clientNom'] ?? ($order['clientContactNom'] ?? 'Client Mon Artisan')));
$parts = preg_split('/\s+/', $nomComplet) ?: ['Client'];
$callback = ma_app_url() . '/api/fedapay-callback.php' . ($commandeId !== '' ? '?commande_id=' . rawurlencode($commandeId) : '');

$params = [
    'amount' => $amount,
    'description' => 'Mon Artisan - commande ref:' . ($commandeId !== '' ? $commandeId : 'web'),
    'callback_url' => $callback,
    'customer' => [
        'firstname' => $parts[0],
        'lastname' => $parts[1] ?? '',
        'email' => (string) ($input['clientEmail'] ?? ''),
        'phone' => (string) ($input['clientTelephone'] ?? ($order['clientContactTelephone'] ?? '')),
        'phone_country' => 'bj',
    ],
];

[$status, $res] = ma_fedapay_create_transaction($params);
if ($status < 200 || $status >= 300 || empty($res['id'])) {
    ma_json_response(['ok' => false, 'error' => 'Création de la transaction FedaPay échouée', 'code' => 'fedapay_create_failed', 'status' => $status], 502);
}

$transactionId = (string) $res['id'];
$paymentUrl = ma_fedapay_generate_url($transactionId);
if ($paymentUrl === null) {
    ma_json_response(['ok' => false, 'error' => 'Génération du lien de paiement échouée', 'code' => 'fedapay_token_failed'], 502);
}

if ($order !== null) {
    ma_fs_patch('commandes/' . $commandeId, [
        'fedapayTransactionId' => $transactionId,
        'updatedAt' => ma_fs_now(),
    ]);
}

$cfg = ma_fedapay_config();
ma_json_response([
    'ok' => true,
    'mode' => $cfg['mode'],
    'transactionId' => $transactionId,
    'paymentUrl' => $paymentUrl,
    'amount' => $amount,
]);
