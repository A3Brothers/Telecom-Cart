# Architecture Spec — Telecom Cart Experience API

## Purpose

Thin HTTP API between a telecom frontend and a Salesforce cart backend (simulated via an in-memory test double). Handles cart CRUD, guest/user merge, and context expiry.

## Stack

- Node 20+, TypeScript strict (no `any`)
- Express
- Jest + ts-jest (unit tests only in v1)
- No database, Redis, or live external APIs

---

## Configuration (`src/config/cart.config.ts`)

All tunable values live in one config module. Clients cannot override these via the API.

| Key | Default | Used for |
|-----|---------|----------|
| `cartTtlSeconds` | `86400` (1 day) | Copied into `CartContext.ttlSeconds` at cart creation |
| `maxCartItems` | `50` | Max distinct line items per cart |
| `taxRate` | `0.18` | GST applied to subtotal |
| `currency` | `'INR'` | Cart response currency |
| `stockBySku` | `{ 'SKU-A1': 100, 'SKU-B2': 50 }` | Stub catalog for stock validation |

Config is read at startup. `CartService` receives the config object via constructor injection. Tests may pass a partial override config without changing production defaults.

## Product catalog (`src/catalog/product.catalog.ts`)

In-memory product catalog maps SKU to `name` and `unitPrice`. Clients send only `sku` and `quantity`; pricing is never accepted from the HTTP request.

| SKU | name | unitPrice (INR) |
|-----|------|-----------------|
| `SKU-A1` | Unlimited Plan | 499 |
| `SKU-B2` | Data Pack | 299 |

`CartService` resolves products via `ProductCatalog.findBySku`. Unknown SKU → `ValidationError` (422). `CartItem.unitPrice` is snapshotted from the catalog at add/upsert.

---

## Layer diagram and responsibilities

```mermaid
flowchart TB
    Routes --> Controllers
    Controllers --> CartService
    CartService --> CartClient
    CartService --> Models
    Controllers --> ErrorHandler
```

| Layer | Path | Responsibility |
|-------|------|----------------|
| Routes | `src/routes/cart.routes.ts` | Map HTTP method + path to controller; no logic |
| Controllers | `src/controllers/cart.controller.ts` | Parse request, call service, set status/body; no business rules |
| Services | `src/services/cart.service.ts` | Business rules, totals, merge; depends on `CartClient` and `ProductCatalog` |
| Catalog | `src/catalog/product.catalog.ts` | In-memory SKU → product details and pricing |
| Clients | `src/clients/` | Load/save carts; TTL enforcement on every read/write |
| Models | `src/models/cart.ts` | Domain types, branded IDs, DTOs |
| Errors | `src/errors/` | Domain error classes with `code` and `statusCode` |
| Middleware | `src/middleware/error-handler.ts` | Map thrown errors to HTTP responses per api.md |
| Config | `src/config/cart.config.ts` | Tunable cart settings (TTL, limits, tax, stock stub) |

**Rules**

- Controllers know `req` / `res`. Services receive plain values and return plain values or throw typed errors.
- Services never import Express types.
- `SalesforceCartClient` checks cart TTL on every `findBy*` and `save`. If expired, throw `CartExpiredError`. Service re-throws it; no duplicate TTL logic in service.

---

## Cart context lifecycle

A cart has a **context** that controls session lifetime.

```
First POST /cart/items (no cart for caller)
  → client creates cart with context.createdAt = now (ISO 8601 UTC)
  → context.ttlSeconds = config.cartTtlSeconds (snapshotted at creation)

Any operation (GET /cart, addItem, merge, etc.)
  → client loads cart and checks: now >= createdAt + ttlSeconds
  → if expired: throw CartExpiredError
  → if valid: proceed
```

| Field | Type | Notes |
|-------|------|-------|
| `createdAt` | ISO 8601 UTC string | Set once at cart creation |
| `ttlSeconds` | number | Snapshotted from `config.cartTtlSeconds` at creation. Read-only in API responses. Not accepted from clients. |

Cart is created implicitly on first `POST /cart/items` for the caller (guest token or user). There is no separate create-cart endpoint.

---

## Data model (`src/models/cart.ts`)

### Branded IDs

```typescript
type CartId = string & { readonly _brand: 'CartId' }
type ItemId = string & { readonly _brand: 'ItemId' }
type Sku = string & { readonly _brand: 'Sku' }
type UserId = string & { readonly _brand: 'UserId' }
type GuestToken = string & { readonly _brand: 'GuestToken' }
```

Validated at boundaries via factory/guard functions. No type assertions.

### CartContext

```typescript
interface CartContext {
  createdAt: string   // ISO 8601 UTC
  ttlSeconds: number  // snapshotted from config at cart creation
}
```

### CartItem

```typescript
interface CartItem {
  itemId: ItemId
  sku: Sku
  name: string
  quantity: number      // integer >= 1
  unitPrice: number     // INR, 2 dp, snapshotted at add/upsert
  lineTotal: number     // quantity * unitPrice
}
```

