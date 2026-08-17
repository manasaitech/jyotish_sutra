abstract class SubscriptionRepository {
  Future<Map<String, dynamic>> verifyPurchase({
    required String productId,
    required String purchaseToken,
    required String gateway,
  });
}
