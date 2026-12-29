<?php
/**
 * POST api/commandes.php — création d'une vraie commande (session requise)
 * JSON : artisanId, titre, description, ville, quartier, adresse?,
 *        dateIntervention (AAAA-MM-JJ), heureIntervention, typeCommande?,
 *        montant?, position?{lat,lng}, photos?[dataURL...] (max 3, compressées client)
 * Le client est identifié par son compte Firebase (clientId = uid, comme
 * le natif). L'artisan reçoit une notification « nouvelle_commande ».
 * Schéma aligné sur CommandeModel.toFirestore de l'app Flutter.
 */
require_once __DIR__ . '/auth.php';

ma_require_method('POST');
ma_auth_require_config();
[$uid, $email] = ma_auth_require();
[$docId, $profile] = ma_profile_of($uid, $email);
if ($profile === null) {
    $profile = [];
}

$input = ma_json_input();
if (!empty($input['website'])) {
    ma_json_response(['ok' => false, 'error' => 'Requête refusée'], 400);
}

$artisanId = trim((string) ($input['artisanId'] ?? ''));
$titre = trim((string) ($input['titre'] ?? ''));
$description = trim((string) ($input['description'] ?? ''));
$ville = trim((string) ($input['ville'] ?? ($profile['ville'] ?? '')));
$quartier = trim((string) ($input['quartier'] ?? ($profile['quartier'] ?? '')));
$adresse = trim((string) ($input['adresse'] ?? ''));
$dateStr = trim((string) ($input['dateIntervention'] ?? ''));
$heure = trim((string) ($input['heureIntervention'] ?? '08:00'));
if ($heure === '') {
    $heure = '08:00';
}
$type = (string) ($input['typeCommande'] ?? 'panne_connue');
$montant = isset($input['montant']) ? (float) $input['montant'] : 0.0;
// Client connecté d'abord, valeurs du formulaire en repli.
$clientNom = trim((string) ($profile['prenom'] ?? '') . ' ' . ($profile['nom'] ?? ''));
if ($clientNom === '') {
    $clientNom = trim((string) ($input['clientNom'] ?? ''));
}
$clientTel = trim((string) ($profile['telephone'] ?? ''));
if ($clientTel === '') {
    $clientTel = trim((string) ($input['clientTelephone'] ?? ''));
}

// Photos : data URLs d'images compressées côté client (max 3).
$photos = [];
$photosSize = 0;
if (isset($input['photos']) && is_array($input['photos'])) {
    foreach ($input['photos'] as $ph) {
        if (!is_string($ph) || strpos($ph, 'data:image/') !== 0) {
            continue;
        }
        if (strlen($ph) > 180000) {
            ma_json_response(['ok' => false, 'error' => 'Une photo est trop lourde. Réessayez avec une image plus légère.', 'code' => 'validation'], 422);
        }
        $photos[] = $ph;
        $photosSize += strlen($ph);
    }
}
if (count($photos) > 3) {
    $photos = array_slice($photos, 0, 3);
}
if ($photosSize > 520000) {
    ma_json_response(['ok' => false, 'error' => 'Photos trop lourdes. Réessayez avec des images plus légères.', 'code' => 'validation'], 422);
}

$errors = [];
if ($artisanId === '') $errors[] = 'artisanId manquant';
if (mb_strlen($titre) < 4) $errors[] = 'Titre trop court';
if (mb_strlen($description) < 10) $errors[] = 'Description trop courte (10 caractères minimum)';
if ($ville === '') $errors[] = 'Ville manquante';
if ($quartier === '') $errors[] = 'Quartier manquant';
if ($dateStr === '') {
    $dateStr = (new DateTimeImmutable('now', new DateTimeZone('Africa/Porto-Novo')))->format('Y-m-d');
}
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateStr)) $errors[] = 'Date invalide';
if ($heure === '') $heure = '09:00';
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
$artisanStatus = (string) ($artisan['verificationStatus'] ?? '');
if ($artisanStatus !== '' && $artisanStatus !== 'approved') {
    ma_json_response(['ok' => false, 'error' => 'Cet artisan n’est pas encore vérifié', 'code' => 'artisan_not_verified'], 403);
}

try {
    $dt = new DateTimeImmutable($dateStr . ' ' . $heure, new DateTimeZone('Africa/Porto-Novo'));
    $dateIntervention = ['timestampValue' => $dt->format(DATE_RFC3339)];
} catch (Exception $e) {
    $dateIntervention = ma_fs_now();
}

// Position : GPS de la demande, sinon position du profil, sinon 0,0.
$geo = null;
$posIn = $input['position'] ?? null;
if (is_array($posIn) && isset($posIn['lat'], $posIn['lng']) && is_numeric($posIn['lat']) && is_numeric($posIn['lng'])) {
    $geo = ma_geopoint_value($posIn['lat'], $posIn['lng']);
} else {
    $pp = ma_user_position($profile);
    if ($pp['lat'] !== null) {
        $geo = ma_geopoint_value($pp['lat'], $pp['lng']);
    }
}
if ($geo === null) {
    $geo = ma_geopoint_value(0, 0);
}

$commission = $montant > 0 ? round($montant * 0.10, 2) : 0.0;
$now = ma_fs_now();
$isDiagnostic = $type === 'diagnostic_requis';
$data = [
    'clientId' => $uid,
    'artisanId' => $artisanId,
    'clientContactNom' => $clientNom,
    'clientContactTelephone' => $clientTel,
    'clientContactPhotoUrl' => (string) ($profile['photoUrl'] ?? ''),
    'metier' => (string) ($artisan['metier'] ?? ''),
    'typeCommande' => $isDiagnostic ? 'diagnostic_requis' : 'panne_connue',
    'titre' => $titre,
    'description' => $description,
    'adresse' => $adresse,
    'position' => $geo,
    'ville' => $ville,
    'quartier' => $quartier,
    'dateIntervention' => $dateIntervention,
    'heureIntervention' => $heure,
    'statut' => $isDiagnostic ? 'diagnostic_demande' : 'en_attente',
    'montant' => $montant,
    'montantDevis' => null,
    'fraisDeplacement' => null,
    'montantDiagnostic' => null,
    'fraisDeplacementPayes' => false,
    'commission' => $commission,
    'montantArtisan' => $montant > 0 ? round($montant - $commission, 2) : 0.0,
    'paiementStatut' => 'en_attente',
    'photos' => $photos,
    'clientPositionPartagee' => $posIn !== null,
    'diagnosticValideArtisan' => false,
    'source' => 'pwa',
    'createdAt' => $now,
    'updatedAt' => $now,
];

[$id, $raw] = ma_fs_create('commandes', $data);
if ($id === '') {
    ma_json_response(['ok' => false, 'error' => 'Échec de création de la commande', 'code' => 'firestore_error'], 502);
}

// Notification destinataire (compte de l'artisan).
$artisanUser = (string) ($artisan['userId'] ?? $artisanId);
ma_notify($artisanUser, 'Nouvelle commande !',
    'Vous avez reçu une nouvelle commande pour ' . (string) ($artisan['metier'] ?? ''),
    'nouvelle_commande', ['commandeId' => $id, 'metier' => (string) ($artisan['metier'] ?? ''), 'montant' => $montant]);

ma_json_response([
    'ok' => true,
    'commandeId' => $id,
    'order' => ma_order_public($id, $data, true),
], 201);
