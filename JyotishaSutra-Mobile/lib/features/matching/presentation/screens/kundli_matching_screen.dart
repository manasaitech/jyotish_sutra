import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../../../theme/colors.dart';
import '../../../../shared/widgets/premium_card.dart';
import '../providers/matching_provider.dart';
import '../../../profile/presentation/providers/profile_provider.dart';

class KundliMatchingScreen extends ConsumerStatefulWidget {
  const KundliMatchingScreen({super.key});

  @override
  ConsumerState<KundliMatchingScreen> createState() => _KundliMatchingScreenState();
}

class _KundliMatchingScreenState extends ConsumerState<KundliMatchingScreen> {
  List<Map<String, dynamic>> _allProfiles = [];
  String? _selectedProfileIdA;
  String? _selectedProfileIdB;
  bool _profilesLoaded = false;

  @override
  void initState() {
    super.initState();
    _loadSavedProfiles();
  }

  Future<void> _loadSavedProfiles() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      
      // Load current active profile as primary (default Person A)
      final primaryId = prefs.getString('active_profile_id') ?? prefs.getString('user_id');
      
      // Load other saved profiles
      final raw = prefs.getString('saved_profiles');
      final List<Map<String, dynamic>> list = [];
      
      // Always add primary profile to selector options
      final activeProfile = ref.read(profileProvider).activeProfile;
      if (activeProfile != null) {
        list.add({
          'id': activeProfile.id,
          'name': '${activeProfile.birthDetails?.name ?? "Primary"} (Self)',
        });
      }

      if (raw != null) {
        final List decoded = json.decode(raw);
        for (final item in decoded) {
          if (item is Map) {
            final id = item['id']?.toString() ?? '';
            final name = item['name']?.toString() ?? 'Unnamed';
            // Avoid duplicate of primary if already added
            if (id.isNotEmpty && id != activeProfile?.id) {
              list.add({
                'id': id,
                'name': name,
              });
            }
          }
        }
      }

