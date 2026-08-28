import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../../../../theme/colors.dart';

class AuthBackground extends StatelessWidget {
  final Widget child;

  const AuthBackground({super.key, required this.child});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Stack(
      children: [
        // 1. Base Gradient Background
        Container(
          decoration: BoxDecoration(
            gradient: RadialGradient(
              center: const Alignment(0, -0.4),
              radius: 1.2,
              colors: isDark
                  ? [
                      const Color(0xFF1E140A),
                      AstroColors.darkBackground,
                    ]
                  : [
                      const Color(0xFFFFF9F3),
                      const Color(0xFFFFFDFC),
                    ],
            ),
          ),
        ),
        // 2. Programmatic Faint Golden Mandala in Top Right
        Positioned(
          top: -80,
          right: -80,
          child: IgnorePointer(
            child: Opacity(
              opacity: isDark ? 0.05 : 0.08,
              child: CustomPaint(
                size: const Size(280, 280),
                painter: _MandalaPainter(color: AstroColors.secondary),
              ),
            ),
          ),
        ),
        // 3. Bottom Landscape / Saffron Temple & Mountains Silhouette
        Positioned(
          bottom: 0,
          left: 0,
          right: 0,
          height: 160,
          child: IgnorePointer(
            child: Opacity(
              opacity: isDark ? 0.35 : 0.85,
              child: CustomPaint(
                size: Size(MediaQuery.of(context).size.width, 160),
                painter: _BottomLandscapePainter(),
              ),
            ),
          ),
        ),
        // 4. Actual Screen Content
        SafeArea(
          child: child,
        ),
      ],
    );
  }
}

class _MandalaPainter extends CustomPainter {
  final Color color;

  _MandalaPainter({required this.color});

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.0;

    final double cx = size.width / 2;
    final double cy = size.height / 2;
    final Offset center = Offset(cx, cy);

    // Concentric circles
    canvas.drawCircle(center, size.width * 0.45, paint);
    canvas.drawCircle(center, size.width * 0.38, paint);
    canvas.drawCircle(center, size.width * 0.28, paint);
    canvas.drawCircle(center, size.width * 0.18, paint);

    // Fine lines / rays
    final int spokesCount = 36;
    for (int i = 0; i < spokesCount; i++) {
      final double angle = i * (2 * math.pi / spokesCount);
      canvas.drawLine(
        Offset(cx + size.width * 0.18 * math.cos(angle), cy + size.width * 0.18 * math.sin(angle)),
        Offset(cx + size.width * 0.45 * math.cos(angle), cy + size.width * 0.45 * math.sin(angle)),
        paint,
      );
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

class _BottomLandscapePainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final double w = size.width;
    final double h = size.height;

    // Saffron gradients for layers
    final paintBackHills = Paint()
      ..shader = LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [
          const Color(0xFFFFD1A9).withOpacity(0.4),
          const Color(0xFFFFEAD5).withOpacity(0.5),
        ],
      ).createShader(Rect.fromLTWH(0, 0, w, h))
      ..style = PaintingStyle.fill;

    final paintMiddleHills = Paint()
      ..shader = LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [
          const Color(0xFFFFA258).withOpacity(0.5),
          const Color(0xFFFFC08D).withOpacity(0.7),
        ],
      ).createShader(Rect.fromLTWH(0, h * 0.2, w, h * 0.8))
      ..style = PaintingStyle.fill;

    final paintFrontTemple = Paint()
      ..shader = const LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [
          Color(0xFFE67E22), // AstroColors.primary
          Color(0xFFD35400),
        ],
      ).createShader(Rect.fromLTWH(0, h * 0.3, w, h * 0.7))
      ..style = PaintingStyle.fill;

    // 1. Draw Sun in the background
    final sunPaint = Paint()
      ..shader = RadialGradient(
        colors: [
          Colors.orange.shade200.withOpacity(0.6),
          Colors.orange.shade50.withOpacity(0.0),
        ],
      ).createShader(Rect.fromCircle(center: Offset(w * 0.7, h * 0.65), radius: w * 0.22));
    canvas.drawCircle(Offset(w * 0.7, h * 0.65), w * 0.22, sunPaint);

    // 2. Back Hills Path
    final backHills = Path()
      ..moveTo(0, h)
      ..lineTo(0, h * 0.65)
      ..quadraticBezierTo(w * 0.25, h * 0.5, w * 0.5, h * 0.6)
      ..quadraticBezierTo(w * 0.75, h * 0.45, w, h * 0.55)
      ..lineTo(w, h)
      ..close();
    canvas.drawPath(backHills, paintBackHills);

    // 3. Middle Hills Path
    final middleHills = Path()
      ..moveTo(0, h)
      ..lineTo(0, h * 0.8)
      ..quadraticBezierTo(w * 0.3, h * 0.65, w * 0.6, h * 0.75)
      ..quadraticBezierTo(w * 0.85, h * 0.6, w, h * 0.7)
      ..lineTo(w, h)
      ..close();
    canvas.drawPath(middleHills, paintMiddleHills);

    // 4. Front Saffron Silhouette: Temple & foreground hills on bottom left
    final frontHills = Path()
      ..moveTo(0, h)
      ..lineTo(0, h * 0.85);

    // Main temple spires (Shikhara)
    final double tx = w * 0.16; // Temple center X
    final double ty = h * 0.78; // Temple base Y

    // Left base hill
    frontHills.lineTo(w * 0.05, h * 0.85);
    
    // Left minor spire
    frontHills.lineTo(tx - w * 0.09, ty);
    frontHills.lineTo(tx - w * 0.07, ty - h * 0.15); 
    frontHills.lineTo(tx - w * 0.05, ty);
    
    // Main tall spire (Shikhara)
    frontHills.lineTo(tx - w * 0.04, ty);
    frontHills.cubicTo(tx - w * 0.025, ty - h * 0.32, tx - w * 0.008, ty - h * 0.42, tx, ty - h * 0.45); 
    // Flag
    frontHills.lineTo(tx, ty - h * 0.5);
    frontHills.lineTo(tx + w * 0.02, ty - h * 0.485);
    frontHills.lineTo(tx, ty - h * 0.47);
    frontHills.lineTo(tx, ty - h * 0.45);
    // Right curved spire edge
    frontHills.cubicTo(tx + w * 0.008, ty - h * 0.42, tx + w * 0.025, ty - h * 0.32, tx + w * 0.04, ty);

    // Right minor spire
    frontHills.lineTo(tx + w * 0.05, ty);
    frontHills.lineTo(tx + w * 0.07, ty - h * 0.12); 
    frontHills.lineTo(tx + w * 0.09, ty);
    
    // Foreground hill rightwards
    frontHills.quadraticBezierTo(w * 0.45, h * 0.78, w * 0.75, h * 0.9);
    frontHills.quadraticBezierTo(w * 0.9, h * 0.88, w, h * 0.92);
    frontHills.lineTo(w, h);
    frontHills.close();
    
    canvas.drawPath(frontHills, paintFrontTemple);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
