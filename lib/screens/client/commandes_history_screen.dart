import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/constants/colors.dart';
import '../../core/constants/text_styles.dart';
import '../../providers/auth_provider.dart';
import '../../providers/commande_provider.dart';
import '../../models/commande_model.dart';
import '../../widgets/loading_widget.dart';
import 'rate_artisan_screen.dart';
import '../artisan/commande_detail_screen.dart';
import 'package:go_router/go_router.dart';
import '../../core/routes/app_router.dart';

class CommandesHistoryScreen extends StatefulWidget {
  final bool isArtisan;
  const CommandesHistoryScreen({super.key, this.isArtisan = false});

  @override
  State<CommandesHistoryScreen> createState() => _CommandesHistoryScreenState();
}

class _CommandesHistoryScreenState extends State<CommandesHistoryScreen> {
  String _selectedFilter = 'Toutes';
  final ScrollController _scrollController = ScrollController();

  @override
  void initState() {
    super.initState();
    _scrollController.addListener(_onScroll);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final authProvider = Provider.of<AuthProvider>(context, listen: false);
      if (authProvider.userModel != null) {
        if (widget.isArtisan) {
          Provider.of<CommandeProvider>(context, listen: false)
              .loadArtisanCommandes(authProvider.userModel!.id);
        } else {
          Provider.of<CommandeProvider>(context, listen: false)
              .loadClientCommandes(authProvider.userModel!.id);
        }
      }
    });
  }

  @override
  void dispose() {
    _scrollController.dispose();
    super.dispose();
  }

  void _onScroll() {
    if (_scrollController.position.pixels >=
        _scrollController.position.maxScrollExtent - 200) {
      final authProvider = Provider.of<AuthProvider>(context, listen: false);
      final commandeProvider =
          Provider.of<CommandeProvider>(context, listen: false);

      if (authProvider.userModel != null &&
          !commandeProvider.isLoading &&
          commandeProvider.hasMore) {
        if (widget.isArtisan) {
          commandeProvider.loadMoreArtisanCommandes(authProvider.userModel!.id);
        } else {
          commandeProvider.loadMoreClientCommandes(authProvider.userModel!.id);
        }
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final commandeProvider = Provider.of<CommandeProvider>(context);

    // Filtrer les commandes selon le filtre sélectionné
    final filteredCommandes = _selectedFilter == 'Toutes'
        ? commandeProvider.commandes
        : commandeProvider.commandes.where((c) {
            switch (_selectedFilter) {
              case 'En cours':
                return c.statut == 'en_attente' ||
                    c.statut == 'diagnostic_demande' ||
                    c.statut == 'devis_envoye' ||
                    c.statut == 'devis_accepte' ||
                    c.statut == 'acceptee' ||
                    c.statut == 'en_cours';
              case 'Terminées':
                return c.statut == 'terminee' || c.statut == 'validee';
              case 'Annulées':
                return c.statut == 'annulee' ||
                    c.statut == 'devis_refuse' ||
                    c.statut == 'refusee';
              default:
                return true;
            }
          }).toList();

    return Scaffold(
      backgroundColor: AppColors.greyLight,
      appBar: AppBar(
        backgroundColor: AppColors.primaryBlue,
        elevation: 0,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back, color: AppColors.white),
          onPressed: () {
            if (Navigator.canPop(context)) {
              Navigator.pop(context);
            } else {
              if (widget.isArtisan) {
                context.go(AppRouter.homeArtisan);
              } else {
                context.go(AppRouter.homeClient);
              }
            }
          },
        ),
        title: Text(
          'Mes commandes',
          style: AppTextStyles.h3.copyWith(color: AppColors.white),
        ),
      ),
      body: Column(
        children: [
          // Filtres
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(16),
            color: AppColors.white,
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  _buildFilterChip('Toutes'),
                  const SizedBox(width: 8),
                  _buildFilterChip('En cours'),
                  const SizedBox(width: 8),
                  _buildFilterChip('Terminées'),
                  const SizedBox(width: 8),
                  _buildFilterChip('Annulées'),
                ],
              ),
            ),
          ),

          // Liste des commandes
          Expanded(
            child: commandeProvider.isLoading
                ? const LoadingWidget(message: 'Chargement...')
                : filteredCommandes.isEmpty
                    ? Center(
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(
                              Icons.inbox_outlined,
                              size: 64,
                              color: AppColors.greyMedium,
                            ),
                            const SizedBox(height: 16),
                            Text(
                              'Aucune commande',
                              style: AppTextStyles.h3.copyWith(
                                color: AppColors.greyDark,
                              ),
                            ),
                            const SizedBox(height: 8),
                            Text(
                              'Vos commandes apparaîtront ici',
                              style: AppTextStyles.bodyMedium.copyWith(
                                color: AppColors.greyMedium,
                              ),
                            ),
                          ],
                        ),
                      )
                    : RefreshIndicator(
                        onRefresh: () async {
                          final authProvider =
                              Provider.of<AuthProvider>(context, listen: false);
                          if (authProvider.userModel != null) {
                            if (widget.isArtisan) {
                              await commandeProvider.loadArtisanCommandes(
                                  authProvider.userModel!.id);
                            } else {
                              await commandeProvider.loadClientCommandes(
                                  authProvider.userModel!.id);
                            }
                          }
                        },
                        child: ListView.builder(
                          controller: _scrollController,
                          padding: const EdgeInsets.all(16),
                          itemCount: filteredCommandes.length +
                              (commandeProvider.hasMore ? 1 : 0),
                          itemBuilder: (context, index) {
                            if (index < filteredCommandes.length) {
                              final commande = filteredCommandes[index];
                              return _buildCommandeCard(commande);
                            } else {
                              return const Padding(
                                padding: EdgeInsets.symmetric(vertical: 32),
                                child:
                                    Center(child: CircularProgressIndicator()),
                              );
                            }
                          },
                        ),
                      ),
          ),
        ],
      ),
    );
  }

  Widget _buildFilterChip(String label) {
    final isSelected = _selectedFilter == label;
    return GestureDetector(
      onTap: () {
        setState(() {
          _selectedFilter = label;
        });
      },
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        decoration: BoxDecoration(
          color: isSelected ? AppColors.primaryBlue : AppColors.greyLight,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: isSelected ? AppColors.primaryBlue : AppColors.greyMedium,
          ),
        ),
        child: Text(
          label,
          style: AppTextStyles.bodyMedium.copyWith(
            color: isSelected ? AppColors.white : AppColors.greyDark,
            fontWeight: isSelected ? FontWeight.w600 : FontWeight.normal,
          ),
        ),
      ),
    );
  }

  Widget _buildCommandeCard(dynamic commande) {
    return GestureDetector(
      onTap: () {
        Navigator.push(
          context,
          MaterialPageRoute(
            builder: (context) =>
                CommandeDetailScreen(commande: commande as CommandeModel),
          ),
        );
      },
      child: Container(
        margin: const EdgeInsets.only(bottom: 16),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(12),
          boxShadow: [
            BoxShadow(
              color: AppColors.black.withOpacity(0.08),
              blurRadius: 8,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    commande.metier,
                    style: AppTextStyles.bodyLarge.copyWith(
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: _getStatutColor(commande.statut).withOpacity(0.1),
                    borderRadius: BorderRadius.circular(4),
                  ),
                  child: Text(
                    _getStatutText(commande.statut),
                    style: AppTextStyles.bodySmall.copyWith(
                      color: _getStatutColor(commande.statut),
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              commande.description,
              style: AppTextStyles.bodyMedium.copyWith(
                color: AppColors.greyDark,
              ),
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Icon(
                  Icons.location_on_outlined,
                  size: 16,
                  color: AppColors.greyDark,
                ),
                const SizedBox(width: 4),
                Expanded(
                  child: Text(
                    '${commande.ville} - ${commande.quartier}',
                    style: AppTextStyles.bodySmall.copyWith(
                      color: AppColors.greyDark,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 4),
            Row(
              children: [
                Icon(
                  Icons.calendar_today,
                  size: 16,
                  color: AppColors.greyDark,
                ),
                const SizedBox(width: 4),
                Expanded(
                  child: Text(
                    '${commande.dateIntervention.day}/${commande.dateIntervention.month}/${commande.dateIntervention.year} à ${commande.heureIntervention}',
                    style: AppTextStyles.bodySmall.copyWith(
                      color: AppColors.greyDark,
                    ),
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Expanded(
                  child: Text(
                    commande.montant > 0
                        ? '${commande.montant.toStringAsFixed(0)} FCFA'
                        : 'Prix à convenir avec l\'artisan',
                    style: AppTextStyles.bodyLarge.copyWith(
                      color: commande.montant > 0
                          ? AppColors.primaryBlue
                          : AppColors.warning,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                if (['acceptee', 'en_cours', 'terminee']
                        .contains(commande.statut) &&
                    commande.noteArtisan == null)
                  ElevatedButton(
                    onPressed: () => _validerPrestation(commande),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.success,
                      padding: const EdgeInsets.symmetric(
                          horizontal: 16, vertical: 8),
                    ),
                    child: Text(
                      'Travail terminé',
                      style: AppTextStyles.bodySmall.copyWith(
                        color: AppColors.white,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  )
                else if ((commande.statut == 'validee' ||
                        commande.paiementStatut == 'debloque') &&
                    commande.noteArtisan == null)
                  TextButton(
                    onPressed: () async {
                      final result = await Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (context) => RateArtisanScreen(
                            commandeId: commande.id,
                            artisanId: commande.artisanId,
                            artisanName: 'Artisan',
                          ),
                        ),
                      );
                      if (result == true && mounted) {
                        final authProvider =
                            Provider.of<AuthProvider>(context, listen: false);
                        if (authProvider.userModel != null) {
                          Provider.of<CommandeProvider>(context, listen: false)
                              .loadClientCommandes(authProvider.userModel!.id);
                        }
                      }
                    },
                    child: Text(
                      'Noter l\'artisan',
                      style: AppTextStyles.bodySmall.copyWith(
                        color: AppColors.primaryBlue,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Color _getStatutColor(String statut) {
    switch (statut) {
      case 'en_attente':
      case 'diagnostic_demande':
        return AppColors.warning;
      case 'devis_envoye':
        return AppColors.primaryBlue;
      case 'devis_accepte':
        return AppColors.success;
      case 'devis_refuse':
        return AppColors.error;
      case 'acceptee':
      case 'en_cours':
        return AppColors.primaryBlue;
      case 'terminee':
        return AppColors.warning;
      case 'validee':
        return AppColors.success;
      case 'annulee':
        return AppColors.error;
      case 'refusee':
        return AppColors.error;
      default:
        return AppColors.greyDark;
    }
  }

  String _getStatutText(String statut) {
    switch (statut) {
      case 'en_attente':
        return 'En attente';
      case 'diagnostic_demande':
        return 'Diagnostic demandé';
      case 'devis_envoye':
        return 'Devis reçu';
      case 'devis_accepte':
        return 'Devis accepté';
      case 'devis_refuse':
        return 'Devis refusé';
      case 'acceptee':
        return 'Acceptée';
      case 'en_cours':
        return 'En cours';
      case 'terminee':
        return 'À valider';
      case 'validee':
        return 'Validée';
      case 'annulee':
        return 'Annulée';
      case 'refusee':
        return 'Refusée';
      default:
        return statut;
    }
  }

  Future<void> _validerPrestation(CommandeModel commande) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Prestation terminée ?'),
        content: const Text(
            'Confirmer la fin des travaux décomptera 1 prestation de l’artisan. Vous pourrez ensuite donner un avis facultatif.'),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Pas encore')),
          ElevatedButton(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Oui, terminé')),
        ],
      ),
    );
    if (confirmed != true) return;

    final provider = Provider.of<CommandeProvider>(context, listen: false);
    final success = await provider.validerPrestation(commandeId: commande.id);
    if (!mounted) return;

    if (!success) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(provider.errorMessage ?? 'Validation impossible'),
          backgroundColor: AppColors.error,
        ),
      );
      return;
    }

    await Navigator.push<bool>(
      context,
      MaterialPageRoute(
        builder: (context) => RateArtisanScreen(
          commandeId: commande.id,
          artisanId: commande.artisanId,
          artisanName: 'Artisan',
        ),
      ),
    );

    if (mounted) {
      final userId =
          Provider.of<AuthProvider>(context, listen: false).userModel?.id;
      if (userId != null) {
        await Provider.of<CommandeProvider>(context, listen: false)
            .loadClientCommandes(userId);
      }
    }
  }
}
