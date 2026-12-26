import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../core/constants/colors.dart';

class WebCookieNotice extends StatefulWidget {
  static const _choiceKey = 'cookie_notice_optional_choice';
  static const _choiceAtKey = 'cookie_notice_choice_at';
  static const _legacyAcknowledgedAtKey = 'cookie_notice_acknowledged_at';
  static final ValueNotifier<int> _preferencesRevision = ValueNotifier(0);

  final Widget child;
  final VoidCallback onOpenPolicy;

  const WebCookieNotice({
    super.key,
    required this.child,
    required this.onOpenPolicy,
  });

  static Future<void> openPreferences() async {
    final preferences = await SharedPreferences.getInstance();
    await preferences.remove(_choiceKey);
    await preferences.remove(_choiceAtKey);
    await preferences.remove(_legacyAcknowledgedAtKey);
    _preferencesRevision.value++;
  }

  @override
  State<WebCookieNotice> createState() => _WebCookieNoticeState();
}

class _WebCookieNoticeState extends State<WebCookieNotice> {
  bool _visible = false;

  @override
  void initState() {
    super.initState();
    if (kIsWeb) {
      WebCookieNotice._preferencesRevision.addListener(_loadChoice);
      _loadChoice();
    }
  }

  @override
  void dispose() {
    if (kIsWeb) {
      WebCookieNotice._preferencesRevision.removeListener(_loadChoice);
    }
    super.dispose();
  }

  Future<void> _loadChoice() async {
    try {
      final preferences = await SharedPreferences.getInstance();
      final choice = preferences.getString(WebCookieNotice._choiceKey);
      final choiceAt = preferences.getInt(WebCookieNotice._choiceAtKey);
      final age = choiceAt == null
          ? null
          : DateTime.now().millisecondsSinceEpoch - choiceAt;
      final stillValid = age != null &&
          age >= 0 &&
          age < const Duration(days: 60).inMilliseconds &&
          (choice == 'accepted' || choice == 'rejected');
      if (!stillValid) {
        await preferences.remove(WebCookieNotice._choiceKey);
        await preferences.remove(WebCookieNotice._choiceAtKey);
        await preferences.remove(WebCookieNotice._legacyAcknowledgedAtKey);
      }
      if (mounted) setState(() => _visible = !stillValid);
    } catch (error) {
      if (mounted) {
        setState(() => _visible = true);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Impossible de charger votre choix : $error')),
        );
      }
    }
  }

  Future<void> _saveChoice(bool accepted) async {
    try {
      final preferences = await SharedPreferences.getInstance();
      await preferences.setString(
        WebCookieNotice._choiceKey,
        accepted ? 'accepted' : 'rejected',
      );
      await preferences.setInt(
        WebCookieNotice._choiceAtKey,
        DateTime.now().millisecondsSinceEpoch,
      );
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Impossible d’enregistrer votre choix : $error'),
          ),
        );
      }
      return;
    }
    if (mounted) setState(() => _visible = false);
  }

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        widget.child,
        if (_visible)
          Positioned(
            left: 16,
            right: 16,
            bottom: 16,
            child: Material(
              elevation: 12,
              color: AppColors.white,
              borderRadius: BorderRadius.circular(16),
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Cookies et traces techniques',
                      style: TextStyle(
                        color: AppColors.primaryBlue,
                        fontWeight: FontWeight.w700,
                        fontSize: 16,
                      ),
                    ),
                    const SizedBox(height: 8),
                    const Text(
                      'Les traces techniques de connexion servent à la sécurité et à la gestion des comptes. '
                      'L’horodatage précis de dernière activité et le jeton de notification sont supprimés après '
                      '60 jours d’inactivité. Firebase Authentication conserve la session web jusqu’à la fermeture '
                      'de la session du navigateur. Aucun cookie publicitaire ni outil analytique tiers n’est configuré. '
                      'Vous pouvez accepter ou refuser les technologies facultatives ; les traitements essentiels '
                      'au service restent actifs. Votre choix est conservé 60 jours dans le stockage local. '
                      'Consultez la politique complète pour les finalités et les durées.',
                    ),
                    Wrap(
                      alignment: WrapAlignment.spaceBetween,
                      spacing: 8,
                      runSpacing: 4,
                      children: [
                        TextButton(
                          onPressed: widget.onOpenPolicy,
                          child: const Text('Politique complète'),
                        ),
                        OutlinedButton(
                          onPressed: () => _saveChoice(false),
                          child: const Text('Refuser les facultatifs'),
                        ),
                        FilledButton(
                          onPressed: () => _saveChoice(true),
                          child: const Text('Accepter les facultatifs'),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
      ],
    );
  }
}