      setState(() {
        _allProfiles = list;
        _selectedProfileIdA = primaryId ?? (list.isNotEmpty ? list[0]['id'] : null);
        
        // Find a default different profile for Person B
        if (list.length > 1) {
          _selectedProfileIdB = list.firstWhere((p) => p['id'] != _selectedProfileIdA)['id'];
        } else if (list.isNotEmpty) {
          _selectedProfileIdB = list[0]['id'];
        }
        
        _profilesLoaded = true;
      });
    } catch (e) {
      print('Failed to load matching profiles: $e');
    }
  }

  void _runMatching() {
    if (_selectedProfileIdA == null || _selectedProfileIdB == null) return;
    ref.read(matchingProvider.notifier).runMatching(
      profileIdA: _selectedProfileIdA!,
      profileIdB: _selectedProfileIdB!,
    );
  }

  @override
  Widget build(BuildContext context) {
    final matchState = ref.watch(matchingProvider);

    return Scaffold(
      backgroundColor: AstroColors.lightBackground,
      appBar: AppBar(
        title: const Text('Kundli Matching'),
        elevation: 0,
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: () {
              ref.read(matchingProvider.notifier).reset();
              _loadSavedProfiles();
            },
          ),
        ],
      ),
      body: !_profilesLoaded
          ? const Center(child: CircularProgressIndicator(color: AstroColors.primary))
          : _allProfiles.length < 2
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24.0),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        const Icon(Icons.people_outline, size: 64, color: AstroColors.lightTextSecondary),
                        const SizedBox(height: 16),
                        const Text(
                          'Multi-Profile Matching Required',
                          style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18),
                        ),
                        const SizedBox(height: 8),
                        const Text(
                          'Please add at least one more profile (e.g. partner, friend) in your Profile tab before calculating compatibility matching.',
                          textAlign: TextAlign.center,
                          style: TextStyle(color: AstroColors.lightTextSecondary),
                        ),
                      ],
                    ),
                  ),
                )
              : SingleChildScrollView(
                  padding: const EdgeInsets.all(20.0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      // 1. Selector Panel Card
                      PremiumCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Row(
                              children: [
                                Icon(Icons.favorite, color: Colors.teal),
                                SizedBox(width: 8),
                                Text(
                                  'Select Partners to Match',
                                  style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                                ),
                              ],
                            ),
                            const SizedBox(height: 16),
                            
                            // Person A Dropdown
                            DropdownButtonFormField<String>(
                              value: _selectedProfileIdA,
                              decoration: const InputDecoration(
                                labelText: 'Person A',
                                border: OutlineInputBorder(),
                              ),
                              items: _allProfiles.map((p) {
                                return DropdownMenuItem<String>(
                                  value: p['id'],
                                  child: Text(p['name']),
                                );
                              }).toList(),
                              onChanged: (val) {
                                setState(() {
                                  _selectedProfileIdA = val;
                                });
                              },
                            ),
                            const SizedBox(height: 16),

                            // Person B Dropdown
                            DropdownButtonFormField<String>(
                              value: _selectedProfileIdB,
                              decoration: const InputDecoration(
                                labelText: 'Person B',
                                border: OutlineInputBorder(),
                              ),
                              items: _allProfiles.map((p) {
                                return DropdownMenuItem<String>(
                                  value: p['id'],
                                  child: Text(p['name']),
                                );
                              }).toList(),
                              onChanged: (val) {
                                setState(() {
                                  _selectedProfileIdB = val;
                                });
                              },
                            ),
                            const SizedBox(height: 20),

                            // Calculate Button
                            ElevatedButton(
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AstroColors.primary,
                                foregroundColor: Colors.white,
                                padding: const EdgeInsets.symmetric(vertical: 14),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(8),
                                ),
                              ),
                              onPressed: matchState.isLoading ? null : _runMatching,
                              child: matchState.isLoading
                                  ? const SizedBox(
                                      height: 20,
                                      width: 20,
                                      child: CircularProgressIndicator(
                                        color: Colors.white,
                                        strokeWidth: 2,
                                      ),
                                    )
                                  : const Text(
                                      'Compute Gun Milan Score',
                                      style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                                    ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 16),

                      // 2. Results Section
                      if (matchState.isLoading)
                        const Padding(
                          padding: EdgeInsets.symmetric(vertical: 40.0),
                          child: Center(
                            child: Column(
                              children: [
                                CircularProgressIndicator(color: AstroColors.primary),
                                SizedBox(height: 16),
                                Text(
                                  'Calculating Ashta Koota compatibility gunas...',
                                  style: TextStyle(color: AstroColors.lightTextSecondary),
                                ),
                              ],
                            ),
                          ),
                        )
                      else if (matchState.errorMessage != null)
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 24.0),
                          child: Center(
                            child: Text(
                              'Failed to compute matching: ${matchState.errorMessage}',
                              textAlign: TextAlign.center,
                              style: const TextStyle(color: Colors.red),
                            ),
                          ),
                        )
                      else if (matchState.matchResult != null) ...[
                        // circular guna score indicator
                        _buildGunaScoreCard(matchState.matchResult!),
                        const SizedBox(height: 16),

                        // Manglik Alignment Card
                        _buildManglikCard(matchState.matchResult!),
                        const SizedBox(height: 16),

                        // Ashtakoota factors breakdown list
                        _buildFactorsBreakdown(matchState.matchResult!),
                        const SizedBox(height: 16),

                        // AI Compatibility Narrative Report
                        if (matchState.aiReport != null && matchState.aiReport!.isNotEmpty)
                          PremiumCard(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const Row(
                                  children: [
                                    Icon(Icons.auto_awesome, color: AstroColors.primary),
                                    SizedBox(width: 8),
                                    Text(
                                      'Vedic AI Guru Interpretation',
                                      style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 12),
                                _buildRichText(matchState.aiReport!),
                              ],
                            ),
                          ),
                      ],
                    ],
                  ),
                ),
    );
  }

  Widget _buildGunaScoreCard(Map<String, dynamic> matchResult) {
    final ashtakoota = matchResult['ashtakoota'] as Map? ?? {};
    final score = ashtakoota['total_score'] ?? 0;
    final verdict = ashtakoota['verdict']?.toString() ?? 'Neutral';
    final recommendation = ashtakoota['recommendation']?.toString() ?? '';

    final Color scoreColor = score >= 18 ? AstroColors.success : Colors.red;

    return PremiumCard(
      child: Column(
        children: [
          const Text(
            'ASHTAKOOTA MILAN SCORE',
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.bold,
              letterSpacing: 1.2,
              color: AstroColors.lightTextSecondary,
            ),
          ),
          const SizedBox(height: 16),
          Container(
            width: 100,
            height: 100,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              border: Border.all(color: scoreColor, width: 4),
            ),
            child: Center(
              child: Text(
                '$score/36',
                style: TextStyle(
                  fontSize: 24,
                  fontWeight: FontWeight.bold,
                  color: scoreColor,
                ),
              ),
            ),
          ),
          const SizedBox(height: 12),
          Text(
            verdict,
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.bold,
              color: scoreColor,
            ),
          ),
          if (recommendation.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              recommendation,
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 13,
                color: AstroColors.lightTextSecondary,
                height: 1.4,
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildManglikCard(Map<String, dynamic> matchResult) {
    final manglik = matchResult['manglik'] as Map? ?? {};
    final statusA = manglik['status_a']?.toString() ?? 'Non-Manglik';
    final statusB = manglik['status_b']?.toString() ?? 'Non-Manglik';
    final isCompatible = manglik['is_compatible'] == true;
    final details = manglik['details']?.toString() ?? '';

    final Color statusColor = isCompatible ? AstroColors.success : Colors.red;

    return PremiumCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(Icons.warning_amber_rounded, color: statusColor, size: 20),
              const SizedBox(width: 8),
              const Text(
                'Manglik (Mars) Compatibility',
                style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('Person A: $statusA', style: const TextStyle(fontSize: 13)),
              Text('Person B: $statusB', style: const TextStyle(fontSize: 13)),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            isCompatible ? 'Manglik Status: COMPATIBLE' : 'Manglik Status: AFFLICTED/INCOMPATIBLE',
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.bold,
              color: statusColor,
            ),
          ),
          if (details.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              details,
              style: const TextStyle(
                fontSize: 12,
                color: AstroColors.lightTextSecondary,
                height: 1.4,
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildFactorsBreakdown(Map<String, dynamic> matchResult) {
    final ashtakoota = matchResult['ashtakoota'] as Map? ?? {};
    final factors = ashtakoota['factors'] as Map? ?? {};

    return ExpansionTile(
      title: const Text(
        '8 Guna Milan Factors Breakdown',
        style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
      ),
      children: factors.entries.map<Widget>((entry) {
        final key = entry.key;
        final details = entry.value as Map? ?? {};
        final got = details['got'] ?? 0;
        final maxPts = details['max'] ?? 1;
        final desc = details['desc']?.toString() ?? '';

        return ListTile(
          title: Text(
            '${key.toUpperCase()} ($got / $maxPts Points)',
            style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13),
          ),
          subtitle: desc.isNotEmpty ? Text(desc, style: const TextStyle(fontSize: 12)) : null,
          trailing: got == maxPts
              ? const Icon(Icons.check_circle_outline, color: AstroColors.success, size: 18)
              : Text('$got/$maxPts'),
        );
      }).toList(),
    );
  }

  Widget _buildRichText(String text, {double fontSize = 14, Color? color, bool isItalic = false}) {
    final parts = text.split('**');
    final spans = <TextSpan>[];
    for (int i = 0; i < parts.length; i++) {
      final part = parts[i];
      final isBold = i % 2 == 1;
      spans.add(TextSpan(
        text: part,
        style: TextStyle(
          fontWeight: isBold ? FontWeight.bold : FontWeight.normal,
          fontStyle: isItalic ? FontStyle.italic : FontStyle.normal,
          color: isBold ? AstroColors.primary : color,
        ),
      ));
    }
    return RichText(
      text: TextSpan(
        style: TextStyle(
          fontSize: fontSize,
          color: color ?? AstroColors.lightTextPrimary,
          height: 1.4,
        ),
        children: spans,
      ),
    );
  }
}
