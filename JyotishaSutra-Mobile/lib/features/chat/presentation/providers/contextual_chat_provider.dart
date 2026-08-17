import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../domain/repositories/chat_repository.dart';
import 'chat_provider.dart';

class ContextualChatNotifier extends StateNotifier<ChatState> {
  final ChatRepository _repository;
  final String _tab;
  final String _sessionId;

  ContextualChatNotifier(this._repository, this._tab)
      : _sessionId = 'session_${_tab}_${DateTime.now().millisecondsSinceEpoch}',
        super(ChatState(
          isLoading: false,
          messages: [
            ChatMessage(
              sender: 'bot',
              text: _getWelcomeMessage(_tab),
            )
          ],
        ));

  static String _getWelcomeMessage(String tab) {
    switch (tab) {
      case 'career':
        return 'Namaste. Ask me any follow-up questions about your career direction, business prospects, or transit timing.';
      case 'marriage':
        return 'Namaste. Ask me any follow-up questions about your relationship dynamics, compatibility, or marriage timeline.';
      case 'health':
        return 'Namaste. Ask me any follow-up questions about your physical vitality, constitution protective factors, or wellness timing.';
      case 'finance':
        return 'Namaste. Ask me any follow-up questions about your wealth capacity, Dhanayogas, or financial timing.';
      case 'doshas':
        return 'Namaste. Ask me any follow-up questions about active doshas in your chart, their cancellation check rules, or gemstone/charity remedies.';
      case 'remedies':
        return 'Namaste. Ask me any questions about mantra chanting rules, gemstone settings, or charity schedules.';
      default:
        return 'Namaste. Ask me any questions about your horoscope placements, transits, or active dasha periods.';
    }
  }

  Future<void> sendMessage(String text) async {
    if (text.trim().isEmpty) return;

    final userMessage = ChatMessage(sender: 'user', text: text);
    state = state.copyWith(
      isLoading: true,
      messages: [...state.messages, userMessage],
      errorMessage: null,
    );

    try {
      final prefs = await SharedPreferences.getInstance();
      final activeProfileId = prefs.getString('active_profile_id') ?? prefs.getString('user_id') ?? 'guest_user';

      final response = await _repository.sendChatMessage(
        tab: _tab,
        message: text,
        userId: activeProfileId,
        sessionId: _sessionId,
      );

      final botMessage = ChatMessage(sender: 'bot', text: response);
      state = state.copyWith(
        isLoading: false,
        messages: [...state.messages, botMessage],
      );
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: e.toString(),
      );
    }
  }
}

final contextualChatProvider = StateNotifierProvider.family<ContextualChatNotifier, ChatState, String>((ref, tabId) {
  final repo = ref.watch(chatRepositoryProvider);
  return ContextualChatNotifier(repo, tabId);
});
