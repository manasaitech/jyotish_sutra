import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../domain/repositories/chat_repository.dart';
import '../../data/repositories/chat_repository_impl.dart';
import '../../../../core/network/network_providers.dart';
import 'query_allowance_provider.dart';

class ChatMessage {
  final String sender; // 'user' or 'bot'
  final String text;

  ChatMessage({required this.sender, required this.text});
}

class ChatState {
  final bool isLoading;
  final List<ChatMessage> messages;
  final String? errorMessage;

  ChatState({
    required this.isLoading,
    required this.messages,
    this.errorMessage,
  });

  ChatState copyWith({
    bool? isLoading,
    List<ChatMessage>? messages,
    String? errorMessage,
  }) {
    return ChatState(
      isLoading: isLoading ?? this.isLoading,
      messages: messages ?? this.messages,
      errorMessage: errorMessage ?? this.errorMessage,
    );
  }
}

class ChatNotifier extends StateNotifier<ChatState> {
  final ChatRepository _repository;
  final Ref _ref;
  final String _sessionId = 'session_${DateTime.now().millisecondsSinceEpoch}';

  ChatNotifier(this._repository, this._ref)
      : super(ChatState(
          isLoading: false,
          messages: [
            ChatMessage(
              sender: 'bot',
              text: 'Namaste. Ask me anything about your kundli, career, relationships, remedies, or seek guidance from the Bhagavad Gita.',
            )
          ],
        ));

  Future<void> sendMessage(String text, {String tab = 'overview'}) async {
    if (text.trim().isEmpty) return;

    // Check remaining queries if not premium before sending the request
    final allowance = _ref.read(queryAllowanceProvider);
    if (!allowance.isPremium && allowance.remainingQueries <= 0 && tab != 'doshas' && tab != 'matching') {
      state = state.copyWith(
        isLoading: false,
        errorMessage: "You've used your 3 free predictions. Upgrade to continue exploring Jyotisha Sutra.",
      );
      return;
    }

    final userMessage = ChatMessage(sender: 'user', text: text);
    state = state.copyWith(
      isLoading: true,
      messages: [...state.messages, userMessage],
      errorMessage: null,
    );

    try {
      final prefs = await SharedPreferences.getInstance();
      final activeProfileId = prefs.getString('active_profile_id') ?? prefs.getString('user_id') ?? 'guest_user';
      final sessionId = _sessionId;

      final res = await _repository.sendChatMessage(
        tab: tab,
        message: text,
        userId: activeProfileId,
        sessionId: sessionId,
      );

      final responseText = res['response']?.toString() ?? '';
      
      // Update query allowance state
      if (res['prediction_requests_used'] != null) {
        final used = res['prediction_requests_used'] as int;
        final tier = prefs.getString('subscription_tier') ?? 'free';
        _ref.read(queryAllowanceProvider.notifier).updateAllowance(used, tier);
      }

      final botMessage = ChatMessage(sender: 'bot', text: responseText);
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

final chatRepositoryProvider = Provider<ChatRepository>((ref) {
  final apiService = ref.watch(apiServiceProvider);
  return ChatRepositoryImpl(apiService);
});

final chatProvider = StateNotifierProvider<ChatNotifier, ChatState>((ref) {
  final repo = ref.watch(chatRepositoryProvider);
  return ChatNotifier(repo, ref);
});
