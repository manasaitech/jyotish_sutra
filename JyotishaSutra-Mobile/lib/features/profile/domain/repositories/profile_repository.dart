import '../../../../core/models/astrology_models.dart';

abstract class ProfileRepository {
  Future<UserProfile> loadProfile(String profileId);
  Future<void> updateProfile(String profileId, BirthDetails details);
  Future<bool> deleteProfile(String profileId);
  Future<void> recalculateProfile(String profileId);
}
