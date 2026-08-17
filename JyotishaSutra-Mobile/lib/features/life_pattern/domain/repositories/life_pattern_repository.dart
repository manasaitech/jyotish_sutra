abstract class LifePatternRepository {
  Future<Map<String, dynamic>> fetchEvents(String userId);
  Future<void> saveEvents(String userId, List<Map<String, dynamic>> events);
}
