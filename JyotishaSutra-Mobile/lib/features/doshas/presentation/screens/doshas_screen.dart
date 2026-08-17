import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../theme/colors.dart';
import '../../../../shared/widgets/premium_card.dart';
import '../../../../shared/widgets/loading_indicator.dart';
import '../../../../shared/widgets/contextual_chat_sheet.dart';
import '../../../profile/presentation/providers/profile_provider.dart';
import '../providers/dosha_provider.dart';

class DoshasScreen extends ConsumerStatefulWidget {
  const DoshasScreen({super.key});

  @override
  ConsumerState<DoshasScreen> createState() => _DoshasScreenState();
}

class _DoshasScreenState extends ConsumerState<DoshasScreen> {
  String? _loadedProfileId;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _loadTimeline();
    });
  }

  void _loadTimeline() {
    final profile = ref.read(profileProvider).activeProfile;
    if (profile != null) {
      _loadedProfileId = profile.id;
      ref.read(doshaProvider.notifier).loadDoshaTimeline(userId: profile.id);
    }
  }

  @override
  Widget build(BuildContext context) {
    final profileState = ref.watch(profileProvider);
    final profile = profileState.activeProfile;

    if (profile != null && _loadedProfileId != profile.id) {
      _loadedProfileId = profile.id;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _loadTimeline();
      });
    }

    final doshaState = ref.watch(doshaProvider);

    return Scaffold(
      backgroundColor: AstroColors.lightBackground,
      appBar: AppBar(
        title: const Text('Doshas & Afflictions'),
        elevation: 0,
        actions: [
          IconButton(
            icon: const Icon(Icons.chat_bubble_outline),
            onPressed: () => ContextualChatSheet.show(context, 'doshas'),
          ),
        ],
      ),
      body: doshaState.isLoading
          ? const CelestialLoader(message: 'Scanning Astral Dosha Influences...')
          : doshaState.errorMessage != null
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24.0),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Text(
                          'Error loading Dosha analysis: ${doshaState.errorMessage}',
                          textAlign: TextAlign.center,
                          style: const TextStyle(color: AstroColors.lightTextSecondary),
                        ),
                        const SizedBox(height: 16),
                        ElevatedButton(
                          onPressed: _loadTimeline,
                          child: const Text('Retry'),
                        ),
                      ],
                    ),
                  ),
                )
              : doshaState.doshaReport == null
                  ? const Center(
                      child: Text(
                        'No Dosha report computed.',
                        style: TextStyle(color: AstroColors.lightTextSecondary),
                      ),
                    )
                  : _buildReportView(doshaState.doshaReport!),
    );
  }

  Widget _buildReportView(Map<String, dynamic> report) {
    final summary = report['summary'] as Map? ?? {};
    final doshaList = report['dosha_list'] as List? ?? [];

    final detectedDoshas = doshaList.where((d) => d is Map && d['detected'] == true).toList();

    return SingleChildScrollView(
      padding: const EdgeInsets.all(20.0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // 1. Executive Summary Card
          PremiumCard(
            color: AstroColors.primary,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'EXECUTIVE DOSHA ANALYSIS',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.bold,
                    letterSpacing: 1.2,
                    color: Colors.white70,
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    _buildSummaryStat('Detected', '${summary['significant_doshas'] ?? 0}'),
                    _buildSummaryStat('Active', '${summary['currently_active'] ?? 0}'),
                    _buildSummaryStat('Mitigated', '${summary['well_mitigated'] ?? 0}'),
                  ],
                ),
                const SizedBox(height: 16),
                if (summary['highest_priority_area'] != null) ...[
                  const Divider(color: Colors.white24, height: 1),
                  const SizedBox(height: 12),
                  Text(
                    'Priority Mitigation Area: ${summary['highest_priority_area']}',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 13,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 24),

          // 2. Detected Doshas Header
          const Text(
            'DETECTED AFFLICTIONS',
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.bold,
              letterSpacing: 1.1,
              color: AstroColors.primary,
            ),
          ),
          const SizedBox(height: 12),

          if (detectedDoshas.isEmpty)
            const PremiumCard(
              child: Padding(
                padding: EdgeInsets.symmetric(vertical: 20.0),
                child: Center(
                  child: Text(
                    'No significant planetary afflictions or doshas detected in your horoscope. You have excellent spiritual protection!',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: AstroColors.success, fontWeight: FontWeight.bold),
                  ),
                ),
              ),
            )
          else
            Column(
              children: detectedDoshas.map<Widget>((d) {
                final dosha = d as Map;
                final name = dosha['dosha_name']?.toString() ?? 'Dosha';
                final severity = dosha['overall_impact']?.toString() ?? 'Low';
                final status = dosha['current_influence']?.toString() ?? 'Latent';
                final mitigation = dosha['mitigation_status']?.toString() ?? 'Unmitigated';
                final existsText = (dosha['why_it_exists'] as List?)?.join('\n• ') ?? '';
                final reducedText = (dosha['why_it_is_reduced'] as List?)?.join('\n• ') ?? '';
                final timeline = dosha['visual_timeline'] as List? ?? [];

                final Color sevColor = severity.toLowerCase() == 'high'
                    ? Colors.red
                    : severity.toLowerCase() == 'medium'
                        ? Colors.orange
                        : AstroColors.success;

                return Padding(
                  padding: const EdgeInsets.only(bottom: 16.0),
                  child: ExpansionTile(
                    title: Text(
                      name,
                      style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                    ),
                    subtitle: Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                          decoration: BoxDecoration(
                            color: sevColor.withValues(alpha: 0.1),
                            borderRadius: BorderRadius.circular(6),
                          ),
                          child: Text(
                            'Severity: $severity',
                            style: TextStyle(color: sevColor, fontSize: 10, fontWeight: FontWeight.bold),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Text(
                          'Status: $status',
                          style: const TextStyle(fontSize: 11, color: AstroColors.lightTextSecondary),
                        ),
                      ],
                    ),
                    children: [
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 16.0, vertical: 12.0),
                        // Content
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Mitigation: $mitigation',
                              style: TextStyle(
                                fontWeight: FontWeight.bold,
                                fontSize: 13,
                                color: mitigation.toLowerCase().contains('high')
                                    ? AstroColors.success
                                    : AstroColors.lightTextPrimary,
                              ),
                            ),
                            const SizedBox(height: 12),
                            if (existsText.isNotEmpty) ...[
                              const Text('Astrological Formation:', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12)),
                              const SizedBox(height: 4),
                              Text('• $existsText', style: const TextStyle(fontSize: 12, height: 1.4, color: AstroColors.lightTextSecondary)),
                              const SizedBox(height: 12),
                            ],
                            if (reducedText.isNotEmpty) ...[
                              const Text('Mitigating Factors (Cancellations):', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12, color: AstroColors.success)),
                              const SizedBox(height: 4),
                              Text('• $reducedText', style: const TextStyle(fontSize: 12, height: 1.4, color: AstroColors.lightTextSecondary)),
                              const SizedBox(height: 12),
                            ],
                            if (timeline.isNotEmpty) ...[
                              const Text('Active Transit Cycles:', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12)),
                              const SizedBox(height: 6),
                              SizedBox(
                                height: 45,
                                child: ListView.builder(
                                  scrollDirection: Axis.horizontal,
                                  itemCount: timeline.length,
                                  itemBuilder: (context, i) {
                                    final t = timeline[i] as Map;
                                    final yr = t['year']?.toString() ?? '';
                                    final act = t['status']?.toString() == 'Active';
                                    return Container(
                                      margin: const EdgeInsets.only(right: 8),
                                      padding: const EdgeInsets.all(8),
                                      decoration: BoxDecoration(
                                        color: act ? Colors.red.withValues(alpha: 0.1) : Colors.grey.withValues(alpha: 0.1),
                                        borderRadius: BorderRadius.circular(6),
                                        border: Border.all(color: act ? Colors.red.withValues(alpha: 0.2) : Colors.grey.withValues(alpha: 0.2)),
                                      ),
                                      child: Center(
                                        child: Text(
                                          yr,
                                          style: TextStyle(
                                            fontSize: 11,
                                            fontWeight: act ? FontWeight.bold : FontWeight.normal,
                                            color: act ? Colors.red : AstroColors.lightTextSecondary,
                                          ),
                                        ),
                                      ),
                                    );
                                  },
                                ),
                              ),
                              const SizedBox(height: 16),
                            ],
                            // Remedies
                            _buildRemediesSection(dosha['recommended_remedies'] as Map?),
                          ],
                        ),
                      ),
                    ],
                  ),
                );
              }).toList(),
            ),
        ],
      ),
    );
  }

  Widget _buildSummaryStat(String label, String value) {
    return Column(
      children: [
        Text(
          value,
          style: const TextStyle(
            color: Colors.white,
            fontSize: 22,
            fontWeight: FontWeight.bold,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          label,
          style: const TextStyle(
            color: Colors.white70,
            fontSize: 12,
          ),
        ),
      ],
    );
  }

  Widget _buildRemediesSection(Map? remedies) {
    if (remedies == null) return const SizedBox.shrink();

    final List<String> list = [];
    if (remedies['spiritual'] is List) {
      list.addAll((remedies['spiritual'] as List).map((x) => 'Spiritual: $x'));
    }
    if (remedies['lifestyle'] is List) {
      list.addAll((remedies['lifestyle'] as List).map((x) => 'Lifestyle: $x'));
    }
    if (remedies['practical'] is List) {
      list.addAll((remedies['practical'] as List).map((x) => 'Practical: $x'));
    }

    if (list.isEmpty) return const SizedBox.shrink();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Divider(),
        const SizedBox(height: 8),
        const Text('Recommended Mitigations & Remedies:', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12, color: AstroColors.primary)),
        const SizedBox(height: 6),
        Column(
          children: list.map((item) {
            return Padding(
              padding: const EdgeInsets.only(bottom: 6.0),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(Icons.spa, size: 14, color: AstroColors.primary),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      item,
                      style: const TextStyle(fontSize: 12, color: AstroColors.lightTextPrimary, height: 1.4),
                    ),
                  ),
                ],
              ),
            );
          }).toList(),
        ),
      ],
    );
  }
}
