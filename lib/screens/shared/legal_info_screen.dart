import 'package:flutter/material.dart';
import '../../core/constants/colors.dart';
import '../../core/constants/text_styles.dart';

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
          _section('Responsable du traitement', [
            'HUGO SERVICES EB PLUS, représenté par son Gérant Monsieur DOSSOU Hugues Senan.',
            'Adresse : Abomey-Calavi, Quartier Cococodji.',
            'Téléphone : +229 01 97 33 89 31.',
            'E-mail : ydossou22@gmail.com.',
          ]),
          _section('Autorisation APDP', [
            'Traitement autorisé par l’Autorité de Protection des Données Personnelles (APDP) du Bénin suivant la Délibération n° 2026-677/AT/APDP/DST/SC du 21 octobre 2026 (valable 2 ans).',
          ]),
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
            _section('Cookies et stockage technique', [
              'L’application mobile ne dépose pas de cookies web. Elle utilise le stockage local nécessaire au fonctionnement de l’application.',
              'Pour la version web, Firebase Authentication utilise le stockage navigateur pour maintenir la session et sécuriser l’authentification. Aucun outil publicitaire ou analytique tiers n’est configuré dans l’application.',
              'La session web est configurée pour la durée de la session du navigateur. La préférence qui mémorise l’accusé de lecture de cette information est conservée au maximum 60 jours dans le stockage local du navigateur ; ce n’est pas un cookie.',
              'Les traces d’activité de compte sont conservées dans le profil pour la gestion de l’inactivité ; aucune adresse IP ni référence de terminal n’est volontairement enregistrée par le code de l’application. Les journaux d’audit de l’application expirent après 60 jours et leur suppression est validée par un administrateur.',
            ]),
            _section('Contrôle', [
              'Vous pouvez fermer votre session depuis l’application. La suppression des cookies et données de site peut aussi être faite depuis les paramètres du navigateur.',
            ]),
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
              'Selon les fonctionnalités utilisées, Mon Artisan traite le nom, les prénoms, l’adresse e-mail, le téléphone, la localisation géographique, la photo de profil, les certificats professionnels (CQM), les métiers, la ville, le quartier, les données de compte et les traces nécessaires au fonctionnement du service.',
              'Le code de l’application n’enregistre pas volontairement l’adresse IP ni l’identifiant matériel du terminal dans le profil utilisateur.',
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
              'La durée de référence est de six mois après la dernière activité constatée. À l’échéance, le compte est placé en attente de validation administrative et n’est pas supprimé automatiquement. Les cookies de session web expirent à la fermeture de la session.',
            ]),
            _section('Vos droits et contact', [
              'Vous pouvez demander l’accès, la rectification, la portabilité, l’opposition ou la suppression de vos données en écrivant à ydossou22@gmail.com ou en utilisant la section « Confidentialité et données personnelles » dans les paramètres.',
            ]),
          ],
          const SizedBox(height: 12),
          Text(
            'Dernière mise à jour : 11 décembre 2026',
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
}
