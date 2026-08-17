import 'dart:math' as math;
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../theme/colors.dart';
import '../../../../shared/widgets/premium_card.dart';
import '../../../../shared/widgets/loading_indicator.dart';
import '../../../profile/presentation/providers/profile_provider.dart';

class OverviewScreen extends ConsumerWidget {
  const OverviewScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profileState = ref.watch(profileProvider);
    final profile = profileState.activeProfile;

    if (profileState.isLoading) {
      return const Scaffold(
        body: CelestialLoader(),
      );
    }

    if (profile == null || profile.chartSummary == null) {
      return Scaffold(
        appBar: AppBar(
          title: const Text('Kundli Overview'),
        ),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24.0),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Icon(Icons.error_outline, size: 60, color: AstroColors.lightTextSecondary),
                const SizedBox(height: 16),
                const Text(
                  'No Astrological Details Found',
                  style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18),
                ),
                const SizedBox(height: 8),
                const Text(
                  'Please fill out your birth details in onboarding first.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: AstroColors.lightTextSecondary),
                ),
                const SizedBox(height: 24),
                ElevatedButton(
                  onPressed: () => Navigator.of(context).pop(),
                  child: const Text('Go Back'),
                ),
              ],
            ),
          ),
        ),
      );
    }

    final chart = profile.chartSummary!;
    final details = profile.birthDetails;
    final bool isLagnaExcluded = chart.ascendantSign.toLowerCase().contains('excluded') ||
        chart.ascendantSign.toLowerCase().contains('estimated') ||
        (details?.timeOfBirth == null || details!.timeOfBirth!.isEmpty);
    
    // Group planets by house for Kundli display
    final Map<int, List<String>> housePlanets = {};
    for (int i = 1; i <= 12; i++) {
      housePlanets[i] = [];
    }
    
    // Add Ascendant (Lagna) as 'As' to House 1
    housePlanets[1]!.add('As');
    
    chart.planets.forEach((key, planet) {
      final name = planet.name.toLowerCase();
      String abbr = '';
      if (name.contains('sun')) {
        abbr = 'Su';
      } else if (name.contains('moon')) {
        abbr = 'Mo';
      } else if (name.contains('mars')) {
        abbr = 'Ma';
      } else if (name.contains('mercury')) {
        abbr = 'Me';
      } else if (name.contains('jupiter')) {
        abbr = 'Ju';
      } else if (name.contains('venus')) {
        abbr = 'Ve';
      } else if (name.contains('saturn')) {
        abbr = 'Sa';
      } else if (name.contains('rahu')) {
        abbr = 'Ra';
      } else if (name.contains('ketu')) {
        abbr = 'Ke';
      } else {
        abbr = planet.name.length >= 2 ? planet.name.substring(0, 2) : planet.name;
        abbr = abbr[0].toUpperCase() + (abbr.length > 1 ? abbr[1].toLowerCase() : '');
      }
      
      final h = planet.house;
      if (h >= 1 && h <= 12) {
        housePlanets[h]!.add(abbr);
      }
    });

    return Scaffold(
      backgroundColor: AstroColors.lightBackground,
      appBar: AppBar(
        title: const Text('Kundli Overview'),
        elevation: 0,
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // 1. Lagna & Basic Panchanga Card
            PremiumCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${details?.name ?? 'Seeker'}\'s Natal Ascendant',
                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: AstroColors.lightTextPrimary),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Lagna: ${chart.ascendantSign} · Moon Sign: ${chart.moonSign} · Nakshatra: ${chart.nakshatra} (Pada ${chart.pada})',
                    style: const TextStyle(fontSize: 13, height: 1.4, color: AstroColors.lightTextSecondary),
                  ),
                  const SizedBox(height: 12),
                  const Divider(),
                  const SizedBox(height: 12),
                  const Text(
                    'Computed Coordinates',
                    style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14, color: AstroColors.lightTextPrimary),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Date: ${details?.dateOfBirth} · Time: ${details?.timeOfBirth}\nLatitude: ${details?.latitude}° N · Longitude: ${details?.longitude}° E · Timezone: GMT +${details?.timezoneOffset}',
                    style: const TextStyle(fontSize: 12, height: 1.4, color: AstroColors.lightTextSecondary),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),

            // 2. Beautiful Interactive Janma Kundli Chart
            const Text(
              'Vedic Janma Kundli (D1 Chart)',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: AstroColors.lightTextPrimary),
            ),
            const SizedBox(height: 12),
            PremiumCard(
              child: Container(
                height: 320,
                width: double.infinity,
                alignment: Alignment.center,
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(16),
                  child: Stack(
                    alignment: Alignment.center,
                    children: [
                      if (isLagnaExcluded)
                        ImageFiltered(
                          imageFilter: ui.ImageFilter.blur(sigmaX: 5.0, sigmaY: 5.0),
                          child: CustomPaint(
                            size: const Size(300, 300),
                            painter: KundliChartPainter(housePlanets, chart.ascendantSign),
                          ),
                        )
                      else
                        CustomPaint(
                          size: const Size(300, 300),
                          painter: KundliChartPainter(housePlanets, chart.ascendantSign),
                        ),
                      if (isLagnaExcluded)
                        Container(
                          padding: const EdgeInsets.all(20),
                          color: Colors.white.withOpacity(0.85),
                          child: const Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                Icons.error_outline,
                                color: Colors.amber,
                                size: 48,
                              ),
                              SizedBox(height: 12),
                              Text(
                                "Kundli Can't Be Generated",
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontWeight: FontWeight.bold,
                                  fontSize: 16,
                                  color: Colors.black,
                                ),
                              ),
                              SizedBox(height: 8),
                              Text(
                                "Kundli can't be generated without exact time of birth. However, you can ask questions!",
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontSize: 13,
                                  color: Colors.black54,
                                ),
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(height: 24),

            // 3. Planetary Degrees Table List
            const Text(
              'Planetary Degrees & Placements',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: AstroColors.lightTextPrimary),
            ),
            const SizedBox(height: 12),
            ListView.separated(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: chart.planets.length,
              separatorBuilder: (context, index) => const Divider(height: 1),
              itemBuilder: (context, index) {
                final planetKey = chart.planets.keys.elementAt(index);
                final planet = chart.planets[planetKey]!;
                
                return Padding(
                  padding: const EdgeInsets.symmetric(vertical: 12.0),
                  child: Row(
                    children: [
                      CircleAvatar(
                        radius: 18,
                        backgroundColor: AstroColors.primaryContainer,
                        child: Text(
                          planet.name.substring(0, math.min(2, planet.name.length)).toUpperCase(),
                          style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AstroColors.primary),
                        ),
                      ),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              planet.name,
                              style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              'Sign: ${planet.sign} · House: ${planet.house} · Nakshatra: ${planet.nakshatra} (${planet.pada})',
                              style: const TextStyle(fontSize: 12, color: AstroColors.lightTextSecondary),
                            ),
                          ],
                        ),
                      ),
                      Text(
                        '${planet.degree.toStringAsFixed(2)}°',
                        style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13),
                      ),
                    ],
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

