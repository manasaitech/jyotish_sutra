import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../../theme/colors.dart';

class JyotishaSutraLogo extends StatelessWidget {
  final double size;
  final Color? color;

  const JyotishaSutraLogo({
    super.key,
    this.size = 120,
    this.color,
  });

  @override
  Widget build(BuildContext context) {
    final logoColor = color ?? AstroColors.primary;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        CustomPaint(
          size: Size(size, size * 0.9),
          painter: _EmblemPainter(color: logoColor),
        ),
        const SizedBox(height: 12),
        Text(
          'Jyotisha Sutra',
          style: TextStyle(
            fontSize: size * 0.18,
            fontWeight: FontWeight.bold,
            letterSpacing: 1.5,
            color: isDark ? AstroColors.darkTextPrimary : AstroColors.lightTextPrimary,
            fontFamily: 'Playfair Display', // Elegant serif font fallback
          ),
        ),
        const SizedBox(height: 4),
        Text(
          'DECODE YOUR DESTINY',
          style: TextStyle(
            fontSize: size * 0.08,
            letterSpacing: 2.5,
            fontWeight: FontWeight.w700,
            color: AstroColors.secondary,
          ),
        ),
      ],
    );
  }
}

class _EmblemPainter extends CustomPainter {
  final Color color;

  _EmblemPainter({required this.color});

  @override
  void paint(Canvas canvas, Size size) {
    final double w = size.width;
    final double h = size.height;

    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = w * 0.02
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    final fillPaint = Paint()
      ..color = color
      ..style = PaintingStyle.fill;

    // Center coordinates
    final double cx = w / 2;
    // Central circular wheel center
    final double cy = h * 0.45;
    final double radius = w * 0.22;

    // 1. Draw central circular wheel circle
    canvas.drawCircle(Offset(cx, cy), radius, paint);

    // 2. Draw 12 fine spokes around the circle (representing 12 zodiac signs)
    final spokePaint = Paint()
      ..color = color.withOpacity(0.5)
      ..style = PaintingStyle.stroke
      ..strokeWidth = w * 0.008;
    
    for (int i = 0; i < 12; i++) {
      final double angle = i * (2 * math.pi / 12);
      final double cosA = math.cos(angle);
      final double sinA = math.sin(angle);
      
      // Short ticks outside/on the border
      final Offset start = Offset(cx + radius * cosA, cy + radius * sinA);
      final Offset end = Offset(cx + (radius * 1.1) * cosA, cy + (radius * 1.1) * sinA);
      canvas.drawLine(start, end, spokePaint);
    }

    // 3. Draw 4-pointed star inside the circle
    final starPath = Path()
      ..moveTo(cx, cy - radius * 0.85) // Top
      ..quadraticBezierTo(cx + w * 0.02, cy - w * 0.02, cx + radius * 0.85, cy) // to Right
      ..quadraticBezierTo(cx + w * 0.02, cy + w * 0.02, cx, cy + radius * 0.85) // to Bottom
      ..quadraticBezierTo(cx - w * 0.02, cy + w * 0.02, cx - radius * 0.85, cy) // to Left
      ..quadraticBezierTo(cx - w * 0.02, cy - w * 0.02, cx, cy - radius * 0.85)
      ..close();
    
    // Fill the star with very soft tint
    final starFillPaint = Paint()
      ..color = color.withOpacity(0.1)
      ..style = PaintingStyle.fill;
    canvas.drawPath(starPath, starFillPaint);
    canvas.drawPath(starPath, paint);

    // Draw small central dot
    canvas.drawCircle(Offset(cx, cy), w * 0.025, fillPaint);

    // 4. Draw vertical line extending up and down
    canvas.drawLine(Offset(cx, cy - radius), Offset(cx, h * 0.08), paint);
    canvas.drawLine(Offset(cx, cy + radius), Offset(cx, h * 0.72), paint);

    // 5. Draw top star/sun emblem
    final double topStarY = h * 0.08;
    canvas.drawCircle(Offset(cx, topStarY), w * 0.02, fillPaint);
    // Sun rays
    for (int i = 0; i < 8; i++) {
      final double angle = i * (2 * math.pi / 8);
      final double cosA = math.cos(angle);
      final double sinA = math.sin(angle);
      canvas.drawLine(
        Offset(cx + w * 0.03 * cosA, topStarY + w * 0.03 * sinA),
        Offset(cx + w * 0.05 * cosA, topStarY + w * 0.05 * sinA),
        spokePaint,
      );
    }

    // 6. Draw Scripture Book at the bottom (h * 0.72 to h * 0.88)
    final double bookY = h * 0.75;
    final double bookW = w * 0.38;
    final double bookH = h * 0.12;

    final bookPath = Path();
    // Left Page curves
    bookPath.moveTo(cx, bookY + bookH * 0.2); // center hinge top
    bookPath.cubicTo(
      cx - bookW * 0.25, bookY - bookH * 0.4,
      cx - bookW * 0.75, bookY - bookH * 0.3,
      cx - bookW * 0.9, bookY + bookH * 0.1,
    ); // left top curve
    bookPath.lineTo(cx - bookW * 0.9, bookY + bookH * 0.7); // left edge down
    bookPath.cubicTo(
      cx - bookW * 0.75, bookY + bookH * 0.3,
      cx - bookW * 0.25, bookY + bookH * 0.2,
      cx, bookY + bookH * 0.8,
    ); // left bottom curve back to center

    // Right Page curves
    bookPath.moveTo(cx, bookY + bookH * 0.2); // center hinge top
    bookPath.cubicTo(
      cx + bookW * 0.25, bookY - bookH * 0.4,
      cx + bookW * 0.75, bookY - bookH * 0.3,
      cx + bookW * 0.9, bookY + bookH * 0.1,
    ); // right top curve
    bookPath.lineTo(cx + bookW * 0.9, bookY + bookH * 0.7); // right edge down
    bookPath.cubicTo(
      cx + bookW * 0.75, bookY + bookH * 0.3,
      cx + bookW * 0.25, bookY + bookH * 0.2,
      cx, bookY + bookH * 0.8,
    ); // right bottom curve back to center

    canvas.drawPath(bookPath, paint);

    // Book center spine line
    canvas.drawLine(Offset(cx, bookY + bookH * 0.2), Offset(cx, bookY + bookH * 0.8), paint);

    // Draw little lines on pages to represent text
    final linePaint = Paint()
      ..color = color.withOpacity(0.6)
      ..style = PaintingStyle.stroke
      ..strokeWidth = w * 0.01
      ..strokeCap = StrokeCap.round;

    // Left page lines
    canvas.drawLine(
      Offset(cx - bookW * 0.7, bookY + bookH * 0.3),
      Offset(cx - bookW * 0.3, bookY + bookH * 0.35),
      linePaint,
    );
    canvas.drawLine(
      Offset(cx - bookW * 0.65, bookY + bookH * 0.5),
      Offset(cx - bookW * 0.25, bookY + bookH * 0.55),
      linePaint,
    );

    // Right page lines
    canvas.drawLine(
      Offset(cx + bookW * 0.3, bookY + bookH * 0.35),
      Offset(cx + bookW * 0.7, bookY + bookH * 0.3),
      linePaint,
    );
    canvas.drawLine(
      Offset(cx + bookW * 0.25, bookY + bookH * 0.55),
      Offset(cx + bookW * 0.65, bookY + bookH * 0.5),
      linePaint,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
