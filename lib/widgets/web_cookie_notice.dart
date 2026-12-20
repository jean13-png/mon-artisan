import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../core/constants/colors.dart';

class WebCookieNotice extends StatefulWidget {
  final Widget child;

  const WebCookieNotice({super.key, required this.child});

  @override
  State<WebCookieNotice> createState() => _WebCookieNoticeState();
}

class _WebCookieNoticeState extends State<WebCookieNotice> {
  static const _acknowledgedAtKey = 'cookie_notice_acknowledged_at';
  bool _visible = false;

  @override
  void initState() {
    super.initState();
    if (kIsWeb) _loadAcknowledgement();
  }

  Future<void> _loadAcknowledgement() async {
    final preferences = await SharedPreferences.getInstance();
    final acknowledgedAt = preferences.getInt(_acknowledgedAtKey);
    final stillValid = acknowledgedAt != null &&
        DateTime.now().millisecondsSinceEpoch - acknowledgedAt <
            const Duration(days: 60).inMilliseconds;
    if (!stillValid) await preferences.remove(_acknowledgedAtKey);
    if (mounted) setState(() => _visible = !stillValid);
  }

  Future<void> _acknowledge() async {
    final preferences = await SharedPreferences.getInstance();
    await preferences.setInt(
      _acknowledgedAtKey,
      DateTime.now().millisecondsSinceEpoch,
    );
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
                      'Mon Artisan utilise le stockage de session Firebase pour sécuriser votre connexion. '
                      'Aucun cookie publicitaire ou outil analytique tiers n’est configuré. '
                      'La session web prend fin avec la session du navigateur. Consultez la politique cookies pour en savoir plus.',
                    ),
                    Align(
                      alignment: Alignment.centerRight,
                      child: TextButton(
                        onPressed: _acknowledge,
                        child: const Text('J’ai compris'),
                      ),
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
