<?php
/**
 * POST api/commandes.php
 * Crée une vraie commande dans Firestore (collection « commandes »,
 * même schéma que l'app Flutter) à partir du formulaire web.
 * JSON attendu : artisanId, titre, description, ville, quartier,
 * adresse?, dateIntervention (AAAA-MM-JJ), heureIntervention,
 * typeCommande?, montant?, clientNom, clientTelephone.
 * Le compte Firebase complet (connexion via jeton) viendra ensuite ;
 * en attendant, le client est identifié par son téléphone saisi.
 */
require_once __DIR__ . '/firestore.php';

ma_require_method('POST');

$missing = ma_firestore_config_missing();
if ($missing !== []) {
    ma_config_missing_response($missing);
}

$input = ma_json_input();

// Champ piège anti-robots : doit rester vide.
if (!empty($input['website'])) {
    ma_json_response(['ok' => false, 'error' => 'Requête refusée'], 400);
}

$artisanId = trim((string) ($input['artisanId'] ?? ''));
$titre = trim((string) ($input['titre'] ?? ''));
$description = trim((string) ($input['description'] ?? ''));
$ville = trim((string) ($input['ville'] ?? ''));
$quartier = trim((string) ($input['quartier'] ?? ''));
$adresse = trim((string) ($input['adresse'] ?? ''));
$dateStr = trim((string) ($input['dateIntervention'] ?? ''));
$heure = trim((string) ($input['heureIntervention'] ?? '08:00'));
$type = (string) ($input['typeCommande'] ?? 'panne_connue');
$montant = isset($input['montant']) ? (float) $input['montant'] : 0.0;
$clientNom = trim((string) ($input['clientNom'] ?? ''));
$clientTel = trim((string) ($input['clientTelephone'] ?? ''));

$errors = [];
if ($artisanId === '') $errors[] = 'artisanId manquant';
if (mb_strlen($titre) < 4) $errors[] = 'Titre trop court';
if (mb_strlen($description) < 10) $errors[] = 'Description trop courte (10 caractères minimum)';
if ($ville === '') $errors[] = 'Ville manquante';
if ($quartier === '') $errors[] = 'Quartier manquant';
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateStr)) $errors[] = 'Date invalide';
if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $heure)) $errors[] = 'Heure invalide';
if (mb_strlen($clientNom) < 2) $errors[] = 'Nom du client manquant';
if (strlen(preg_replace('/\D+/', '', $clientTel)) < 8) $errors[] = 'Numéro de téléphone invalide';
if ($montant < 0 || $montant > 100000000) $errors[] = 'Montant invalide';
if ($errors !== []) {
    ma_json_response(['ok' => false, 'error' => implode(' ; ', $errors), 'code' => 'validation'], 422);
}

$artisan = ma_fs_get('artisans/' . $artisanId);
if ($artisan === null) {
    ma_json_response(['ok' => false, 'error' => 'Artisan introuvable', 'code' => 'artisan_not_found'], 404);
}

try {
    $dt = new DateTimeImmutable($dateStr . ' ' . $heure, new DateTimeZone('Africa/Porto-Novo'));
    $dateIntervention = ['timestampValue' => $dt->format(DATE_RFC3339)];
} catch (Exception $e) {
    $dateIntervention = ma_fs_now();
}

$commission = $montant > 0 ? round($montant * 0.10, 2) : 0.0;
$now = ma_fs_now();
$data = [
    'clientId' => 'web-' . substr(hash('sha256', $clientTel), 0, 16),
    'artisanId' => $artisanId,
    'clientContactNom' => $clientNom,
    'clientContactTelephone' => $clientTel,
    'metier' => (string) ($artisan['metier'] ?? ''),
    'typeCommande' => $type === 'diagnostic_requis' ? 'diagnostic_requis' : 'panne_connue',
    'titre' => $titre,
    'description' => $description,
    'adresse' => $adresse,
    'position' => $artisan['position'] ?? ['lat' => 0.0, 'lng' => 0.0],
    'ville' => $ville,
    'quartier' => $quartier,
    'dateIntervention' => $dateIntervention,
    'heureIntervention' => $heure,
    'statut' => 'en_attente',
    'montant' => $montant,
    'commission' => $commission,
    'montantArtisan' => $montant > 0 ? round($montant - $commission, 2) : 0.0,
    'paiementStatut' => 'en_attente',
    'photos' => [],
    'clientPositionPartagee' => false,
    'diagnosticValideArtisan' => false,
    'source' => 'pwa_infinityfree',
    'createdAt' => $now,
    'updatedAt' => $now,
];

[$id, $raw] = ma_fs_create('commandes', $data);
if ($id === '') {
    ma_json_response(['ok' => false, 'error' => 'Échec de création de la commande', 'code' => 'firestore_error', 'detail' => $raw['error'] ?? null], 502);
}

$order = $data;
$order['id'] = $id;
$order['date'] = $dateStr;
$order['dateIntervention'] = ['timestampValue' => $dateIntervention['timestampValue']];
$order['createdAt'] = now_iso();
ma_json_response(['ok' => true, 'order' => $order], 201);

function now_iso(): string
{
    return gmdate('c');
}
