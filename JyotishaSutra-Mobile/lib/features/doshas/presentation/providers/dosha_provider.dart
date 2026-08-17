import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../domain/repositories/dosha_repository.dart';
import '../../data/repositories/dosha_repository_impl.dart';
import '../../../../core/network/network_providers.dart';

class DoshaState {
  final bool isLoading;
  final Map<String, dynamic>? doshaReport;
  final String? errorMessage;

  DoshaState({
    required this.isLoading,
    this.doshaReport,
    this.errorMessage,
  });

  DoshaState copyWith({
    bool? isLoading,
    Map<String, dynamic>? doshaReport,
    String? errorMessage,
  }) {
    return DoshaState(
      isLoading: isLoading ?? this.isLoading,
      doshaReport: doshaReport ?? this.doshaReport,
      errorMessage: errorMessage ?? this.errorMessage,
    );
  }
}

class DoshaNotifier extends StateNotifier<DoshaState> {
  final DoshaRepository _repository;

  DoshaNotifier(this._repository) : super(DoshaState(isLoading: false));

  Future<void> loadDoshaTimeline({
    required String userId,
  }) async {
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final sessionId = 'dosha_${userId}_session_${DateTime.now().millisecondsSinceEpoch}';
      final res = await _repository.fetchDoshaTimeline(
        userId: userId,
        sessionId: sessionId,
      );
      state = DoshaState(
        isLoading: false,
        doshaReport: res,
      );
    } catch (e) {
      state = DoshaState(
        isLoading: false,
        errorMessage: e.toString(),
      );
    }
  }
}

final doshaRepositoryProvider = Provider<DoshaRepository>((ref) {
  final apiService = ref.watch(apiServiceProvider);
  return DoshaRepositoryImpl(apiService);
});

final doshaProvider = StateNotifierProvider<DoshaNotifier, DoshaState>((ref) {
  final repo = ref.watch(doshaRepositoryProvider);
  return DoshaNotifier(repo);
});
