import 'package:flutter/material.dart';
import '../../theme/colors.dart';
import 'premium_card.dart';

class StructuredReportView extends StatelessWidget {
  final Map<String, dynamic>? structuredData;
  final String sectionId;

  const StructuredReportView({
    super.key,
    required this.structuredData,
    required this.sectionId,
  });

  @override
  Widget build(BuildContext context) {
    if (structuredData == null) return const SizedBox.shrink();

    final report = structuredData!['report'] as Map?;
    if (report == null) return const SizedBox.shrink();

    final sections = report['sections'] as List?;
    if (sections == null || sections.isEmpty) return const SizedBox.shrink();

    // Find the section that matches our tab/sectionId
    final section = sections.firstWhere(
      (sec) => sec is Map && sec['sectionId'] == sectionId,
      orElse: () => null,
    ) as Map?;

    if (section == null) return const SizedBox.shrink();

    final summary = section['summary']?.toString() ?? '';
    final rows = section['table'] as List? ?? [];

    // Extract recommended actions
    final List<String> allActions = [];
    for (final row in rows) {
      if (row is Map && row['recommendedActions'] is List) {
        for (final act in row['recommendedActions']) {
          if (act != null && act.toString().isNotEmpty) {
            allActions.add(act.toString());
          }
        }
      }
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // 1. KEY DISCOVERIES
        if (rows.isNotEmpty) ...[
          const Row(
            children: [
              Icon(Icons.wb_sunny_outlined, color: AstroColors.primary, size: 18),
              SizedBox(width: 8),
              Text(
                'KEY DISCOVERIES',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.bold,
                  letterSpacing: 1.1,
                  color: AstroColors.primary,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          ListView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: rows.length,
            itemBuilder: (context, index) {
              final row = rows[index] as Map;
              final finding = row['primaryFinding']?.toString() ?? '';
              final details = row['details']?.toString() ?? '';
              final reason = row['astrologicalReason']?.toString() ?? '';

              return Padding(
                padding: const EdgeInsets.only(bottom: 12.0),
                child: PremiumCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (finding.isNotEmpty) ...[
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            color: AstroColors.primary.withValues(alpha: 0.1),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: AstroColors.primary.withValues(alpha: 0.2)),
                          ),
                          child: Text(
                            finding,
                            style: const TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.bold,
                              color: AstroColors.primary,
                            ),
                          ),
                        ),
                        const SizedBox(height: 8),
                      ],
                      if (details.isNotEmpty) ...[
                        _buildRichText(details, fontSize: 13),
                        const SizedBox(height: 8),
                      ],
                      if (reason.isNotEmpty) ...[
                        const Divider(height: 1, color: AstroColors.lightTextSecondary),
                        const SizedBox(height: 8),
                        _buildRichText(
                          reason,
                          fontSize: 11,
                          color: AstroColors.lightTextSecondary,
                          isItalic: true,
                        ),
                      ],
                    ],
                  ),
                ),
              );
            },
          ),
          const SizedBox(height: 16),
        ],

        // 2. WHY THIS MATTERS
        if (summary.isNotEmpty) ...[
          const Row(
            children: [
              Icon(Icons.bubble_chart_outlined, color: AstroColors.primary, size: 18),
              SizedBox(width: 8),
              Text(
                'WHY THIS MATTERS',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.bold,
                  letterSpacing: 1.1,
                  color: AstroColors.primary,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          PremiumCard(
            child: _buildRichText(summary, fontSize: 13),
          ),
          const SizedBox(height: 16),
        ],

        // 3. GUIDANCE & ACTION PLAN
        if (allActions.isNotEmpty) ...[
          const Row(
            children: [
              Icon(Icons.checklist_outlined, color: AstroColors.success, size: 18),
              SizedBox(width: 8),
              Text(
                'RECOMMENDED ACTIONS',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.bold,
                  letterSpacing: 1.1,
                  color: AstroColors.success,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          PremiumCard(
            child: Column(
              children: allActions.map((act) => _buildCheckItem(act)).toList(),
            ),
          ),
        ],
      ],
    );
  }

  Widget _buildCheckItem(String text) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10.0),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.check_circle_outline, color: AstroColors.success, size: 16),
          const SizedBox(width: 8),
          Expanded(
            child: _buildRichText(text, fontSize: 13),
          ),
        ],
      ),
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
