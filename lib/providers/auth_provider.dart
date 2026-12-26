import 'dart:async';
import 'package:flutter/material.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import '../models/user_model.dart';
import '../core/services/firebase_service.dart';
import '../core/constants/app_constants.dart';
import '../core/constants/metiers_data.dart';

class AuthProvider extends ChangeNotifier {
  User? _firebaseUser;
  UserModel? _userModel;
  bool _isLoading = false;
  bool _isInitialCheckDone = false;
  bool _isAdminMfaVerified = false;
  String? _errorMessage;
  Map<String, dynamic>? _userDocumentData;
  StreamSubscription<DocumentSnapshot>? _userDocumentSubscription;

  User? get firebaseUser => _firebaseUser;
  UserModel? get userModel => _userModel;
  bool get isLoading => _isLoading;
  bool get isInitialCheckDone => _isInitialCheckDone;
  bool get isAdminMfaVerified => _isAdminMfaVerified;
  String? get errorMessage => _errorMessage;
  bool get isAuthenticated => _firebaseUser != null;
  String? get retentionStatus =>
      _userDocumentData?['retentionStatus'] as String?;
  bool get isRetentionLocked => {
        'pending_admin_review',
        'renewal_requested',
        'recovery_window',
        'restore_requested',
        'restoring',
        'purging',
      }.contains(retentionStatus);
  bool get isAdminPasswordExpired {
    if (_userModel?.hasRole('admin') != true) return false;
    final passwordUpdatedAt = _userDocumentData?['passwordUpdatedAt'];
    if (passwordUpdatedAt is! Timestamp) return true;
    return DateTime.now().difference(passwordUpdatedAt.toDate()).inDays >= 90;
  }

  AuthProvider() {
    _initAuthListener();
  }

  @override
  void dispose() {
    _userDocumentSubscription?.cancel();
    super.dispose();
  }

  Future<void> _recordUserActivity(String userId) async {
    if (isRetentionLocked) return;
    try {
      await FirebaseService.usersCollection.doc(userId).update({
        'lastActiveAt': FieldValue.serverTimestamp(),
        'retentionStatus': FieldValue.delete(),
        'retentionWarningAt': FieldValue.delete(),
        'retentionReviewAt': FieldValue.delete(),
      });
    } catch (e) {
      debugPrint('Impossible d’enregistrer l’activité du compte: $e');
    }
  }

  void _initAuthListener() {
    FirebaseService.auth.authStateChanges().listen((User? user) async {
      await _userDocumentSubscription?.cancel();
      _userDocumentSubscription = null;
      _firebaseUser = user;
      try {
        if (user != null) {
          await _loadUserData(user.uid);
          _userDocumentSubscription = FirebaseService.usersCollection
              .doc(user.uid)
              .snapshots()
              .listen((snapshot) {
            if (!snapshot.exists) return;
            _userDocumentData = snapshot.data() as Map<String, dynamic>?;
            _userModel = UserModel.fromFirestore(snapshot);
            notifyListeners();
          }, onError: (Object error) {
            debugPrint('Erreur de suivi du profil utilisateur: $error');
          });
          await _recordUserActivity(user.uid);
          if (_userModel?.hasRole('admin') == true) {
            await refreshAdminMfaStatus();
          } else {
            _isAdminMfaVerified = false;
          }
        } else {
          _userModel = null;
          _userDocumentData = null;
          _isAdminMfaVerified = false;
        }
      } finally {
        _isInitialCheckDone = true;
        notifyListeners();
      }
    });
  }

  Future<void> _loadUserData(String userId) async {
    try {
      print('[LOAD] Loading user data for: $userId');
      final doc = await FirebaseService.usersCollection.doc(userId).get();
      if (doc.exists) {
        _userDocumentData = doc.data() as Map<String, dynamic>?;
        print('[INFO] Document exists, data: ${doc.data()}');
        _userModel = UserModel.fromFirestore(doc);
        print(
            '[SUCCESS] UserModel created: roles=${_userModel?.roles}, hasAdmin=${_userModel?.hasRole('admin')}');
        notifyListeners();
      } else {
        _userDocumentData = null;
        print('[ERROR] Document does not exist');
      }
    } catch (e) {
      print('[ERROR] Error loading user data: $e');
      _errorMessage = 'Erreur lors du chargement des données utilisateur';
      notifyListeners();
    }
  }

