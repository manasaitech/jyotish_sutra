import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_core/firebase_core.dart';
import 'routes/app_router.dart';
import 'theme/theme.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  try {
    await Firebase.initializeApp(
      options: const FirebaseOptions(
        apiKey: 'AIzaSyBngPVS1uH69_QbIUVZr_Dpu7jNcngUe7U',
        authDomain: 'astrosutraai-b524e.firebaseapp.com',
        projectId: 'astrosutraai-b524e',
        storageBucket: 'astrosutraai-b524e.firebasestorage.app',
        messagingSenderId: '29791277131',
        appId: '1:29791277131:android:e69d76c6bc762b32',
      ),
    );
  } catch (e) {
    print('[Firebase Warning] Initialization failed: $e. Using offline fallback.');
  }
  runApp(
    const ProviderScope(
      child: JyotishaSutraApp(),
    ),
  );
}

class JyotishaSutraApp extends StatelessWidget {
  const JyotishaSutraApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(
      title: 'JyotishaSutra AI',
      debugShowCheckedModeBanner: false,
      
      // Theme settings
      themeMode: ThemeMode.system, // Support light & dark modes dynamically
      theme: AstroTheme.lightTheme,
      darkTheme: AstroTheme.darkTheme,
      
      // Navigation routing
      routerConfig: appRouter,
    );
  }
}
