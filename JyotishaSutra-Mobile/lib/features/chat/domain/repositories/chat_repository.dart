abstract class ChatRepository {
  Future<Map<String, dynamic>> sendChatMessage({
    required String tab,
    required String message,
    required String userId,
    required String sessionId,
  });

  Future<Map<String, dynamic>> fetchTabReport({
    required String tab,
    required String userId,
    required String sessionId,
    String? relationshipType,
    String? subTab,
  });
}
