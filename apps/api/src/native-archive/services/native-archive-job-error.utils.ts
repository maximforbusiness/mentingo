const PUBLIC_ARCHIVE_ERROR_CODES = new Set([
  "adminCourseView.scormExport.error.accessDenied",
  "adminCourseView.scormExport.error.bunnyNotConfigured",
  "adminCourseView.scormExport.error.courseNotFound",
  "adminCourseView.scormExport.error.missingAsset",
  "adminCourseView.scormExport.error.noExportableLessons",
  "nativeArchive.errors.accessDenied",
  "nativeArchive.errors.archiveTooLarge",
  "nativeArchive.errors.assetTooLarge",
  "nativeArchive.errors.categoryCreationFailed",
  "nativeArchive.errors.categoryNotFound",
  "nativeArchive.errors.courseNotFound",
  "nativeArchive.errors.courseNotSyncable",
  "nativeArchive.errors.createAccessRequired",
  "nativeArchive.errors.embeddingUnavailable",
  "nativeArchive.errors.fileRequired",
  "nativeArchive.errors.invalidArchive",
  "nativeArchive.errors.invalidAssetReference",
  "nativeArchive.errors.invalidCategory",
  "nativeArchive.errors.invalidCourseSnapshot",
  "nativeArchive.errors.invalidJob",
  "nativeArchive.errors.invalidLearningPath",
  "nativeArchive.errors.invalidLiveTraining",
  "nativeArchive.errors.invalidUpload",
  "nativeArchive.errors.invalidUploadChunk",
  "nativeArchive.errors.invalidUploadLength",
  "nativeArchive.errors.jobNotFound",
  "nativeArchive.errors.liveTrainingIncomplete",
  "nativeArchive.errors.liveTrainingNotFound",
  "nativeArchive.errors.liveTrainingUnavailable",
  "nativeArchive.errors.missingAsset",
  "nativeArchive.errors.notReady",
  "nativeArchive.errors.pathNotFound",
  "nativeArchive.errors.storageUnavailable",
  "nativeArchive.errors.unsupportedLanguage",
  "nativeArchive.errors.unsupportedTusVersion",
  "nativeArchive.errors.unsupportedVersion",
  "nativeArchive.errors.uploadComplete",
  "nativeArchive.errors.uploadIncomplete",
  "nativeArchive.errors.uploadNotFound",
  "nativeArchive.errors.videoEncodingFailed",
  "nativeArchive.errors.videoMp4Unavailable",
  "nativeArchive.errors.videoStillProcessing",
]);

/** Failures that are not the archive's fault, such as provider or network errors, are reported generically. */
const UNKNOWN_ARCHIVE_FAILURE_CODE = "nativeArchive.errors.jobFailed";

export function toPublicArchiveFailureCode(failedReason?: string | null): string | null {
  if (!failedReason) return null;

  return PUBLIC_ARCHIVE_ERROR_CODES.has(failedReason) ? failedReason : UNKNOWN_ARCHIVE_FAILURE_CODE;
}
