abstract class AuthRepository {
  Future<void> signInWithGoogle();
  Future<void> signInWithEmailAndPassword(String email, String password);
  Future<void> signUpWithEmailAndPassword(String name, String email, String password);
  Future<void> sendPasswordResetEmail(String email);
  Future<Map<String, dynamic>> verifyToken(String firebaseIdToken);
  Future<void> logout();
  Future<bool> checkAuthStatus();
  Future<Map<String, dynamic>> fetchCurrentUserDetails();
}
