export class InsufficientStockError extends Error {
  readonly code = 'INSUFFICIENT_STOCK';
  readonly statusCode = 409;

  constructor(message = 'Insufficient stock') {
    super(message);
    this.name = 'InsufficientStockError';
  }
}
