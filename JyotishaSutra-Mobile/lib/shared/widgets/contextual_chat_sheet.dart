import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../theme/colors.dart';
import '../../features/chat/presentation/providers/contextual_chat_provider.dart';
import 'query_countdown_widget.dart';

class ContextualChatSheet extends ConsumerStatefulWidget {
  final String tabId;

  const ContextualChatSheet({
    super.key,
    required this.tabId,
  });

  static void show(BuildContext context, String tabId) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (context) => ContextualChatSheet(tabId: tabId),
    );
  }

  @override
  ConsumerState<ContextualChatSheet> createState() => _ContextualChatSheetState();
}

class _ContextualChatSheetState extends ConsumerState<ContextualChatSheet> {
  final TextEditingController _controller = TextEditingController();
  final ScrollController _scrollController = ScrollController();

  @override
  void dispose() {
    _controller.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  void _scrollToBottom() {
    if (_scrollController.hasClients) {
      _scrollController.animateTo(
        _scrollController.position.maxScrollExtent,
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeOut,
      );
    }
  }

  void _sendMessage() {
    final text = _controller.text.trim();
    if (text.isEmpty) return;

    _controller.clear();
    ref.read(contextualChatProvider(widget.tabId).notifier).sendMessage(text);
    
    // Delay scroll to allow new user message widget to build
    Future.delayed(const Duration(milliseconds: 100), _scrollToBottom);
  }

  @override
  Widget build(BuildContext context) {
    final chatState = ref.watch(contextualChatProvider(widget.tabId));

    // Scroll to bottom when bot message is received
    ref.listen(contextualChatProvider(widget.tabId), (previous, next) {
      if (previous?.isLoading == true && next.isLoading == false) {
        Future.delayed(const Duration(milliseconds: 100), _scrollToBottom);
      }
    });

    final keyboardHeight = MediaQuery.of(context).viewInsets.bottom;

    return Container(
      height: MediaQuery.of(context).size.height * 0.7 + keyboardHeight,
      decoration: const BoxDecoration(
        color: AstroColors.lightBackground,
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      padding: EdgeInsets.only(bottom: keyboardHeight),
      child: Column(
        children: [
          // Drag handle / Header
          Container(
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: Center(
              child: Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: AstroColors.lightTextSecondary.withValues(alpha: 0.3),
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16.0),
            child: Row(
              children: [
                const Icon(Icons.chat_bubble_outline, color: AstroColors.primary),
                const SizedBox(width: 8),
                Text(
                  'Chat with Vedic Guru (${widget.tabId.toUpperCase()})',
                  style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: AstroColors.lightTextPrimary),
                ),
                const Spacer(),
                IconButton(
                  icon: const Icon(Icons.close),
                  onPressed: () => Navigator.pop(context),
                ),
              ],
            ),
          ),
          const Divider(),

          // Chat Messages
          Expanded(
            child: ListView.builder(
              controller: _scrollController,
              padding: const EdgeInsets.all(16.0),
              itemCount: chatState.messages.length,
              itemBuilder: (context, index) {
                final message = chatState.messages[index];
                final isUser = message.sender == 'user';

                return Align(
                  alignment: isUser ? Alignment.centerRight : Alignment.centerLeft,
                  child: Container(
                    margin: const EdgeInsets.only(bottom: 12.0),
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    constraints: BoxConstraints(
                      maxWidth: MediaQuery.of(context).size.width * 0.75,
                    ),
                    decoration: BoxDecoration(
                      color: isUser
                          ? AstroColors.primary
                          : AstroColors.primary.withValues(alpha: 0.08),
                      borderRadius: BorderRadius.only(
                        topLeft: const Radius.circular(16),
                        topRight: const Radius.circular(16),
                        bottomLeft: isUser ? const Radius.circular(16) : Radius.zero,
                        bottomRight: isUser ? Radius.zero : const Radius.circular(16),
                      ),
                      border: isUser
                          ? null
                          : Border.all(color: AstroColors.primary.withValues(alpha: 0.15)),
                    ),
                    child: _buildRichText(
                      message.text,
                      color: isUser ? Colors.white : AstroColors.lightTextPrimary,
                    ),
                  ),
                );
              },
            ),
          ),

          if (chatState.isLoading)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 8.0),
              child: Center(
                child: SizedBox(
                  height: 18,
                  width: 18,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: AstroColors.primary,
                  ),
                ),
              ),
            ),

          if (chatState.errorMessage != null)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16.0, vertical: 4.0),
              child: Text(
                'Failed to send: ${chatState.errorMessage}',
                style: const TextStyle(color: Colors.red, fontSize: 11),
              ),
            ),

          // Message Input Field
          Container(
            padding: const EdgeInsets.all(12.0),
            decoration: BoxDecoration(
              color: AstroColors.lightBackground,
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.04),
                  blurRadius: 4,
                  offset: const Offset(0, -2),
                ),
              ],
            ),
            child: SafeArea(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _controller,
                          textInputAction: TextInputAction.send,
                          onSubmitted: (_) => _sendMessage(),
                          decoration: InputDecoration(
                            hintText: 'Ask follow-up question...',
                            contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                            border: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(24),
                              borderSide: BorderSide(
                                color: AstroColors.lightTextSecondary.withValues(alpha: 0.3),
                              ),
                            ),
                            focusedBorder: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(24),
                              borderSide: const BorderSide(color: AstroColors.primary),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      IconButton(
                        icon: const Icon(Icons.send, color: AstroColors.primary),
                        onPressed: _sendMessage,
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  QueryCountdownWidget(tabId: widget.tabId),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildRichText(String text, {required Color color}) {
    final parts = text.split('**');
    final spans = <TextSpan>[];
    for (int i = 0; i < parts.length; i++) {
      final part = parts[i];
      final isBold = i % 2 == 1;
      spans.add(TextSpan(
        text: part,
        style: TextStyle(
          fontWeight: isBold ? FontWeight.bold : FontWeight.normal,
          color: isBold ? (color == Colors.white ? Colors.white : AstroColors.primary) : color,
        ),
      ));
    }
    return RichText(
      text: TextSpan(
        style: TextStyle(fontSize: 13, height: 1.4, color: color),
        children: spans,
      ),
    );
  }
}
