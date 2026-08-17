import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../theme/colors.dart';
import '../../../../shared/widgets/premium_card.dart';
import '../../../../shared/widgets/loading_indicator.dart';
import '../../../../shared/widgets/structured_report_view.dart';
import '../../../../shared/widgets/contextual_chat_sheet.dart';
import '../../../profile/presentation/providers/profile_provider.dart';
import '../../../chat/presentation/providers/tab_report_provider.dart';

class SpiritualScreen extends ConsumerStatefulWidget {
  const SpiritualScreen({super.key});

  @override
  ConsumerState<SpiritualScreen> createState() => _SpiritualScreenState();
}

class _SpiritualScreenState extends ConsumerState<SpiritualScreen> {
  String? _loadedProfileId;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _loadReport();
    });
  }

  void _loadReport() {
    final profile = ref.read(profileProvider).activeProfile;
    if (profile != null) {
      _loadedProfileId = profile.id;
      ref.read(tabReportProvider('spiritual').notifier).loadReport(
        tab: 'spiritual',
        userId: profile.id,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final profileState = ref.watch(profileProvider);
    final profile = profileState.activeProfile;

    // Reload if active profile has changed
    if (profile != null && _loadedProfileId != profile.id) {
      _loadedProfileId = profile.id;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _loadReport();
      });
    }

    final tabState = ref.watch(tabReportProvider('spiritual'));

    return Scaffold(
      backgroundColor: AstroColors.lightBackground,
      appBar: AppBar(
        title: const Text('Spiritual Growth'),
        elevation: 0,
        actions: [
          IconButton(
            icon: const Icon(Icons.chat_bubble_outline),
            onPressed: () => ContextualChatSheet.show(context, 'spiritual'),
          ),
        ],
      ),
      body: tabState.isLoading
          ? const CelestialLoader(message: 'Discerning Dharma & Moksha Alignments...')
          : tabState.errorMessage != null
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24.0),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Text(
                          'Error loading spiritual path: ${tabState.errorMessage}',
                          textAlign: TextAlign.center,
                          style: const TextStyle(color: AstroColors.lightTextSecondary),
                        ),
                        const SizedBox(height: 16),
                        ElevatedButton(
                          onPressed: _loadReport,
                          child: const Text('Retry'),
                        ),
                      ],
                    ),
                  ),
                )
              : SingleChildScrollView(
                  padding: const EdgeInsets.all(20.0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Narrative Card
                      if (!_hasStructuredData(tabState.structured, 'spiritual') && tabState.narrative.isNotEmpty) ...[
                        PremiumCard(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Row(
                                children: [
                                  Icon(Icons.self_improvement, color: AstroColors.primary),
                                  SizedBox(width: 8),
                                  Text(
                                    'Dharma & Spiritual Evolution',
                                    style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 12),
                              _buildRichText(tabState.narrative),
                            ],
                          ),
                        ),
                        const SizedBox(height: 16),
                      ],

                      // Structured report sections
                      StructuredReportView(
                        structuredData: tabState.structured,
                        sectionId: 'spiritual',
                      ),
                    ],
                  ),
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