int _getSignNumber(String signName) {
  final name = signName.toLowerCase().trim();
  if (name.contains('aries') || name.contains('mesha') || name.contains('1')) return 1;
  if (name.contains('taurus') || name.contains('vrishabha') || name.contains('2')) return 2;
  if (name.contains('gemini') || name.contains('mithuna') || name.contains('3')) return 3;
  if (name.contains('cancer') || name.contains('karka') || name.contains('4')) return 4;
  if (name.contains('leo') || name.contains('simha') || name.contains('5')) return 5;
  if (name.contains('virgo') || name.contains('kanya') || name.contains('6')) return 6;
  if (name.contains('libra') || name.contains('tula') || name.contains('7')) return 7;
  if (name.contains('scorpio') || name.contains('vrishchika') || name.contains('8')) return 8;
  if (name.contains('sagittarius') || name.contains('dhanu') || name.contains('9')) return 9;
  if (name.contains('capricorn') || name.contains('makara') || name.contains('10')) return 10;
  if (name.contains('aquarius') || name.contains('kumbha') || name.contains('11')) return 11;
  if (name.contains('pisces') || name.contains('meena') || name.contains('12')) return 12;
  return 1;
}

// 4. Custom Painter for North Indian Style Kundli Chart Layout
class KundliChartPainter extends CustomPainter {
  final Map<int, List<String>> housePlanets;
  final String ascendantSign;

  KundliChartPainter(this.housePlanets, this.ascendantSign);

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = AstroColors.primary
      ..strokeWidth = 2.0
      ..style = PaintingStyle.stroke;

    final width = size.width;
    final height = size.height;

    // 1. Draw outer boundary box
    canvas.drawRect(Rect.fromLTWH(0, 0, width, height), paint);

    // 2. Draw diagonals
    canvas.drawLine(const Offset(0, 0), Offset(width, height), paint);
    canvas.drawLine(Offset(width, 0), Offset(0, height), paint);

    // 3. Draw diamond (midpoint lines)
    canvas.drawLine(Offset(width / 2, 0), Offset(width, height / 2), paint);
    canvas.drawLine(Offset(width, height / 2), Offset(width / 2, height), paint);
    canvas.drawLine(Offset(width / 2, height), Offset(0, height / 2), paint);
    canvas.drawLine(Offset(0, height / 2), Offset(width / 2, 0), paint);

