import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../providers/auth_provider.dart';
import '../../screens/shared/splash_screen.dart';
import '../../screens/auth/role_selection_screen.dart';
import '../../screens/auth/login_screen.dart';
import '../../screens/auth/register_screen.dart';
import '../../screens/auth/contrat_engagement_screen.dart';
import '../../screens/auth/forgot_password_screen.dart';
import '../../screens/client/home_client_screen.dart';
import '../../screens/client/all_categories_screen.dart';
import '../../screens/client/category_metiers_screen.dart';
import '../../screens/client/search_artisan_screen.dart';
import '../../screens/client/artisan_profile_screen.dart';
import '../../screens/client/create_commande_screen.dart';
import '../../screens/artisan/home_artisan_screen.dart';
import '../../screens/artisan/quota_recharge_screen.dart';
import '../../screens/admin/admin_dashboard_screen.dart';
import '../../screens/admin/artisans_validation_screen.dart';
import '../../screens/admin/agents_management_screen.dart';
import '../../screens/admin/users_management_screen.dart';
import '../../screens/admin/admin_reports_screen.dart';
import '../../screens/admin/admin_transactions_screen.dart';
import '../../screens/admin/admin_annulation_feedbacks_screen.dart';
import '../../screens/admin/admin_support_screen.dart';
import '../../screens/admin/inactive_accounts_screen.dart';
import '../../screens/admin/audit_logs_screen.dart';
import '../../screens/admin/admin_mfa_screen.dart';
import '../../screens/artisan/commande_detail_screen.dart';
import '../../screens/artisan/envoyer_devis_screen.dart';
import '../../screens/artisan/complete_profile_screen.dart';
import '../../screens/client/commandes_history_screen.dart';
import '../../screens/client/rate_artisan_screen.dart';
import '../../screens/shared/notifications_screen.dart';
import '../../screens/shared/edit_profile_screen.dart';
import '../../screens/shared/settings_screen.dart';
import '../../screens/shared/chat_screen.dart';
import '../../screens/shared/change_password_screen.dart';
import '../../screens/shared/location_picker_screen.dart';
import '../../screens/shared/legal_info_screen.dart';
import '../../screens/shared/privacy_data_screen.dart';
import '../../screens/shared/inactive_account_screen.dart';
import '../../models/artisan_model.dart';
import '../../models/commande_model.dart';

class AppRouter {
  // ── Routes publiques ───────────────────────────────────────────────────────
  static const String splash = '/';
  static const String roleSelection = '/role-selection';
  static const String login = '/login';
  static const String forgotPassword = '/forgot-password';
  static const String register = '/register';
  static const String contratEngagement = '/contrat-engagement';

  // ── Routes protégées : client ──────────────────────────────────────────────
  static const String homeClient = '/home-client';
  static const String allCategories = '/all-categories';
  static const String categoryMetiers = '/category-metiers';
  static const String searchArtisan = '/search-artisan';
  static const String artisanProfile = '/artisan-profile';
  static const String createCommande = '/create-commande';
  static const String commandesHistory = '/commandes-history';
  static const String rateArtisan = '/rate-artisan';
  static const String locationPicker = '/location-picker';

  // ── Routes protégées : artisan ─────────────────────────────────────────────
  static const String homeArtisan = '/home-artisan';
  static const String quotaRecharge = '/artisan/recharge';
  static const String commandeDetail = '/commande-detail';
  static const String envoyerDevis = '/artisan/envoyer-devis';
  static const String completeProfile = '/complete-profile';

  // ── Routes protégées : admin ───────────────────────────────────────────────
  static const String adminDashboard = '/admin-dashboard';
  static const String adminValidateArtisans = '/admin/validate-artisans';
  static const String adminManageAgents = '/admin/manage-agents';
  static const String adminManageUsers = '/admin/manage-users';
  static const String adminReports = '/admin/reports';
  static const String adminTransactions = '/admin/transactions';
  static const String adminAnnulationFeedbacks = '/admin/annulation-feedbacks';
  static const String adminSupport = '/admin/support';
  static const String adminInactiveAccounts = '/admin/inactive-accounts';
  static const String adminAuditLogs = '/admin/audit-logs';

