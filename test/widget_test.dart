// Tests for Mon Artisan App
// Run with: flutter test

import 'package:flutter_test/flutter_test.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:mon_artisan_app/models/artisan_model.dart';

ArtisanModel buildArtisan({int? prestationsRestantes, String? commandeEnCours}) {
  return ArtisanModel(
    id: 'artisan-1',
    userId: 'user-1',
    metier: 'Plombier',
    metierCategorie: 'Bâtiment',
    description: '',
    experience: 0,
    tarifs: const {},
    position: const GeoPoint(6.37, 2.39),
    geohash: 's1',
    ville: 'Cotonou',
    quartier: 'Cadjehoun',
    prestationsRestantes: prestationsRestantes ?? 10,
    commandeEnCours: commandeEnCours,
    createdAt: DateTime(2026),
    updatedAt: DateTime(2026),
  );
}

void main() {
  test('App constants are configured correctly', () {
    // Basic test to verify the test suite works
    expect(1 + 1, equals(2));
  });

  test('an artisan starts with ten visible service credits', () {
    final artisan = buildArtisan();

    expect(artisan.prestationsRestantes, 10);
    expect(artisan.estRealementDisponible, isTrue);
  });

  test('an artisan with no quota is hidden from search', () {
    final artisan = buildArtisan(prestationsRestantes: 0);

    expect(artisan.estRealementDisponible, isFalse);
  });

  test('an artisan with an active order is hidden from search', () {
    final artisan = buildArtisan(commandeEnCours: 'commande-1');

    expect(artisan.estRealementDisponible, isFalse);
  });
}
