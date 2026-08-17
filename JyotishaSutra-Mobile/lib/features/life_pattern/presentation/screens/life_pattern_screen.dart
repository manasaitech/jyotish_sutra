import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../theme/colors.dart';
import '../../../../shared/widgets/premium_card.dart';
import '../../../profile/presentation/providers/profile_provider.dart';
import '../../../../shared/widgets/loading_indicator.dart';
import '../providers/life_pattern_provider.dart';

class LifePatternScreen extends ConsumerStatefulWidget {
  const LifePatternScreen({super.key});

  @override
  ConsumerState<LifePatternScreen> createState() => _LifePatternScreenState();
}

class _LifePatternScreenState extends ConsumerState<LifePatternScreen> {
  String? _loadedProfileId;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _loadEvents();
    });
  }

  void _loadEvents() {
    final profile = ref.read(profileProvider).activeProfile;
    if (profile != null) {
      _loadedProfileId = profile.id;
      ref.read(lifePatternProvider.notifier).loadEvents(profile.id);
    }
  }

  void _addEvent(Map<String, dynamic> newEvent) {
    final profile = ref.read(profileProvider).activeProfile;
    if (profile == null) return;

    final currentEvents = ref.read(lifePatternProvider).pastEvents;
    final List<Map<String, dynamic>> updatedList = currentEvents.map<Map<String, dynamic>>((e) {
      return Map<String, dynamic>.from(e as Map);
    }).toList();

    updatedList.add(newEvent);

    ref.read(lifePatternProvider.notifier).runPatternScan(
          userId: profile.id,
          events: updatedList,
        );
  }

  void _deleteEvent(String id) {
    final profile = ref.read(profileProvider).activeProfile;
    if (profile == null) return;

    final currentEvents = ref.read(lifePatternProvider).pastEvents;
    final List<Map<String, dynamic>> updatedList = currentEvents
        .where((e) => e['id'] != id)
        .map<Map<String, dynamic>>((e) => Map<String, dynamic>.from(e as Map))
        .toList();

    ref.read(lifePatternProvider.notifier).runPatternScan(
          userId: profile.id,
          events: updatedList,
        );
  }

  void _showAddEventDialog() {
    final titleController = TextEditingController();
    String category = 'career';
    String outcome = 'positive';
    int importance = 3;
    DateTime selectedDate = DateTime.now();

    showDialog(
      context: context,
      builder: (context) {
        return StatefulBuilder(
          builder: (context, setDialogState) {
            return AlertDialog(
              title: const Text('Record Past Life Event'),
              content: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    TextField(
                      controller: titleController,
                      decoration: const InputDecoration(labelText: 'Event Title (e.g. Graduation)'),
                    ),
                    const SizedBox(height: 12),
                    DropdownButtonFormField<String>(
                      value: category,
                      decoration: const InputDecoration(labelText: 'Category'),
                      items: const [
                        DropdownMenuItem(value: 'career', child: Text('Career & Work')),
                        DropdownMenuItem(value: 'marriage', child: Text('Relationship')),
                        DropdownMenuItem(value: 'health', child: Text('Health & Injury')),
                        DropdownMenuItem(value: 'relocation', child: Text('Relocation/Travel')),
                        DropdownMenuItem(value: 'education', child: Text('Education')),
                        DropdownMenuItem(value: 'financial', child: Text('Financial Gain/Loss')),
                      ],
                      onChanged: (val) {
                        if (val != null) setDialogState(() => category = val);
                      },
                    ),
                    const SizedBox(height: 12),
                    DropdownButtonFormField<String>(
                      value: outcome,
                      decoration: const InputDecoration(labelText: 'Outcome / Experience'),
                      items: const [
                        DropdownMenuItem(value: 'positive', child: Text('Positive')),
                        DropdownMenuItem(value: 'negative', child: Text('Negative')),
                        DropdownMenuItem(value: 'neutral', child: Text('Neutral')),
                      ],
                      onChanged: (val) {
                        if (val != null) setDialogState(() => outcome = val);
                      },
                    ),
                    const SizedBox(height: 12),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text('Date: ${selectedDate.toLocal().toString().split(' ')[0]}'),
                        TextButton(
                          onPressed: () async {
                            final picked = await showDatePicker(
                              context: context,
                              initialDate: selectedDate,
                              firstDate: DateTime(1950),
                              lastDate: DateTime.now(),
                            );
                            if (picked != null) {
                              setDialogState(() => selectedDate = picked);
                            }
                          },
                          child: const Text('Select Date'),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text('Importance (1-5):'),
                        Row(
                          children: List.generate(5, (index) {
                            final rating = index + 1;
                            return IconButton(
                              icon: Icon(
                                rating <= importance ? Icons.star : Icons.star_border,
                                color: Colors.amber,
                              ),
                              onPressed: () {
                                setDialogState(() => importance = rating);
                              },
                            );
                          }),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              actions: [
                TextButton(
                  onPressed: () => Navigator.pop(context),
                  child: const Text('Cancel'),
                ),
                ElevatedButton(
                  onPressed: () {
                    if (titleController.text.trim().isEmpty) return;
                    final newEvent = {
                      'id': 'event_${DateTime.now().millisecondsSinceEpoch}',
                      'title': titleController.text.trim(),
                      'category': category,
                      'outcome': outcome,
                      'date': selectedDate.toIso8601String().split('T')[0],
                      'importance': importance,
                      'description': '',
                    };
                    Navigator.pop(context);
                    _addEvent(newEvent);
                  },
                  child: const Text('Save & Scan'),
                ),
              ],
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final profileState = ref.watch(profileProvider);
    final profile = profileState.activeProfile;

    if (profile != null && _loadedProfileId != profile.id) {
      _loadedProfileId = profile.id;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _loadEvents();
      });
    }

    final state = ref.watch(lifePatternProvider);

    return Scaffold(
      backgroundColor: AstroColors.lightBackground,
      appBar: AppBar(
        title: const Text('Life Pattern Intelligence'),
        elevation: 0,
      ),
      body: state.isLoading
          ? const CelestialLoader(message: 'Correlating Life Cycles...')
          : SingleChildScrollView(
              padding: const EdgeInsets.all(20.0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Header intro
                  const PremiumCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Icon(Icons.psychology_outlined, color: AstroColors.primary),
                            SizedBox(width: 8),
                            Text('Astrological Recurrence Scanner', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
                          ],
                        ),
                        SizedBox(height: 8),
                        Text(
                          'Record major past events in your life (e.g. promotions, injuries, moves). The engine extracts their specific planetary transits and dasha signatures to predict future dates when similar life energies recur.',
                          style: TextStyle(fontSize: 12, color: AstroColors.lightTextSecondary, height: 1.4),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 20),

                  // Past Events Section
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'MY RECORDED LIFE EVENTS',
                        style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: AstroColors.primary),
                      ),
                      TextButton.icon(
                        icon: const Icon(Icons.add, size: 16),
                        label: const Text('Add Event'),
                        onPressed: _showAddEventDialog,
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),

                  if (state.pastEvents.isEmpty)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 24.0),
                      child: Center(
                        child: Text(
                          'No events recorded yet. Click Add Event to begin.',
                          style: TextStyle(color: AstroColors.lightTextSecondary, fontSize: 13),
                        ),
                      ),
                    )
                  else
                    ListView.builder(
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      itemCount: state.pastEvents.length,
                      itemBuilder: (context, index) {
                        final ev = state.pastEvents[index] as Map;
                        final id = ev['id']?.toString() ?? '';
                        final title = ev['title']?.toString() ?? 'Event';
                        final date = ev['date']?.toString() ?? '';
                        final cat = ev['category']?.toString() ?? 'general';

                        return Card(
                          margin: const EdgeInsets.only(bottom: 10),
                          child: ListTile(
                            leading: CircleAvatar(
                              backgroundColor: AstroColors.primary.withValues(alpha: 0.1),
                              child: Icon(_getCategoryIcon(cat), color: AstroColors.primary, size: 20),
                            ),
                            title: Text(title, style: const TextStyle(fontWeight: FontWeight.bold)),
                            subtitle: Text('$date · ${cat.toUpperCase()}', style: const TextStyle(fontSize: 12)),
                            trailing: IconButton(
                              icon: const Icon(Icons.delete_outline, color: Colors.red, size: 20),
                              onPressed: () => _deleteEvent(id),
                            ),
                          ),
                        );
                      },
                    ),

                  const SizedBox(height: 24),

                  // Future Recurrences
                  const Text(
                    'FUTURE SIMILARITY RECURRENCES',
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: AstroColors.success),
                  ),
                  const SizedBox(height: 12),

                  if (state.recurrences.isEmpty)
                    const PremiumCard(
                      child: Padding(
                        padding: EdgeInsets.symmetric(vertical: 24.0),
                        child: Center(
                          child: Text(
                            'Add past events and run a scan to predict future astrological recurrence windows.',
                            textAlign: TextAlign.center,
                            style: TextStyle(color: AstroColors.lightTextSecondary, fontSize: 13),
                          ),
                        ),
                      ),
                    )
                  else
                    ListView.builder(
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      itemCount: state.recurrences.length,
                      itemBuilder: (context, index) {
                        final rec = state.recurrences[index] as Map;
                        final score = rec['similarity_score'] ?? 50;
                        final title = rec['event_title']?.toString() ?? 'Recurrence';
                        final period = rec['recurrence_period']?.toString() ?? '';
                        final desc = rec['astrological_reason']?.toString() ?? '';

                        return Padding(
                          padding: const EdgeInsets.only(bottom: 12.0),
                          child: PremiumCard(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                  children: [
                                    Expanded(
                                      child: Text(
                                        'Recurrence: $title',
                                        style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
                                      ),
                                    ),
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                                      decoration: BoxDecoration(
                                        color: AstroColors.success.withValues(alpha: 0.1),
                                        borderRadius: BorderRadius.circular(6),
                                      ),
                                      child: Text(
                                        '$score% Match',
                                        style: const TextStyle(color: AstroColors.success, fontWeight: FontWeight.bold, fontSize: 10),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  'Estimated Window: $period',
                                  style: const TextStyle(fontWeight: FontWeight.bold, color: AstroColors.primary, fontSize: 12),
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  desc,
                                  style: const TextStyle(fontSize: 12, color: AstroColors.lightTextSecondary, height: 1.4),
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                ],
              ),
            ),
    );
  }

  IconData _getCategoryIcon(String cat) {
    switch (cat) {
      case 'career': return Icons.work_outline;
      case 'marriage': return Icons.favorite_border;
      case 'health': return Icons.healing_outlined;
      case 'relocation': return Icons.flight_takeoff;
      case 'education': return Icons.school_outlined;
      case 'financial': return Icons.account_balance_wallet_outlined;
      default: return Icons.star_border;
    }
  }
}
