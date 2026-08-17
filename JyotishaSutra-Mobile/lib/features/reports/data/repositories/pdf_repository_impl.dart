import 'dart:io';
import 'package:path_provider/path_provider.dart';
import 'package:dio/dio.dart';
import '../../domain/repositories/pdf_repository.dart';
import '../../../../core/network/api_service.dart';

class PdfRepositoryImpl implements PdfRepository {
  final ApiService _apiService;

  PdfRepositoryImpl(this._apiService);

  @override
  Future<File> downloadAstroPdf({
    required String userId,
    String? profileId,
  }) async {
    final response = await _apiService.get(
      '/api/profile/astrology-data/pdf',
      queryParameters: profileId != null ? {'profile_id': profileId} : null,
      options: Options(
        responseType: ResponseType.bytes,
      ),
    );

    if (response.data == null) {
      throw Exception('Empty PDF response received');
    }

    final tempDir = await getTemporaryDirectory();
    final file = File('${tempDir.path}/Horoscope_Report_${profileId ?? userId}.pdf');
    await file.writeAsBytes(response.data as List<int>);
    return file;
  }
}
