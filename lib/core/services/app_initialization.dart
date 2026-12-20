import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'notification_service.dart';

class AppInitialization {
  /// Initialiser l'application
  static Future<void> initialize() async {
    try {
      // Charger les variables d'environnement
      await dotenv.load(fileName: ".env", isOptional: true);

      // Initialiser Firebase
      await Firebase.initializeApp();

      if (kIsWeb) {
        await FirebaseAuth.instance.setPersistence(Persistence.SESSION);
      }

      // Initialiser les notifications
      await NotificationService.initialize();

      print('[SUCCESS] Application initialisée avec succès');
    } catch (e) {
      print('[ERROR] Erreur lors de l\'initialisation: $e');
      rethrow;
    }
  }
}
