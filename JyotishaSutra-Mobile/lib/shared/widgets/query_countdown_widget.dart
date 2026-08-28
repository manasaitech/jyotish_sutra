import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../features/chat/presentation/providers/query_allowance_provider.dart';
import '../../theme/colors.dart';

class QueryCountdownWidget extends ConsumerWidget {
  final String? tabId;
  const QueryCountdownWidget({super.key, this.tabId});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (tabId == 'doshas' || tabId == 'matching') {
      return Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(
          color: AstroColors.success.withValues(alpha: 0.1),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AstroColors.success.withValues(alpha: 0.2)),
        ),
        child: const Text(
          'Always Free Tab',
          style: TextStyle(
            fontSize: 10,
            fontWeight: FontWeight.bold,
            color: AstroColors.success,
          ),
        ),
      );
    }

    final allowance = ref.watch(queryAllowanceProvider);

    if (allowance.isLoading) {
      return const Text(
        'Checking queries...',
        style: TextStyle(
          fontSize: 11,
          color: AstroColors.lightTextSecondary,
          fontStyle: FontStyle.italic,
        ),
      );
    }

    if (allowance.errorMessage != null) {
      return const Text(
        'Error loading queries',
        style: TextStyle(
          fontSize: 11,
          color: AstroColors.error,
        ),
      );
    }

    if (allowance.isPremium) {
      return Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(
          color: AstroColors.primary.withValues(alpha: 0.1),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AstroColors.primary.withValues(alpha: 0.2)),
        ),
        child: const Text(
          'Premium Unlimited',
          style: TextStyle(
            fontSize: 10,
            fontWeight: FontWeight.bold,
            color: AstroColors.primary,
          ),
        ),
      );
    }

    final remaining = allowance.remainingQueries;
    Color textColor = AstroColors.lightTextSecondary;
    if (remaining == 1) {
      textColor = Colors.orange;
    } else if (remaining == 0) {
      textColor = AstroColors.error;
    }

    String labelText;
    if (remaining == 1) {
      labelText = '1 free query remaining';
    } else if (remaining == 0) {
      labelText = 'No free queries remaining';
    } else {
      labelText = '$remaining free queries remaining';
    }

    return Text(
      labelText,
      style: TextStyle(
        fontSize: 11,
        fontWeight: remaining == 0 ? FontWeight.bold : FontWeight.normal,
        color: textColor,
      ),
    );
  }
}
