import 'package:flutter_dotenv/flutter_dotenv.dart';

class AppConstants {
  // App Info
  static const String appName = 'Mon Artisan';
  static const String appVersion = '1.0.0';
  
  static const double commissionRate = 0.10; // 10%
  static const int prestationsInitialesArtisan = 10;
  static const int prestationsParRecharge = 10;
  static const int prixRechargePrestations = 1000;
  
  // Modes
  static bool get isTestMode => dotenv.env['APP_TEST_MODE'] == 'true';
  static bool get requirePaymentForArtisan => dotenv.env['REQUIRE_PAYMENT_ARTISAN'] == 'true';
  
  // Pagination
  static const int itemsPerPage = 20;
  
  // Images
  static const int maxImageSize = 1048576; // 1MB
  static const int maxPhotosPerCommande = 3;
  
  // Timeouts
  static const int commandeAcceptTimeout = 24; // heures
  static const int commandeValidationTimeout = 48; // heures
  
  // Distances
  static const double defaultSearchRadius = 10.0; // km
  static const double maxSearchRadius = 50.0; // km

  // Tarification diagnostic — CONFIDENTIEL (ne pas afficher en UI)
  static const double diagnosticMontantMin = 200.0;
  
  /// Calcule les frais de diagnostic selon la distance (formule : 200 FCFA/km + 200 FCFA fixe).
  static double calculerFraisDiagnostic(double distanceKm) {
    return (distanceKm * 200) + 200.0;
  }

  // Séquestre & paiement
  static const int deblocagePaiementDelaiJours = 7; // auto-libération après X jours
}
