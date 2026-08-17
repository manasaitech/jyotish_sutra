import '../../domain/repositories/subscription_repository.dart';
import '../../../../core/network/api_service.dart';

class SubscriptionRepositoryImpl implements SubscriptionRepository {
  final ApiService _apiService;

  SubscriptionRepositoryImpl(this._apiService);

  @override
  Future<Map<String, dynamic>> verifyPurchase({
    required String productId,
    required String purchaseToken,
    required String gateway,
  }) async {
    final response = await _apiService.post('/api/billing/verify-mobile-purchase', data: {
      'product_id': productId,
      'purchase_token': purchaseToken,
      'gateway': gateway,
    });
    final data = response.data;
    if (data == null || data['success'] != true) {
      throw Exception('Failed to verify mobile purchase');
    }
    return Map<String, dynamic>.from(data);
  }
}
