import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../auth/domain/repositories/auth_repository.dart';
import '../../../auth/presentation/providers/auth_provider.dart';

class QueryAllowanceState {
  final bool isLoading;
  final int usedQueries;
  final int limit;
  final bool isPremium;
  final String? errorMessage;

  QueryAllowanceState({
    required this.isLoading,
    this.usedQueries = 0,
    this.limit = 3,
    this.isPremium = false,
    this.errorMessage,
  });

  int get remainingQueries {
    final remaining = limit - usedQueries;
    return remaining < 0 ? 0 : remaining;
  }

  QueryAllowanceState copyWith({
    bool? isLoading,
    int? usedQueries,
    int? limit,
    bool? isPremium,
    String? errorMessage,
  }) {
    return QueryAllowanceState(
      isLoading: isLoading ?? this.isLoading,
      usedQueries: usedQueries ?? this.usedQueries,
      limit: limit ?? this.limit,
      isPremium: isPremium ?? this.isPremium,
      errorMessage: errorMessage ?? this.errorMessage,
    );
  }
}

class QueryAllowanceNotifier extends StateNotifier<QueryAllowanceState> {
  final AuthRepository _authRepository;

  QueryAllowanceNotifier(this._authRepository)
      : super(QueryAllowanceState(isLoading: false)) {
    // Initial fetch of allowance on creation
    fetchAllowance();
  }

  Future<void> fetchAllowance() async {
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final dbUser = await _authRepository.fetchCurrentUserDetails();
      final tier = dbUser['subscription_tier']?.toString() ?? 'free';
      final used = dbUser['prediction_requests_used'] as int? ?? 0;
      state = QueryAllowanceState(
        isLoading: false,
        usedQueries: used,
        limit: 3,
        isPremium: tier != 'free',
      );
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: e.toString(),
      );
    }
  }

  void updateAllowance(int usedCount, String tier) {
    state = QueryAllowanceState(
      isLoading: false,
      usedQueries: usedCount,
      limit: 3,
      isPremium: tier != 'free',
    );
  }
}

final queryAllowanceProvider =
    StateNotifierProvider<QueryAllowanceNotifier, QueryAllowanceState>((ref) {
  final repo = ref.watch(authRepositoryProvider);
  return QueryAllowanceNotifier(repo);
});
