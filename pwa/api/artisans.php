<?php
/**
 * GET api/artisans.php
 * Catalogue public des artisans (vraies données Firestore, filtrées
 * côté serveur : aucun champ sensible n'est exposé).
 */
require_once __DIR__ . '/firestore.php';

ma_require_method('GET');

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
    $out[] = [
        'id' => $doc['id'],
        'nom' => $nom,
        'metier' => (string) ($f['metier'] ?? ''),
        'categorie' => (string) ($f['metierCategorie'] ?? ''),
        'ville' => (string) ($f['ville'] ?? ''),
        'quartier' => (string) ($f['quartier'] ?? ''),
        'distanceKm' => null, // calculée côté client quand la géolocalisation sera active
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
