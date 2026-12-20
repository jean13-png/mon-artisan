import 'package:flutter_test/flutter_test.dart';
import 'package:mon_artisan_app/core/utils/artisan_search_matcher.dart';

void main() {
  test('matches a requested trade within a more specific artisan trade', () {
    expect(
      matchesArtisanSearch(
        {'metier': 'Coiffeur homme', 'metierCategorie': 'Coiffure & Beauté'},
        metier: 'Coiffeur',
      ),
      isTrue,
    );
  });

  test('matches common wording for computer maintenance', () {
    expect(
      matchesArtisanSearch(
        {
          'metier': 'Maintenancier informatique (PC, laptops)',
          'metierCategorie': 'Électronique, Informatique & Réparation',
        },
        metier: 'maintenancier',
      ),
      isTrue,
    );
    expect(
      matchesArtisanSearch(
        {
          'metier': 'Technicien informatique',
          'metierCategorie': 'Électronique, Informatique & Réparation',
        },
        metier: 'réparateur d’ordinateur',
      ),
      isTrue,
    );
    expect(
      matchesArtisanSearch(
        {
          'metier': 'Technicien portable / smartphones',
          'metierCategorie': 'Électronique, Informatique & Réparation',
        },
        metier: 'ordinateur',
      ),
      isFalse,
    );
  });

  test('matches coiffure and telephone search synonyms', () {
    expect(
      matchesArtisanSearch(
        {
          'metier': 'Coiffeuse / Salon de coiffure femme',
          'metierCategorie': 'Coiffure & Beauté',
        },
        metier: 'coiffure',
      ),
      isTrue,
    );
    expect(
      matchesArtisanSearch(
        {
          'metier': 'Technicien portable / smartphones',
          'metierCategorie': 'Électronique, Informatique & Réparation',
        },
        metier: 'téléphone',
      ),
      isTrue,
    );
  });

  test('tolerates a one-letter typo in a known trade term', () {
    expect(
      matchesArtisanSearch(
        {'metier': 'Coiffeur homme', 'metierCategorie': 'Coiffure & Beauté'},
        metier: 'coifure',
      ),
      isTrue,
    );
  });

  test('searches profile descriptions without matching unrelated profiles', () {
    expect(
      matchesArtisanSearch(
        {
          'metier': 'Artisan',
          'metierCategorie': 'Autres Services Artisanaux',
          'description': 'Réparation et dépannage de téléphone portable',
        },
        metier: 'smartphone',
      ),
      isTrue,
    );
    expect(
      matchesArtisanSearch(
        {
          'metier': 'Mécanicien auto',
          'metierCategorie': 'Automobile & Mécanique',
          'description': 'Réparation et dépannage de véhicule',
        },
        metier: 'coiffure',
      ),
      isFalse,
    );
  });

  test('does not match another trade for the same search term', () {
    expect(
      matchesArtisanSearch(
        {
          'metier': 'Technicien portable / smartphones',
          'metierCategorie': 'Électronique, Informatique & Réparation',
        },
        metier: 'Coiffeur',
      ),
      isFalse,
    );
  });

  test('does not match a search against an empty stored trade', () {
    expect(
      matchesArtisanSearch(
        {'metier': '', 'metierCategorie': 'Autres Services Artisanaux'},
        metier: 'Coiffeur',
      ),
      isFalse,
    );
  });

  test('matches category searches without matching unrelated categories', () {
    expect(
      matchesArtisanSearch(
        {'metier': 'Coiffeur homme', 'metierCategorie': 'Coiffure & Beauté'},
        metier: 'Coiffure',
      ),
      isTrue,
    );
    expect(
      matchesArtisanSearch(
        {
          'metier': 'Technicien portable / smartphones',
          'metierCategorie': 'Électronique, Informatique & Réparation',
        },
        categorie: 'Coiffure & Beauté',
      ),
      isFalse,
    );
  });
}
