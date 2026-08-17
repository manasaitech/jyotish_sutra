import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../../../theme/colors.dart';
import '../../../../shared/widgets/premium_card.dart';
import '../../../../shared/widgets/premium_button.dart';
import '../../../../shared/widgets/loading_indicator.dart';
import '../providers/subscription_provider.dart';

class SubscriptionScreen extends ConsumerStatefulWidget {
  const SubscriptionScreen({super.key});

  @override
  ConsumerState<SubscriptionScreen> createState() => _SubscriptionScreenState();
}

class _SubscriptionScreenState extends ConsumerState<SubscriptionScreen> {
  String _currentTier = 'free';

  @override
  void initState() {
    super.initState();
    _loadCurrentTier();
  }

  Future<void> _loadCurrentTier() async {
    final prefs = await SharedPreferences.getInstance();
    if (mounted) {
      setState(() {
        _currentTier = prefs.getString('subscription_tier') ?? 'free';
      });
    }
  }

  Widget _buildFeatureItem(String text) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Row(
        children: [
          const Icon(Icons.star, color: AstroColors.secondary, size: 18),
          const SizedBox(width: 8),
          Text(text, style: const TextStyle(fontSize: 14)),
        ],
      ),
    );
  }

  void _onPurchase(String productId) {
    ref.read(subscriptionProvider.notifier).purchasePlan(
          productId: productId,
          gateway: 'google_play',
        );
  }

  @override
  Widget build(BuildContext context) {
    final purchaseState = ref.watch(subscriptionProvider);

    // Listen to purchase success/error
    ref.listen(subscriptionProvider, (previous, next) {
      if (next.successMessage != null) {
        _loadCurrentTier();
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            backgroundColor: AstroColors.success,
            content: Text(next.successMessage!),
          ),
        );
      } else if (next.errorMessage != null) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            backgroundColor: AstroColors.error,
            content: Text(next.errorMessage!),
          ),
        );
      }
    });

    return Scaffold(
      backgroundColor: AstroColors.lightBackground,
      appBar: AppBar(
        title: const Text('Spiritual Upgrades'),
      ),
      body: purchaseState.isLoading
          ? const CelestialLoader(message: 'Verifying purchase token with temple servers...')
          : SingleChildScrollView(
              padding: const EdgeInsets.all(20.0),
              child: Column(
                children: [
                  // Active Subscription Status Banner
                  PremiumCard(
                    color: AstroColors.primary.withValues(alpha: 0.08),
                    child: Row(
                      children: [
                        const Icon(Icons.stars, color: AstroColors.secondary, size: 36),
                        const SizedBox(width: 16),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'CURRENT TIER STATUS',
                                style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, letterSpacing: 1),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                _currentTier.toUpperCase(),
                                style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: AstroColors.primary),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 24),

                  // Standard Tier Card
                  PremiumCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Text(
                              'Standard Plan',
                              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                            ),
                            if (_currentTier == 'standard')
                              const Chip(
                                label: Text('Active Plan', style: TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.bold)),
                                backgroundColor: AstroColors.success,
                              ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        const Text('For focused Vedic seekers', style: TextStyle(fontSize: 12, color: AstroColors.lightTextSecondary)),
                        const SizedBox(height: 12),
                        const Text(
                          '₹399',
                          style: TextStyle(fontSize: 32, fontWeight: FontWeight.bold, color: AstroColors.primary),
                        ),
                        const Text('/month (Sandbox Trial)', style: TextStyle(fontSize: 12, color: AstroColors.lightTextSecondary)),
                        const SizedBox(height: 16),
                        _buildFeatureItem('Detailed Vimshottari Mahadashas'),
                        _buildFeatureItem('Manglik & Kaal Sarp Analysis'),
                        _buildFeatureItem('25 AI Vedic Chat queries / day'),
                        const SizedBox(height: 16),
                        if (_currentTier != 'standard')
                          PremiumButton(
                            text: 'Unlock Standard Tier',
                            onTap: () => _onPurchase('standard'),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 20),

                  // Pro Tier Card
                  PremiumCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Text(
                              'Pro Plan',
                              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                            ),
                            if (_currentTier == 'pro')
                              const Chip(
                                label: Text('Active Plan', style: TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.bold)),
                                backgroundColor: AstroColors.success,
                              ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        const Text('For comprehensive spiritual guidance', style: TextStyle(fontSize: 12, color: AstroColors.lightTextSecondary)),
                        const SizedBox(height: 12),
                        const Text(
                          '₹799',
                          style: TextStyle(fontSize: 32, fontWeight: FontWeight.bold, color: AstroColors.secondary),
                        ),
                        const Text('/month', style: TextStyle(fontSize: 12, color: AstroColors.lightTextSecondary)),
                        const SizedBox(height: 16),
                        _buildFeatureItem('64 Kalas Student Receptivity'),
                        _buildFeatureItem('Horoscope Matching PDF Reports'),
                        _buildFeatureItem('Unlimited AI Vedic Chat queries'),
                        const SizedBox(height: 16),
                        if (_currentTier != 'pro')
                          PremiumButton(
                            text: 'Unlock Pro Tier',
                            onTap: () => _onPurchase('pro'),
                          ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
    );
  }
}
