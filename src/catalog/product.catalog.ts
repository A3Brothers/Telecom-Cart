import type { Sku } from '../models/cart.js';

export interface CatalogProduct {
  sku: Sku;
  name: string;
  unitPrice: number;
}

export interface ProductCatalog {
  findBySku(sku: Sku): CatalogProduct | undefined;
}

const productsBySku: Record<string, { name: string; unitPrice: number }> = {
  'SKU-A1': { name: 'Unlimited Plan', unitPrice: 499 },
  'SKU-B2': { name: 'Data Pack', unitPrice: 299 },
};

export class InMemoryProductCatalog implements ProductCatalog {
  findBySku(sku: Sku): CatalogProduct | undefined {
    const entry = productsBySku[sku];
    if (entry === undefined) {
      return undefined;
    }
    return { sku, name: entry.name, unitPrice: entry.unitPrice };
  }
}

export const productCatalog = new InMemoryProductCatalog();
