import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:geocoding/geocoding.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:geoflutterfire_plus/geoflutterfire_plus.dart';
import 'dart:math' as math;
import '../../core/utils/logger.dart';

class GeolocationService {
  static Future<bool> requestLocationPermission() async {
    try {
      if (!await Geolocator.isLocationServiceEnabled()) {
        await Geolocator.openLocationSettings();
        return false;
      }

      var permission = await Geolocator.checkPermission();

      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }

      if (permission == LocationPermission.deniedForever) {
        await Geolocator.openAppSettings();
        return false;
      }

      return permission == LocationPermission.whileInUse ||
          permission == LocationPermission.always;
    } catch (e) {
      Logger.log('[ERROR] Erreur lors de la demande de permission: $e');
      throw Exception('Erreur lors de la demande de permission: $e');
    }
  }

  /// Vérifie et demande la permission de localisation, en guidant vers les paramètres si nécessaire.
  static Future<bool> handleLocationPermission(BuildContext context) async {
    try {
      if (!await Geolocator.isLocationServiceEnabled()) {
        await _showSettingsPrompt(
          context,
          title: 'Localisation désactivée',
          message:
              'Activez la localisation dans les paramètres du téléphone. '
              'À votre retour, appuyez de nouveau sur le bouton.',
          buttonLabel: 'Paramètres de localisation',
          openSettings: Geolocator.openLocationSettings,
        );
        return false;
      }

      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }

      if (permission == LocationPermission.whileInUse ||
          permission == LocationPermission.always) {
        return true;
      }

      final permanentlyDenied =
          permission == LocationPermission.deniedForever;
      await _showSettingsPrompt(
        context,
        title: permanentlyDenied
            ? 'Autorisation bloquée'
            : 'Autorisation de localisation refusée',
        message: permanentlyDenied
            ? 'Autorisez la localisation pour Mon Artisan dans les paramètres '
                'de l’application. À votre retour, réessayez.'
            : 'Mon Artisan a besoin de votre autorisation pour détecter votre '
                'position. Vous pouvez l’autoriser dans les paramètres, puis réessayer.',
        buttonLabel: 'Paramètres de l’application',
        openSettings: Geolocator.openAppSettings,
      );
      return false;
    } catch (error, stackTrace) {
      Logger.log(
        '[ERROR] Vérification de la localisation impossible: $error\n$stackTrace',
      );
      _showLocationMessage(
        context,
        'Impossible de vérifier la localisation. Vérifiez les paramètres de '
        'votre téléphone, puis réessayez.',
      );
      return false;
    }
  }

  static Future<void> _showSettingsPrompt(
    BuildContext context, {
    required String title,
    required String message,
    required String buttonLabel,
    required Future<bool> Function() openSettings,
  }) async {
    if (!context.mounted) return;

    final shouldOpenSettings = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(title),
        content: Text(message),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Plus tard'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: Text(buttonLabel),
          ),
        ],
      ),
    );

    if (shouldOpenSettings != true || !context.mounted) return;

    try {
      final opened = await openSettings();
      if (!context.mounted) return;
      _showLocationMessage(
        context,
        opened
            ? 'Après avoir activé la localisation, revenez ici et réessayez.'
            : 'Les paramètres n’ont pas pu être ouverts. Vous pouvez les ouvrir '
                'manuellement depuis votre téléphone.',
      );
    } catch (error, stackTrace) {
      Logger.log(
        '[ERROR] Impossible d’ouvrir les paramètres de localisation: '
        '$error\n$stackTrace',
      );
      _showLocationMessage(
        context,
        'Impossible d’ouvrir les paramètres. Ouvrez-les manuellement, puis '
        'réessayez.',
      );
    }
  }

  static void _showLocationMessage(BuildContext context, String message) {
    if (!context.mounted) return;
    ScaffoldMessenger.maybeOf(context)?.showSnackBar(
      SnackBar(content: Text(message)),
    );
  }

  /// Détecte une position après avoir guidé l’utilisateur en cas de blocage.
  static Future<Position?> getCurrentPositionWithPrompt(
    BuildContext context,
  ) async {
    if (!await handleLocationPermission(context) || !context.mounted) {
      return null;
    }

    try {
      return await getCurrentPosition();
    } catch (error, stackTrace) {
      Logger.log(
        '[ERROR] Récupération de la position impossible: $error\n$stackTrace',
      );
      if (!context.mounted) return null;

      // Re-vérifier l’état : le GPS ou l’autorisation peut avoir été coupé
      // entre la vérification initiale et la lecture de la position.
      final locationReady = await handleLocationPermission(context);
      if (locationReady) {
        _showLocationMessage(
          context,
          'Votre position n’a pas pu être détectée. Vérifiez votre signal GPS '
          'et réessayez.',
        );
      }
      return null;
    }
  }

  /// Obtenir la position actuelle
  static Future<Position> getCurrentPosition() async {
    try {
      // Vérifier si le service de localisation est activé
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        throw Exception('Le service de localisation est désactivé. Activez-le dans les paramètres.');
      }

      // La demande de permission se fait dans le parcours UI pour pouvoir
      // expliquer le refus et guider vers les réglages sans prompt en boucle.
      final permission = await Geolocator.checkPermission();
      if (permission != LocationPermission.whileInUse &&
          permission != LocationPermission.always) {
        throw Exception(
          permission == LocationPermission.deniedForever
              ? 'Permission de localisation refusée définitivement.'
              : 'Permission de localisation refusée.',
        );
      }

      // Obtenir la position
      final position = await Geolocator.getCurrentPosition(
        desiredAccuracy: LocationAccuracy.medium,
        timeLimit: const Duration(seconds: 30),
      );

      return position;
    } catch (e) {
      Logger.log('[ERROR] Erreur getCurrentPosition: $e');
      rethrow;
    }
  }

  /// Obtenir la position actuelle en tant que GeoPoint
  static Future<GeoPoint> getCurrentGeoPoint() async {
    try {
      final position = await getCurrentPosition();
      return GeoPoint(position.latitude, position.longitude);
    } catch (e) {
      throw Exception('Erreur lors de la récupération du GeoPoint: $e');
    }
  }

  /// Calculer la distance entre deux points (formule Haversine)
  static double calculateDistance(double startLat, double startLng, double endLat, double endLng) {
    const double p = 0.017453292519943295; // math.pi / 180
    final double a = 0.5 - math.cos((endLat - startLat) * p) / 2 +
        math.cos(startLat * p) * math.cos(endLat * p) *
            (1 - math.cos((endLng - startLng) * p)) / 2;
    return 12742 * math.asin(math.sqrt(a)); // 2 * R; R = 6371 km
  }

  /// Calculer la distance entre deux GeoPoints
  static double calculateDistanceGeoPoint(GeoPoint point1, GeoPoint point2) {
    return calculateDistance(
      point1.latitude,
      point1.longitude,
      point2.latitude,
      point2.longitude,
    );
  }



  /// Obtenir l'adresse à partir des coordonnées
  static Future<String> getAddressFromCoordinates(
    double latitude,
    double longitude,
  ) async {
    try {
      final placemarks = await placemarkFromCoordinates(latitude, longitude);

      if (placemarks.isNotEmpty) {
        final place = placemarks.first;
        return '${place.street}, ${place.postalCode} ${place.locality}';
      }

      return '$latitude, $longitude';
    } catch (e) {
      throw Exception('Erreur lors de la récupération de l\'adresse: $e');
    }
  }

  /// Obtenir les coordonnées à partir d'une adresse
  static Future<GeoPoint?> getCoordinatesFromAddress(String address) async {
    try {
      final locations = await locationFromAddress(address);

      if (locations.isNotEmpty) {
        final location = locations.first;
        return GeoPoint(location.latitude, location.longitude);
      }

      return null;
    } catch (e) {
      throw Exception('Erreur lors de la récupération des coordonnées: $e');
    }
  }

  /// Filtrer les artisans par distance
  static List<T> filterByDistance<T>(
    List<T> items,
    double userLat,
    double userLon,
    double radiusKm,
    GeoPoint Function(T) getPosition,
  ) {
    return items.where((item) {
      final position = getPosition(item);
      final distance = calculateDistance(
        userLat,
        userLon,
        position.latitude,
        position.longitude,
      );
      return distance <= radiusKm;
    }).toList();
  }

  /// Trier les artisans par distance
  static List<T> sortByDistance<T>(
    List<T> items,
    double userLat,
    double userLon,
    GeoPoint Function(T) getPosition,
  ) {
    final itemsWithDistance = items.map((item) {
      final position = getPosition(item);
      final distance = calculateDistance(
        userLat,
        userLon,
        position.latitude,
        position.longitude,
      );
      return {'item': item, 'distance': distance};
    }).toList();

    itemsWithDistance.sort((a, b) => (a['distance'] as double)
        .compareTo(b['distance'] as double));

    return itemsWithDistance.map((e) => e['item'] as T).toList();
  }

  /// Générer un geohash réel via geoflutterfire_plus
  static String generateGeohash(double latitude, double longitude) {
    final point = GeoFirePoint(GeoPoint(latitude, longitude));
    return point.geohash;
  }

  /// Effectuer une recherche géospatiale d'artisans
  /// Note: GeoCollectionReference ne supporte que CollectionReference (pas Query).
  /// Les filtres supplémentaires doivent être appliqués manuellement sur les résultats.
  static Future<List<DocumentSnapshot<Map<String, dynamic>>>> getArtisansNear({
    required CollectionReference<Map<String, dynamic>> collectionRef,
    required double latitude,
    required double longitude,
    double radiusKm = 50.0,
    String field = 'position',
  }) async {
    final center = GeoFirePoint(GeoPoint(latitude, longitude));
    
    final geoCollection = GeoCollectionReference<Map<String, dynamic>>(collectionRef);

    final docs = await geoCollection.fetchWithin(
      center: center,
      radiusInKm: radiusKm,
      field: field,
      geopointFrom: (data) {
        // Extraire le GeoPoint depuis le champ 'position' du document
        final pos = data[field];
        if (pos is GeoPoint) return pos;
        if (pos is Map) {
          return GeoPoint(
            (pos['latitude'] as num).toDouble(),
            (pos['longitude'] as num).toDouble(),
          );
        }
        return const GeoPoint(0, 0);
      },
    );
    
    return docs;
  }

  /// Vérifier si la localisation est activée
  static Future<bool> isLocationServiceEnabled() async {
    try {
      return await Geolocator.isLocationServiceEnabled();
    } catch (e) {
      return false;
    }
  }

  /// Ouvrir les paramètres de localisation
  static Future<void> openLocationSettings() async {
    try {
      await Geolocator.openLocationSettings();
    } catch (e) {
      throw Exception('Erreur lors de l\'ouverture des paramètres: $e');
    }
  }

  /// Obtenir la distance entre l'utilisateur et un artisan
  static Future<double> getDistanceToArtisan(
    GeoPoint artisanPosition,
  ) async {
    try {
      final userPosition = await getCurrentPosition();
      return calculateDistance(
        userPosition.latitude,
        userPosition.longitude,
        artisanPosition.latitude,
        artisanPosition.longitude,
      );
    } catch (e) {
      throw Exception('Erreur lors du calcul de la distance: $e');
    }
  }
}
