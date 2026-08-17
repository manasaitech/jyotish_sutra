import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../domain/repositories/matching_repository.dart';
import '../../data/repositories/matching_repository_impl.dart';
import '../../../../core/network/network_providers.dart';

class MatchingState {
  final bool isLoading;
  final Map<String, dynamic>? matchResult;
  final String? aiReport;
  final String? errorMessage;

  MatchingState({
    required this.isLoading,
    this.matchResult,
    this.aiReport,
    this.errorMessage,
  });

  MatchingState copyWith({
    bool? isLoading,
    Map<String, dynamic>? matchResult,
    String? aiReport,
    String? errorMessage,
  }) {
    return MatchingState(
      isLoading: isLoading ?? this.isLoading,
      matchResult: matchResult ?? this.matchResult,
      aiReport: aiReport ?? this.aiReport,
      errorMessage: errorMessage ?? this.errorMessage,
    );
  }
}

class MatchingNotifier extends StateNotifier<MatchingState> {
  final MatchingRepository _repository;

  MatchingNotifier(this._repository) : super(MatchingState(isLoading: false));

  Future<void> runMatching({
    required String profileIdA,
    required String profileIdB,
  }) async {
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final res = await _repository.matchProfiles(
        profileIdA: profileIdA,
        profileIdB: profileIdB,
      );

      state = MatchingState(
        isLoading: false,
        matchResult: res['matching'] != null ? Map<String, dynamic>.from(res['matching']) : null,
        aiReport: res['ai_report']?.toString(),
      );
    } catch (e) {
      state = MatchingState(
        isLoading: false,
        errorMessage: e.toString(),
      );
    }
  }

  void reset() {
    state = MatchingState(isLoading: false);
  }
}

final matchingRepositoryProvider = Provider<MatchingRepository>((ref) {
  final apiService = ref.watch(apiServiceProvider);
  return MatchingRepositoryImpl(apiService);
});

final matchingProvider = StateNotifierProvider<MatchingNotifier, MatchingState>((ref) {
  final repo = ref.watch(matchingRepositoryProvider);
  return MatchingNotifier(repo);
});
