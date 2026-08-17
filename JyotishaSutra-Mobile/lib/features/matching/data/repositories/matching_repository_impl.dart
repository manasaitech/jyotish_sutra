import '../../domain/repositories/matching_repository.dart';
import '../../../../core/network/api_service.dart';

class MatchingRepositoryImpl implements MatchingRepository {
  final ApiService _apiService;

  MatchingRepositoryImpl(this._apiService);

  @override
  Future<Map<String, dynamic>> matchProfiles({
    required String profileIdA,
    required String profileIdB,
  }) async {
    final response = await _apiService.post('/api/match-kundli', data: {
      'session_id': 'match_${DateTime.now().millisecondsSinceEpoch}',
      'person_a': {
        'profile_id': profileIdA,
      },
      'person_b': {
        'profile_id': profileIdB,
      },
    });

    final data = response.data;
    if (data == null || data['success'] != true) {
      throw Exception('Failed to match Kundli profiles');
    }
    return Map<String, dynamic>.from(data);
  }
}
