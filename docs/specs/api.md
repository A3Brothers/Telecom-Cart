# API Spec — Telecom Cart Experience API

## Base URL

```
/api/v1
```

## Auth

Required on all cart endpoints. Provide exactly one of:

| Header | Use |
|--------|-----|
| `Authorization: Bearer <token>` | Logged-in user (userId from token stub in v1) |
| `X-Guest-Token: <uuid>` | Guest cart session |

Neither header present → `401` `UNAUTHORIZED`. Malformed auth (both headers, invalid format) → `422` `VALIDATION_ERROR`.

---

## Shared cart response (`CartResponse`)

```json
{
  "cartId": "cart_abc123",
  "userId": "user_001",
  "guestToken": null,
  "currency": "INR",
  "context": {
    "createdAt": "2026-06-09T10:00:00.000Z",
    "ttlSeconds": 86400
  },
  "items": [
    {
      "itemId": "item_xyz",
      "sku": "SKU-A1",
      "name": "Unlimited Plan",
      "quantity": 1,
      "unitPrice": 499.00,
      "lineTotal": 499.00
    }
  ],
  "subtotal": 499.00,
  "tax": 89.82,
  "total": 588.82
}
```

---

## Shared error response

```json
{
  "error": {
    "code": "CART_NOT_FOUND",
    "message": "Cart not found"
  }
}
```

---

## Endpoints

### 1. Get cart

**GET** `/api/v1/cart`

**Headers:** `Authorization` or `X-Guest-Token`

**Request body:** none

**Success `200`:** `CartResponse`

**Errors**

| Status | code | When |
|--------|------|------|
| 404 | `CART_NOT_FOUND` | No cart for caller |
| 410 | `CART_EXPIRED` | Cart context TTL elapsed |
| 401 | `UNAUTHORIZED` | Neither auth header present |
| 422 | `VALIDATION_ERROR` | Malformed auth header |

---

### 2. Add or upsert item

**POST** `/api/v1/cart/items`

Creates a cart implicitly if none exists for the caller.

**Headers:** `Authorization` or `X-Guest-Token`

**Request body:**

```json
{
  "sku": "SKU-A1",
  "quantity": 1
}
```

| Field | Required | Notes |
|-------|----------|-------|
| `sku` | yes | Must exist in server product catalog |
| `quantity` | yes | integer >= 1 |

Product `name` and `unitPrice` are resolved server-side from `src/catalog/product.catalog.ts`. Clients must not send pricing fields; any extra price fields in the body are ignored.

TTL and other tunables are **not** in the request body. They come from `src/config/cart.config.ts` (see architecture.md). `context.ttlSeconds` in the response is set from config when the cart is created.

Stock is resolved server-side from `config.stockBySku`, not from the client.

If SKU already exists, quantity is increased (upsert), not a new line.

**Success `201`:** `CartResponse`

**Errors**

| Status | code | When |
|--------|------|------|
| 409 | `CART_LIMIT_EXCEEDED` | New line would exceed `maxCartItems` (config) |
| 409 | `INSUFFICIENT_STOCK` | `quantity` exceeds stub stock for SKU |
| 410 | `CART_EXPIRED` | Existing cart context expired |
| 401 | `UNAUTHORIZED` | Neither auth header present |
| 422 | `VALIDATION_ERROR` | Malformed auth, invalid body, qty < 1, non-integer qty, unknown SKU |

---

### 3. Update item quantity

**PATCH** `/api/v1/cart/items/:itemId`

**Headers:** `Authorization` or `X-Guest-Token`

**Request body:**

```json
{
  "quantity": 3
}
```

**Success `200`:** `CartResponse`

**Errors**

| Status | code | When |
|--------|------|------|
| 404 | `CART_NOT_FOUND` | No cart for caller |
| 404 | `CART_ITEM_NOT_FOUND` | `itemId` not in cart |
| 409 | `INSUFFICIENT_STOCK` | New quantity exceeds stub stock |
| 410 | `CART_EXPIRED` | Cart context expired |
| 401 | `UNAUTHORIZED` | Neither auth header present |
| 422 | `VALIDATION_ERROR` | Malformed auth, qty < 1, non-integer qty, invalid `itemId` |

---

### 4. Remove item

**DELETE** `/api/v1/cart/items/:itemId`

**Headers:** `Authorization` or `X-Guest-Token`

**Request body:** none

**Success `200`:** `CartResponse`

**Errors**

| Status | code | When |
|--------|------|------|
| 404 | `CART_NOT_FOUND` | No cart for caller |
| 404 | `CART_ITEM_NOT_FOUND` | `itemId` not in cart |
| 410 | `CART_EXPIRED` | Cart context expired |
| 401 | `UNAUTHORIZED` | Neither auth header present |
| 422 | `VALIDATION_ERROR` | Malformed auth, invalid `itemId` |

---

### 5. Clear cart

**DELETE** `/api/v1/cart`

Removes all items. Cart record and context remain.

**Headers:** `Authorization` or `X-Guest-Token`

**Request body:** none

**Success `204`:** empty body

**Errors**

| Status | code | When |
|--------|------|------|
| 404 | `CART_NOT_FOUND` | No cart for caller |
| 410 | `CART_EXPIRED` | Cart context expired |
| 401 | `UNAUTHORIZED` | Neither auth header present |
| 422 | `VALIDATION_ERROR` | Malformed auth |

---

### 6. Merge guest cart into user cart

**POST** `/api/v1/cart/merge`

Caller must be authenticated as a user (`Authorization`). Merges the guest cart into the user's cart.

**Headers:** `Authorization: Bearer <token>` (required)

**Request body:**

```json
{
  "guestToken": "guest_abc123"
}
```

**Success `200`:** `CartResponse` (user cart after merge). Guest cart deleted.

**Errors**

| Status | code | When |
|--------|------|------|
| 404 | `CART_NOT_FOUND` | User cart or guest cart not found |
| 410 | `CART_EXPIRED` | User or guest cart expired |
| 401 | `UNAUTHORIZED` | `Authorization` header not present |
| 422 | `VALIDATION_ERROR` | Malformed auth, invalid or missing `guestToken` |

Merge rule: same SKU in both carts → keep higher quantity.

---

## Error code reference

| code | HTTP | Meaning |
|------|------|---------|
| `UNAUTHORIZED` | 401 | Neither auth header present |
| `CART_NOT_FOUND` | 404 | Cart does not exist for caller |
| `CART_ITEM_NOT_FOUND` | 404 | Line item not in cart |
| `CART_EXPIRED` | 410 | Cart context TTL elapsed |
| `CART_LIMIT_EXCEEDED` | 409 | More than max line items (config) |
| `INSUFFICIENT_STOCK` | 409 | Quantity exceeds available stock |
| `VALIDATION_ERROR` | 422 | Invalid input or malformed auth |
| (unhandled) | 500 | Unexpected server error via error middleware |

---

## Success status summary

| Status | Used for |
|--------|----------|
| 200 | GET cart, PATCH item, DELETE item, merge |
| 201 | POST item (add/upsert) |
| 204 | DELETE cart (clear items) |
