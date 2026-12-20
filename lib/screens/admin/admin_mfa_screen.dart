import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../core/constants/colors.dart';
import '../../core/constants/text_styles.dart';
import '../../core/routes/app_router.dart';
import '../../providers/auth_provider.dart';

class AdminMfaScreen extends StatefulWidget {
  const AdminMfaScreen({super.key});

  @override
  State<AdminMfaScreen> createState() => _AdminMfaScreenState();
}

class _AdminMfaScreenState extends State<AdminMfaScreen> {
  final _codeController = TextEditingController();
  bool _isLoading = true;
  bool _isSubmitting = false;
  bool _isEnrolled = false;
  String? _secret;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadMfaState();
  }

  @override
  void dispose() {
    _codeController.dispose();
    super.dispose();
  }

  Future<void> _loadMfaState() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final result = await FirebaseFunctions.instance
          .httpsCallable('getAdminMfaStatus')
          .call<Map<String, dynamic>>();
      _isEnrolled = result.data['enrolled'] == true;
      if (!_isEnrolled) {
        await _beginEnrollment();
      }
    } on FirebaseFunctionsException catch (error) {
      _error = error.message ?? 'Chargement de la vérification impossible.';
    } catch (error) {
      _error = 'Chargement de la vérification impossible : $error';
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _beginEnrollment() async {
    final result = await FirebaseFunctions.instance
        .httpsCallable('beginAdminMfaEnrollment')
        .call<Map<String, dynamic>>();
    _secret = result.data['secret'] as String?;
    if (_secret == null || _secret!.isEmpty) {
      throw StateError('Le secret de configuration n’a pas été reçu.');
    }
  }

  Future<void> _submitCode() async {
    final code = _codeController.text.trim();
    if (!RegExp(r'^\d{6}$').hasMatch(code)) {
      setState(() => _error = 'Saisissez le code à 6 chiffres de votre application.');
      return;
    }

    setState(() {
      _isSubmitting = true;
      _error = null;
    });
    final auth = context.read<AuthProvider>();
    final verified = await auth.verifyAdminMfa(code, enrolling: !_isEnrolled);
    if (!mounted) return;
    setState(() {
      _isSubmitting = false;
      _error = verified ? null : auth.errorMessage;
    });
    if (verified) context.go(AppRouter.adminDashboard);
  }

  @override
  Widget build(BuildContext context) {
    final email = context.watch<AuthProvider>().userModel?.email ?? '';
    return Scaffold(
      backgroundColor: AppColors.surface,
      appBar: AppBar(
        title: Text(
          'Sécurité administrateur',
          style: AppTextStyles.h3.copyWith(color: AppColors.white),
        ),
        leading: IconButton(
          tooltip: 'Se déconnecter',
          icon: const Icon(Icons.logout),
          onPressed: () async {
            await context.read<AuthProvider>().signOut();
            if (context.mounted) context.go(AppRouter.login);
          },
        ),
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : Center(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(24),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 520),
                  child: Card(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Icon(
                            Icons.security,
                            color: AppColors.primaryBlue,
                            size: 44,
                          ),
                          const SizedBox(height: 16),
                          Text(
                            _isEnrolled
                                ? 'Confirmez votre identité'
                                : 'Activez la double authentification',
                            style: AppTextStyles.h2,
                          ),
                          const SizedBox(height: 8),
                          Text(
                            _isEnrolled
                                ? 'Ouvrez votre application d’authentification et saisissez le code temporaire.'
                                : 'Ajoutez Mon Artisan dans une application TOTP (par exemple Google Authenticator, Microsoft Authenticator ou Aegis). Entrez le secret ci-dessous comme clé de configuration manuelle.',
                          ),
                          if (!_isEnrolled && _secret != null) ...[
                            const SizedBox(height: 20),
                            Text('Compte', style: AppTextStyles.h3),
                            const SizedBox(height: 4),
                            SelectableText(email),
                            const SizedBox(height: 12),
                            Text('Clé secrète', style: AppTextStyles.h3),
                            const SizedBox(height: 4),
                            SelectableText(
                              _secret!,
                              style: const TextStyle(
                                fontFamily: 'monospace',
                                fontWeight: FontWeight.w700,
                                letterSpacing: 1.2,
                              ),
                            ),
                            const SizedBox(height: 8),
                            const Text(
                              'Type : TOTP, 6 chiffres, intervalle de 30 secondes. '
                              'Ne partagez pas cette clé. Elle ne sera plus affichée après activation.',
                            ),
                          ],
                          const SizedBox(height: 20),
                          TextField(
                            controller: _codeController,
                            keyboardType: TextInputType.number,
                            maxLength: 6,
                            autofocus: true,
                            decoration: const InputDecoration(
                              labelText: 'Code à 6 chiffres',
                              prefixIcon: Icon(Icons.pin_outlined),
                              counterText: '',
                            ),
                            onSubmitted: (_) => _submitCode(),
                          ),
                          if (_error != null) ...[
                            const SizedBox(height: 8),
                            Text(
                              _error!,
                              style: const TextStyle(color: AppColors.error),
                            ),
                          ],
                          const SizedBox(height: 20),
                          SizedBox(
                            width: double.infinity,
                            child: FilledButton(
                              onPressed: _isSubmitting ? null : _submitCode,
                              child: _isSubmitting
                                  ? const SizedBox(
                                      width: 20,
                                      height: 20,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                      ),
                                    )
                                  : Text(
                                      _isEnrolled
                                          ? 'Vérifier et continuer'
                                          : 'Activer et continuer',
                                    ),
                            ),
                          ),
                          if (_secret == null && !_isEnrolled) ...[
                            const SizedBox(height: 8),
                            TextButton(
                              onPressed: _isLoading ? null : _loadMfaState,
                              child: const Text('Recommencer la configuration'),
                            ),
                          ],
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
