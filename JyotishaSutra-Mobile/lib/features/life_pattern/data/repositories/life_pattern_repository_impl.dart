import '../../domain/repositories/life_pattern_repository.dart';
import '../../../../core/network/api_service.dart';

class LifePatternRepositoryImpl implements LifePatternRepository {
  final ApiService _apiService;

  LifePatternRepositoryImpl(this._apiService);

  @override
  Future<Map<String, dynamic>> fetchEvents(String userId) async {
    final response = await _apiService.get('/api/profile/$userId/events');
    final data = response.data;
    if (data == null) {
      throw Exception('Failed to fetch life pattern events');
    }
    return Map<String, dynamic>.from(data);
  }

  @override
  Future<void> saveEvents(String userId, List<Map<String, dynamic>> events) async {
    await _apiService.post(
      '/api/profile/$userId/events',
      data: {'events': events},
    );
  }
}