  // ── Routes protégées : communes ────────────────────────────────────────────
  static const String notifications = '/notifications';
  static const String editProfile = '/edit-profile';
  static const String settings = '/settings';
  static const String changePassword = '/change-password';
  static const String chat = '/chat';
  static const String privacyPolicy = '/privacy-policy';
  static const String termsOfUse = '/terms-of-use';
  static const String cookiePolicy = '/politique-cookies';
  static const String legalNotice = '/mentions-legales';
  static const String privacyData = '/confidentialite-donnees';
  static const String expiredPassword = '/admin/password-expire';
  static const String adminMfa = '/admin/verification';
  static const String inactiveAccount = '/account-review';

  // ── Ensembles de routes par niveau d'accès ────────────────────────────────
  static const _publicRoutes = {
    splash,
    roleSelection,
    login,
    forgotPassword,
    register,
    contratEngagement,
    privacyPolicy,
    termsOfUse,
    cookiePolicy,
    legalNotice,
  };
  static const _adminRoutes = {
    adminDashboard,
    adminValidateArtisans,
    adminManageAgents,
    adminManageUsers,
    adminReports,
    adminTransactions,
    adminAnnulationFeedbacks,
    adminSupport,
    adminInactiveAccounts,
    adminAuditLogs,
  };
  static const _clientRoutes = {
    homeClient,
    allCategories,
    categoryMetiers,
    searchArtisan,
    artisanProfile,
    createCommande,
    commandesHistory,
    rateArtisan,
    locationPicker,
  };
  static const _artisanRoutes = {
    homeArtisan,
    quotaRecharge,
    envoyerDevis,
    completeProfile,
  };

