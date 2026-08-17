import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../../theme/colors.dart';
import '../../../../shared/widgets/premium_card.dart';
import '../../../../shared/widgets/loading_indicator.dart';
import '../../../profile/presentation/providers/profile_provider.dart';
import '../providers/pdf_provider.dart';

class PdfViewerScreen extends ConsumerStatefulWidget {
  const PdfViewerScreen({super.key});

  @override
  ConsumerState<PdfViewerScreen> createState() => _PdfViewerScreenState();
}

class _PdfViewerScreenState extends ConsumerState<PdfViewerScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _startDownload();
    });
  }

  void _startDownload() {
    final profile = ref.read(profileProvider).activeProfile;
    if (profile != null) {
      ref.read(pdfProvider.notifier).downloadPdf(
            userId: profile.id,
            profileId: profile.id,
          );
    }
  }

  Future<void> _openLocalFile(String path) async {
    final uri = Uri.file(path);
    try {
      if (await canLaunchUrl(uri)) {
        await launchUrl(uri);
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Cannot open PDF viewer directly. Saved to: $path')),
        );
      }
    } catch (e) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Saved to: $path')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final pdfState = ref.watch(pdfProvider);
    final profileState = ref.watch(profileProvider);
    final name = profileState.activeProfile?.birthDetails?.name ?? 'Seeker';

    return Scaffold(
      backgroundColor: AstroColors.lightBackground,
      appBar: AppBar(
        title: const Text('Horoscope Report'),
      ),
      body: Padding(
        padding: const EdgeInsets.all(20.0),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: PremiumCard(
                child: Center(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      if (pdfState.isLoading) ...[
                        const CelestialLoader(
                          message: 'Generating Celestial Chart PDF...\nCalculating planet rank, yogas, dashas (approx. 40 pages)',
                        ),
                      ] else if (pdfState.errorMessage != null) ...[
                        const Icon(Icons.error_outline, size: 64, color: AstroColors.error),
                        const SizedBox(height: 16),
                        const Text(
                          'Generation Failed',
                          style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                        ),
                        const SizedBox(height: 8),
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 16.0),
                          child: Text(
                            pdfState.errorMessage!.contains('403')
                                ? 'Premium Tier Required. Please upgrade to Standard or Pro to download full PDF horoscope reports.'
                                : 'Error: ${pdfState.errorMessage}',
                            textAlign: TextAlign.center,
                            style: const TextStyle(color: AstroColors.lightTextSecondary, fontSize: 13),
                          ),
                        ),
                        const SizedBox(height: 20),
                        ElevatedButton(
                          onPressed: _startDownload,
                          child: const Text('Retry Generation'),
                        ),
                      ] else if (pdfState.pdfFile != null) ...[
                        const Icon(Icons.check_circle_outline, size: 72, color: AstroColors.success),
                        const SizedBox(height: 16),
                        Text(
                          '$name\'s Kundli Report',
                          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 18),
                        ),
                        const SizedBox(height: 8),
                        const Text(
                          'Vedic Horoscope, Dashas, remedies & 64 Kalas Analysis',
                          textAlign: TextAlign.center,
                          style: TextStyle(color: AstroColors.lightTextSecondary, fontSize: 12),
                        ),
                        const SizedBox(height: 16),
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: Colors.grey.withValues(alpha: 0.1),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            'Saved at:\n${pdfState.pdfFile!.path}',
                            textAlign: TextAlign.center,
                            style: const TextStyle(fontFamily: 'monospace', fontSize: 11),
                          ),
                        ),
                      ] else ...[
                        const Text('PDF ready to generate.'),
                        const SizedBox(height: 16),
                        ElevatedButton(
                          onPressed: _startDownload,
                          child: const Text('Generate Report'),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(height: 20),
            if (pdfState.pdfFile != null)
              ElevatedButton.icon(
                icon: const Icon(Icons.open_in_new),
                label: const Text('Open Horoscope Report PDF'),
                style: ElevatedButton.styleFrom(
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  backgroundColor: AstroColors.primary,
                  foregroundColor: Colors.white,
                ),
                onPressed: () => _openLocalFile(pdfState.pdfFile!.path),
              ),
          ],
        ),
      ),
    );
  }
}
