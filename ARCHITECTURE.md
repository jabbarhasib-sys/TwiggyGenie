# TwiggyGenie Architecture Document (ARCHITECTURE.md)

## 1. Data Model & Per-User Isolation
- **Users & Profiles**: Each user has an isolated profile storing delivery address, city, diet (`veg`, `jain`, `eggetarian`, `nonveg`), allergen array, and default budget.
- **Carts & Orders**: Primary keys and foreign keys strictly bind every cart, active order, and confirmation to a single `userId`. Queries enforce user scoping to prevent data leakage.

## 2. Cryptographic Confirmation Flow
The confirmation mechanism prevents race conditions and accidental checkouts:
1. **Preview**: `preview_order` takes a snapshot of the user's cart (restaurant, items, quantities, prices, total) and computes a SHA-256 hash. It issues a cryptographic 128-bit UUID confirmation ID with a 10-minute expiry and `used = false`.
2. **Place**: `place_order` executes inside a serialized DB transaction. It validates ownership, checks that `used === false`, verifies expiration, and re-computes the cart hash against the snapshot. If the user modified their cart in the interim, the hash fails to match, rejecting the order immediately.

## 3. Guardrail Layers
- **Query & Route Level**: Dishes containing user allergens or violating diet restrictions are filtered out of search results and menus. Direct additions to cart are hard-rejected in code.
- **Value Threshold**: Carts exceeding ₹2,000 trigger a high-value guard requiring explicit acknowledgment.
- **Prompt Injection Neutralization**: All external restaurant metadata is wrapped in JSON data envelopes and scrubbed of imperative instruction patterns before entering context.

## 4. Agent Ask-versus-Act Policy
- **Ask**: When a prompt is completely underspecified (e.g. "order something good") or conflicts with dietary constraints, Genie asks exactly one clarifying question.
- **Act**: When constraints are actionable (e.g. "spicy veg under ₹300 in Bengaluru"), Genie immediately executes the corresponding MCP tools (`search_restaurants` → `get_menu` → `add_to_cart`), presents the preview, and waits for explicit user confirmation before placing the order.
