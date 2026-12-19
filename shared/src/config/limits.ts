export const MIN_PASSWORD_LENGTH = 10;
export const INVITE_HOURS = 48;
export const MAX_FILE_MB = 10;
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
// Allow multipart field headers in addition to the file itself.
export const MAX_UPLOAD_BYTES = MAX_FILE_BYTES + 8192;
