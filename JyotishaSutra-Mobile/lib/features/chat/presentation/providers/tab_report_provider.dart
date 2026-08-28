import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../domain/repositories/chat_repository.dart';
import 'chat_provider.dart';
import 'query_allowance_provider.dart';

class TabReportState {
  final bool isLoading;
  final String narrative;
  final Map<String, dynamic>? structured;
  final String? errorMessage;

  TabReportState({
    required this.isLoading,
    this.narrative = '',
    this.structured,
    this.errorMessage,
  });

  TabReportState copyWith({
    bool? isLoading,
    String? narrative,
    Map<String, dynamic>? structured,
    String? errorMessage,
  }) {
    return TabReportState(
      isLoading: isLoading ?? this.isLoading,
      narrative: narrative ?? this.narrative,
      structured: structured ?? this.structured,
      errorMessage: errorMessage ?? this.errorMessage,
    );
  }
}

class TabReportNotifier extends StateNotifier<TabReportState> {
  final ChatRepository _repository;
  final Ref _ref;

  TabReportNotifier(this._repository, this._ref) : super(TabReportState(isLoading: false));

  Future<void> loadReport({
    required String tab,
    required String userId,
    String? relationshipType,
    String? subTab,
  }) async {
    // Check remaining queries if not premium before sending the request
    final allowance = _ref.read(queryAllowanceProvider);
    if (!allowance.isPremium && allowance.remainingQueries <= 0 && tab != 'doshas' && tab != 'matching') {
      state = TabReportState(
        isLoading: false,
        errorMessage: "You've used your 3 free predictions. Upgrade to continue exploring Jyotisha Sutra.",
      );
      return;
    }

    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final sessionId = 'tab_${tab}_session_${DateTime.now().millisecondsSinceEpoch}';
      final res = await _repository.fetchTabReport(
        tab: tab,
        userId: userId,
        sessionId: sessionId,
        relationshipType: relationshipType,
        subTab: subTab,
      );

      // Update query allowance state
      if (res['prediction_requests_used'] != null) {
        final prefs = await SharedPreferences.getInstance();
        final used = res['prediction_requests_used'] as int;
        final tier = prefs.getString('subscription_tier') ?? 'free';
        _ref.read(queryAllowanceProvider.notifier).updateAllowance(used, tier);
      }

      state = TabReportState(
        isLoading: false,
        narrative: res['response']?.toString() ?? '',
        structured: res['structured'] != null ? Map<String, dynamic>.from(res['structured']) : null,
      );
    } catch (e) {
      state = TabReportState(
        isLoading: false,
        errorMessage: e.toString(),
      );
    }
  }
}

final tabReportProvider = StateNotifierProvider.family<TabReportNotifier, TabReportState, String>((ref, tabId) {
  final repo = ref.watch(chatRepositoryProvider);
  return TabReportNotifier(repo, ref);
});
