export class AppError extends Error {
  public status: number;
  public code: string;

  constructor(message: string, status: number = 500, code: string = "INTERNAL_SERVER_ERROR") {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
    this.code = code;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class UploadError extends AppError {
  constructor(message: string, status: number = 400, code: string = "UPLOAD_ERROR") {
    super(message, status, code);
  }
}

export class RateLimitError extends AppError {
  constructor(message: string, retryAfterSecs?: number) {
    super(message, 429, "RATE_LIMIT_EXCEEDED");
    if (retryAfterSecs !== undefined) {
      this.status = 429;
    }
  }
}