    // Define center offsets for house labels & planets (normalized coords 0..1 multiplied by size)
    final List<Offset> houseCenters = [
      Offset(width * 0.50, height * 0.32),  // House 1 (center slightly shifted down to fit sign number)
      Offset(width * 0.30, height * 0.18),  // House 2
      Offset(width * 0.18, height * 0.30),  // House 3
      Offset(width * 0.32, height * 0.50),  // House 4
      Offset(width * 0.18, height * 0.70),  // House 5
      Offset(width * 0.30, height * 0.82),  // House 6
      Offset(width * 0.50, height * 0.68),  // House 7
      Offset(width * 0.70, height * 0.82),  // House 8
      Offset(width * 0.82, height * 0.70),  // House 9
      Offset(width * 0.68, height * 0.50),  // House 10
      Offset(width * 0.82, height * 0.30),  // House 11
      Offset(width * 0.70, height * 0.18),  // House 12
    ];

    // Define offsets for house Rashi (sign) numbers to prevent overlap
    final List<Offset> rashiOffsets = [
      Offset(width * 0.50, height * 0.10),  // House 1 (top center)
      Offset(width * 0.25, height * 0.10),  // House 2
      Offset(width * 0.10, height * 0.25),  // House 3
      Offset(width * 0.10, height * 0.50),  // House 4
      Offset(width * 0.10, height * 0.75),  // House 5
      Offset(width * 0.25, height * 0.90),  // House 6
      Offset(width * 0.50, height * 0.90),  // House 7
      Offset(width * 0.75, height * 0.90),  // House 8
      Offset(width * 0.90, height * 0.75),  // House 9
      Offset(width * 0.90, height * 0.50),  // House 10
      Offset(width * 0.90, height * 0.25),  // House 11
      Offset(width * 0.75, height * 0.10),  // House 12
    ];

    final ascSignNum = _getSignNumber(ascendantSign);

    // Paint house indices and planet lists
    for (int h = 1; h <= 12; h++) {
      final center = houseCenters[h - 1];
      final rashiOffset = rashiOffsets[h - 1];

      // Calculate Sign Number for this house
      final signNum = ((ascSignNum - 1 + (h - 1)) % 12) + 1;

      // Draw Rashi Sign Index (small text top-right/center)
      final indexSpan = TextSpan(
        style: TextStyle(
          color: AstroColors.primary.withValues(alpha: 0.75),
          fontSize: 11,
          fontWeight: FontWeight.bold,
        ),
        text: '$signNum',
      );
      final indexPainter = TextPainter(
        text: indexSpan,
        textDirection: TextDirection.ltr,
      );
      indexPainter.layout();
      indexPainter.paint(
        canvas,
        Offset(rashiOffset.dx - (indexPainter.width / 2), rashiOffset.dy - (indexPainter.height / 2)),
      );

      // Draw Planets listed in this house
      final planets = housePlanets[h] ?? [];
      if (planets.isNotEmpty) {
        final int n = planets.length;
        const double radius = 13.0;
        const double spacing = 28.0;

        // Calculate starting X offset to center the row of planet circles
        final double startX = center.dx - (n - 1) * spacing / 2;

        for (int i = 0; i < n; i++) {
          final pName = planets[i];
          final double planetX = startX + i * spacing;
          final double planetY = center.dy;
          final Offset planetOffset = Offset(planetX, planetY);

          // 1. Draw soft shadow
          final shadowPath = Path()..addOval(Rect.fromCircle(center: planetOffset, radius: radius));
          canvas.drawShadow(shadowPath, Colors.black.withValues(alpha: 0.15), 3, true);

          // 2. Draw white circle fill
          final circlePaint = Paint()
            ..color = Colors.white
            ..style = PaintingStyle.fill;
          canvas.drawPath(shadowPath, circlePaint);

          // 3. Draw primary accent border
          final borderPaint = Paint()
            ..color = AstroColors.primary.withValues(alpha: 0.8)
            ..strokeWidth = 1.5
            ..style = PaintingStyle.stroke;
          canvas.drawPath(shadowPath, borderPaint);

          // 4. Draw planet text abbreviation
          final textSpan = TextSpan(
            style: const TextStyle(
              color: AstroColors.lightTextPrimary,
              fontSize: 10,
              fontWeight: FontWeight.w900,
            ),
            text: pName,
          );
          final textPainter = TextPainter(
            text: textSpan,
            textDirection: TextDirection.ltr,
          );
          textPainter.layout();
          textPainter.paint(
            canvas,
            Offset(planetX - (textPainter.width / 2), planetY - (textPainter.height / 2)),
          );
        }
      }
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => true;
}
