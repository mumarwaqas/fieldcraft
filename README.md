# FieldCraft

Zero-dependency, Laravel-inspired form and data validation library for JavaScript and TypeScript.

Works in **Node.js (CommonJS & ESM)** and **browsers / CDN (`dist/fieldcraft.min.js`)** out of the box.

## Package Structure

- `dist/fieldcraft.js` — Full UMD build (Node.js CommonJS + Browser global)
- `dist/fieldcraft.min.js` — Minified build for browsers and CDNs
- `dist/fieldcraft.mjs` — ES Module wrapper for modern bundlers / Node ESM
- `dist/fieldcraft.d.ts` — TypeScript type definitions
- `examples/node-example.js` — Node.js usage (basic + `FormRequest` + wildcards)
- `examples/cdn-demo.html` — Ready-to-open browser/CDN demo
- `package.json` — Ready for npm publishing
- `LICENSE` — MIT License

## Node.js Usage

```bash
node examples/node-example.js
```

```javascript
const FieldCraft = require("fieldcraft");
// or ESM:
import FieldCraft, { FormRequest } from "fieldcraft";
```

## Browser / CDN Usage

```html
<script src="https://cdn.jsdelivr.net/npm/@mumarwaqas/fieldcraft@1.1.5/dist/fieldcraft.min.js"></script>
<script>
  const validator = FieldCraft.make({
    data: { email: "you@example.com" },
    rules: { email: "required|email" },
  });
  console.log(validator.passes());
</script>
```

## More Examples

### 1. Nested Objects & Wildcard Arrays (`:index` / `:position`)

Validate every item in an array and reference its 0-based `:index` or 1-based `:position` in custom messages:

```javascript
const validator = FieldCraft.make({
  data: {
    order: { reference: "ORD-2026-01" },
    items: [
      { sku: "BOX-10", qty: 2 },
      { sku: "", qty: -1 },
    ],
  },
  rules: {
    "order.reference": "required|string|min:6",
    items: "required|array|min:1",
    "items.*.sku": "required|alpha_dash",
    "items.*.qty": "required|integer|positive",
  },
  messages: {
    "items.*.sku.required": "Item #:position is missing a SKU.",
    "items.*.qty.positive": "Item #:position quantity must be greater than 0.",
  },
});

if (validator.fails()) {
  console.log(validator.errors().allByField());
  // {
  //   "items.1.sku": ["Item #2 is missing a SKU."],
  //   "items.1.qty": ["Item #2 quantity must be greater than 0."]
  // }
}
```

### 2. `FormRequest` Lifecycle (`authorize`, `prepareForValidation`, `passedValidation`)

Encapsulate authorization (403), input normalization, rules, `failOnUnknownFields`, and post-validation shaping:

```javascript
const {
  FormRequest,
  AuthorizationException,
  ValidationException,
} = FieldCraft;

class CreateInvoiceRequest extends FormRequest {
  failOnUnknownFields = true;
  errorBag = "invoice";

  authorize() {
    return Boolean(this.context.user?.canCreateInvoice);
  }

  prepareForValidation() {
    this.merge({
      currency: String(this.input("currency", "USD")).toUpperCase().trim(),
    });
  }

  rules() {
    return {
      currency: "required|in:USD,EUR,GBP,PKR",
      amount: "required|numeric|positive",
      iban: "nullable|iban",
    };
  }

  passedValidation() {
    this.replace({
      ...this._validated,
      created_by: this.context.user.id,
    });
    this._validated = this.all();
  }
}

try {
  const req = new CreateInvoiceRequest(
    { currency: "usd", amount: 250, iban: null },
    { user: { id: 12, canCreateInvoice: true } },
  );
  const payload = req.validate();
  console.log(payload);
} catch (err) {
  if (err instanceof AuthorizationException) {
    console.error(err.status, err.message); // 403
  } else if (err instanceof ValidationException) {
    console.error(err.status, err.toJSON()); // 422 { message, errors }
  }
}
```

### 3. Async Adapters (`unique`, `exists`, `current_password`)

Run database or API checks via `validateAsync()`:

```javascript
const validator = FieldCraft.make({
  data: { email: "admin@example.com", current_password: "secret" },
  rules: {
    email: "required|email|unique:users,email",
    current_password: "required|current_password",
  },
  adapters: {
    unique: async ({ value }) => value !== "admin@example.com",
    current_password: async (value) => value === "correct-password",
  },
});

const result = await validator.validateAsync();
console.log(result.errors);
```

### 4. Custom Rules & `after()` Hooks

Extend FieldCraft with domain-specific checks or cross-field post-validation hooks:

```javascript
const validator = FieldCraft.make({
  data: { coupon: "SAVE20", subtotal: 40 },
  rules: {
    coupon: "required|alpha_num|min_coupon",
    subtotal: "required|numeric|positive",
  },
  extend: {
    min_coupon: ({ value }) => ({
      valid: String(value).length >= 5,
      meta: { customMessage: "Coupon codes must be at least 5 characters." },
    }),
  },
  after: [
    ({ data, addError }) => {
      if (data.coupon === "SAVE20" && Number(data.subtotal) < 50) {
        addError("coupon", "SAVE20 requires a subtotal of at least 50.");
      }
    },
  ],
});

console.log(validator.passes(), validator.errors().all());
```

### 5. `ValidatedInput` Helpers (`only`, `except`, `merge`)

Extract safe subsets for API responses or database inserts:

```javascript
const v = FieldCraft.make({
  data: { name: "Umar", email: "umar@example.com", password_confirmation: "123" },
  rules: {
    name: "required|string",
    email: "required|email",
    password_confirmation: "required",
  },
});

if (v.passes()) {
  const safeInsert = v.safe().except(["password_confirmation"]);
  const publicProfile = v.safe().only(["name", "email"]).merge({ role: "member" });
  console.log(safeInsert, publicProfile);
}
```

### 6. Express / Node API Error Handler (422 JSON)

Return Laravel-style validation error payloads from an HTTP endpoint:

```javascript
function handleCreateUser(reqBody, res) {
  const v = FieldCraft.make({
    data: reqBody,
    rules: {
      email: "required|email",
      password: "required|strong_password:8",
    },
  });

  if (v.fails()) {
    return res.status(422).json({
      message: "The given data was invalid.",
      errors: v.errors().allByField(),
    });
  }

  return res.status(201).json({ user: v.safe().except(["password"]) });
}
```

### 7. Conditional & Exclusion Rules (`required_if`, `exclude_if`, `any_of`)

Toggle requirements or strip fields based on sibling values:

```javascript
const v = FieldCraft.make({
  data: {
    payment_method: "bank_transfer",
    iban: "GB82WEST12345698765432",
    card_last4: "4242",
    contact: "user@example.com",
  },
  rules: {
    payment_method: "required|in:card,bank_transfer",
    iban: "required_if:payment_method,bank_transfer|iban",
    card_last4: "exclude_if:payment_method,bank_transfer|digits:4",
    contact: "required|any_of:email;phone",
  },
});

console.log(v.validateSync().validated);
// card_last4 is excluded from validated output when payment_method is bank_transfer
```

## License

MIT © Muhammad Umar Waqas