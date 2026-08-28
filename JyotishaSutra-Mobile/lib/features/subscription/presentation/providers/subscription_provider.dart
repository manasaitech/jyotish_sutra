import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../domain/repositories/subscription_repository.dart';
import '../../data/repositories/subscription_repository_impl.dart';
import '../../../../core/network/network_providers.dart';
import '../../../profile/presentation/providers/profile_provider.dart';
import '../../../chat/presentation/providers/query_allowance_provider.dart';

class SubscriptionPurchaseState {
  final bool isLoading;
  final String? successMessage;
  final String? errorMessage;

  SubscriptionPurchaseState({
    required this.isLoading,
    this.successMessage,
    this.errorMessage,
  });

  SubscriptionPurchaseState copyWith({
    bool? isLoading,
    String? successMessage,
    String? errorMessage,
  }) {
    return SubscriptionPurchaseState(
      isLoading: isLoading ?? this.isLoading,
      successMessage: successMessage ?? this.successMessage,
      errorMessage: errorMessage ?? this.errorMessage,
    );
  }
}

class SubscriptionNotifier extends StateNotifier<SubscriptionPurchaseState> {
  final SubscriptionRepository _repository;
  final Ref _ref;

  SubscriptionNotifier(this._repository, this._ref)
      : super(SubscriptionPurchaseState(isLoading: false));

  Future<void> purchasePlan({
    required String productId,
    required String gateway,
  }) async {
    state = SubscriptionPurchaseState(isLoading: true);
    try {
      // 1. Simulate mobile store purchase response token/receipt
      final purchaseToken = 'token_mob_sub_${productId}_${DateTime.now().millisecondsSinceEpoch}';

      // 2. Call backend verification (FastAPI billing verification API)
      final result = await _repository.verifyPurchase(
        productId: productId,
        purchaseToken: purchaseToken,
        gateway: gateway,
      );

      // 3. Save subscription tier locally
      final tier = result['tier']?.toString() ?? productId;
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('subscription_tier', tier);

      // 4. Force profile reload to update entitlement details across the app
      await _ref.read(profileProvider.notifier).fetchProfile();

      // 5. Refresh query allowance state
      await _ref.read(queryAllowanceProvider.notifier).fetchAllowance();

      state = SubscriptionPurchaseState(
        isLoading: false,
        successMessage: result['message']?.toString() ?? 'Purchase activated successfully!',
      );
    } catch (e) {
      state = SubscriptionPurchaseState(
        isLoading: false,
        errorMessage: e.toString(),
      );
    }
  }
}

final subscriptionRepositoryProvider = Provider<SubscriptionRepository>((ref) {
  final apiService = ref.watch(apiServiceProvider);
  return SubscriptionRepositoryImpl(apiService);
});

final subscriptionProvider = StateNotifierProvider<SubscriptionNotifier, SubscriptionPurchaseState>((ref) {
  final repo = ref.watch(subscriptionRepositoryProvider);
  return SubscriptionNotifier(repo, ref);
});
