import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../providers/auth_provider.dart';
import '../../../profile/presentation/providers/profile_provider.dart';
import '../../../../theme/colors.dart';
import '../../../../shared/widgets/brand_logo.dart';
import 'auth_background_painter.dart';

class SplashScreen extends ConsumerStatefulWidget {
  const SplashScreen({super.key});

  @override
  ConsumerState<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends ConsumerState<SplashScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _checkRedirect();
    });
  }

  void _checkRedirect() async {
    // 1. Asynchronously retrieve the authentication status from SharedPreferences
    await ref.read(authProvider.notifier).checkStatus();

    // 2. Enjoy the gorgeous brand presentation for at least 2.5 seconds
    await Future.delayed(const Duration(milliseconds: 2500));
    if (!mounted) return;
    
    final authState = ref.read(authProvider);
    if (authState.status == AuthStatus.authenticated) {
      try {
        await ref.read(profileProvider.notifier).fetchProfile();
        final profileState = ref.read(profileProvider);
        if (profileState.activeProfile?.birthDetails?.name != null &&
            profileState.activeProfile!.birthDetails!.name.isNotEmpty) {
          if (mounted) context.go('/dashboard');
        } else {
          if (mounted) context.go('/onboarding');
        }
      } catch (_) {
        if (mounted) context.go('/onboarding');
      }
    } else {
      context.go('/login');
    }
  }

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      body: AuthBackground(
        child: Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              JyotishaSutraLogo(size: 140),
              SizedBox(height: 36),
              SizedBox(
                width: 24,
                height: 24,
                child: CircularProgressIndicator(
                  strokeWidth: 2.5,
                  color: AstroColors.primary,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
