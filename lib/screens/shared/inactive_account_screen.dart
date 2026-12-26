import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../core/constants/colors.dart';
import '../../core/constants/text_styles.dart';
import '../../providers/auth_provider.dart';
import '../../core/routes/app_router.dart';

class InactiveAccountScreen extends StatefulWidget {
  const InactiveAccountScreen({super.key});

  @override
  State<InactiveAccountScreen> createState() => _InactiveAccountScreenState();
}

class _InactiveAccountScreenState extends State<InactiveAccountScreen> {
  bool _isSubmitting = false;
  String? _error;

  Future<void> _requestReview(AuthProvider auth) async {
    setState(() {
      _isSubmitting = true;
      _error = null;
    });
    try {
      await auth.requestInactiveAccountReview();
    } catch (error) {
      if (mounted) setState(() => _error = 'Envoi de la demande impossible : $error');
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  Future<void> _refresh(AuthProvider auth) async {
    final uid = auth.firebaseUser?.uid;
    if (uid == null) return;
    try {
      await auth.refreshCurrentUserProfile();
      if (mounted && !auth.isRetentionLocked) {
        context.go(AppRouter.roleSelection);
      }
    } catch (error) {
      if (mounted) setState(() => _error = 'Vérification impossible : $error');
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final status = auth.retentionStatus;
    final hasRequested = status == 'renewal_requested' ||
        status == 'restore_requested';
    final inRecoveryWindow =
        status == 'recovery_window' ||
        status == 'restore_requested' ||
        status == 'restoring' ||
        status == 'purging';
    final isProcessing =
        status == 'restoring' || status == 'purging';

    return Scaffold(
      backgroundColor: AppColors.surface,
      appBar: AppBar(
        automaticallyImplyLeading: false,
        title: Text(
          'Vérification du compte',
          style: AppTextStyles.h3.copyWith(color: AppColors.white),
        ),
        actions: [
          IconButton(
            tooltip: 'Actualiser',
            onPressed: _isSubmitting ? null : () => _refresh(auth),
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 520),
            child: Card(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(
                      Icons.pause_circle_outline,
                      size: 64,
                      color: AppColors.primaryBlue,
                    ),
                    const SizedBox(height: 16),
                    Text(
                      'Votre compte est temporairement suspendu',
                      style: AppTextStyles.h3,
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 12),
                    Text(
                      isProcessing
                          ? 'Une opération administrative est en cours. Cette page se mettra à jour lorsque le traitement sera terminé.'
                          : inRecoveryWindow
                          ? 'Une copie protégée permet une restauration pendant 60 jours après la décision administrative. Si vous demandez la restauration avant l’échéance, l’administration dispose de 7 jours pour traiter la demande. Les photos et fichiers Cloudinary sont supprimés dès la pseudonymisation et devront être ajoutés de nouveau si le compte est restauré. Après l’échéance, les données personnelles restantes et l’accès au compte sont supprimés définitivement.'
                          : 'Après une longue période d’inactivité, votre compte est en attente de vérification. Si vous souhaitez continuer à utiliser Mon Artisan, confirmez-le pour envoyer une demande à l’administration.',
                      textAlign: TextAlign.center,
                    ),
                    if (hasRequested) ...[
                      const SizedBox(height: 18),
                      const Text(
                        'Votre demande a été envoyée. L’accès sera rétabli après validation par l’administration.',
                        textAlign: TextAlign.center,
                      ),
                    ],
                    if (_error != null) ...[
                      const SizedBox(height: 16),
                      Text(
                        _error!,
                        style: const TextStyle(color: AppColors.error),
                        textAlign: TextAlign.center,
                      ),
                    ],
                    const SizedBox(height: 24),
                    if (!hasRequested && !isProcessing)
                      SizedBox(
                        width: double.infinity,
                        child: FilledButton(
                          onPressed: _isSubmitting
                              ? null
                              : () => _requestReview(auth),
                          child: _isSubmitting
                              ? const SizedBox(
                                  width: 20,
                                  height: 20,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                  ),
                                )
                              : Text(
                                  inRecoveryWindow
                                      ? 'Demander la restauration'
                                      : 'Je souhaite garder mon compte',
                                ),
                        ),
                      ),
                    const SizedBox(height: 8),
                    TextButton(
                      onPressed: _isSubmitting
                          ? null
                          : () async {
                              await auth.signOut();
                              if (context.mounted) {
                                context.go(AppRouter.login);
                              }
                            },
                      child: const Text('Se déconnecter'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