  // ── Factory ───────────────────────────────────────────────────────────────
  static GoRouter create(AuthProvider authProvider) => GoRouter(
        initialLocation: splash,
        refreshListenable: authProvider,
        // Utiliser uri.path : matchedLocation peut être obsolète pendant la résolution
        // (et GoRouter du hot reload peut rester sans les routes nouvellement ajoutées — redémarrage complet conseillé).
        redirect: (context, state) => _guard(authProvider, state.uri.path),
        routes: [
          GoRoute(
            path: splash,
            builder: (context, state) => const SplashScreen(),
          ),
          GoRoute(
            path: roleSelection,
            builder: (context, state) => const RoleSelectionScreen(),
          ),
          GoRoute(
            path: login,
            builder: (context, state) => const LoginScreen(),
          ),
          GoRoute(
            path: forgotPassword,
            builder: (context, state) => const ForgotPasswordScreen(),
          ),
          GoRoute(
            path: register,
            builder: (context, state) {
              final role = state.uri.queryParameters['role'] ?? 'client';
              return RegisterScreen(role: role);
            },
          ),
          GoRoute(
            path: contratEngagement,
            builder: (context, state) => const ContratEngagementScreen(),
          ),
          GoRoute(
            path: homeClient,
            builder: (context, state) => const HomeClientScreen(),
          ),
          GoRoute(
            path: homeArtisan,
            builder: (context, state) => const HomeArtisanScreen(),
          ),
          GoRoute(
            path: quotaRecharge,
            builder: (context, state) => const QuotaRechargeScreen(),
          ),
          GoRoute(
            path: adminDashboard,
            builder: (context, state) => const AdminDashboardScreen(),
          ),
          GoRoute(
            path: adminValidateArtisans,
            builder: (context, state) => const ArtisansValidationScreen(),
          ),
          GoRoute(
            path: adminManageAgents,
            builder: (context, state) => const AgentsManagementScreen(),
          ),
          GoRoute(
            path: adminManageUsers,
            builder: (context, state) => const UsersManagementScreen(),
          ),
          GoRoute(
            path: adminReports,
            builder: (context, state) => const AdminReportsScreen(),
          ),
          GoRoute(
            path: adminTransactions,
            builder: (context, state) => const AdminTransactionsScreen(),
          ),
          GoRoute(
            path: adminAnnulationFeedbacks,
            builder: (context, state) => const AdminAnnulationFeedbacksScreen(),
          ),
          GoRoute(
            path: adminSupport,
            builder: (context, state) => const AdminSupportScreen(),
          ),
          GoRoute(
            path: adminInactiveAccounts,
            builder: (context, state) => const InactiveAccountsScreen(),
          ),
          GoRoute(
            path: adminAuditLogs,
            builder: (context, state) => const AuditLogsScreen(),
          ),
          GoRoute(
            path: allCategories,
            builder: (context, state) => const AllCategoriesScreen(),
          ),
          GoRoute(
            path: categoryMetiers,
            builder: (context, state) {
              final p = state.uri.queryParameters;
              return CategoryMetiersScreen(
                categorie: p['categorie'] ?? '',
                initialVille: p['ville'],
              );
            },
          ),
          GoRoute(
            path: searchArtisan,
            builder: (context, state) {
              final p = state.uri.queryParameters;
              return SearchArtisanScreen(
                metier: p['metier'],
                categorie: p['categorie'],
                ville: p['ville'],
                quartier: p['quartier'],
                query: p['query'],
                rayon: int.tryParse(p['rayon'] ?? '50') ?? 50,
              );
            },
          ),
          // C7 — Casts sécurisés : state.extra peut être null (deep-link, rechargement)
          GoRoute(
            path: artisanProfile,
            builder: (context, state) {
              final artisan = state.extra as ArtisanModel?;
              if (artisan == null)
                return const _ErrorScreen(message: 'Artisan introuvable');
              return ArtisanProfileScreen(artisan: artisan);
            },
          ),
          GoRoute(
            path: createCommande,
            builder: (context, state) {
              final artisan = state.extra as ArtisanModel?;
              if (artisan == null)
                return const _ErrorScreen(message: 'Artisan introuvable');
              return CreateCommandeScreen(artisan: artisan);
            },
          ),
          GoRoute(
            path: commandeDetail,
            builder: (context, state) {
              final commande = state.extra as CommandeModel?;
              if (commande == null)
                return const _ErrorScreen(message: 'Commande introuvable');
              return CommandeDetailScreen(commande: commande);
            },
          ),
          GoRoute(
            path: envoyerDevis,
            builder: (context, state) {
              final commande = state.extra as CommandeModel?;
              if (commande == null) {
                return const _ErrorScreen(message: 'Commande introuvable');
              }
              return EnvoyerDevisScreen(commande: commande);
            },
          ),
          GoRoute(
            path: commandesHistory,
            builder: (context, state) {
              final isArtisan = state.uri.queryParameters['role'] == 'artisan';
              return CommandesHistoryScreen(isArtisan: isArtisan);
            },
          ),
          GoRoute(
            path: notifications,
            builder: (context, state) => const NotificationsScreen(),
          ),
          GoRoute(
            path: editProfile,
            builder: (context, state) => const EditProfileScreen(),
          ),
          GoRoute(
            path: settings,
            builder: (context, state) => const SettingsScreen(),
          ),
          GoRoute(
            path: changePassword,
            builder: (context, state) => const ChangePasswordScreen(),
          ),
          GoRoute(
            path: completeProfile,
            builder: (context, state) => const CompleteProfileScreen(),
          ),
          GoRoute(
            path: chat,
            builder: (context, state) {
              final extra = state.extra as Map<String, dynamic>?;
              if (extra == null)
                return const _ErrorScreen(
                    message: 'Paramètres de chat manquants');
              return ChatScreen(
                otherUserId: extra['otherUserId'] as String,
                otherUserName: extra['otherUserName'] as String,
              );
            },
          ),
          GoRoute(
            path: rateArtisan,
            builder: (context, state) {
              final extra = state.extra as Map<String, dynamic>?;
              if (extra == null)
                return const _ErrorScreen(message: 'Paramètres manquants');
              return RateArtisanScreen(
                commandeId: extra['commandeId'] as String,
                artisanId: extra['artisanId'] as String,
                artisanName: extra['artisanName'] as String,
              );
            },
          ),
          GoRoute(
            path: locationPicker,
            builder: (context, state) => const LocationPickerScreen(),
          ),
          GoRoute(
            path: privacyPolicy,
            builder: (context, state) => LegalInfoScreen(
              document: state.uri.queryParameters['document'] ?? 'privacy',
            ),
          ),
          GoRoute(
            path: termsOfUse,
            builder: (context, state) => const LegalInfoScreen(
              document: 'terms',
            ),
          ),
          GoRoute(
            path: cookiePolicy,
            builder: (context, state) => const LegalInfoScreen(
              document: 'cookies',
            ),
          ),
          GoRoute(
            path: legalNotice,
            builder: (context, state) => const LegalInfoScreen(
              document: 'legal',
            ),
          ),
          GoRoute(
            path: privacyData,
            builder: (context, state) => const PrivacyDataScreen(),
          ),
          GoRoute(
            path: adminMfa,
            builder: (context, state) => const AdminMfaScreen(),
          ),
          GoRoute(
            path: inactiveAccount,
            builder: (context, state) => const InactiveAccountScreen(),
          ),
          GoRoute(
            path: expiredPassword,
            builder: (context, state) => const ChangePasswordScreen(
              isForcedAdminUpdate: true,
            ),
          ),
        ],
      );

