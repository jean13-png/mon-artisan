import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';
import '../../core/constants/colors.dart';
import '../../core/constants/text_styles.dart';
import '../../core/services/firebase_service.dart';
import '../../providers/auth_provider.dart';

class InactiveAccountsScreen extends StatelessWidget {
  const InactiveAccountsScreen({super.key});

  Future<void> _resetCounter(
    BuildContext context,
    QueryDocumentSnapshot<Map<String, dynamic>> user,
  ) async {
    try {
      await user.reference.update({
        'lastActiveAt': FieldValue.serverTimestamp(),
        'retentionStatus': FieldValue.delete(),
        'retentionWarningAt': FieldValue.delete(),
        'retentionReviewAt': FieldValue.delete(),
      });
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Compteur d’inactivité réinitialisé')),
        );
      }
    } catch (error) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Réinitialisation impossible : $error')),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    if (auth.userModel?.hasRole('admin') != true) {
      return const Scaffold(
        body: Center(child: Text('Accès réservé à l’administration')),
      );
    }

    return Scaffold(
      backgroundColor: AppColors.surface,
      appBar: AppBar(
        title: Text(
          'Comptes inactifs',
          style: AppTextStyles.h3.copyWith(color: AppColors.white),
        ),
      ),
      body: StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
        stream: FirebaseService.firestore
            .collection('users')
            .where('retentionStatus', isEqualTo: 'pending_admin_review')
            .snapshots(),
        builder: (context, snapshot) {
          if (snapshot.hasError) {
            return Center(
              child: Text('Erreur de chargement : ${snapshot.error}'),
            );
          }
          if (!snapshot.hasData) {
            return const Center(child: CircularProgressIndicator());
          }

          final users = snapshot.data!.docs;
          if (users.isEmpty) {
            return const Center(
              child: Padding(
                padding: EdgeInsets.all(28),
                child: Text(
                  'Aucun compte en attente de vérification. '
                  'Aucune donnée n’est supprimée automatiquement.',
                  textAlign: TextAlign.center,
                ),
              ),
            );
          }

          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: users.length,
            separatorBuilder: (_, __) => const SizedBox(height: 10),
            itemBuilder: (context, index) {
              final user = users[index];
              final data = user.data();
              final lastActiveAt = data['lastActiveAt'] as Timestamp?;
              final createdAt = data['createdAt'] as Timestamp?;
              final activity = lastActiveAt ?? createdAt;
              final date = activity == null
                  ? 'Date d’activité indisponible'
                  : DateFormat('dd/MM/yyyy').format(activity.toDate());

              return Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '${data['prenom'] ?? ''} ${data['nom'] ?? ''}'.trim(),
                        style: AppTextStyles.h3,
                      ),
                      const SizedBox(height: 4),
                      Text(data['email']?.toString() ?? user.id),
                      Text('Dernière activité : $date'),
                      const SizedBox(height: 12),
                      const Text(
                        'Le compte est signalé pour examen. '
                        'Aucune donnée n’a été supprimée.',
                      ),
                      Align(
                        alignment: Alignment.centerRight,
                        child: TextButton.icon(
                          onPressed: () => _resetCounter(context, user),
                          icon: const Icon(Icons.refresh),
                          label: const Text('Réinitialiser le compteur'),
                        ),
                      ),
                    ],
                  ),
                ),
              );
            },
          );
        },
      ),
    );
  }
}
