export interface CartConfig {
  cartTtlSeconds: number;
  maxCartItems: number;
  taxRate: number;
  currency: 'INR';
  stockBySku: Record<string, number>;
}

export const cartConfig: CartConfig = {
  cartTtlSeconds: 3600,
  maxCartItems: 50,
  taxRate: 0.18,
  currency: 'INR',
  stockBySku: {
    'SKU-A1': 100,
    'SKU-B2': 50,
  },
};