  Future<bool> signIn(String email, String password) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final credential = await FirebaseService.signInWithEmail(email, password);
      final uid = credential.user?.uid;
      if (uid == null) {
        throw FirebaseAuthException(code: 'user-not-found');
      }

      await _loadUserData(uid);
      if (_userModel == null) {
        throw StateError('Profil utilisateur introuvable');
      }
      if (_userModel!.hasRole('admin')) {
        await refreshAdminMfaStatus();
      }
      _isLoading = false;
      notifyListeners();
      return true;
    } on FirebaseAuthException catch (e) {
      _isLoading = false;
      _errorMessage = _getErrorMessage(e.code);
      notifyListeners();
      return false;
    } catch (e) {
      _isLoading = false;
      _errorMessage = 'Connexion impossible pour le moment';
      notifyListeners();
      return false;
    }
  }

  Future<bool> signUp({
    required String email,
    required String password,
    required String nom,
    required String prenom,
    required String telephone,
    required String role,
    required String ville,
    required String quartier,
    required GeoPoint position,
    String? metier,
    String? metierCategorie,
    required bool consentGiven,
    required bool dataTransferConsent,
  }) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      // Créer le compte Firebase Auth
      // Firebase Auth gère nativement les doublons d'email (email-already-in-use)
      final userCredential =
          await FirebaseService.signUpWithEmail(email, password);
      final userId = userCredential.user!.uid;

      // Vérifier si un document user existe déjà (cas multi-rôle)
      // Cette lecture est autorisée car l'utilisateur est maintenant authentifié
      final existingDoc =
          await FirebaseService.usersCollection.doc(userId).get();

      if (existingDoc.exists) {
        // Utilisateur existant — ajouter le nouveau rôle
        final existingUser = UserModel.fromFirestore(existingDoc);

        if (existingUser.hasRole(role)) {
          _isLoading = false;
          _errorMessage = 'Vous êtes déjà inscrit avec ce rôle';
          notifyListeners();
          return false;
        }

        final updatedUser = existingUser.copyWithAddedRole(role);
        await FirebaseService.usersCollection
            .doc(userId)
            .update({
          'roles': updatedUser.roles,
          'updatedAt': FieldValue.serverTimestamp(),
          'lastActiveAt': FieldValue.serverTimestamp(),
          'consentGiven': consentGiven,
          'consentTimestamp': FieldValue.serverTimestamp(),
          'consentVersion': 'v1.1-APDP-2026-677',
          'dataTransferConsent': dataTransferConsent,
        });

        if (role == 'artisan') {
          await _createBasicArtisanProfile(userId, updatedUser,
              metier: metier, metierCategorie: metierCategorie);
        }
      } else {
        // Nouvel utilisateur — créer le document
        final newUser = UserModel(
          id: userId,
          roles: [role],
          nom: nom,
          prenom: prenom,
          telephone: telephone,
          email: email,
          ville: ville,
          quartier: quartier,
          position: position,
          createdAt: DateTime.now(),
          updatedAt: DateTime.now(),
        );

        await FirebaseService.usersCollection.doc(userId).set({
          ...newUser.toFirestore(),
          'lastActiveAt': FieldValue.serverTimestamp(),
          'consentGiven': consentGiven,
          'consentTimestamp': FieldValue.serverTimestamp(),
          'consentVersion': 'v1.1-APDP-2026-677',
          'dataTransferConsent': dataTransferConsent,
        });

        if (role == 'artisan') {
          await _createBasicArtisanProfile(userId, newUser,
              metier: metier, metierCategorie: metierCategorie);
        }
      }

      // Charger immédiatement le userModel sans attendre le listener async
      await _loadUserData(userId);

      _isLoading = false;
      notifyListeners();
      return true;
    } on FirebaseAuthException catch (e) {
      _isLoading = false;
      _errorMessage = _getErrorMessage(e.code);
      notifyListeners();
      return false;
    } catch (e) {
      _isLoading = false;
      _errorMessage = 'L\'inscription a échoué. Veuillez réessayer.';
      notifyListeners();
      return false;
    }
  }

  Future<void> signOut() async {
    await FirebaseService.signOut();
    _userModel = null;
    _userDocumentData = null;
    _isAdminMfaVerified = false;
    notifyListeners();
  }

  Future<void> requestInactiveAccountReview() async {
    await FirebaseFunctions.instance
        .httpsCallable('requestInactiveAccountReview')
        .call<Map<String, dynamic>>();
    final uid = _firebaseUser?.uid;
    if (uid != null) await _loadUserData(uid);
  }

  Future<void> refreshCurrentUserProfile() async {
    final uid = _firebaseUser?.uid;
    if (uid == null) return;
    await _loadUserData(uid);
  }

  Future<void> resolveInactiveAccountReview({
    required String targetUid,
    required String action,
  }) async {
    await FirebaseFunctions.instance
        .httpsCallable('resolveInactiveAccountReview')
        .call<Map<String, dynamic>>({
      'targetUid': targetUid,
      'action': action,
    });
  }

  Future<void> refreshAdminMfaStatus() async {
    if (_userModel?.hasRole('admin') != true) {
      _isAdminMfaVerified = false;
      notifyListeners();
      return;
    }

    _isAdminMfaVerified = false;
    try {
      final result = await FirebaseFunctions.instance
          .httpsCallable('getAdminMfaStatus')
          .call<Map<String, dynamic>>();
      _isAdminMfaVerified = result.data['verified'] == true;
    } catch (error) {
      _errorMessage = 'Vérification du second facteur impossible : $error';
    }
    notifyListeners();
  }

  Future<bool> verifyAdminMfa(
    String code, {
    required bool enrolling,
  }) async {
    _errorMessage = null;
    try {
      await FirebaseFunctions.instance
          .httpsCallable(
            enrolling ? 'verifyAdminMfaEnrollment' : 'verifyAdminMfa',
          )
          .call<Map<String, dynamic>>({'code': code});
      _isAdminMfaVerified = true;
      notifyListeners();
      return true;
    } on FirebaseFunctionsException catch (error) {
      _errorMessage = error.message ?? 'Code de vérification refusé.';
    } catch (error) {
      _errorMessage = 'Vérification impossible : $error';
    }
    notifyListeners();
    return false;
  }

  Future<bool> resetPassword(String email) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      await FirebaseService.resetPassword(email);
      _isLoading = false;
      notifyListeners();
      return true;
    } on FirebaseAuthException catch (e) {
      _isLoading = false;
      switch (e.code) {
        case 'user-not-found':
          _errorMessage = 'Aucun compte n\'est associé à cet email';
          break;
        case 'invalid-email':
          _errorMessage = 'Format d\'email invalide';
          break;
        case 'too-many-requests':
          _errorMessage = 'Trop de demandes. Réessayez plus tard.';
          break;
        case 'user-disabled':
          _errorMessage = 'Ce compte a été désactivé';
          break;
        default:
          _errorMessage = 'Impossible d\'envoyer l\'email de récupération';
      }
      notifyListeners();
      return false;
    } catch (e) {
      _isLoading = false;
      _errorMessage = 'Impossible d\'envoyer l\'email de récupération';
      notifyListeners();
      return false;
    }
  }

  Future<bool> changePassword(
    String currentPassword,
    String newPassword,
  ) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final user = FirebaseService.auth.currentUser;
      final email = user?.email;
      if (user == null || email == null) {
        throw StateError('Aucun compte email connecté');
      }

      final credential = EmailAuthProvider.credential(
        email: email,
        password: currentPassword,
      );
      await user.reauthenticateWithCredential(credential);
      if (_userModel?.hasRole('admin') == true) {
        await FirebaseFunctions.instance
            .httpsCallable('updateAdminPassword')
            .call<Map<String, dynamic>>({'newPassword': newPassword});
        await user.getIdToken(true);
        await _loadUserData(user.uid);
      } else {
        await user.updatePassword(newPassword);
      }

      _isLoading = false;
      notifyListeners();
      return true;
    } on FirebaseAuthException catch (e) {
      _isLoading = false;
      _errorMessage = switch (e.code) {
        'wrong-password' || 'invalid-credential' =>
          'Le mot de passe actuel est incorrect',
        'weak-password' => 'Le nouveau mot de passe est trop simple',
        'requires-recent-login' =>
          'Reconnectez-vous avant de modifier votre mot de passe',
        'too-many-requests' => 'Trop de tentatives. Réessayez plus tard.',
        _ => _getErrorMessage(e.code),
      };
      notifyListeners();
      return false;
    } on FirebaseFunctionsException catch (e) {
      _isLoading = false;
      _errorMessage = e.message ?? 'Impossible de modifier le mot de passe';
      notifyListeners();
      return false;
    } catch (e) {
      _isLoading = false;
      _errorMessage = e is StateError
          ? e.message.toString()
          : 'Impossible de modifier le mot de passe';
      notifyListeners();
      return false;
    }
  }

  String _getErrorMessage(String code) {
    switch (code) {
      case 'user-not-found':
      case 'wrong-password':
      case 'invalid-credential':
        return 'Email ou mot de passe incorrect';
      case 'email-already-in-use':
        return 'Cet email est déjà associé à un compte';
      case 'invalid-email':
        return 'Format d\'email invalide';
      case 'weak-password':
        return 'Le mot de passe choisi est trop simple';
      case 'network-request-failed':
        return 'Problème de connexion internet';
      case 'too-many-requests':
        return 'Trop de tentatives échouées. Réessayez plus tard.';
      case 'user-disabled':
        return 'Ce compte a été désactivé';
      default:
        return 'Une erreur s\'est produite lors de l\'authentification';
    }
  }

  void clearError() {
    _errorMessage = null;
    notifyListeners();
  }

  // Mettre à jour l'utilisateur depuis Firestore
  Future<void> setUserFromFirestore(DocumentSnapshot doc) async {
    if (doc.exists) {
      _userModel = UserModel.fromFirestore(doc);
      notifyListeners();
    }
  }

  // Obtenir le rôle actif de l'utilisateur (pour navigation)
  String? getActiveRole() {
    if (_userModel == null) return null;

    // Si l'utilisateur a un seul rôle, retourner ce rôle
    if (_userModel!.roles.length == 1) {
      return _userModel!.roles.first;
    }

    // Si l'utilisateur a plusieurs rôles, retourner le premier par défaut
    // (on pourrait aussi sauvegarder le dernier rôle utilisé dans SharedPreferences)
    return _userModel!.roles.first;
  }

  // Vérifier si l'utilisateur a plusieurs rôles
  bool hasMultipleRoles() {
    return _userModel != null && _userModel!.roles.length > 1;
  }

  // C8 — Créer un profil artisan de base lors de l'inscription
  // Utilise .set() avec l'UID comme ID de document (pas .add() qui génère un ID aléatoire)
  Future<void> _createBasicArtisanProfile(String userId, UserModel user,
      {String? metier, String? metierCategorie}) async {
    try {
      String finalMetier = metier ?? 'Artisan';
      String finalCategorie = metierCategorie ?? 'Autres Services Artisanaux';

      // Si la catégorie n'est pas fournie, la déduire depuis metiers_data.dart
      if (metierCategorie == null && metier != null && metier.isNotEmpty) {
        final matches = searchMetiers(metier);
        if (matches.isNotEmpty) {
          finalCategorie = matches.first['categorie']!;
        }
      }

      final artisanData = {
        'userId': userId,
        'metier': finalMetier,
        'metierCategorie': finalCategorie,
        'description': '',
        'experience': 0,
        'disponibilite': false,
        'rayonAction': 10.0,
        'position': user.position,
        'geohash': '',
        'ville': user.ville,
        'quartier': user.quartier,
        'photos': [],
        'certifications': [],
        'noteGlobale': 0.0,
        'nombreAvis': 0,
        'nombreCommandes': 0,
        'prestationsRestantes': AppConstants.prestationsInitialesArtisan,
        'revenusTotal': 0.0,
        'revenusDisponibles': 0.0,
        'isVerified': false,
        'verificationStatus': 'pending',
        'isProfileComplete': false,
        'diplome': null,
        'cip': null,
        'cipPhoto': null,
        'atelierPhotos': [],
        'atelierAdresse': null,
        'nom': user.nom,
        'prenom': user.prenom,
        'photoUrl': user.photoUrl,
        'telephone': user.telephone,
        'email': user.email,
        'createdAt': Timestamp.now(),
        'updatedAt': Timestamp.now(),
      };

      // C8 — Utiliser .set() avec l'UID comme ID de document
      // Cela garantit l'unicité (pas de doublons si l'inscription est appelée deux fois)
      // et permet les règles Firestore basées sur l'ID du document.
      await FirebaseService.firestore
          .collection('artisans')
          .doc(userId) // ← ID = UID Firebase Auth
          .set(
              artisanData, SetOptions(merge: true)); // merge: true = idempotent
    } catch (e) {
      print('Erreur création profil artisan: $e');
    }
  }
}
