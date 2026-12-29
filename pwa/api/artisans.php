<?php
/**
 * GET api/artisans.php
 * Catalogue public des artisans (vraies données Firestore, filtrées
 * côté serveur : aucun champ sensible n'est exposé).
 */
require_once __DIR__ . '/firestore.php';

ma_require_method('GET');

// Avis publics d'un artisan : ?reviews=<artisanId>
if (!empty($_GET['reviews'])) {
    $missingR = ma_firestore_config_missing();
    if ($missingR !== []) {
        ma_config_missing_response($missingR);
    }
    $aid = trim((string) $_GET['reviews']);
    $avis = [];
    foreach (ma_fs_list('avis', 300) as $doc) {
        $f = $doc['fields'];
        if ((string) ($f['artisanId'] ?? '') !== $aid || empty($f['isVisible'])) {
            continue;
        }
        $avis[] = [
            'id' => $doc['id'],
            'note' => isset($f['note']) ? (float) $f['note'] : 0,
            'commentaire' => (string) ($f['commentaire'] ?? ''),
            'createdAt' => is_string($f['createdAt'] ?? null) ? $f['createdAt'] : '',
        ];
    }
    usort($avis, function ($x, $y) {
        return strcmp((string) $y['createdAt'], (string) $x['createdAt']);
    });
    header('Cache-Control: public, max-age=60');
    ma_json_response(['ok' => true, 'artisanId' => $aid, 'avis' => $avis]);
}

$missing = ma_firestore_config_missing();
if ($missing !== []) {
    ma_config_missing_response($missing);
}

$docs = ma_fs_list('artisans', 200);
if ($docs === []) {
    ma_json_response(['ok' => true, 'source' => 'firestore', 'count' => 0, 'artisans' => []]);
}

$out = [];
foreach ($docs as $doc) {
    $f = $doc['fields'];
    $status = (string) ($f['verificationStatus'] ?? '');
    // On ne publie que les artisans approuvés (si le statut existe).
    if ($status !== '' && $status !== 'approved') {
        continue;
    }
    $user = [];
    if (!empty($f['userId'])) {
        $user = ma_fs_get('users/' . (string) $f['userId']) ?? [];
    }
    $nom = trim((string) ($user['prenom'] ?? ($f['prenom'] ?? '')) . ' ' . (string) ($user['nom'] ?? ($f['nom'] ?? '')));
    if ($nom === '') {
        $nom = (string) ($f['nomComplet'] ?? 'Artisan');
    }
    $dispo = !empty($f['disponibilite']) && $status !== 'pending' && $status !== 'rejected';
    // Position publique de l'artisan (calcul de distance côté client).
    $lat = null;
    $lng = null;
    $pos = $f['position'] ?? null;
    if (is_array($pos)) {
        $latV = $pos['latitude'] ?? ($pos['lat'] ?? null);
        $lngV = $pos['longitude'] ?? ($pos['lng'] ?? null);
        if ($latV !== null && $lngV !== null && ((float) $latV !== 0.0 || (float) $lngV !== 0.0)) {
            $lat = (float) $latV;
            $lng = (float) $lngV;
        }
    }
    $out[] = [
        'id' => $doc['id'],
        'nom' => $nom,
        'metier' => (string) ($f['metier'] ?? ''),
        'categorie' => (string) ($f['metierCategorie'] ?? ''),
        'ville' => (string) ($f['ville'] ?? ''),
        'quartier' => (string) ($f['quartier'] ?? ''),
        'userId' => (string) ($f['userId'] ?? ''),
        'lat' => $lat,
        'lng' => $lng,
        'distanceKm' => null, // calculée côté client des que la position est connue
        'rayonKm' => isset($f['rayonAction']) ? (float) $f['rayonAction'] : null,
        'note' => isset($f['noteGlobale']) ? (float) $f['noteGlobale'] : 0,
        'avis' => (int) ($f['nombreAvis'] ?? 0),
        'commandes' => (int) ($f['nombreCommandes'] ?? 0),
        'experience' => (int) ($f['experience'] ?? 0),
        'dispo' => (bool) $dispo,
        'verifie' => !empty($f['isVerified']) || $status === 'approved',
        'certifs' => is_array($f['certifications'] ?? null) ? array_values((array) $f['certifications']) : [],
        'atelier' => (string) ($f['atelierAdresse'] ?? ''),
        'tel' => (string) ($user['telephone'] ?? ($f['telephone'] ?? '')),
        'photoUrl' => (string) ($user['photoUrl'] ?? ($f['photoUrl'] ?? '')),
        'desc' => (string) ($f['description'] ?? ''),
    ];
}

usort($out, function ($a, $b) {
    return $b['note'] <=> $a['note'];
});

header('Cache-Control: public, max-age=60');
ma_json_response(['ok' => true, 'source' => 'firestore', 'count' => count($out), 'artisans' => $out]);
