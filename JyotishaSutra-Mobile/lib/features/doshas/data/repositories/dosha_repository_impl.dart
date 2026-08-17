import '../../domain/repositories/dosha_repository.dart';
import '../../../../core/network/api_service.dart';

class DoshaRepositoryImpl implements DoshaRepository {
  final ApiService _apiService;

  DoshaRepositoryImpl(this._apiService);

  @override
  Future<Map<String, dynamic>> fetchDoshaTimeline({
    required String userId,
    required String sessionId,
  }) async {
    final response = await _apiService.post('/api/dosha-timeline', data: {
      'user_id': userId,
      'session_id': sessionId,
    });
    final data = response.data;
    if (data == null || data['report'] == null) {
      throw Exception('Failed to fetch Dosha timeline');
    }
    return Map<String, dynamic>.from(data['report']);
  }
}
