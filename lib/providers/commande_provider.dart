import 'package:flutter/material.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'dart:io';
import '../models/commande_model.dart';
import '../core/constants/app_constants.dart';
import '../core/services/firebase_service.dart';
import '../core/services/firestore_service.dart';
import '../core/services/notification_service.dart';
import '../core/services/cloudinary_service.dart';
import '../core/services/geolocation_service.dart';

class CommandeProvider extends ChangeNotifier {
  List<CommandeModel> _commandes = [];
  bool _isLoading = false;
  String? _errorMessage;

  // Pagination
  DocumentSnapshot? _lastDocument;
  bool _hasMore = true;
  final int _limit = 20;

  // Système d'idempotence - Verrouillage des opérations
  final Set<String> _operationsEnCours = {};

  List<CommandeModel> get commandes => _commandes;
  bool get isLoading => _isLoading;
  String? get errorMessage => _errorMessage;
  bool get hasMore => _hasMore;

  // Vérifier si une opération est déjà en cours
  bool _isOperationInProgress(String operationKey) {
    return _operationsEnCours.contains(operationKey);
  }

  // Verrouiller une opération
  void _lockOperation(String operationKey) {
    _operationsEnCours.add(operationKey);
  }

  // Déverrouiller une opération
  void _unlockOperation(String operationKey) {
    _operationsEnCours.remove(operationKey);
  }

  // Créer une nouvelle commande
  Future<String?> createCommande({
    required String clientId,
    required String artisanId,
    String? clientContactNom,
    String? clientContactTelephone,
    String? clientContactPhotoUrl,
    required String metier,
    String typeCommande = 'panne_connue',
    String titre = '',
    required String description,
    required String adresse,
    required GeoPoint position,
    required String ville,
    required String quartier,
    required DateTime dateIntervention,
    required String heureIntervention,
    required double montant,
    double? fraisDeplacement,
    List<String> photos = const [],
  }) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      // Calculer la commission (10%)
      // Si c'est un diagnostic, la base est les frais de déplacement
      final baseCalcul = typeCommande == 'diagnostic_requis'
          ? (fraisDeplacement ?? 0.0)
          : montant;
      final commission = baseCalcul * AppConstants.commissionRate;
      final montantArtisan = baseCalcul - commission;

      final newCommande = CommandeModel(
        id: '', // Sera généré par Firestore
        clientId: clientId,
        artisanId: artisanId,
        clientContactNom: clientContactNom,
        clientContactTelephone: clientContactTelephone,
        clientContactPhotoUrl: clientContactPhotoUrl,
        metier: metier,
        typeCommande: typeCommande,
        titre: titre,
        description: description,
        adresse: adresse,
        position: position,
        ville: ville,
        quartier: quartier,
        dateIntervention: dateIntervention,
        heureIntervention: heureIntervention,
        statut: typeCommande == 'diagnostic_requis'
            ? 'diagnostic_demande'
            : 'en_attente',
        montant: montant,
        fraisDeplacement:
            fraisDeplacement, // calculé dynamiquement par l'appelant
        montantDiagnostic: fraisDeplacement, // même valeur, stockée séparément
        fraisDeplacementPayes: false,
        commission: commission,
        montantArtisan: montantArtisan,
        paiementStatut: 'en_attente',
        photos: photos,
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
      );

      final docRef = await FirebaseService.firestore
          .collection('commandes')
          .add(newCommande.toFirestore());

      // Créer une notification pour l'artisan
      await FirestoreService.createNotification({
        'userId': artisanId,
        'type': 'nouvelle_commande',
        'titre': 'Nouvelle commande !',
        'message': 'Vous avez reçu une nouvelle commande pour $metier',
        'data': {
          'commandeId': docRef.id,
          'metier': metier,
          'montant': montant,
        },
      });

