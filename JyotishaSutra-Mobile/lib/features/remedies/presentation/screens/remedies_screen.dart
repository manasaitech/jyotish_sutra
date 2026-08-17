import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../theme/colors.dart';
import '../../../../shared/widgets/premium_card.dart';
import '../../../../shared/widgets/loading_indicator.dart';
import '../../../../shared/widgets/structured_report_view.dart';
import '../../../../shared/widgets/contextual_chat_sheet.dart';
import '../../../profile/presentation/providers/profile_provider.dart';
import '../../../chat/presentation/providers/tab_report_provider.dart';

class RemediesScreen extends ConsumerStatefulWidget {
  const RemediesScreen({super.key});

  @override
  ConsumerState<RemediesScreen> createState() => _RemediesScreenState();
}

class _RemediesScreenState extends ConsumerState<RemediesScreen> with SingleTickerProviderStateMixin {
  String? _loadedProfileId;
  late TabController _tabController;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 4, vsync: this);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _loadReport();
    });
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  void _loadReport() {
    final profile = ref.read(profileProvider).activeProfile;
    if (profile != null) {
      _loadedProfileId = profile.id;
      ref.read(tabReportProvider('remedies').notifier).loadReport(
        tab: 'remedies',
        userId: profile.id,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final profileState = ref.watch(profileProvider);
    final profile = profileState.activeProfile;

    if (profile != null && _loadedProfileId != profile.id) {
      _loadedProfileId = profile.id;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _loadReport();
      });
    }

    final tabState = ref.watch(tabReportProvider('remedies'));
    final remedyData = profile?.chartSummary?.computed['remedy_data'] as Map? ?? {};
    final weakPlanets = remedyData['weak_planets'] as List? ?? [];

    return Scaffold(
      backgroundColor: AstroColors.lightBackground,
      appBar: AppBar(
        title: const Text('Remedies & Mantras'),
        elevation: 0,
        actions: [
          IconButton(
            icon: const Icon(Icons.chat_bubble_outline),
            onPressed: () => ContextualChatSheet.show(context, 'remedies'),
          ),
        ],
        bottom: TabBar(
          controller: _tabController,
          isScrollable: true,
          labelColor: AstroColors.primary,
          unselectedLabelColor: AstroColors.lightTextSecondary,
          indicatorColor: AstroColors.primary,
          tabs: const [
            Tab(text: 'Vedic Advice'),
            Tab(text: 'Mantras & Deities'),
            Tab(text: 'Gemstones & Fasting'),
            Tab(text: 'Charity (Daana)'),
          ],
        ),
      ),
      body: tabState.isLoading
          ? const CelestialLoader(message: 'Formulating Vedic Remedies & Mantras...')
          : TabBarView(
              controller: _tabController,
              children: [
                // Tab 1: AI Advice
                _buildAdviceTab(tabState),

                // Tab 2: Mantras
                _buildMantrasTab(weakPlanets),

                // Tab 3: Gemstones
                _buildGemstonesTab(weakPlanets),

                // Tab 4: Charity
                _buildCharityTab(weakPlanets),
              ],
            ),
    );
  }

  Widget _buildAdviceTab(TabReportState tabState) {
    if (tabState.errorMessage != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24.0),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Text('Error: ${tabState.errorMessage}'),
              const SizedBox(height: 16),
              ElevatedButton(onPressed: _loadReport, child: const Text('Retry')),
            ],
          ),
        ),
      );
    }

    return SingleChildScrollView(
      padding: const EdgeInsets.all(20.0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (!_hasStructuredData(tabState.structured, 'remedies') && tabState.narrative.isNotEmpty) ...[
            PremiumCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Row(
                    children: [
                      Icon(Icons.auto_awesome, color: AstroColors.primary),
                      SizedBox(width: 8),
                      Text('AI Remedy Guidance', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
                    ],
                  ),
                  const SizedBox(height: 12),
                  _buildRichText(tabState.narrative),
                ],
              ),
            ),
            const SizedBox(height: 16),
          ],
          StructuredReportView(
            structuredData: tabState.structured,
            sectionId: 'remedies',
          ),
        ],
      ),
    );
  }

  bool _hasStructuredData(Map<String, dynamic>? structured, String sectionId) {
    if (structured == null) return false;
    final report = structured['report'] as Map?;
    if (report == null) return false;
    final sections = report['sections'] as List?;
    if (sections == null || sections.isEmpty) return false;
    return sections.any((sec) => sec is Map && sec['sectionId'] == sectionId);
  }

  Widget _buildMantrasTab(List weakPlanets) {
    if (weakPlanets.isEmpty) {
      return const Center(child: Text('No planetary weakness remediations required.'));
    }

    return ListView.builder(
      padding: const EdgeInsets.all(20.0),
      itemCount: weakPlanets.length,
      itemBuilder: (context, index) {
        final wp = weakPlanets[index] as Map;
        final name = wp['display_name']?.toString() ?? wp['planet']?.toString().toUpperCase() ?? '';
        final status = wp['status']?.toString() ?? 'Weak';
        final remedies = wp['remedies'] as Map? ?? {};
        
        final deity = remedies['deity'] as Map? ?? {};
        final mantras = remedies['mantras'] as Map? ?? {};

        return Padding(
          padding: const EdgeInsets.only(bottom: 16.0),
          child: PremiumCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(name, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: AstroColors.primary)),
                    Text(status, style: const TextStyle(color: Colors.red, fontSize: 12, fontWeight: FontWeight.bold)),
                  ],
                ),
                const Divider(),
                const SizedBox(height: 8),
                if (deity['deity'] != null) ...[
                  Text('Deity: ${deity['deity']}', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                  Text('Practice: ${deity['practice']}', style: const TextStyle(fontSize: 12, color: AstroColors.lightTextSecondary)),
                  const SizedBox(height: 12),
                ],
                if (mantras['beej'] != null) ...[
                  const Text('Beej Mantra:', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                  Container(
                    width: double.infinity,
                    margin: const EdgeInsets.symmetric(vertical: 6),
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: AstroColors.primary.withValues(alpha: 0.05),
                      borderRadius: BorderRadius.circular(6),
                      border: Border.all(color: AstroColors.primary.withValues(alpha: 0.15)),
                    ),
                    child: Text(
                      '${mantras['beej']}',
                      style: const TextStyle(fontWeight: FontWeight.bold, fontStyle: FontStyle.italic, color: AstroColors.primary, fontSize: 13),
                    ),
                  ),
                ],
                if (mantras['vedic'] != null) ...[
                  const Text('Vedic Mantra:', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                  Text('${mantras['vedic']}', style: const TextStyle(fontSize: 12, fontStyle: FontStyle.italic)),
                  const SizedBox(height: 8),
                ],
                Text(
                  'Chanting count instructions: Repeat 108 times daily (ideally up to ${mantras['count'] ?? 108} times total).',
                  style: const TextStyle(fontSize: 11, color: AstroColors.lightTextSecondary),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildGemstonesTab(List weakPlanets) {
    if (weakPlanets.isEmpty) {
      return const Center(child: Text('No gemstone recommendations required.'));
    }

    return ListView.builder(
      padding: const EdgeInsets.all(20.0),
      itemCount: weakPlanets.length,
      itemBuilder: (context, index) {
        final wp = weakPlanets[index] as Map;
        final name = wp['display_name']?.toString() ?? wp['planet']?.toString().toUpperCase() ?? '';
        final status = wp['status']?.toString() ?? 'Weak';
        final remedies = wp['remedies'] as Map? ?? {};
        
        final gemstones = remedies['gemstones'] as Map? ?? {};
        final colors = remedies['colors']?.toString() ?? '';
        final fasting = remedies['fasting']?.toString() ?? '';

        return Padding(
          padding: const EdgeInsets.only(bottom: 16.0),
          child: PremiumCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(name, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: AstroColors.primary)),
                    Text(status, style: const TextStyle(color: Colors.red, fontSize: 12, fontWeight: FontWeight.bold)),
                  ],
                ),
                const Divider(),
                const SizedBox(height: 8),
                if (gemstones['primary'] != null) ...[
                  Text('Primary Gemstone: ${gemstones['primary']}', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                  if (gemstones['alternative'] != null)
                    Text('Alternative: ${gemstones['alternative']}', style: const TextStyle(fontSize: 12, color: AstroColors.lightTextSecondary)),
                  Text(
                    'Setting: Wear in ${gemstones['metal']} on the ${gemstones['finger']} on a ${gemstones['day']}.',
                    style: const TextStyle(fontSize: 12, height: 1.4),
                  ),
                  const SizedBox(height: 12),
                ],
                if (colors.isNotEmpty) ...[
                  Text('Color Therapy: Favor $colors', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold)),
                  const SizedBox(height: 8),
                ],
                if (fasting.isNotEmpty) ...[
                  Text('Recommended Fasting Day: $fasting', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Colors.orange)),
                ],
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildCharityTab(List weakPlanets) {
    if (weakPlanets.isEmpty) {
      return const Center(child: Text('No charity recommendations required.'));
    }

    return ListView.builder(
      padding: const EdgeInsets.all(20.0),
      itemCount: weakPlanets.length,
      itemBuilder: (context, index) {
        final wp = weakPlanets[index] as Map;
        final name = wp['display_name']?.toString() ?? wp['planet']?.toString().toUpperCase() ?? '';
        final status = wp['status']?.toString() ?? 'Weak';
        final remedies = wp['remedies'] as Map? ?? {};
        
        final charity = remedies['charity'] as Map? ?? {};
        final items = (charity['items'] as List?)?.join(', ') ?? '';

        return Padding(
          padding: const EdgeInsets.only(bottom: 16.0),
          child: PremiumCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(name, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: AstroColors.primary)),
                    Text(status, style: const TextStyle(color: Colors.red, fontSize: 12, fontWeight: FontWeight.bold)),
                  ],
                ),
                const Divider(),
                const SizedBox(height: 8),
                if (items.isNotEmpty) ...[
                  Text('Charity Items (Daana): $items', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                  const SizedBox(height: 6),
                  Text('Preferred Day: Donate on ${charity['day'] ?? "Favorable Day"}.', style: const TextStyle(fontSize: 12)),
                  if (charity['recipient'] != null)
                    Text('Recipient Profile: ${charity['recipient']}', style: const TextStyle(fontSize: 12, color: AstroColors.lightTextSecondary)),
                ],
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildRichText(String text, {double fontSize = 14, Color? color, bool isItalic = false}) {
    final parts = text.split('**');
    final spans = <TextSpan>[];
    for (int i = 0; i < parts.length; i++) {
      final part = parts[i];
      final isBold = i % 2 == 1;
      spans.add(TextSpan(
        text: part,
        style: TextStyle(
          fontWeight: isBold ? FontWeight.bold : FontWeight.normal,
          fontStyle: isItalic ? FontStyle.italic : FontStyle.normal,
          color: isBold ? AstroColors.primary : color,
        ),
      ));
    }
    return RichText(
      text: TextSpan(
        style: TextStyle(
          fontSize: fontSize,
          color: color ?? AstroColors.lightTextPrimary,
          height: 1.4,
        ),
        children: spans,
      ),
    );
  }
}
