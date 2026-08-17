import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../domain/repositories/life_pattern_repository.dart';
import '../../data/repositories/life_pattern_repository_impl.dart';
import '../../../../core/network/network_providers.dart';

class LifePatternState {
  final bool isLoading;
  final List<dynamic> pastEvents;
  final List<dynamic> recurrences;
  final String? errorMessage;

  LifePatternState({
    required this.isLoading,
    this.pastEvents = const [],
    this.recurrences = const [],
    this.errorMessage,
  });

  LifePatternState copyWith({
    bool? isLoading,
    List<dynamic>? pastEvents,
    List<dynamic>? recurrences,
    String? errorMessage,
  }) {
    return LifePatternState(
      isLoading: isLoading ?? this.isLoading,
      pastEvents: pastEvents ?? this.pastEvents,
      recurrences: recurrences ?? this.recurrences,
      errorMessage: errorMessage ?? this.errorMessage,
    );
  }
}

class LifePatternNotifier extends StateNotifier<LifePatternState> {
  final LifePatternRepository _repository;

  LifePatternNotifier(this._repository) : super(LifePatternState(isLoading: false));

  Future<void> loadEvents(String userId) async {
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final res = await _repository.fetchEvents(userId);
      state = LifePatternState(
        isLoading: false,
        pastEvents: res['past_events'] as List? ?? [],
        recurrences: res['recurrences'] as List? ?? [],
      );
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: e.toString(),
      );
    }
  }

  Future<void> runPatternScan({
    required String userId,
    required List<Map<String, dynamic>> events,
  }) async {
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      await _repository.saveEvents(userId, events);
      await loadEvents(userId);
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: e.toString(),
      );
    }
  }
}

final lifePatternRepositoryProvider = Provider<LifePatternRepository>((ref) {
  final apiService = ref.watch(apiServiceProvider);
  return LifePatternRepositoryImpl(apiService);
});

final lifePatternProvider = StateNotifierProvider<LifePatternNotifier, LifePatternState>((ref) {
  final repo = ref.watch(lifePatternRepositoryProvider);
  return LifePatternNotifier(repo);
});