      _isLoading = false;
      notifyListeners();
      return docRef.id;
    } catch (e) {
      _isLoading = false;
      _errorMessage = 'Erreur lors de la création de la commande: $e';
      notifyListeners();
      return null;
    }
  }

  // Réinitialiser la pagination
  void resetPagination() {
    _commandes = [];
    _lastDocument = null;
    _hasMore = true;
    _errorMessage = null;
    notifyListeners();
  }

  // Récupérer les commandes d'un client (paginé)
  Future<void> loadClientCommandes(String clientId) async {
    resetPagination();
    await _fetchCommandes(
      FirebaseService.firestore
          .collection('commandes')
          .where('clientId', isEqualTo: clientId)
          .orderBy('createdAt', descending: true),
    );
  }

  // Charger plus de commandes pour le client
  Future<void> loadMoreClientCommandes(String clientId) async {
    if (_isLoading || !_hasMore) return;
    await _fetchCommandes(
      FirebaseService.firestore
          .collection('commandes')
          .where('clientId', isEqualTo: clientId)
          .orderBy('createdAt', descending: true),
      isLoadMore: true,
    );
  }

  // Récupérer les commandes d'un artisan (paginé)
  Future<void> loadArtisanCommandes(String artisanId) async {
    resetPagination();
    await _fetchCommandes(
      FirebaseService.firestore
          .collection('commandes')
          .where('artisanId', isEqualTo: artisanId)
          .orderBy('createdAt', descending: true),
    );
  }

  // Charger plus de commandes pour l'artisan
  Future<void> loadMoreArtisanCommandes(String artisanId) async {
    if (_isLoading || !_hasMore) return;
    await _fetchCommandes(
      FirebaseService.firestore
          .collection('commandes')
          .where('artisanId', isEqualTo: artisanId)
          .orderBy('createdAt', descending: true),
      isLoadMore: true,
    );
  }

  // Méthode générique de récupération paginée
  Future<void> _fetchCommandes(Query query, {bool isLoadMore = false}) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      Query paginatedQuery = query.limit(_limit);

      if (isLoadMore && _lastDocument != null) {
        paginatedQuery = paginatedQuery.startAfterDocument(_lastDocument!);
      }

      final querySnapshot = await paginatedQuery.get();

      if (querySnapshot.docs.length < _limit) {
        _hasMore = false;
      }

      if (querySnapshot.docs.isNotEmpty) {
        _lastDocument = querySnapshot.docs.last;

        final newCommandes = querySnapshot.docs
            .map((doc) => CommandeModel.fromFirestore(doc))
            .toList();

        if (isLoadMore) {
          _commandes.addAll(newCommandes);
        } else {
          _commandes = newCommandes;
        }
      } else if (!isLoadMore) {
        _commandes = [];
        _hasMore = false;
      }

      _isLoading = false;
      notifyListeners();
    } catch (e) {
      print('[ERROR] Erreur _fetchCommandes: $e');
      _isLoading = false;
      _errorMessage =
          'Erreur lors du chargement des commandes. Vérifiez vos index Firestore.';
      notifyListeners();
    }
  }

  // Mettre à jour le statut d'une commande
  Future<bool> updateCommandeStatut(String commandeId, String newStatut) async {
    try {
      await FirebaseService.firestore
          .collection('commandes')
          .doc(commandeId)
          .update({
        'statut': newStatut,
        'updatedAt': Timestamp.now(),
      });

      // Mettre à jour localement
      final index = _commandes.indexWhere((c) => c.id == commandeId);
      if (index != -1) {
        _commandes[index] = _commandes[index].copyWith(
          statut: newStatut,
          updatedAt: DateTime.now(),
        );
        notifyListeners();
      }

      return true;
    } catch (e) {
      _errorMessage = 'Erreur lors de la mise à jour du statut';
      notifyListeners();
      return false;
    }
  }

  // Accepter une commande (artisan)
  Future<bool> accepterCommande(String commandeId) async {
    try {
      final commandeRef =
          FirebaseService.firestore.collection('commandes').doc(commandeId);
      late CommandeModel commande;

      await FirebaseService.firestore.runTransaction((transaction) async {
        final commandeSnapshot = await transaction.get(commandeRef);
        if (!commandeSnapshot.exists) throw StateError('Commande introuvable');

        final data = commandeSnapshot.data() as Map<String, dynamic>;
        commande = CommandeModel.fromFirestore(commandeSnapshot);
        if (data['statut'] != 'en_attente') {
          throw StateError('Cette commande n’est plus disponible');
        }

        final artisanRef = FirebaseService.firestore
            .collection('artisans')
            .doc(data['artisanId'] as String);
        final artisanSnapshot = await transaction.get(artisanRef);
        if (!artisanSnapshot.exists)
          throw StateError('Profil artisan introuvable');

        final artisan = artisanSnapshot.data()!;
        final quota = (artisan['prestationsRestantes'] as num?)?.toInt() ??
            AppConstants.prestationsInitialesArtisan;
        if (quota <= 0) throw StateError('Votre quota est épuisé');
        if (artisan['disponibilite'] != true ||
            artisan['commandeEnCours'] != null) {
          throw StateError('Vous avez déjà une intervention en cours');
        }

        final now = Timestamp.now();
        transaction.update(commandeRef, {
          'statut': 'acceptee',
          'acceptedAt': now,
          'updatedAt': now,
        });
        transaction.update(artisanRef, {
          'disponibilite': false,
          'commandeEnCours': commandeId,
          'raisonIndisponibilite': 'commande_en_cours',
          'dateDebutIndisponibilite': now,
          'prestationsRestantes': quota,
          'updatedAt': now,
        });
      });

      // Créer une notification pour le client
      await FirestoreService.createNotification({
        'userId': commande.clientId,
        'type': 'commande_acceptee',
        'titre': 'Commande acceptée',
        'message': 'Votre commande a été acceptée par l\'artisan',
        'data': {
          'commandeId': commandeId,
          'metier': commande.metier,
        },
      });

      // Notification locale
      await NotificationService.showCommandeAcceptedNotification(
        artisanName: 'L\'artisan',
      );

      return true;
    } catch (e) {
      _errorMessage = e is StateError
          ? e.message.toString()
          : 'Erreur lors de l\'acceptation de la commande';
      notifyListeners();
      return false;
    }
  }

  // Refuser une commande (artisan)
  Future<bool> refuserCommande(String commandeId, [String? raison]) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      // Récupérer la commande pour libérer l'artisan
      final commandeDoc = await FirebaseService.firestore
          .collection('commandes')
          .doc(commandeId)
          .get();

      if (!commandeDoc.exists) {
        _errorMessage = 'Commande introuvable';
        _isLoading = false;
        notifyListeners();
        return false;
      }

      final commande = CommandeModel.fromFirestore(commandeDoc);
      if (commande.statut != 'en_attente' ||
          FirebaseService.auth.currentUser?.uid != commande.artisanId) {
        throw StateError('Cette demande ne peut plus être refusée');
      }

      await FirebaseService.firestore
          .collection('commandes')
          .doc(commandeId)
          .update({
        'statut': 'refusee',
        'motifRefus': raison,
        'updatedAt': Timestamp.now(),
      });

      // Notifier le client
      await FirestoreService.createNotification({
        'userId': commande.clientId,
        'type': 'commande_refusee',
        'titre': 'Commande refusée',
        'message': 'L\'artisan n\'est pas disponible pour votre demande.',
        'data': {'commandeId': commandeId},
      });

      _isLoading = false;
      notifyListeners();
      return true;
    } catch (e) {
      _isLoading = false;
      _errorMessage = e is StateError
          ? e.message.toString()
          : 'Erreur lors du refus de la commande';
      notifyListeners();
      return false;
    }
  }

  // Marquer une commande comme terminée (artisan)
  Future<bool> terminerCommande(String commandeId) async {
    try {
      // Récupérer la commande pour obtenir le clientId
      final commandeDoc = await FirebaseService.firestore
          .collection('commandes')
          .doc(commandeId)
          .get();

      if (!commandeDoc.exists) {
        _errorMessage = 'Commande introuvable';
        notifyListeners();
        return false;
      }

      final commande = CommandeModel.fromFirestore(commandeDoc);

      await FirebaseService.firestore
          .collection('commandes')
          .doc(commandeId)
          .update({
        'statut': 'terminee',
        'completedAt': Timestamp.now(),
        'updatedAt': Timestamp.now(),
      });

      // Créer une notification pour le client
      await FirestoreService.createNotification({
        'userId': commande.clientId,
        'type': 'commande_terminee',
        'titre': 'Prestation terminée',
        'message':
            'L\'artisan a terminé votre prestation. N\'oubliez pas de le noter !',
        'data': {
          'commandeId': commandeId,
          'metier': commande.metier,
        },
      });

      // Notification locale
      await NotificationService.showPrestationCompletedNotification(
        artisanName: 'L\'artisan',
      );

      return true;
    } catch (e) {
      _errorMessage = 'Erreur lors de la finalisation de la commande';
      notifyListeners();
      return false;
    }
  }

  void clearError() {
    _errorMessage = null;
    notifyListeners();
  }

  // Rembourser le client (si artisan n'honore pas)
  Future<bool> rembourserClient(String commandeId, String raison) async {
    try {
      // Récupérer la commande
      final commandeDoc = await FirebaseService.firestore
          .collection('commandes')
          .doc(commandeId)
          .get();

      if (!commandeDoc.exists) {
        _errorMessage = 'Commande introuvable';
        notifyListeners();
        return false;
      }

      final commande = CommandeModel.fromFirestore(commandeDoc);

      // Mettre à jour le statut
      await FirebaseService.firestore
          .collection('commandes')
          .doc(commandeId)
          .update({
        'statut': 'annulee',
        'paiementStatut': 'rembourse',
        'commentaireArtisan': raison,
        'updatedAt': Timestamp.now(),
      });

      // M10 — Libérer l'artisan lors d'un remboursement
      await FirestoreService.setArtisanAvailable(commande.artisanId);

      // Créer une notification pour le client
      await FirestoreService.createNotification({
        'userId': commande.clientId,
        'type': 'remboursement',
        'titre': 'Remboursement effectué',
        'message':
            'Votre commande a été annulée et vous avez été remboursé de ${commande.montant.toStringAsFixed(0)} FCFA.',
        'data': {
          'commandeId': commandeId,
          'montant': commande.montant,
        },
      });

      return true;
    } catch (e) {
      _errorMessage = 'Erreur lors du remboursement: $e';
      notifyListeners();
      return false;
    }
  }

  // Uploader des photos vers Cloudinary
  Future<List<String>> uploadPhotos(
      List<String> photoPaths, String commandeId) async {
    List<String> uploadedUrls = [];

    try {
      for (int i = 0; i < photoPaths.length; i++) {
        final file = File(photoPaths[i]);

        if (!await file.exists()) {
          print('[ERROR] Fichier introuvable: ${photoPaths[i]}');
          continue;
        }

        // Upload vers Cloudinary
        final folder = 'commandes/$commandeId';
        final url = await CloudinaryService.uploadImage(photoPaths[i], folder);
        uploadedUrls.add(url);

        print('[SUCCESS] Photo ${i + 1} uploadée: $url');
      }

      return uploadedUrls;
    } catch (e) {
      print('[ERROR] Erreur upload photos: $e');
      throw Exception('Erreur lors de l\'upload des photos');
    }
  }

  // M1 — Déléguer à GeolocationService (source unique de vérité)
  double calculateDistance(double lat1, double lon1, double lat2, double lon2) {
    return GeolocationService.calculateDistance(lat1, lon1, lat2, lon2);
  }

  // Envoyer un devis (artisan)
  Future<bool> envoyerDevis({
    required String commandeId,
    required double montantDevis,
    required String messageDevis,
    required double distanceKm,
  }) async {
    // ✅ IDEMPOTENCE: Vérifier si l'opération est déjà en cours
    final operationKey = 'devis_$commandeId';
    if (_isOperationInProgress(operationKey)) {
      print('[WARNING] Envoi de devis déjà en cours pour $commandeId');
      return false;
    }

    // Verrouiller l'opération
    _lockOperation(operationKey);

    try {
      // Récupérer la commande pour obtenir le clientId
      final commandeDoc = await FirebaseService.firestore
          .collection('commandes')
          .doc(commandeId)
          .get();

      if (!commandeDoc.exists) {
        _errorMessage = 'Commande introuvable';
        notifyListeners();
        return false;
      }

      final commande = CommandeModel.fromFirestore(commandeDoc);

      // ✅ IDEMPOTENCE: Vérifier si un devis a déjà été envoyé
      if (commande.statut == 'devis_envoye' || commande.montantDevis != null) {
        print('[INFO] Devis déjà envoyé pour $commandeId');
        return true; // Retourner succès car déjà fait
      }

      // Calculer la commission (10%)
      final commission = montantDevis * 0.10;
      final montantArtisan = montantDevis - commission;

      // Mettre à jour la commande avec le devis
      await FirebaseService.firestore
          .collection('commandes')
          .doc(commandeId)
          .update({
        'montantDevis': montantDevis,
        'messageDevis': messageDevis,
        'distanceKm': distanceKm,
        'dateDevis': Timestamp.now(),
        'statut': 'devis_envoye',
        'commission': commission,
        'montantArtisan': montantArtisan,
        'updatedAt': Timestamp.now(),
      });

      // Créer une notification pour le client
      await FirestoreService.createNotification({
        'userId': commande.clientId,
        'type': 'devis_recu',
        'titre': 'Devis reçu !',
        'message':
            'L\'artisan vous a envoyé un devis de ${montantDevis.toStringAsFixed(0)} FCFA',
        'data': {
          'commandeId': commandeId,
          'montantDevis': montantDevis,
          'distanceKm': distanceKm,
        },
      });

      print('[SUCCESS] Devis envoyé avec succès');
      return true;
    } catch (e) {
      print('[ERROR] Erreur envoi devis: $e');
      _errorMessage = 'Erreur lors de l\'envoi du devis';
      notifyListeners();
      return false;
    } finally {
      // ✅ IDEMPOTENCE: Toujours déverrouiller
      _unlockOperation(operationKey);
    }
  }

  // ─── DIAGNOSTIC : Artisan confirme être sur place ─────────────────────────
  Future<bool> validerDiagnosticArtisan(String commandeId) async {
    final operationKey = 'valider_diag_$commandeId';
    if (_isOperationInProgress(operationKey)) return false;
    _lockOperation(operationKey);

    try {
      final commandeDoc = await FirebaseService.firestore
          .collection('commandes')
          .doc(commandeId)
          .get();
      if (!commandeDoc.exists) {
        _errorMessage = 'Commande introuvable';
        notifyListeners();
        return false;
      }

      final commande = CommandeModel.fromFirestore(commandeDoc);

      // Idempotence
      if (commande.diagnosticValideArtisan) return true;

      await FirebaseService.firestore
          .collection('commandes')
          .doc(commandeId)
          .update({
        'diagnosticValideArtisan': true,
        'dateDiagnosticValide': Timestamp.now(),
        'statut': 'diagnostic_valide',
        'updatedAt': Timestamp.now(),
      });

      // ✅ Si les frais de déplacement ont été payés (bloqués), on les crédite à l'artisan
      if (commande.fraisDeplacementPayes == true &&
          commande.montantDiagnostic != null) {
        // Pour les frais de déplacement, on crédite le montant net à l'artisan
        await FirestoreService.crediterArtisan(
            commande.artisanId, commande.montantDiagnostic!);
        print(
            '[SUCCESS] Frais de diagnostic (${commande.montantDiagnostic} FCFA) crédités à l\'artisan');
      }

      // Notifier le client
      await FirestoreService.createNotification({
        'userId': commande.clientId,
        'type': 'diagnostic_valide',
        'titre': 'Diagnostic effectué',
        'message':
            'L\'artisan est arrivé et a effectué le diagnostic. Un devis vous sera envoyé prochainement.',
        'data': {'commandeId': commandeId},
      });

      return true;
    } catch (e) {
      _errorMessage = 'Erreur lors de la validation du diagnostic: $e';
      notifyListeners();
      return false;
    } finally {
      _unlockOperation(operationKey);
    }
  }

  // ─── DIAGNOSTIC : Artisan soumet le devis final après intervention ──────────
  Future<bool> soumettreDevisPostDiagnostic({
    required String commandeId,
    required double montantDevis,
    required String descriptionProbleme,
    String? justificationMontant,
  }) async {
    final operationKey = 'devis_post_diag_$commandeId';
    if (_isOperationInProgress(operationKey)) return false;
    _lockOperation(operationKey);

    try {
      final commandeDoc = await FirebaseService.firestore
          .collection('commandes')
          .doc(commandeId)
          .get();
      if (!commandeDoc.exists) {
        _errorMessage = 'Commande introuvable';
        notifyListeners();
        return false;
      }

      final commande = CommandeModel.fromFirestore(commandeDoc);

      final commissionDevis = montantDevis * AppConstants.commissionRate;
      final montantArtisanDevis = montantDevis - commissionDevis;

      // Calculer le nouveau total (Diagnostic déjà payé + Devis final)
      final nouveauMontantTotal =
          (commande.montantDiagnostic ?? 0.0) + montantDevis;
      final nouvelleCommissionTotale =
          (commande.commission ?? 0.0) + commissionDevis;
      final nouveauMontantArtisanTotal =
          (commande.montantArtisan ?? 0.0) + montantArtisanDevis;

      await FirebaseService.firestore
          .collection('commandes')
          .doc(commandeId)
          .update({
        'montantDevis': montantDevis,
        'descriptionProbleme': descriptionProbleme,
        'justificationMontant': justificationMontant,
        'statut': 'devis_post_diagnostic_envoye',
        'montant':
            nouveauMontantTotal, // Le montant total de la commande inclut maintenant le devis
        'commission': nouvelleCommissionTotale,
        'montantArtisan': nouveauMontantArtisanTotal,
        'dateDevis': Timestamp.now(),
        'updatedAt': Timestamp.now(),
      });

      // Notifier le client
      await FirestoreService.createNotification({
        'userId': commande.clientId,
        'type': 'devis_post_diagnostic',
        'titre': 'Devis reçu !',
        'message':
            'L\'artisan vous a envoyé un devis de ${montantDevis.toStringAsFixed(0)} FCFA après diagnostic.',
        'data': {
          'commandeId': commandeId,
          'montantDevis': montantDevis,
        },
      });

      return true;
    } catch (e) {
      _errorMessage = 'Erreur lors de l\'envoi du devis post-diagnostic: $e';
      notifyListeners();
      return false;
    } finally {
      _unlockOperation(operationKey);
    }
  }

  Future<void> annulerToutesCommandesArtisan(String artisanId) async {
    final snapshot = await FirebaseService.firestore
        .collection('commandes')
        .where('artisanId', isEqualTo: artisanId)
        .where('statut', whereIn: ['en_attente', 'acceptee', 'en_cours'])
        .get();

    final commandeIds = snapshot.docs.map((doc) => doc.id).toSet();
    if (commandeIds.isEmpty) return;

    for (var start = 0; start < snapshot.docs.length; start += 500) {
      final batch = FirebaseService.firestore.batch();
      final end = (start + 500).clamp(0, snapshot.docs.length);
      for (final commande in snapshot.docs.sublist(start, end)) {
        batch.update(commande.reference, {
          'statut': 'annulee',
          'updatedAt': Timestamp.now(),
        });
      }
      await batch.commit();
    }

    final artisanRef =
        FirebaseService.firestore.collection('artisans').doc(artisanId);
    final artisanSnapshot = await artisanRef.get();
    final artisanData = artisanSnapshot.data();
    final commandeEnCours = artisanData?['commandeEnCours'] as String?;
    if (artisanSnapshot.exists && commandeIds.contains(commandeEnCours)) {
      final quota = (artisanData?['prestationsRestantes'] as num?)?.toInt() ??
          AppConstants.prestationsInitialesArtisan;
      final now = Timestamp.now();
      await artisanRef.update({
        'disponibilite': quota > 0,
        'commandeEnCours': null,
        'raisonIndisponibilite': quota > 0 ? null : 'quota_atteint',
        'dateFinIndisponibilite': now,
        'updatedAt': now,
      });
    }
  }

  // Annuler complètement la commande
  Future<bool> annulerCommande(String commandeId) async {
    final operationKey = 'annuler_$commandeId';
    if (_isOperationInProgress(operationKey)) return false;
    _lockOperation(operationKey);

    try {
      final clientId = FirebaseService.auth.currentUser?.uid;
      if (clientId == null) throw StateError('Utilisateur non connecté');

      final commandeRef =
          FirebaseService.firestore.collection('commandes').doc(commandeId);
      late CommandeModel commande;
      await FirebaseService.firestore.runTransaction((transaction) async {
        final commandeSnapshot = await transaction.get(commandeRef);
        if (!commandeSnapshot.exists) throw StateError('Commande introuvable');

        final data = commandeSnapshot.data() as Map<String, dynamic>;
        commande = CommandeModel.fromFirestore(commandeSnapshot);
        if (data['clientId'] != clientId)
          throw StateError('Action non autorisée');
        if (!['en_attente', 'acceptee', 'en_cours'].contains(data['statut'])) {
          throw StateError('Cette commande ne peut plus être annulée');
        }

        final now = Timestamp.now();
        DocumentReference<Map<String, dynamic>>? artisanRef;
        DocumentSnapshot<Map<String, dynamic>>? artisanSnapshot;
        if (data['statut'] == 'acceptee' || data['statut'] == 'en_cours') {
          artisanRef = FirebaseService.firestore
              .collection('artisans')
              .doc(data['artisanId'] as String);
          artisanSnapshot = await transaction.get(artisanRef);
        }

        transaction
            .update(commandeRef, {'statut': 'annulee', 'updatedAt': now});
        if (artisanRef != null && artisanSnapshot!.exists) {
          final artisan = artisanSnapshot.data()!;
          if (artisan['commandeEnCours'] == commandeId) {
            final quota = (artisan['prestationsRestantes'] as num?)?.toInt() ??
                AppConstants.prestationsInitialesArtisan;
            transaction.update(artisanRef, {
              'disponibilite': quota > 0,
              'commandeEnCours': null,
              'raisonIndisponibilite': quota > 0 ? null : 'quota_atteint',
              'dateFinIndisponibilite': now,
              'updatedAt': now,
            });
          }
        }
      });

      if (commande.artisanId != null) {
        await FirestoreService.createNotification({
          'userId': commande.artisanId,
          'type': 'commande_annulee',
          'titre': 'Commande annulée',
          'message': 'Le client a annulé la commande',
          'data': {
            'commandeId': commandeId,
          },
        });
      }

      return true;
    } catch (e) {
      print('[ERROR] Erreur annulation: $e');
      _errorMessage = e is StateError
          ? e.message.toString()
          : 'Erreur lors de l\'annulation de la commande';
      notifyListeners();
      return false;
    } finally {
      _unlockOperation(operationKey);
    }
  }

  // Valider une prestation. La note et l'avis sont facultatifs.
  Future<bool> validerPrestation({
    required String commandeId,
    double? note,
    String commentaire = '',
  }) async {
    final operationKey = 'valider_prest_$commandeId';
    if (_isOperationInProgress(operationKey)) return false;
    _lockOperation(operationKey);

    try {
      if (note != null && (note < 1 || note > 5)) {
        throw StateError('Choisissez une note entre 1 et 5');
      }
      final clientId = FirebaseService.auth.currentUser?.uid;
      if (clientId == null) throw StateError('Utilisateur non connecté');

      final commandeRef =
          FirebaseService.firestore.collection('commandes').doc(commandeId);
      final avisRef =
          FirebaseService.firestore.collection('avis').doc(commandeId);
      late CommandeModel commande;
      var alreadyValidated = false;
      var quotaRestant = 0;

      await FirebaseService.firestore.runTransaction((transaction) async {
        final commandeSnapshot = await transaction.get(commandeRef);
        if (!commandeSnapshot.exists) throw StateError('Commande introuvable');

        final data = commandeSnapshot.data() as Map<String, dynamic>;
        commande = CommandeModel.fromFirestore(commandeSnapshot);
        if (data['clientId'] != clientId)
          throw StateError('Action non autorisée');
        if (data['statut'] == 'validee' &&
            (note == null || data['noteArtisan'] != null)) {
          alreadyValidated = true;
          return;
        }
        final isFirstValidation = data['statut'] != 'validee';
        if (isFirstValidation &&
            !['acceptee', 'en_cours', 'terminee'].contains(data['statut'])) {
          throw StateError('La commande doit être acceptée avant validation');
        }

        final artisanRef = FirebaseService.firestore
            .collection('artisans')
            .doc(data['artisanId'] as String);
        final results = await Future.wait([
          transaction.get(artisanRef),
          transaction.get(avisRef),
        ]);
        final artisanSnapshot = results[0];
        final avisSnapshot = results[1];
        if (!artisanSnapshot.exists)
          throw StateError('Profil artisan introuvable');
        if (note != null && avisSnapshot.exists) {
          throw StateError('Cette prestation a déjà été notée');
        }

        final artisan = artisanSnapshot.data()!;
        final quota = (artisan['prestationsRestantes'] as num?)?.toInt() ??
            AppConstants.prestationsInitialesArtisan;
        if (isFirstValidation && quota <= 0) {
          throw StateError('Quota artisan invalide; contactez le support');
        }
        quotaRestant = isFirstValidation ? quota - 1 : quota;

        int nouveauNombreAvis = (artisan['nombreAvis'] as num?)?.toInt() ?? 0;
        double nouvelleNoteGlobale =
            (artisan['noteGlobale'] as num?)?.toDouble() ?? 0.0;
        if (note != null) {
          final nombreAvis = nouveauNombreAvis;
          nouveauNombreAvis = nombreAvis + 1;
          nouvelleNoteGlobale =
              ((nouvelleNoteGlobale * nombreAvis) + note) / nouveauNombreAvis;
        }

        final now = Timestamp.now();
        final commandeUpdate = <String, dynamic>{
          if (isFirstValidation) 'statut': 'validee',
          if (isFirstValidation) 'paiementStatut': 'non_requis',
          if (isFirstValidation) 'dateValidationClient': now,
          if (isFirstValidation) 'completedAt': now,
          if (note != null) 'noteArtisan': note,
          if (note != null) 'commentaireClient': commentaire,
          'updatedAt': now,
        };
        transaction.update(commandeRef, commandeUpdate);
        if (note != null) {
          transaction.set(avisRef, {
            'commandeId': commandeId,
            'artisanId': commande.artisanId,
            'clientId': clientId,
            'note': note,
            'commentaire': commentaire,
            'isVisible': true,
            'createdAt': now,
          });
        }

        final artisanUpdate = <String, dynamic>{
          'updatedAt': now,
          if (note != null) 'nombreAvis': nouveauNombreAvis,
          if (note != null) 'noteGlobale': nouvelleNoteGlobale,
          if (note != null) 'lastReviewCommandeId': commandeId,
        };
        if (isFirstValidation) {
          artisanUpdate.addAll({
            'prestationsRestantes': quotaRestant,
            'nombreCommandes':
                ((artisan['nombreCommandes'] as num?)?.toInt() ?? 0) + 1,
            'disponibilite': quotaRestant > 0,
            'commandeEnCours': null,
            'raisonIndisponibilite': quotaRestant > 0 ? null : 'quota_atteint',
            'dateFinIndisponibilite': now,
          });
        }
        transaction.update(artisanRef, artisanUpdate);
      });

      if (alreadyValidated) return true;

      // Notifier l'artisan
      await FirestoreService.createNotification({
        'userId': commande.artisanId,
        'type': 'prestation_validee',
        'titre': 'Prestation validée',
        'message': quotaRestant > 0
            ? 'Le client a terminé la prestation. Il vous reste $quotaRestant prestation(s).'
            : 'Quota atteint. Rechargez votre compte pour recevoir de nouvelles commandes.',
        'data': {
          'commandeId': commandeId,
          'prestationsRestantes': quotaRestant
        },
      });

      print('[SUCCESS] Prestation validée. Quota restant: $quotaRestant');
      return true;
    } catch (e) {
      _errorMessage = e is StateError
          ? e.message.toString()
          : 'Erreur lors de la validation: $e';
      notifyListeners();
      return false;
    } finally {
      _unlockOperation(operationKey);
    }
  }
}
