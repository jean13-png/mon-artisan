import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';
import '../../core/constants/colors.dart';
import '../../core/constants/text_styles.dart';
import '../../providers/auth_provider.dart';

class AuditLogsScreen extends StatefulWidget {
  const AuditLogsScreen({super.key});

  @override
  State<AuditLogsScreen> createState() => _AuditLogsScreenState();
}

class _AuditLogsScreenState extends State<AuditLogsScreen> {
  bool _isDeleting = false;

  Future<void> _deleteExpiredLogs() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Supprimer les traces expirées ?'),
        content: const Text(
          'Seules les traces dont la durée de conservation de 60 jours est dépassée seront supprimées.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Annuler'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Confirmer la suppression'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    setState(() => _isDeleting = true);
    try {
      final result = await FirebaseFunctions.instance
          .httpsCallable('deleteExpiredAuditLogs')
          .call<Map<String, dynamic>>();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              '${result.data['deletedCount'] ?? 0} trace(s) expirée(s) supprimée(s)',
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
      if (mounted) setState(() => _isDeleting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isAdmin = context.watch<AuthProvider>().userModel?.hasRole('admin') == true;
    if (!isAdmin) {
      return const Scaffold(body: Center(child: Text('Accès réservé à l’administration')));
    }

    return Scaffold(
      backgroundColor: AppColors.surface,
      appBar: AppBar(
        title: Text(
          'Journal de traçabilité',
          style: AppTextStyles.h3.copyWith(color: AppColors.white),
        ),
        actions: [
          IconButton(
            tooltip: 'Supprimer les traces expirées (60 jours)',
            onPressed: _isDeleting ? null : _deleteExpiredLogs,
            icon: _isDeleting
                ? const SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.delete_sweep_outlined),
          ),
        ],
      ),
      body: StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
        stream: FirebaseFirestore.instance
            .collection('audit_logs')
            .orderBy('createdAt', descending: true)
            .limit(100)
            .snapshots(),
        builder: (context, snapshot) {
          if (snapshot.hasError) {
            return Center(child: Text('Erreur de chargement : ${snapshot.error}'));
          }
          if (!snapshot.hasData) {
            return const Center(child: CircularProgressIndicator());
          }
          final logs = snapshot.data!.docs;
          if (logs.isEmpty) {
            return const Center(child: Text('Aucune trace enregistrée.'));
          }
          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: logs.length,
            separatorBuilder: (_, __) => const Divider(height: 1),
            itemBuilder: (context, index) {
              final log = logs[index].data();
              final timestamp = log['createdAt'] as Timestamp?;
              final date = timestamp == null
                  ? 'Date inconnue'
                  : DateFormat('dd/MM/yyyy HH:mm').format(timestamp.toDate());
              return ListTile(
                leading: const Icon(Icons.history, color: AppColors.primaryBlue),
                title: Text(log['action']?.toString() ?? 'Action'),
                subtitle: Text(
                  '$date · Compte : ${log['userId'] ?? 'inconnu'}'
                  '${(log['changedFields'] as List?)?.isNotEmpty == true ? '\nChamps : ${(log['changedFields'] as List).join(', ')}' : ''}',
                ),
                isThreeLine: (log['changedFields'] as List?)?.isNotEmpty == true,
              );
            },
          );
        },
      ),
    );
  }
}
