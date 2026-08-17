import '../../domain/repositories/chat_repository.dart';
import '../../../../core/network/api_service.dart';

class ChatRepositoryImpl implements ChatRepository {
  final ApiService _apiService;

  ChatRepositoryImpl(this._apiService);

  @override
  Future<String> sendChatMessage({
    required String tab,
    required String message,
    required String userId,
    required String sessionId,
  }) async {
    final response = await _apiService.post('/api/tab-chat', data: {
      'tab': tab,
      'message': message,
      'user_id': userId,
      'session_id': sessionId,
    });
    
    final data = response.data;
    if (data == null || data['response'] == null) {
      throw Exception('Failed to get chat response from server');
    }
    return data['response'].toString();
  }

  @override
  Future<Map<String, dynamic>> fetchTabReport({
    required String tab,
    required String userId,
    required String sessionId,
    String? relationshipType,
    String? subTab,
  }) async {
    String message = 'Provide a detailed ${tab} analysis for my horoscope.';
    if (tab == 'overview') {
      message = 'Provide a detailed overview analysis for my horoscope.';
    } else if (tab == 'marriage') {
      message = 'Provide a detailed spouse relationship analysis for my horoscope.';
    }

    final response = await _apiService.post('/api/tab-chat', data: {
      'tab': tab,
      'message': message,
      'user_id': userId,
      'session_id': sessionId,
      'is_initial': true,
      'relationship_type': relationshipType ?? 'spouse',
      'sub_tab': subTab ?? 'overview',
    });

    final data = response.data;
    if (data == null) {
      throw Exception('Failed to get tab report from server');
    }
    return Map<String, dynamic>.from(data);
  }
}
