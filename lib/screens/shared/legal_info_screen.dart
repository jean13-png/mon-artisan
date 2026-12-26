import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../core/constants/colors.dart';
import '../../core/constants/text_styles.dart';
import '../../widgets/web_cookie_notice.dart';

class LegalInfoScreen extends StatelessWidget {
  final String document;

  const LegalInfoScreen({super.key, required this.document});

  String get _title => switch (document) {
        'legal' => 'Mentions légales',
        'terms' => 'Conditions générales d’utilisation',
        'cookies' => 'Politique relative aux cookies',
        _ => 'Politique de confidentialité',
      };

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.surface,
      appBar: AppBar(
        backgroundColor: AppColors.primaryBlue,
        title: Text(
          _title,
          style: AppTextStyles.h3.copyWith(color: AppColors.white),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          if (document != 'cookies') ...[
            _section('Responsable du traitement', [
              'HUGO SERVICES EB PLUS, représenté par son Gérant Monsieur DOSSOU Hugues Senan.',
              'Adresse : Abomey-Calavi, Quartier Cococodji.',
              'Téléphone : +229 01 97 33 89 31.',
              'E-mail : ydossou22@gmail.com.',
            ]),
            _section('Autorisation APDP', [
              'Traitement autorisé par l’Autorité de Protection des Données Personnelles (APDP) du Bénin suivant la Délibération n° 2026-677/AT/APDP/DST/SC du 21 octobre 2026 (valable 2 ans).',
            ]),
          ],
          if (document == 'terms') ...[
            _section('Objet du service', [
              'Mon Artisan facilite la mise en relation entre les clients et les artisans. Les utilisateurs s’engagent à fournir des informations exactes, à respecter les autres utilisateurs et à utiliser la plateforme conformément aux lois applicables.',
              'Les échanges et accords conclus entre utilisateurs restent sous leur responsabilité. La plateforme n’est pas partie à ces accords.',
            ]),
            _section('Compte utilisateur', [
              'Chaque utilisateur est responsable de la confidentialité de ses identifiants. Il peut demander l’accès, la rectification, l’export ou la suppression de ses données depuis les paramètres ou en écrivant à ydossou22@gmail.com.',
            ]),
            _section('Données personnelles', [
              'Les modalités de collecte et de traitement des données sont décrites dans la Politique de confidentialité accessible depuis les paramètres de l’application.',
            ]),
          ] else if (document == 'cookies') ...[
            _section('Résumé des durées', [
              'Choix relatif aux technologies facultatives sur le Web : 60 jours maximum dans le stockage local.',
              'Session Firebase Web : durée de la session du navigateur.',
              'Horodatage de dernière activité et jeton FCM de notification : supprimés après 60 jours d’inactivité. Une échéance de revue administrative est conservée pour le suivi à J+180.',
            ]),
            _section('Application mobile', [
              'L’application mobile ne dépose pas de cookies web. Elle utilise le stockage local nécessaire à son fonctionnement, notamment pour mémoriser certains choix d’utilisation.',
            ]),
            _section('Version Web : session et cookies', [
              'Firebase Authentication utilise le stockage de session du navigateur pour maintenir et sécuriser la connexion. La session est configurée pour la durée de la session du navigateur.',
              'Aucun cookie publicitaire ni outil analytique tiers n’est configuré dans l’application.',
            ]),
            _section('Préférence de la bannière', [
              'Votre choix d’accepter ou de refuser les technologies facultatives est conservé dans le stockage local du navigateur pendant 60 jours maximum. Cette préférence n’est pas un cookie.',
              'Aucun cookie publicitaire ni outil analytique tiers n’est actuellement configuré. Les traitements nécessaires à l’authentification, à la sécurité et au fonctionnement du service restent actifs quel que soit ce choix.',
            ]),
            if (kIsWeb)
              Card(
                color: AppColors.white,
                margin: const EdgeInsets.only(bottom: 14),
                child: ListTile(
                  leading: const Icon(Icons.tune),
                  title: const Text('Modifier mes préférences facultatives'),
                  subtitle: const Text(
                    'Vous pouvez changer votre choix à tout moment.',
                  ),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () async {
                    try {
                      await WebCookieNotice.openPreferences();
                    } catch (error) {
                      if (context.mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(
                            content: Text(
                              'Impossible d’ouvrir les préférences : $error',
                            ),
                          ),
                        );
                      }
                    }
                  },
                ),
              ),
            _section('Traces de connexion et d’activité', [
              'Le profil contient l’horodatage précis de dernière activité (lastActiveAt), mis à jour lors de la connexion et de certaines interactions, ainsi qu’un jeton FCM nécessaire aux notifications push lorsque cette fonctionnalité est activée. Une tâche quotidienne supprime ces deux valeurs après 60 jours d’inactivité. Le code de l’application n’enregistre volontairement ni adresse IP ni user-agent dans ce profil.',
              'À 165 jours d’inactivité, un avertissement est envoyé lorsque les notifications non essentielles sont autorisées. À 180 jours, l’accès est suspendu et une décision administrative est demandée. Si l’administration pseudonymise le compte, une copie de restauration protégée est conservée pendant 60 jours : une restauration reste possible durant ce délai. Une demande déposée avant l’échéance ouvre un délai de traitement administratif de 7 jours. Les médias Cloudinary sont supprimés dès la pseudonymisation et ne sont pas restaurés. À l’expiration, le compte, les données personnelles sauvegardées et la copie sont supprimés définitivement. Un verrou technique limité à l’identifiant du compte est conservé au maximum deux heures pour l’expiration des jetons de connexion. La pseudonymisation temporaire n’est pas une anonymisation irréversible.',
              'Une échéance dérivée (activityReviewDueAt) est conservée pour déclencher la revue à J+180 après la purge de lastActiveAt. Les demandes de maintien ou de restauration sont examinées par l’administration.',
            ]),
            _section('Journaux d’audit', [
              'Les journaux d’audit reçoivent une échéance de 60 jours. Dans le code actuel, leur suppression est effectuée par une action d’administration protégée par le second facteur. Une éventuelle règle de suppression automatique configurée dans Firebase Console doit être vérifiée séparément.',
            ]),
            _section('Contrôle et référence APDP', [
              'Vous pouvez fermer votre session depuis l’application. Les cookies et données de site peuvent être supprimés depuis les paramètres du navigateur.',
              'Référence : point 3.d de l’autorisation APDP relative à l’information sur les cookies et les traces de connexion, leurs finalités et leurs durées de conservation.',
            ]),
            _apdpReference(context),
          ] else if (document == 'legal') ...[
            _section('Éditeur', [
              'Mon Artisan est éditée par l’établissement HUGO SERVICES EB PLUS, représenté par son Gérant Monsieur DOSSOU Hugues Senan.',
              'Adresse : Abomey-Calavi, Quartier Cococodji.',
              'Téléphone : +229 01 97 33 89 31.',
              'E-mail : ydossou22@gmail.com.',
            ]),
            _section('Hébergement et autorisation', [
              'Les services applicatifs utilisent l’infrastructure Firebase/Google. Les données sont hébergées sur l’infrastructure Cloud de Google LLC (États-Unis).',
              'Traitement autorisé par l’Autorité de Protection des Données Personnelles (APDP) du Bénin suivant la Délibération n° 2026-677/AT/APDP/DST/SC du 21 octobre 2026 (valable 2 ans).',
            ]),
          ] else ...[
            _section('Données collectées', [
              'Selon les fonctionnalités utilisées, Mon Artisan traite le nom, les prénoms, l’adresse e-mail, le téléphone, la localisation géographique, la photo de profil, les certificats professionnels (CQM), les métiers, la ville, le quartier, les données de compte, les traces nécessaires au service et le jeton technique FCM pour les notifications push.',
              'Le code de l’application n’enregistre pas volontairement l’adresse IP ni l’identifiant matériel du terminal. Le jeton FCM est supprimé après 60 jours d’inactivité.',
            ]),
            _section('Finalités', [
              'Les données servent à la mise en relation des clients et artisans, à la gestion des comptes, à la vérification d’identité, à l’amélioration du service et de l’expérience utilisateur.',
              'Les profils artisans disponibles peuvent aussi apparaître dans les résultats du site public avec le nom, la photo de profil, le métier, la ville et le quartier, l’expérience, les avis et le statut de vérification. Le site ne publie pas le téléphone, l’e-mail, la position GPS précise ni les données financières de l’artisan.',
              'Les données ne sont pas vendues ni utilisées à des fins commerciales par des tiers, et ne sont pas interconnectées avec d’autres fichiers. Google/Firebase et Cloudinary traitent les données nécessaires à l’hébergement et aux médias. Lorsqu’un artisan lance une recharge de prestations, son identifiant de compte, son e-mail et son téléphone sont transmis à FedaPay pour traiter cette opération.',
            ]),
            _section('Transfert international', [
              'Les données principales sont hébergées sur l’infrastructure Cloud de Google LLC (États-Unis) ; les médias sont stockés par Cloudinary. Pour une recharge de prestations uniquement, les coordonnées nécessaires à l’opération sont communiquées à FedaPay. Le consentement au transfert Google et au traitement des médias Cloudinary est recueilli à l’inscription.',
            ]),
            _section('Conservation', [
              'Après 180 jours d’inactivité, l’accès au compte est suspendu et une revue administrative est ouverte. Si l’administration choisit la pseudonymisation, les données personnelles actives sont retirées ou remplacées et une copie de restauration protégée est conservée pendant 60 jours. Le titulaire peut demander une restauration pendant cette période; l’administration décide de la réactivation. Une demande déposée avant l’échéance ouvre un délai de traitement administratif de 7 jours. Les médias Cloudinary sont supprimés lors de la pseudonymisation et ne sont pas restaurés. À l’expiration, la copie et le compte Firebase Authentication sont supprimés définitivement. Un verrou technique limité à l’identifiant du compte est conservé au maximum deux heures pour l’expiration des jetons de connexion. Tant que la copie de restauration existe, le traitement est réversible et ne constitue pas une anonymisation irréversible. Les cookies de session web expirent à la fermeture de la session.',
            ]),
            _section('Vos droits et contact', [
              'Vous pouvez demander l’accès, la rectification, la portabilité, l’opposition ou la suppression de vos données en écrivant à ydossou22@gmail.com ou en utilisant la section « Confidentialité et données personnelles » dans les paramètres.',
            ]),
          ],
          const SizedBox(height: 12),
          Text(
            'Dernière mise à jour : 26 décembre 2026',
            style: AppTextStyles.bodySmall,
            textAlign: TextAlign.center,
          ),
        ],
      ),
    );
  }

  Widget _section(String title, List<String> paragraphs) {
    return Card(
      color: AppColors.white,
      margin: const EdgeInsets.only(bottom: 14),
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: AppTextStyles.h3),
            const SizedBox(height: 10),
            for (final paragraph in paragraphs) ...[
              Text(paragraph, style: AppTextStyles.bodyMedium),
              const SizedBox(height: 8),
            ],
          ],
        ),
      ),
    );
  }

  Widget _apdpReference(BuildContext context) {
    return Card(
      color: AppColors.white,
      margin: const EdgeInsets.only(bottom: 14),
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Site de l’APDP du Bénin', style: AppTextStyles.h3),
            const SizedBox(height: 8),
            Text(
              'Consultez les ressources publiques de l’Autorité de Protection des Données Personnelles. Vérifiez auprès de l’APDP le modèle précis à utiliser.',
              style: AppTextStyles.bodyMedium,
            ),
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                onPressed: () async {
                  final opened = await launchUrl(
                    Uri.parse('https://www.apdp.bj/'),
                  );
                  if (!opened && context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Impossible d’ouvrir le site de l’APDP'),
                      ),
                    );
                  }
                },
                icon: const Icon(Icons.open_in_new),
                label: const Text('www.apdp.bj'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
