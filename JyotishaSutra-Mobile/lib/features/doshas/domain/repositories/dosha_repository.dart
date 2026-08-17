abstract class DoshaRepository {
  Future<Map<String, dynamic>> fetchDoshaTimeline({
    required String userId,
    required String sessionId,
  });
}
