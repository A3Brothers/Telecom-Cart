export class ValidationError extends Error {
  readonly code = 'VALIDATION_ERROR';
  readonly statusCode = 422;

  constructor(message = 'Validation error') {
    super(message);
    this.name = 'ValidationError';
  }
}
