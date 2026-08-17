import 'dart:io';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../domain/repositories/pdf_repository.dart';
import '../../data/repositories/pdf_repository_impl.dart';
import '../../../../core/network/network_providers.dart';

class PdfState {
  final bool isLoading;
  final File? pdfFile;
  final String? errorMessage;

  PdfState({
    required this.isLoading,
    this.pdfFile,
    this.errorMessage,
  });

  PdfState copyWith({
    bool? isLoading,
    File? pdfFile,
    String? errorMessage,
  }) {
    return PdfState(
      isLoading: isLoading ?? this.isLoading,
      pdfFile: pdfFile ?? this.pdfFile,
      errorMessage: errorMessage ?? this.errorMessage,
    );
  }
}

class PdfNotifier extends StateNotifier<PdfState> {
  final PdfRepository _repository;

  PdfNotifier(this._repository) : super(PdfState(isLoading: false));

  Future<void> downloadPdf({
    required String userId,
    String? profileId,
  }) async {
    state = PdfState(isLoading: true);
    try {
      final file = await _repository.downloadAstroPdf(
        userId: userId,
        profileId: profileId,
      );
      state = PdfState(isLoading: false, pdfFile: file);
    } catch (e) {
      state = PdfState(
        isLoading: false,
        errorMessage: e.toString(),
      );
    }
  }
}

final pdfRepositoryProvider = Provider<PdfRepository>((ref) {
  final apiService = ref.watch(apiServiceProvider);
  return PdfRepositoryImpl(apiService);
});

final pdfProvider = StateNotifierProvider<PdfNotifier, PdfState>((ref) {
  final repo = ref.watch(pdfRepositoryProvider);
  return PdfNotifier(repo);
});
