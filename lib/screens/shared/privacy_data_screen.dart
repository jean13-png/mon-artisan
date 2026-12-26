import 'dart:convert';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart' hide AuthProvider;
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:geolocator/geolocator.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../core/constants/colors.dart';
import '../../core/constants/text_styles.dart';
import '../../core/utils/data_export.dart';
import '../../core/services/firebase_service.dart';
import '../../core/routes/app_router.dart';
import '../../core/services/notification_service.dart';
import '../../providers/auth_provider.dart';

class PrivacyDataScreen extends StatefulWidget {
  const PrivacyDataScreen({super.key});

  @override
  State<PrivacyDataScreen> createState() => _PrivacyDataScreenState();
}

class _PrivacyDataScreenState extends State<PrivacyDataScreen> {
  bool _isExporting = false;
  bool _isUpdatingPreferences = false;
  bool _isDeletingAccount = false;

  Future<void> _exportData() async {
    setState(() => _isExporting = true);
    try {
      final result = await FirebaseFunctions.instance
          .httpsCallable('exportPersonalData')
          .call<Map<String, dynamic>>();
      final json = const JsonEncoder.withIndent('  ').convert(result.data);
      final exportLocation = await savePersonalDataExport(json);
      Object? clipboardError;
      try {
        await Clipboard.setData(ClipboardData(text: json));
      } catch (error) {
        clipboardError = error;
      }
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(clipboardError == null
                ? (kIsWeb
                    ? 'Export téléchargé et copié dans le presse-papiers.'
                    : 'Export enregistré dans $exportLocation et copié dans le presse-papiers.')
                : 'Export enregistré, mais copie dans le presse-papiers impossible : $clipboardError'),
          ),
        );
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Export impossible : $error')),
        );
      }
    } finally {
      if (mounted) setState(() => _isExporting = false);
    }
  }

  Future<void> _updatePreference(String key, bool value) async {
    setState(() => _isUpdatingPreferences = true);
    try {
      final userId = context.read<AuthProvider>().userModel!.id;
      await FirebaseService.usersCollection.doc(userId).update({
        key: value,
        'updatedAt': FieldValue.serverTimestamp(),
      });
      if (key == 'nonEssentialNotificationsEnabled') {
        NotificationService.setNonEssentialNotificationsEnabled(value);
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Préférence non enregistrée : $error')),
        );
      }
    } finally {
      if (mounted) setState(() => _isUpdatingPreferences = false);
    }
  }

  Future<void> _openLocationSettings() async {
    try {
      final opened = await Geolocator.openAppSettings();
      if (!opened && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Impossible d’ouvrir les réglages de localisation.'),
          ),
        );
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Ouverture des réglages impossible : $error')),
        );
      }
    }
  }

  Future<void> _contactDataResponsible() async {
    try {
      final opened = await launchUrl(
        Uri(
          scheme: 'mailto',
          path: 'ydossou22@gmail.com',
          queryParameters: {
            'subject': 'Demande relative à mes données personnelles',
          },
        ),
      );
      if (!opened && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Impossible d’ouvrir votre application e-mail.'),
          ),
        );
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Ouverture de l’e-mail impossible : $error')),
        );
      }
    }
  }

  Future<void> _deleteAccount() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Effacer définitivement votre compte ?'),
        content: const Text(
          'Cette action est irréversible. Votre profil, vos commandes, conversations, '
          'documents associés et médias seront supprimés. Pour continuer, confirmez '
          'une seconde fois avec votre mot de passe.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Annuler'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: AppColors.error),
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Continuer'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;

    final passwordController = TextEditingController();
    final confirmationController = TextEditingController();
    final password = await showDialog<String>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, setDialogState) {
          final canConfirm = passwordController.text.isNotEmpty &&
              confirmationController.text.trim() == 'SUPPRIMER';
          return AlertDialog(
            title: const Text('Confirmer votre identité'),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: passwordController,
                  obscureText: true,
                  autofocus: true,
                  decoration: const InputDecoration(
                    labelText: 'Mot de passe actuel',
                  ),
                  onChanged: (_) => setDialogState(() {}),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: confirmationController,
                  decoration: const InputDecoration(
                    labelText: 'Tapez SUPPRIMER pour confirmer',
                  ),
                  onChanged: (_) => setDialogState(() {}),
                ),
              ],
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(dialogContext),
                child: const Text('Annuler'),
              ),
              FilledButton(
                style: FilledButton.styleFrom(backgroundColor: AppColors.error),
                onPressed: canConfirm
                    ? () => Navigator.pop(dialogContext, passwordController.text)
                    : null,
                child: const Text('Effacer mon compte'),
              ),
            ],
          );
        },
      ),
    );
    passwordController.dispose();
    confirmationController.dispose();
    if (password == null || !mounted) return;

    setState(() => _isDeletingAccount = true);
    try {
      final auth = FirebaseAuth.instance;
      final firebaseUser = auth.currentUser;
      final email = firebaseUser?.email;
      if (firebaseUser == null || email == null || email.isEmpty) {
        throw StateError('Aucun compte e-mail actif ne peut être confirmé.');
      }

      await firebaseUser.reauthenticateWithCredential(
        EmailAuthProvider.credential(email: email, password: password),
      );
      await firebaseUser.getIdToken(true);
      await FirebaseFunctions.instance
          .httpsCallable('deletePersonalAccount')
          .call<Map<String, dynamic>>();
      await context.read<AuthProvider>().signOut();
      if (mounted) context.go(AppRouter.login);
    } on FirebaseAuthException catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              error.code == 'wrong-password' || error.code == 'invalid-credential'
                  ? 'Mot de passe incorrect.'
                  : 'Vérification du compte impossible : ${error.message ?? error.code}',
            ),
          ),
        );
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Suppression impossible : $error')),
        );
      }
    } finally {
      if (mounted) setState(() => _isDeletingAccount = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthProvider>().userModel;
    if (user == null) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }

    return Scaffold(
      backgroundColor: AppColors.surface,
      appBar: AppBar(
        title: Text(
          'Confidentialité et données',
          style: AppTextStyles.h3.copyWith(color: AppColors.white),
        ),
      ),
      body: StreamBuilder<DocumentSnapshot<Map<String, dynamic>>>(
        stream: FirebaseService.firestore
            .collection('users')
            .doc(user.id)
            .snapshots(),
        builder: (context, snapshot) {
          final data = snapshot.data?.data() ?? {};
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Accès et rectification', style: AppTextStyles.h3),
                      const SizedBox(height: 8),
                      const Text(
                        'Consultez les informations de votre compte et modifiez-les dans l’écran Modifier le profil.',
                      ),
                      Align(
                        alignment: Alignment.centerRight,
                        child: TextButton(
                          onPressed: () => context.push(AppRouter.editProfile),
                          child: const Text('Modifier mon profil'),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(4, 8, 4, 12),
                child: Text(
                  'Opposition et préférences',
                  style: AppTextStyles.h3,
                ),
              ),
              Card(
                child: Column(
                  children: [
                    ListTile(
                      leading: const Icon(Icons.location_on_outlined),
                      title: const Text('Utilisation de la localisation'),
                      subtitle: Text(
                        kIsWeb
                            ? 'La position est demandée uniquement lors d’une action. Aucun suivi en arrière-plan n’est effectué. Gérez l’autorisation depuis les réglages du navigateur.'
                            : 'La position est demandée uniquement lors d’une action. Aucun suivi en arrière-plan n’est effectué. Vous pouvez retirer l’autorisation dans les réglages de l’application.',
                      ),
                      trailing: kIsWeb
                          ? null
                          : TextButton(
                              onPressed: _openLocationSettings,
                              child: const Text('Réglages'),
                            ),
                    ),
                    const Divider(height: 1),
                    SwitchListTile(
                      title: const Text('Notifications non essentielles'),
                      subtitle: const Text(
                        'Désactivez ce réglage pour vous opposer aux rappels et informations non indispensables.',
                      ),
                      value: data['nonEssentialNotificationsEnabled'] != false,
                      onChanged: _isUpdatingPreferences
                          ? null
                          : (value) => _updatePreference(
                                'nonEssentialNotificationsEnabled',
                                value,
                              ),
                    ),
                  ],
                ),
              ),
              Card(
                child: ListTile(
                  leading: const Icon(Icons.download_outlined),
                  title: const Text('Télécharger mes données personnelles'),
                  subtitle: const Text(
                    'Télécharger un fichier JSON du profil, des commandes, devis, avis et conversations.',
                  ),
                  trailing: _isExporting
                      ? const SizedBox(
                          width: 22,
                          height: 22,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.chevron_right),
                  onTap: _isExporting ? null : _exportData,
                ),
              ),
              Card(
                color: const Color(0xFFFFF3F1),
                child: ListTile(
                  leading: const Icon(Icons.delete_forever, color: AppColors.error),
                  title: const Text(
                    'Effacer définitivement mon compte',
                    style: TextStyle(color: AppColors.error),
                  ),
                  subtitle: const Text(
                    'Suppression irréversible après confirmation de votre identité.',
                  ),
                  trailing: _isDeletingAccount
                      ? const SizedBox(
                          width: 22,
                          height: 22,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : null,
                  onTap: _isDeletingAccount ? null : _deleteAccount,
                ),
              ),
              Card(
                child: ListTile(
                  leading: const Icon(Icons.mail_outline),
                  title: const Text('Demander l’exercice de mes droits'),
                  subtitle: const Text('Contacter le responsable des données'),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: _contactDataResponsible,
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}
