import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../domain/repositories/chat_repository.dart';
import 'chat_provider.dart';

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

  TabReportNotifier(this._repository) : super(TabReportState(isLoading: false));

  Future<void> loadReport({
    required String tab,
    required String userId,
    String? relationshipType,
    String? subTab,
  }) async {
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
  return TabReportNotifier(repo);
});
