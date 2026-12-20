const List<List<String>> _synonymGroups = [
  [
    'maintenancier',
    'maintenance informatique',
    'maintenancier informatique',
    'technicien informatique',
    'reparateur ordinateur',
    'reparation ordinateur',
    'depannage ordinateur',
    'ordinateur',
    'pc',
    'laptop',
    'informatique',
  ],
  [
    'telephone',
    'telephone portable',
    'reparateur telephone',
    'reparation telephone',
    'technicien portable',
    'smartphone',
    'mobile',
    'portable',
    'cellulaire',
  ],
  [
    'coiffure',
    'coiffeur',
    'coiffeuse',
    'salon de coiffure',
    'barbier',
    'barbiere',
    'tresseuse',
    'natteuse',
  ],
];

String _normalizeSearchTerm(String value) {
  final withoutAccents = value
      .toLowerCase()
      .replaceAll(RegExp(r'[àáâäãå]'), 'a')
      .replaceAll(RegExp(r'[èéêë]'), 'e')
      .replaceAll(RegExp(r'[ìíîï]'), 'i')
      .replaceAll(RegExp(r'[òóôöõ]'), 'o')
      .replaceAll(RegExp(r'[ùúûü]'), 'u')
      .replaceAll('ç', 'c')
      .replaceAll('œ', 'oe')
      .replaceAll('æ', 'ae');
  return withoutAccents
      .replaceAll(RegExp(r'[^a-z0-9]+'), ' ')
      .trim()
      .replaceAll(RegExp(r'\s+'), ' ')
      .split(' ')
      .map((word) => word.length > 3 && word.endsWith('s')
          ? word.substring(0, word.length - 1)
          : word)
      .join(' ');
}

final List<List<String>> _normalizedSynonymGroups = _synonymGroups
    .map((group) => group.map(_normalizeSearchTerm).toList(growable: false))
    .toList(growable: false);

String _profileText(dynamic value) {
  if (value is Iterable) {
    return value.map((item) => item?.toString() ?? '').join(' ');
  }
  if (value is Map) {
    return value.values.map((item) => item?.toString() ?? '').join(' ');
  }
  return value?.toString() ?? '';
}

bool _containsPhrase(String text, String phrase) {
  if (text.isEmpty || phrase.isEmpty) return false;
  return ' $text '.contains(' $phrase ');
}

int _editDistance(String left, String right) {
  final previous = List<int>.generate(right.length + 1, (i) => i);
  for (var i = 1; i <= left.length; i++) {
    var diagonal = previous[0];
    previous[0] = i;
    for (var j = 1; j <= right.length; j++) {
      final above = previous[j];
      final substitutionCost = left[i - 1] == right[j - 1] ? 0 : 1;
      previous[j] = [
        previous[j] + 1,
        previous[j - 1] + 1,
        diagonal + substitutionCost,
      ].reduce((a, b) => a < b ? a : b);
      diagonal = above;
    }
  }
  return previous[right.length];
}

bool _hasSmallTypo(String query, String candidate) {
  final queryWords = query.split(' ').where((word) => word.length >= 5);
  final candidateWords = candidate.split(' ').where((word) => word.length >= 5);
  for (final queryWord in queryWords) {
    for (final candidateWord in candidateWords) {
      if ((queryWord.length - candidateWord.length).abs() <= 1 &&
          _editDistance(queryWord, candidateWord) == 1) {
        return true;
      }
    }
  }
  return false;
}

List<String> _expandedTerms(String query) {
  final terms = <String>{query};
  final queryWords = query.split(' ').where((word) => word.length >= 4);
  for (final normalizedGroup in _normalizedSynonymGroups) {
    final activatesGroup = normalizedGroup.any(
      (term) =>
          _containsPhrase(query, term) ||
          _containsPhrase(term, query) ||
          _hasSmallTypo(query, term) ||
          term.split(' ').any(queryWords.contains),
    );
    if (activatesGroup) terms.addAll(normalizedGroup);
  }
  return terms.toList();
}

int artisanSearchRelevance(
  Map<String, dynamic> data, {
  String? metier,
  String? categorie,
}) {
  final query = _normalizeSearchTerm(metier ?? '');
  final categoryQuery = _normalizeSearchTerm(categorie ?? '');
  if (query.isEmpty && categoryQuery.isEmpty) return 0;

  final trade = _normalizeSearchTerm(_profileText(data['metier']));
  final category = _normalizeSearchTerm(
    _profileText(data['metierCategorie'] ?? data['categorie']),
  );
  final profileDetails = _normalizeSearchTerm([
    data['description'],
    data['services'],
    data['servicesProposes'],
    data['prestations'],
    data['specialites'],
  ].map(_profileText).join(' '));

  if (categoryQuery.isNotEmpty &&
      !_containsPhrase(category, categoryQuery) &&
      !_containsPhrase(categoryQuery, category)) {
    return 0;
  }

  var score = 0;
  if (categoryQuery.isNotEmpty) score += 100;
  if (query.isEmpty) return score;

  if (_containsPhrase(trade, query)) {
    score = 120;
  } else {
    final expandedTerms = _expandedTerms(query);
    if (expandedTerms.any((term) => _containsPhrase(trade, term))) {
      score = 105;
    } else if (_hasSmallTypo(query, trade)) {
      score = 95;
    } else if (_containsPhrase(category, query)) {
      score = 90;
    } else if (_containsPhrase(profileDetails, query)) {
      score = 60;
    } else if (expandedTerms.any(
      (term) => _containsPhrase(profileDetails, term),
    )) {
      score = 50;
    }
  }

  return score;
}

bool matchesArtisanSearch(
  Map<String, dynamic> data, {
  String? metier,
  String? categorie,
}) {
  return artisanSearchRelevance(
        data,
        metier: metier,
        categorie: categorie,
      ) >
      0;
}
