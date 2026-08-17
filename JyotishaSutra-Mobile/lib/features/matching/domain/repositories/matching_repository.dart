abstract class MatchingRepository {
  Future<Map<String, dynamic>> matchProfiles({
    required String profileIdA,
    required String profileIdB,
  });
}