### Cart

```typescript
interface Cart {
  cartId: CartId
  userId: UserId | null
  guestToken: GuestToken | null
  currency: 'INR'
  context: CartContext
  items: CartItem[]
  subtotal: number
  tax: number       // config.taxRate applied to subtotal, 2 dp
  total: number
}
```

### DTOs (controller → service)

```typescript
interface AddItemDTO {
  sku: Sku
  quantity: number
}

interface UpdateQuantityDTO {
  quantity: number
}

interface MergeCartDTO {
  guestToken: GuestToken
}
```

---

## Error classes (`src/errors/`)

Each class extends `Error` with `readonly code: string` and `readonly statusCode: number`.

| Class | File | statusCode | code | Thrown when |
|-------|------|------------|------|-------------|
| `UnauthorizedError` | `unauthorized.error.ts` | 401 | `UNAUTHORIZED` | Neither `Authorization` nor `X-Guest-Token` header present (controller, before service) |
| `CartNotFoundError` | `cart-not-found.error.ts` | 404 | `CART_NOT_FOUND` | No cart for caller's guest token or user |
| `CartItemNotFoundError` | `cart-item-not-found.error.ts` | 404 | `CART_ITEM_NOT_FOUND` | `itemId` not in cart |
| `CartExpiredError` | `cart-expired.error.ts` | 410 | `CART_EXPIRED` | `now >= context.createdAt + context.ttlSeconds` |
| `CartLimitExceededError` | `cart-limit-exceeded.error.ts` | 409 | `CART_LIMIT_EXCEEDED` | Cart already at `config.maxCartItems` and add would create a new line |
| `InsufficientStockError` | `insufficient-stock.error.ts` | 409 | `INSUFFICIENT_STOCK` | `quantity` exceeds stub stock for SKU |
| `ValidationError` | `validation.error.ts` | 422 | `VALIDATION_ERROR` | Invalid body, qty < 1, non-integer qty, unknown SKU, invalid branded ID format |

`error-handler.ts` reads `statusCode` and `code` from thrown errors and returns the shape defined in api.md.

---

## Business rules (`CartService`)

1. **Max items** — at most `config.maxCartItems` distinct line items. New SKU when at limit throws `CartLimitExceededError`.
2. **Stock** — service checks `config.stockBySku`. If `quantity > stock`, throw `InsufficientStockError`. Stock is never accepted from the HTTP request body.
3. **SKU upsert** — `addItem` with existing SKU increases quantity on that line (does not add a duplicate line).
4. **Pricing** — `name` and `unitPrice` loaded from `ProductCatalog` at add/upsert; client-supplied prices are never used. `unitPrice` is snapshotted on the line; later catalog changes do not alter existing lines until the SKU is upserted again.
5. **Quantity** — integer >= 1; otherwise `ValidationError`.
6. **Totals** — `subtotal` = sum of `lineTotal`; `tax` = `config.taxRate` × subtotal; `total` = subtotal + tax. All amounts 2 decimal places.
7. **Merge** — `mergeGuestCart`: for each guest SKU, if user cart has same SKU keep **higher quantity**, else copy line. Delete guest cart after successful merge.
8. **Identity** — guest identified by `X-Guest-Token`; user by `Authorization: Bearer <token>` (userId from token stub in v1).

---

## Client interface (`src/clients/cart-client.ts`)

```typescript
interface CartClient {
  findByGuestToken(token: GuestToken): Promise<Cart>
  findByUserId(id: UserId): Promise<Cart>
  save(cart: Cart): Promise<Cart>
  delete(cartId: CartId): Promise<void>
}
```

`SalesforceCartClient` implements this with an in-memory `Map`. TTL check runs inside every `findBy*` and `save` before returning.

---

## Dependency injection

No DI container. Wire in `app.ts`:

```typescript
const cartClient = new SalesforceCartClient()
const cartService = new CartService(cartClient, cartConfig, productCatalog)
const cartController = new CartController(cartService)
```

---

## Clean code rules

- Functions max 25 lines; extract helpers only when logic repeats.
- Naming: verbs for functions (`getCart`, `addItem`), nouns for types (`CartService`).
- No `any`. No type assertions. Use `unknown` at HTTP boundaries and narrow with guards.
- Controllers thin; all business logic in services; all persistence in clients.
- Do not add files or abstractions not described in this spec.

---

## Test layout

```
tests/
├── clients/
│   └── salesforce-cart.client.spec.ts   # real client; TTL expiry cases
├── services/
│   └── cart.service.spec.ts             # mocked CartClient; all business rules
├── helpers/
│   └── test-factories.ts                # buildCart(), buildCartItem(), buildGuestCart()
└── integration/
    └── cart-api.spec.ts                 # describe.skip — not implemented in v1
```

- `npm test` runs unit specs only (ignores `integration/`).
- Factories in `test-factories.ts` provide defaults and partial overrides; no inline cart literals in specs.
- Suffix: `.spec.ts`
