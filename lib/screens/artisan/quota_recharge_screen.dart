import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../core/constants/app_constants.dart';
import '../../core/constants/colors.dart';
import '../../core/constants/text_styles.dart';
import '../../providers/artisan_provider.dart';
import '../../providers/auth_provider.dart';
import '../../widgets/custom_button.dart';

class QuotaRechargeScreen extends StatefulWidget {
  const QuotaRechargeScreen({super.key});

  @override
  State<QuotaRechargeScreen> createState() => _QuotaRechargeScreenState();
}

class _QuotaRechargeScreenState extends State<QuotaRechargeScreen> {
  String? _transactionId;
  bool _isLoading = false;
  String? _errorMessage;

  Future<void> _startRecharge() async {
    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    try {
      final result = await FirebaseFunctions.instance
          .httpsCallable('createQuotaRecharge')
          .call();
      final data = Map<String, dynamic>.from(result.data as Map);
      final transactionId = data['transactionId'] as String;
      final paymentUrl = Uri.parse(data['paymentUrl'] as String);

      if (!await launchUrl(paymentUrl, mode: LaunchMode.externalApplication)) {
        throw Exception('Impossible d’ouvrir la page de paiement.');
      }

      if (mounted) setState(() => _transactionId = transactionId);
    } on FirebaseFunctionsException catch (error) {
      if (mounted) setState(() => _errorMessage = error.message ?? 'Recharge impossible.');
    } catch (error) {
      if (mounted) setState(() => _errorMessage = error.toString());
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _confirmRecharge() async {
    final transactionId = _transactionId;
    if (transactionId == null) return;
    final authProvider = Provider.of<AuthProvider>(context, listen: false);
    final artisanProvider = Provider.of<ArtisanProvider>(context, listen: false);

    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    try {
      final result = await FirebaseFunctions.instance
          .httpsCallable('confirmQuotaRecharge')
          .call({'transactionId': transactionId});
      final data = Map<String, dynamic>.from(result.data as Map);

      if (data['status'] == 'completed') {
        final userId = authProvider.userModel?.id;
        if (userId != null) {
          await artisanProvider.loadArtisanProfile(userId);
        }
        if (!mounted) return;
        context.pop();
      } else if (data['status'] == 'failed') {
        setState(() {
          _transactionId = null;
          _errorMessage = 'Le paiement n’a pas été confirmé. Vous pouvez réessayer.';
        });
      } else {
        setState(() => _errorMessage = 'Paiement en attente. Réessayez la vérification dans un instant.');
      }
    } on FirebaseFunctionsException catch (error) {
      if (mounted) setState(() => _errorMessage = error.message ?? 'Vérification impossible.');
    } catch (error) {
      if (mounted) setState(() => _errorMessage = error.toString());
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final artisan = context.watch<ArtisanProvider>().currentArtisan;
    final quotaEpuise = artisan != null && artisan.prestationsRestantes <= 0;

    return Scaffold(
      backgroundColor: AppColors.greyLight,
      appBar: AppBar(
        backgroundColor: AppColors.primaryBlue,
        title: Text('Recharge du quota', style: AppTextStyles.h3.copyWith(color: AppColors.white)),
        iconTheme: const IconThemeData(color: AppColors.white),
      ),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Container(
            width: double.infinity,
            padding: const EdgeInsets.all(24),
            decoration: BoxDecoration(
              color: AppColors.white,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Votre quota est atteint', style: AppTextStyles.h2),
                const SizedBox(height: 12),
                Text(
                  'Rechargez 10 prestations pour ${AppConstants.prixRechargePrestations} FCFA. '
                  'Vous pourrez ensuite recevoir de nouvelles commandes.',
                  style: AppTextStyles.bodyMedium.copyWith(color: AppColors.greyDark),
                ),
                if (_errorMessage != null) ...[
                  const SizedBox(height: 16),
                  Text(_errorMessage!, style: AppTextStyles.bodyMedium.copyWith(color: AppColors.error)),
                ],
                const SizedBox(height: 24),
                if (_transactionId == null)
                  CustomButton(
                    text: 'Payer ${AppConstants.prixRechargePrestations} FCFA',
                    onPressed: _isLoading || !quotaEpuise ? null : _startRecharge,
                    isLoading: _isLoading,
                    backgroundColor: AppColors.primaryBlue,
                  )
                else
                  CustomButton(
                    text: 'Vérifier le paiement',
                    onPressed: _isLoading ? null : _confirmRecharge,
                    isLoading: _isLoading,
                    backgroundColor: AppColors.success,
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}