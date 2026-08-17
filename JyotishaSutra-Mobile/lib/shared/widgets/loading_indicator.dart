import 'package:flutter/material.dart';
import '../../theme/colors.dart';
import 'gochara_orbits.dart';

class CelestialLoader extends StatelessWidget {
  final String? message;

  const CelestialLoader({super.key, this.message});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const GocharaOrbits(size: 140),
          if (message != null) ...[
            const SizedBox(height: 16),
            Text(
              message!,
              style: TextStyle(
                color: Theme.of(context).brightness == Brightness.dark
                    ? AstroColors.darkTextSecondary
                    : AstroColors.lightTextSecondary,
                fontSize: 14,
                fontWeight: FontWeight.w500,
              ),
            ),
          ],
        ],
      ),
    );
  }
}
