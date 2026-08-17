import 'package:flutter_test/flutter_test.dart';
import 'package:jyotishasutra_mobile/theme/colors.dart';
import 'package:flutter/material.dart';

void main() {
  test('AstroColors definition test', () {
    expect(AstroColors.primary, const Color(0xFFE67E22));
    expect(AstroColors.secondary, const Color(0xFFC89B3C));
  });
}