  // ── Auth guard ────────────────────────────────────────────────────────────
  static String? _guard(AuthProvider auth, String location) {
    final path = Uri.parse(location).path;

    if (path == inactiveAccount) {
      if (!auth.isAuthenticated) return login;
      if (auth.userModel == null) return splash;
      return auth.isRetentionLocked ? null : _defaultRouteForUser(auth.userModel!);
    }
    if (auth.isAuthenticated && auth.isRetentionLocked) {
      return inactiveAccount;
    }

    if (path == adminMfa && !auth.isAuthenticated) return login;

    // 1. Routes publiques → toujours autorisées
    if (_publicRoutes.contains(path)) return null;

    // 3. Non authentifié → sélection de rôle
    if (!auth.isAuthenticated) {
      debugPrint('[GUARD] Non authentifié → roleSelection ($path)');
      return roleSelection;
    }

    // 4. Authentifié mais userModel pas encore chargé → splash (attente)
    if (auth.userModel == null) {
      debugPrint('[GUARD] userModel null → splash ($path)');
      return splash;
    }

    final user = auth.userModel!;
    if (path == adminMfa) {
      return user.hasRole('admin') ? null : _defaultRouteForUser(user);
    }
    if (user.hasRole('admin') && !auth.isAdminMfaVerified) {
      return adminMfa;
    }
    if (user.hasRole('admin') &&
        auth.isAdminPasswordExpired &&
        path != expiredPassword) {
      return expiredPassword;
    }

    // 5. Routes admin
    if (_adminRoutes.any((r) => path.startsWith(r))) {
      if (!user.hasRole('admin')) {
        debugPrint('[GUARD] Accès admin refusé pour ${user.email} ($path)');
        return _defaultRouteForUser(user);
      }
      return null;
    }

    // 6. Routes client
    if (_clientRoutes.contains(path)) {
      if (!user.hasRole('client') && !user.hasRole('admin')) {
        debugPrint('[GUARD] Accès client refusé pour ${user.email} ($path)');
        return _defaultRouteForUser(user);
      }
      return null;
    }

    // 7. Routes artisan
    if (_artisanRoutes.contains(path)) {
      if (!user.hasRole('artisan') && !user.hasRole('admin')) {
        debugPrint('[GUARD] Accès artisan refusé pour ${user.email} ($path)');
        return _defaultRouteForUser(user);
      }
      return null;
    }

    // 8. Routes communes protégées → tout utilisateur connecté
    return null;
  }

  static String _defaultRouteForUser(dynamic user) {
    if (user.hasRole('admin')) return adminDashboard;
    if (user.hasRole('artisan')) return homeArtisan;
    if (user.hasRole('client')) return homeClient;
    return roleSelection;
  }
}

// ── Widget d'erreur de navigation (C7) ────────────────────────────────────
class _ErrorScreen extends StatelessWidget {
  final String message;
  const _ErrorScreen({required this.message});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: BackButton(onPressed: () {
          if (Navigator.canPop(context)) {
            Navigator.pop(context);
          } else {
            context.go(AppRouter.roleSelection);
          }
        }),
      ),
      body: Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(Icons.error_outline, size: 64, color: Colors.grey),
            const SizedBox(height: 16),
            Text(message, style: const TextStyle(fontSize: 16)),
            const SizedBox(height: 24),
            ElevatedButton(
              onPressed: () => Navigator.canPop(context)
                  ? Navigator.pop(context)
                  : context.go(AppRouter.roleSelection),
              child: const Text('Retour'),
            ),
          ],
        ),
      ),
    );
  }
}
