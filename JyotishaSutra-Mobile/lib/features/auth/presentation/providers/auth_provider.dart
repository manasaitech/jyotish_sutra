import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../domain/repositories/auth_repository.dart';
import '../../data/repositories/auth_repository_impl.dart';
import '../../../../core/network/network_providers.dart';

enum AuthStatus { initial, authenticated, unauthenticated, loading }

class AuthState {
  final AuthStatus status;
  final String? errorMessage;

  AuthState({required this.status, this.errorMessage});

  AuthState copyWith({AuthStatus? status, String? errorMessage}) {
    return AuthState(
      status: status ?? this.status,
      errorMessage: errorMessage ?? this.errorMessage,
    );
  }
}

class AuthNotifier extends StateNotifier<AuthState> {
  final AuthRepository _repository;

  AuthNotifier(this._repository) : super(AuthState(status: AuthStatus.initial)) {
    checkStatus();
  }

  Future<void> checkStatus() async {
    await Future.microtask(() {});
    state = state.copyWith(status: AuthStatus.loading);
    final isAuthed = await _repository.checkAuthStatus();
    if (isAuthed) {
      state = state.copyWith(status: AuthStatus.authenticated);
    } else {
      state = state.copyWith(status: AuthStatus.unauthenticated);
    }
  }

  Future<void> login() => loginWithGoogle();

  Future<void> loginWithGoogle() async {
    state = state.copyWith(status: AuthStatus.loading, errorMessage: null);
    try {
      await _repository.signInWithGoogle();
      state = state.copyWith(status: AuthStatus.authenticated);
    } catch (e) {
      state = state.copyWith(
        status: AuthStatus.unauthenticated,
        errorMessage: _cleanFirebaseErrorMessage(e.toString()),
      );
    }
  }

  Future<void> loginWithEmailAndPassword(String email, String password) async {
    state = state.copyWith(status: AuthStatus.loading, errorMessage: null);
    try {
      await _repository.signInWithEmailAndPassword(email, password);
      state = state.copyWith(status: AuthStatus.authenticated);
    } catch (e) {
      state = state.copyWith(
        status: AuthStatus.unauthenticated,
        errorMessage: _cleanFirebaseErrorMessage(e.toString()),
      );
    }
  }

  Future<void> signUpWithEmailAndPassword(String name, String email, String password) async {
    state = state.copyWith(status: AuthStatus.loading, errorMessage: null);
    try {
      await _repository.signUpWithEmailAndPassword(name, email, password);
      state = state.copyWith(status: AuthStatus.authenticated);
    } catch (e) {
      state = state.copyWith(
        status: AuthStatus.unauthenticated,
        errorMessage: _cleanFirebaseErrorMessage(e.toString()),
      );
    }
  }

  Future<void> sendPasswordResetEmail(String email) async {
    state = state.copyWith(status: AuthStatus.loading, errorMessage: null);
    try {
      await _repository.sendPasswordResetEmail(email);
      state = state.copyWith(status: AuthStatus.unauthenticated, errorMessage: 'Password reset email sent successfully.');
    } catch (e) {
      state = state.copyWith(
        status: AuthStatus.unauthenticated,
        errorMessage: _cleanFirebaseErrorMessage(e.toString()),
      );
    }
  }

  String _cleanFirebaseErrorMessage(String rawError) {
    if (rawError.contains('user-not-found') || rawError.contains('wrong-password') || rawError.contains('invalid-credential')) {
      return 'Incorrect email or password.';
    } else if (rawError.contains('invalid-email')) {
      return 'Please enter a valid email address.';
    } else if (rawError.contains('email-already-in-use')) {
      return 'An account already exists for this email.';
    } else if (rawError.contains('weak-password')) {
      return 'Password should be at least 6 characters.';
    } else if (rawError.contains('cancelled')) {
      return 'Google Sign-In was cancelled.';
    } else if (rawError.contains('network-request-failed')) {
      return 'Please check your internet connection and try again.';
    }
    final clean = rawError.replaceAll(RegExp(r'^Exception:\s*'), '').replaceAll(RegExp(r'^\[.*\]\s*'), '');
    return clean.isNotEmpty ? clean : 'Unable to sign in. Please try again.';
  }

  Future<void> logout() async {
    await _repository.logout();
    state = state.copyWith(status: AuthStatus.unauthenticated);
  }
}

final authRepositoryProvider = Provider<AuthRepository>((ref) {
  final apiService = ref.watch(apiServiceProvider);
  return AuthRepositoryImpl(apiService);
});

final authProvider = StateNotifierProvider<AuthNotifier, AuthState>((ref) {
  final repo = ref.watch(authRepositoryProvider);
  return AuthNotifier(repo);
});
