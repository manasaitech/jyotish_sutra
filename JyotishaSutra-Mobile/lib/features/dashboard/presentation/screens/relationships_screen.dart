import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../theme/colors.dart';
import '../../../../shared/widgets/premium_card.dart';
import '../../../../shared/widgets/loading_indicator.dart';
import '../../../../shared/widgets/contextual_chat_sheet.dart';
import '../../../../shared/widgets/structured_report_view.dart';
import '../../../profile/presentation/providers/profile_provider.dart';
import '../../../chat/presentation/providers/tab_report_provider.dart';

class RelationshipsScreen extends ConsumerStatefulWidget {
  const RelationshipsScreen({super.key});

  @override
  ConsumerState<RelationshipsScreen> createState() => _RelationshipsScreenState();
}

class _RelationshipsScreenState extends ConsumerState<RelationshipsScreen> {
  String _selectedTarget = 'spouse';
  String? _loadedProfileId;

  final List<Map<String, String>> _targets = [
    {'id': 'spouse', 'label': 'Spouse / Partner'},
    {'id': 'father', 'label': 'Father'},
    {'id': 'mother', 'label': 'Mother'},
    {'id': 'siblings', 'label': 'Sibling'},
    {'id': 'children', 'label': 'Child'},
    {'id': 'friends', 'label': 'Friend'},
    {'id': 'boss', 'label': 'Boss'},
    {'id': 'mentors', 'label': 'Mentor'},
    {'id': 'inlaws', 'label': 'In-Law'},
  ];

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
      ref.read(tabReportProvider('marriage').notifier).loadReport(
        tab: 'marriage',
        userId: profile.id,
        relationshipType: _selectedTarget,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final profileState = ref.watch(profileProvider);
    final profile = profileState.activeProfile;

    // Reload if active profile has changed under the hood
    if (profile != null && _loadedProfileId != profile.id) {
      _loadedProfileId = profile.id;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _loadReport();
      });
    }

    final tabState = ref.watch(tabReportProvider('marriage'));

    return Scaffold(
      backgroundColor: AstroColors.lightBackground,
      appBar: AppBar(
        title: const Text('Relationships'),
        elevation: 0,
        actions: [
          IconButton(
            icon: const Icon(Icons.chat_bubble_outline),
            onPressed: () => ContextualChatSheet.show(context, 'marriage'),
          ),
        ],
      ),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // 1. Target Chips Selector
          Container(
            height: 50,
            padding: const EdgeInsets.symmetric(vertical: 8.0),
            child: ListView.builder(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16.0),
              itemCount: _targets.length,
              itemBuilder: (context, index) {
                final target = _targets[index];
                final isSelected = _selectedTarget == target['id'];
                return Padding(
                  padding: const EdgeInsets.only(right: 8.0),
                  child: ChoiceChip(
                    label: Text(target['label']!),
                    selected: isSelected,
                    onSelected: (selected) {
                      if (selected) {
                        setState(() {
                          _selectedTarget = target['id']!;
                        });
                        _loadReport();
                      }
                    },
                    selectedColor: AstroColors.primary.withValues(alpha: 0.2),
                    checkmarkColor: AstroColors.primary,
                    labelStyle: TextStyle(
                      color: isSelected ? AstroColors.primary : AstroColors.lightTextSecondary,
                      fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
                    ),
                  ),
                );
              },
            ),
          ),

          // 2. Tab Content View
          Expanded(
            child: tabState.isLoading
                ? const CelestialLoader(message: 'Synthesizing Compatibility Charts...')
                : tabState.errorMessage != null
                    ? Center(
                        child: Padding(
                          padding: const EdgeInsets.all(24.0),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Text(
                                'Error loading relationship analysis: ${tabState.errorMessage}',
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
                            if (!_hasStructuredData(tabState.structured, 'relationships') && tabState.narrative.isNotEmpty)
                              PremiumCard(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        const Icon(Icons.favorite, color: Colors.pink),
                                        const SizedBox(width: 8),
                                        Text(
                                          'Astrological Partnership Profile (${_targets.firstWhere((t) => t['id'] == _selectedTarget)['label']})',
                                          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: 12),
                                    _buildRichText(tabState.narrative),
                                  ],
                                ),
                              ),
                            StructuredReportView(
                              structuredData: tabState.structured,
                              sectionId: 'relationships',
                            ),
                          ],
                        ),
                      ),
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
