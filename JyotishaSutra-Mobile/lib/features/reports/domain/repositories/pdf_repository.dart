import 'dart:io';

abstract class PdfRepository {
  Future<File> downloadAstroPdf({
    required String userId,
    String? profileId,
  });
}
