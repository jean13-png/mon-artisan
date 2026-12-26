import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';
import 'package:cloud_functions/cloud_functions.dart';
import '../../core/constants/colors.dart';
import '../../core/constants/text_styles.dart';
import '../../core/services/firebase_service.dart';
import '../../providers/auth_provider.dart';

class InactiveAccountsScreen extends StatelessWidget {
  const InactiveAccountsScreen({super.key});

  Future<void> _resolve(
    BuildContext context,
    QueryDocumentSnapshot<Map<String, dynamic>> user,
    String action,
  ) async {
    final title = action == 'pseudonymize'
        ? 'Suspendre et pseudonymiser ce compte ?'
        : 'Restaurer ce compte ?';
    final message = action == 'pseudonymize'
        ? 'Le profil sera retiré et les données personnelles pseudonymisées. Les photos et fichiers Cloudinary seront supprimés. Une copie protégée permettra de restaurer les données pendant 60 jours; si une demande de restauration est déposée avant l’échéance, son traitement peut prolonger la conservation de 7 jours. Les médias devront être envoyés de nouveau. La copie sera ensuite purgée définitivement.'
        : 'Les données seront restaurées et le compteur d’inactivité sera réinitialisé.';
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(title),
        content: Text(message),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Annuler'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Confirmer'),
          ),
        ],
      ),
    );
    if (confirmed != true || !context.mounted) return;

    try {
      await context.read<AuthProvider>().resolveInactiveAccountReview(
            targetUid: user.id,
            action: action,
          );
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              action == 'pseudonymize'
                  ? 'Compte pseudonymisé; fenêtre de restauration de 60 jours ouverte.'
                  : 'Compte restauré.',
            ),
          ),
        );
      }
    } on FirebaseFunctionsException catch (error) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Action refusée : ${error.message ?? error.code}')),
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
            .where(
              'retentionStatus',
              whereIn: const [
                'pending_admin_review',
                'renewal_requested',
                'recovery_window',
                'restore_requested',
                'restoring',
                'purging',
              ],
            )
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
                  'Aucun compte en attente de décision.',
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
              final status = data['retentionStatus']?.toString() ?? '';
              final lastActiveAt = data['lastActiveAt'] as Timestamp?;
              final activityReviewDueAt =
                  data['activityReviewDueAt'] as Timestamp?;
              final createdAt = data['createdAt'] as Timestamp?;
              final activity = lastActiveAt?.toDate() ??
                  activityReviewDueAt?.toDate().subtract(
                    const Duration(days: 180),
                  ) ??
                  createdAt?.toDate();
              final date = activity == null
                  ? 'Date d’activité indisponible'
                  : DateFormat('dd/MM/yyyy').format(activity);
              final recoveryExpiresAt =
                  data['retentionRecoveryExpiresAt'] as Timestamp?;
              final isRecoverable = status == 'recovery_window' ||
                  status == 'restore_requested' ||
                  status == 'restoring';
              final name =
                  '${data['prenom'] ?? ''} ${data['nom'] ?? ''}'.trim();

              return Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        name.isEmpty ? 'Compte pseudonymisé' : name,
                        style: AppTextStyles.h3,
                      ),
                      const SizedBox(height: 4),
                      Text(data['email']?.toString().isNotEmpty == true
                          ? data['email'].toString()
                          : 'Identifiant : ${user.id}'),
                      Text('État : ${_statusLabel(status)}'),
                      Text('Dernière activité : $date'),
                      if (recoveryExpiresAt != null)
                        Text(
                          'Restauration possible jusqu’au ${DateFormat('dd/MM/yyyy').format(recoveryExpiresAt.toDate())}',
                        ),
                      const SizedBox(height: 12),
                      Text(
                        isRecoverable
                            ? 'Les données sont conservées dans une copie de restauration protégée.'
                            : status == 'renewal_requested'
                                ? 'Le titulaire demande à conserver son compte.'
                                : 'Le compte a atteint le seuil d’inactivité et attend une décision.',
                      ),
                      const SizedBox(height: 12),
                      Wrap(
                        alignment: WrapAlignment.end,
                        spacing: 8,
                        children: [
                          if (isRecoverable ||
                              status == 'renewal_requested' ||
                              status == 'pending_admin_review')
                            OutlinedButton.icon(
                              onPressed: () => _resolve(
                                context,
                                user,
                                'restore',
                              ),
                              icon: const Icon(Icons.restore),
                              label: const Text('Restaurer'),
                            ),
                          if (status == 'pending_admin_review')
                            FilledButton.icon(
                              onPressed: () => _resolve(
                                context,
                                user,
                                'pseudonymize',
                              ),
                              icon: const Icon(Icons.visibility_off_outlined),
                              label: const Text('Pseudonymiser'),
                            ),
                        ],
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

  String _statusLabel(String status) => switch (status) {
        'pending_admin_review' => 'En attente de décision admin',
        'renewal_requested' => 'Demande de maintien reçue',
        'recovery_window' => 'Suspendu — fenêtre de restauration',
        'restore_requested' => 'Demande de restauration reçue',
        'restoring' => 'Restauration en cours',
        'purging' => 'Purge définitive en cours',
        _ => 'État inconnu',
      };
}
