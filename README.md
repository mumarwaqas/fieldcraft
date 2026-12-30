# FieldCraft

> Zero-dependency form and data validation library for JavaScript and TypeScript.

Works in **Node.js (CommonJS & ESM)**, **browsers / CDN (`dist/fieldcraft.min.js`)**, **bundlers**, and **edge runtimes** out of the box.

- 🪶 **Zero dependencies** — ships as a single file, no runtime deps
- 🧩 **Request class & pipe rules** — `FormRequest`, `ValidationException`, `safe()`, pipe-delimited rules
- 🔒 **Type-safe** — full TypeScript declarations, generic `FormRequest<TInput, TValidated>`
- ⚡ **Sync + async** — `validateSync()` and `validateAsync()` for DB/API checks
- 🌐 **Universal** — Node.js, browsers, CDN, bundlers (CJS / ESM / UMD), Workers
- 🎯 **Wildcards** — `items.*.sku` with `:index` / `:position` in messages
- 🧪 **Framework-agnostic** — works with Express, Fastify, Koa, Hono, Workers, or plain JS
- 📦 **57.15 KB min / 12.36 KB gzip** — 141 built-in rules, zero deps, standalone ESM build
- 🧰 **Extensible** — custom rules, async adapters, `after` hooks, `extend` map
- 🧪 **Test suite** — built-in `node --test` unit test suite included

## Contents

- [Why FieldCraft](#why-fieldcraft)
- [Architecture & Internals](#architecture--internals)
- [Package Structure](#package-structure)
- [Install](#install)
- [Quick Start](#quick-start)
- [Node.js Usage](#nodejs-usage)
- [Browser / CDN Usage](#browser--cdn-usage)
- [Tutorial: Build a User Signup Validator](#tutorial-build-a-user-signup-validator)
- [TypeScript Tutorial](#typescript-tutorial)
- [FormRequest Lifecycle](#formrequest-lifecycle)
- [More Examples](#more-examples)
- [Recipes](#recipes)
- [Custom Rule Cookbook](#custom-rule-cookbook)
- [Rules Reference](#rules-reference)
- [Error Handling Patterns](#error-handling-patterns)
- [Common Pitfalls & Anti-Patterns](#common-pitfalls--anti-patterns)
- [Comparison](#comparison)
- [Migration Matrix](#migration-matrix)
- [Performance & Bundle Size](#performance--bundle-size)
- [Browser Compatibility](#browser-compatibility)
- [TypeScript Utility Types](#typescript-utility-types)
- [End-to-End Project Structure](#end-to-end-project-structure)
- [Testing](#testing)
- [CI/CD & Publishing](#cicd--publishing)
- [Security Notes](#security-notes)
- [FAQ](#faq)
- [API Surface](#api-surface)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [Changelog](#changelog)
- [Credits & Sponsors](#credits--sponsors)
- [License](#license)

## Why FieldCraft

| Problem | FieldCraft's answer |
|---|---|
| Rule strings scattered across controllers | `FormRequest` classes keep rules, auth, and cleanup together |
| Validation errors in different shapes | One canonical `errors().allByField()` map |
| Async checks (`unique`, `exists`) require a rewrite | `validateAsync()` runs sync rules first, then adapters |
| TypeScript users get `any` for input/output | `FormRequest<TInput, TValidated>` gives end-to-end types |
| Bundles that pull in many dependencies | Zero. One file. |
| Wildcard array validation is verbose | `"items.*.sku": "required\|alpha_dash"` |
| Cross-field rules need custom code | Built-in `same`, `required_if`, `exclude_if`, `any_of` |
| Post-validation shaping is ad-hoc | `passedValidation()` + `safe()` builder |
| Framework lock-in | Works everywhere — Express, Fastify, Hono, Workers, browsers |
| Hard to extend | `extend` map + `after` hooks + `adapters` |

## Architecture & Internals

FieldCraft has **three layers**:

```
┌────────────────────────────────────────────────────────────┐
│                       User code                            │
│  FormRequest subclass   |   FieldCraft.make()             │
└──────────────┬──────────────────────────┬──────────────────┘
               │                          │
               ▼                          ▼
┌────────────────────────────────────────────────────────────┐
│                    Core engine                             │
│  - Rule parser (pipe-delimited)                            │
│  - Wildcard expander (items.*.sku → items.0.sku, …)        │
│  - Sync rule runner (basicRule)                            │
│  - Async adapter runner (unique, exists, custom)           │
│  - Error collector (field → string[])                      │
│  - Safe builder (only, except, merge, toObject)            │
│  - After hooks (cross-field checks)                        │
└──────────────┬──────────────────────────┬──────────────────┘
               │                          │
               ▼                          ▼
┌────────────────────────────────────────────────────────────┐
│                  Public API                                │
│  make() · FormRequest · ValidationException ·              │
│  AuthorizationException · types                            │
└────────────────────────────────────────────────────────────┘
```

### Rule parsing

Rules are pipe-delimited strings parsed in three steps:

1. **Split** — `"required|email|unique:users,email"` → `["required", "email", "unique:users,email"]`
2. **Extract name + arg** — `unique:users,email` → `{ name: "unique", arg: "users,email" }`
3. **Dispatch** — checked in order: `extend` → conditional (`required_if`, `exclude_if`, `any_of`, `same`) → async (`unique`, `exists`, `current_password`) → built-in (`basicRule`)

First failing rule per field short-circuits the rest. `exclude_if` also short-circuits when its condition matches and removes the field from validated data.

### Wildcard expansion

`items.*.sku` is expanded against the actual array before validation:

- `items` is iterated
- Each element produces a concrete field path: `items.0.sku`, `items.1.sku`, …
- Messages use `:index` (0-based) and `:position` (1-based) as placeholders

### Error collection

Errors are accumulated in a single map:

```js
errorMap = {
  "email": ["The email field is invalid (email)."],
  "items.1.sku": ["Item #2 is missing a SKU."],
}
```

`allByField()` returns a shallow copy, so mutating the result doesn't corrupt the validator.

### Safe builder

`safe()` returns a chained builder over a shallow copy of `data`:

```js
v.safe().except(["password"]).merge({ role: "member" }).toObject()
```

Each method returns a **new** builder — no shared state, safe for concurrent use.

## Package Structure

- `src/fieldcraft.js` — Canonical zero-dependency source
- `scripts/build.js` — Zero-dependency builder (generates UMD, standalone ESM, and minified bundles)
- `dist/fieldcraft.js` — Full UMD build (Node.js CommonJS + Browser/Worker `globalThis`)
- `dist/fieldcraft.min.js` — Minified UMD build for browsers and CDNs
- `dist/fieldcraft.mjs` — Standalone native ES Module build (Node ESM, browsers, Deno, Bun, Workers)
- `dist/fieldcraft.d.ts` — TypeScript type definitions
- `test/fieldcraft.test.js` — Unit test suite (`node --test`)
- `examples/node-example.js` — Node.js usage (basic + `FormRequest` + wildcards)
- `examples/basic-example.js` — Simple sync validation + `safe()` chaining
- `examples/async-example.js` — `validateAsync()` with `unique`, `exists`, `current_password`, and custom adapter
- `examples/form-request-example.js` — `FormRequest` lifecycle (403, 422, `extend`, `passedValidation`)
- `examples/wildcards-example.js` — Nested objects, `items.*`, `distinct:ignore_case`, `:position`
- `examples/esm-example.mjs` — Native ESM import with `exclude_if`, `iban`, `credit_card`, `any_of`
- `examples/all-rules-example.js` — Runnable Node.js demo exercising all 141 built-in rules
- `examples/all-rules-example.html` — Interactive browser playground for all 141 built-in rules
- `examples/cdn-demo.html` — Ready-to-open single-form browser/CDN demo
- `examples/login-example.html` — Simple login form (`FormRequest`, live validation)
- `examples/signup-example.html` — Simple signup form (`strong_password`, `confirmed`, `accepted`)
- `examples/checkout-example.html` — Simple checkout form (`exclude_if`, `credit_card`, `iban`, `any_of`)
- `examples/order-example.html` — Dynamic order items (`items.*`, `distinct:ignore_case`, `:position`)
- `examples/contact-example.html` — Contact form with optional `File` upload (`validateAsync`)
- `examples/multistep-onboarding-example.html` — 3-step onboarding wizard (per-step live validation + summary)
- `examples/multistep-checkout-example.html` — 3-step checkout wizard (shipping, wildcard items, conditional payment)
- `examples/form-builder.html` — Interactive form builder with live validation and Copy HTML / JS / Full Page export
- `package.json` — Package manifest and scripts (`build`, `test`)
- `LICENSE` — MIT License

## Install

```bash
npm install @richquill/fieldcraft
```

or load the CDN build directly:

```html
<script src="https://cdn.jsdelivr.net/npm/@richquill/fieldcraft@1.2.0/dist/fieldcraft.min.js"></script>
```

## Quick Start

```js
import FieldCraft from "@richquill/fieldcraft";

const v = FieldCraft.make({
  data: { email: "bad", password: "123" },
  rules: {
    email: "required|email",
    password: "required|strong_password:8",
  },
});

if (v.fails()) {
  console.log(v.errors().allByField());
  // { email: ["The email field is invalid (email)."], password: [...] }
}
```

For the common synchronous path: `make()` → `passes()` / `fails()` → `errors()`. See [API Surface](#api-surface) for everything else.

## Node.js Usage

```js
const FieldCraft = require("@richquill/fieldcraft");
// or ESM:
// import FieldCraft, { FormRequest } from "@richquill/fieldcraft";
```

```bash
node examples/node-example.js
node examples/basic-example.js
node examples/async-example.js
node examples/form-request-example.js
node examples/wildcards-example.js
node examples/esm-example.mjs
node examples/all-rules-example.js
```

## Browser / CDN Usage

```html
<script src="https://cdn.jsdelivr.net/npm/@richquill/fieldcraft@1.2.0/dist/fieldcraft.min.js"></script>
<script>
  const validator = FieldCraft.make({
    data: { email: "you@example.com" },
    rules: { email: "required|email" },
  });
  console.log(validator.passes());
</script>
```

The library attaches `window.FieldCraft` (via `globalThis` so it also works in Web Workers and edge runtimes). The default export also carries `FieldCraft.make`, `FieldCraft.FormRequest`, `FieldCraft.ValidationException`, and `FieldCraft.AuthorizationException` so this works in UMD/CJS:

```js
const { FormRequest, ValidationException, AuthorizationException } = FieldCraft;
```

### Local Browser Examples & Form Builder

All files below load the local build (`../dist/fieldcraft.min.js`) with no CDN required and validate live while typing:

| File | Description |
|---|---|
| [examples/form-builder.html](examples/form-builder.html) | Interactive form builder with rule toggle chips, live validation preview, and **Copy HTML / Copy JS / Copy Full Page** |
| [examples/login-example.html](examples/login-example.html) | Login form using `FormRequest` and `prepareForValidation()` |
| [examples/signup-example.html](examples/signup-example.html) | Signup form using `strong_password:8`, `confirmed`, `accepted`, and `safe().except()` |
| [examples/checkout-example.html](examples/checkout-example.html) | Checkout form using `exclude_if`, `credit_card`, `iban`, and `any_of:email;phone` |
| [examples/order-example.html](examples/order-example.html) | Order line items with add/remove rows, wildcards (`items.*`), and `distinct:ignore_case` |
| [examples/contact-example.html](examples/contact-example.html) | Contact form using `validateAsync()` and optional `File` upload validation |
| [examples/multistep-onboarding-example.html](examples/multistep-onboarding-example.html) | 3-step onboarding wizard (Account → Workspace → Confirm) with per-step live validation and summary |
| [examples/multistep-checkout-example.html](examples/multistep-checkout-example.html) | 3-step checkout wizard (Shipping → Items → Payment) with wildcards (`distinct:ignore_case`) and `exclude_if` |
| [examples/all-rules-example.html](examples/all-rules-example.html) | Interactive playground for all **141 built-in rules** with search, category filters, live editing, and Run All |
| [examples/cdn-demo.html](examples/cdn-demo.html) | Standalone CDN registration form example |

## Tutorial: Build a User Signup Validator

This tutorial walks through validating a real-world signup payload — starting with basic rules, adding custom messages, extracting safe data, and encapsulating everything in a `FormRequest`.

### Step 1: Set Up FieldCraft

```js
import FieldCraft, { FormRequest, ValidationException } from "@richquill/fieldcraft";
```

### Step 2: Validate Your First Payload

```js
const validator = FieldCraft.make({
  data: {
    name: "Ayesha",
    email: "not-an-email",
    password: "123",
  },
  rules: {
    name: "required|string|min:2",
    email: "required|email",
    password: "required|strong_password:8",
  },
});

if (validator.fails()) {
  console.log(validator.errors().allByField());
}
```

`passes()` and `fails()` run synchronously and return booleans. `errors().allByField()` returns an object keyed by field name.

### Step 3: Customize Error Messages

```js
const validator = FieldCraft.make({
  data: { email: "bad-email", password: "short" },
  rules: {
    email: "required|email",
    password: "required|strong_password:8",
  },
  messages: {
    "email.email": "Please enter a valid work or personal email.",
    "password.strong_password":
      "Use at least 8 characters with a mix of cases and symbols.",
  },
});
```

### Step 4: Extract Safe Validated Data

```js
if (validator.passes()) {
  const userRecord = validator
    .safe()
    .except(["password_confirmation"])
    .merge({ role: "member" });

  console.log(userRecord);
}
```

### Step 5: Encapsulate Logic in a FormRequest

```js
class SignupRequest extends FormRequest {
  failOnUnknownFields = true;

  prepareForValidation() {
    this.merge({
      email: String(this.input("email", "")).trim().toLowerCase(),
    });
  }

  rules() {
    return {
      name: "required|string|min:2",
      email: "required|email",
      password: "required|strong_password:8",
    };
  }
}

try {
  const req = new SignupRequest({
    name: "Ayesha",
    email: "  AYESHA@EXAMPLE.COM ",
    password: "Strong!Password1",
  });
  const payload = req.validate();
  console.log("Ready to save:", payload);
} catch (err) {
  if (err instanceof ValidationException) {
    console.error(err.status, err.toJSON()); // 422 { message, errors }
  }
}
```

You now have a complete, reusable validation layer with zero external dependencies.

## TypeScript Tutorial

FieldCraft ships first-class types in `dist/fieldcraft.d.ts`. This tutorial shows typed rules, a typed `FormRequest`, and narrowing validation errors with `instanceof`.

### Step 1: Import with Types

```ts
import FieldCraft, {
  FormRequest,
  ValidationException,
  AuthorizationException,
  type RuleSet,
  type ValidationErrors,
} from "@richquill/fieldcraft";
```

### Step 2: Type Your Payload and Rules

```ts
interface SignupPayload {
  name: string;
  email: string;
  password: string;
  password_confirmation?: string;
}

const rules: RuleSet<SignupPayload> = {
  name: "required|string|min:2",
  email: "required|email",
  password: "required|strong_password:8",
};

const validator = FieldCraft.make<SignupPayload>({
  data: { name: "Ayesha", email: "not-an-email", password: "123" },
  rules,
});

if (validator.fails()) {
  const errors: ValidationErrors = validator.errors().allByField();
  console.error(errors.email); // string[] | undefined
}
```

### Step 3: Typed FormRequest

```ts
interface SignupInput {
  name: string;
  email: string;
  password: string;
  password_confirmation: string;
  role?: string;
}

interface SignupValidated {
  name: string;
  email: string;
  password: string;
  role: "member" | "admin";
}

class SignupRequest extends FormRequest<SignupInput, SignupValidated> {
  failOnUnknownFields = true;

  prepareForValidation(): void {
    this.merge({
      email: String(this.input("email", "")).trim().toLowerCase(),
    });
  }

  rules(): RuleSet<SignupInput> {
    return {
      name: "required|string|min:2",
      email: "required|email",
      password: "required|strong_password:8",
      password_confirmation: "required|same:password",
    };
  }

  passedValidation(): void {
    this.merge({
      role: (this.input("role") as SignupValidated["role"]) ?? "member",
    });
  }
}
```

### Step 4: Narrow Errors with `instanceof`

```ts
function handleSignup(body: unknown) {
  try {
    const req = new SignupRequest(body as SignupInput);
    const payload: SignupValidated = req.validate();
    return { status: 201, body: payload };
  } catch (err) {
    if (err instanceof AuthorizationException) {
      return { status: 403, body: { message: err.message } };
    }
    if (err instanceof ValidationException) {
      return { status: 422, body: err.toJSON() };
    }
    throw err;
  }
}
```

### Step 5: Typed Async Adapters

```ts
import type { AsyncAdapter } from "@richquill/fieldcraft";

const uniqueEmail: AsyncAdapter<string> = async ({ value }) => {
  const exists = await db.users.findOne({ email: value });
  return !exists;
};

const validator = FieldCraft.make<{ email: string }>({
  data: { email: "admin@example.com" },
  rules: { email: "required|email|unique:users,email" },
  adapters: { unique: uniqueEmail },
});

// Run inside an async function — top-level await is not portable across CJS
(async () => {
  const result = await validator.validateAsync();
  if (!result.valid) {
    console.error(result.errors);
  }
})();
```

### Step 6: Typed `safe()` Output

```ts
const safe = validator.safe().except(["password_confirmation"]);
// typed as Omit<SignupPayload, "password_confirmation">
```

## FormRequest Lifecycle

```
new SignupRequest(input, context)
        │
        ▼
  authorize() ──── false ──▶ throw AuthorizationException (403)
        │ true
        ▼
  [if failOnUnknownFields] ──▶ throw ValidationException for unknown keys
        │
        ▼
  prepareForValidation()  (normalize, trim, lowercase…)
        │
        ▼
  FieldCraft.make({ data, rules, messages, adapters, extend, after })
        │
        ▼
  validateSync()  ── sync rules + custom + after hooks
        │           (does NOT throw; returns { valid, validated, errors })
        │
        ├── errors  ──▶ throw ValidationException (422)  ──▶ err.toJSON()
        │
        ▼ valid
  passedValidation()  (attach defaults, etc.)
        │
        ▼
  returns TValidated
```

Each hook is optional. Override only what you need — a `FormRequest` with just `rules()` already works.

## More Examples

### 1. Nested Objects & Wildcard Arrays (`:index` / `:position`)

```js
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

### 2. FormRequest Lifecycle (`authorize`, `prepareForValidation`, `passedValidation`)

```js
const { FormRequest, AuthorizationException, ValidationException } = FieldCraft;

class CreateInvoiceRequest extends FormRequest {
  failOnUnknownFields = true;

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
    this.merge({ created_by: this.context.user.id });
  }
}

try {
  const req = new CreateInvoiceRequest(
    { currency: "usd", amount: 250, iban: null },
    { user: { id: 12, canCreateInvoice: true } },
  );
  console.log(req.validate());
} catch (err) {
  if (err instanceof AuthorizationException) console.error(err.status, err.message);
  else if (err instanceof ValidationException) console.error(err.status, err.toJSON());
}
```

### 3. Async Adapters (`unique`, `exists`, `current_password`)

```js
const validator = FieldCraft.make({
  data: { email: "admin@example.com", current_password: "secret" },
  rules: {
    email: "required|email|unique:users,email",
    current_password: "required|current_password",
  },
  adapters: {
    unique: async ({ value }) => value !== "admin@example.com",
    current_password: async ({ value }) => value === "correct-password",
  },
});

(async () => {
  const result = await validator.validateAsync();
  console.log(result.errors);
})();
```

### 4. Custom Rules & `after()` Hooks

```js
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

### 5. ValidatedInput Helpers (`only`, `except`, `merge`)

```js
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

> **Note (TS):** `.merge()` accepts `Record<string, unknown>`, so chaining after `.except()` / `.only()` works in TypeScript too.

### 6. Express / Node API Error Handler (422 JSON)

```js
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

```js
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
// exclude_if short-circuits remaining rules for that field
```

> **Note:** `any_of` sub-rules are separated by `;`. Each sub-rule is parsed like a top-level rule, so arguments are allowed (`any_of:email;digits:4`). Sub-rule arguments must not contain `;`.

## Recipes

### Express middleware — validate, 422 on fail

```js
import express from "express";
import FieldCraft, { ValidationException, AuthorizationException } from "@richquill/fieldcraft";

const app = express();
app.use(express.json());

function validate(requestClass) {
  return (req, res, next) => {
    try {
      req.validated = new requestClass(req.body, { user: req.user }).validate();
      next();
    } catch (err) {
      if (err instanceof ValidationException) {
        return res.status(422).json(err.toJSON());
      }
      if (err instanceof AuthorizationException) {
        return res.status(403).json({ message: err.message });
      }
      next(err);
    }
  };
}

app.post("/users", validate(SignupRequest), (req, res) => {
  res.status(201).json(req.validated);
});
```

### Fastify preHandler

```js
fastify.post("/users", {
  preHandler: async (req, reply) => {
    try {
      req.validated = new SignupRequest(req.body, { user: req.user }).validate();
    } catch (err) {
      if (err instanceof ValidationException) {
        reply.code(422).send(err.toJSON());
      } else throw err;
    }
  },
}, handler);
```

### Hono middleware

```ts
app.post("/users", async (c, next) => {
  try {
    c.set("validated", new SignupRequest(await c.req.json()).validate());
  } catch (err) {
    if (err instanceof ValidationException) {
      return c.json(err.toJSON(), 422);
    }
    throw err;
  }
  await next();
}, handler);
```

### Browser `<form>` with DOM error rendering

```html
<form id="signup">
  <input name="email" />
  <input name="password" type="password" />
  <div class="errors" data-for="email"></div>
  <div class="errors" data-for="password"></div>
  <button>Sign up</button>
</form>

<script src="https://cdn.jsdelivr.net/npm/@richquill/fieldcraft@1.2.0/dist/fieldcraft.min.js"></script>
<script>
document.getElementById("signup").addEventListener("submit", (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const data = Object.fromEntries(fd);

  const v = FieldCraft.make({
    data,
    rules: {
      email: "required|email",
      password: "required|strong_password:8",
    },
  });

  document.querySelectorAll(".errors").forEach((el) => (el.textContent = ""));

  if (v.fails()) {
    for (const [field, messages] of Object.entries(v.errors().allByField())) {
      const box = document.querySelector(`.errors[data-for="${field}"]`);
      if (box) box.textContent = messages[0];
    }
    return;
  }
  console.log(v.safe().toObject());
});
</script>
```

### Cloudflare Workers / edge

```ts
export default {
  async fetch(request: Request) {
    const body = await request.json();
    const v = FieldCraft.make({
      data: body,
      rules: { email: "required|email" },
    });
    if (v.fails()) {
      return new Response(JSON.stringify(v.errors().allByField()), {
        status: 422,
        headers: { "Content-Type": "application/json" },
      });
    }
    return Response.json({ ok: true, data: v.safe().toObject() });
  },
};
```

### React Hook Form adapter

```js
import { useForm } from "react-hook-form";
import FieldCraft from "@richquill/fieldcraft";

function useFieldCraft(rules) {
  const { handleSubmit, setError, ...rest } = useForm();
  const submit = handleSubmit((data) => {
    const v = FieldCraft.make({ data, rules });
    if (v.fails()) {
      for (const [field, [msg]] of Object.entries(v.errors().allByField())) {
        setError(field, { message: msg });
      }
      return;
    }
    return data;
  });
  return { ...rest, submit };
}
```

### i18n — translate error messages

```js
const i18n = {
  "email.email": "Bitte geben Sie eine gültige E-Mail-Adresse ein.",
  "password.strong_password":
    "Passwort: mindestens 8 Zeichen, Groß-/Kleinbuchstaben, Zahl, Symbol.",
};

const v = FieldCraft.make({ data, rules, messages: i18n });
```

### Reusable rule sets

```js
// rules/user.js
export const userRules = {
  name: "required|string|min:2|max:80",
  email: "required|email",
  password: "required|strong_password:8",
};

// controllers/create-user.js
const v = FieldCraft.make({ data: req.body, rules: userRules });
```

### Sanitize before validate

```js
const v = FieldCraft.make({
  data: {
    ...req.body,
    email: String(req.body.email ?? "").trim().toLowerCase(),
    name: String(req.body.name ?? "").trim(),
  },
  rules: { email: "required|email", name: "required|string|min:2" },
});
```

## Custom Rule Cookbook

Custom `extend` rules and `adapters` receive `{ value, field, data, arg }`, where `arg` is everything after the first `:` in the rule string.

### Validate a JSON string

```js
extend: {
  json_string: ({ value }) => {
    try {
      JSON.parse(String(value));
      return { valid: true };
    } catch {
      return { valid: false, meta: { customMessage: "Must be valid JSON." } };
    }
  },
}
```

### Password does not contain email

```js
after: [
  ({ data, addError }) => {
    if (data.password && data.email &&
        String(data.password).toLowerCase().includes(String(data.email).split("@")[0].toLowerCase())) {
      addError("password", "Password cannot contain your email username.");
    }
  },
]
```

### Date after another date

```js
// rules: { end_date: "required|after_date:start_date" }
extend: {
  after_date: ({ value, data, arg }) => ({
    valid: Boolean(data[arg]) && new Date(value) > new Date(data[arg]),
    meta: { customMessage: `Must be after ${arg}.` },
  }),
}
```

### Slug check against a URL

```js
extend: {
  slug_free: ({ value }) => ({
    valid: /^[a-z0-9-]+$/.test(String(value)) && String(value).length < 80,
    meta: { customMessage: "Use lowercase letters, numbers, and dashes only." },
  }),
}
```

### Credit card Luhn

```js
extend: {
  luhn: ({ value }) => {
    const s = String(value).replace(/\D/g, "");
    let sum = 0, alt = false;
    for (let i = s.length - 1; i >= 0; i--) {
      let n = parseInt(s[i], 10);
      if (alt) { n *= 2; if (n > 9) n -= 9; }
      sum += n; alt = !alt;
    }
    return { valid: s.length >= 12 && sum % 10 === 0 };
  },
}
```

### Strong password with breach check

```js
// rules: { password: "required|strong_password:12|not_pwned" }
adapters: {
  not_pwned: async ({ value }) => {
    const hash = sha1(String(value)).toUpperCase();
    const prefix = hash.slice(0, 5);
    const suffix = hash.slice(5);
    const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`);
    const text = await res.text();
    return !text.includes(suffix);
  },
}
```

### Boolean must be `true` (fixing the `required` on `false` pitfall)

```js
// rules: { terms: "required|is_true" }
extend: {
  is_true: ({ value }) => ({ valid: value === true }),
}
```

## Rules Reference

FieldCraft includes **141 built-in rules**, organized by category below.

### Required rules (10)

| Rule | Argument | Example | Description |
|---|---|---|---|
| `required` | — | `name: "required"` | Value must exist and not be empty (`null`, `undefined`, `""`, whitespace-only strings, `[]`, `{}`). `0` and `false` are allowed. |
| `required_if` | `field,v1,...` | `iban: "required_if:payment_method,bank_transfer"` | Required when `field` equals any of the listed values. |
| `required_if_accepted` | `field` | `signature: "required_if_accepted:terms"` | Required when `field` is accepted (`yes`, `on`, `1`, `true`). |
| `required_if_declined` | `field` | `reason: "required_if_declined:accepted"` | Required when `field` is declined (`no`, `off`, `0`, `false`). |
| `required_unless` | `field,v1,...` | `tax_id: "required_unless:country,US"` | Required unless `field` equals any of the listed values. |
| `required_with` | `f1,f2,...` | `city: "required_with:address,zip"` | Required if **any** listed field is present and non-empty. |
| `required_with_all` | `f1,f2,...` | `country: "required_with_all:city,zip"` | Required if **all** listed fields are present and non-empty. |
| `required_without` | `f1,f2,...` | `phone: "required_without:email"` | Required if **any** listed field is missing or empty. |
| `required_without_all` | `f1,f2,...` | `email: "required_without_all:phone,username"` | Required if **all** listed fields are missing or empty. |
| `required_without_any` | `f1,f2,...` | `backup: "required_without_any:email,phone"` | Required if **any** listed field is missing or empty. |

### Presence, missing, filled & prohibited rules (21)

| Rule | Argument | Example | Description |
|---|---|---|---|
| `filled` | — | `bio: "filled"` | When present, value must not be empty. |
| `missing` | — | `internal_id: "missing"` | Field must not exist in input. |
| `missing_if` | `field,v1,...` | `vat: "missing_if:type,personal"` | Field must be absent when `field` matches any listed value. |
| `missing_unless` | `field,v1,...` | `company: "missing_unless:type,business"` | Field must be absent unless `field` matches any listed value. |
| `missing_with` | `f1,f2,...` | `guest_email: "missing_with:user_id"` | Field must be absent if **any** listed field is non-empty. |
| `missing_with_all` | `f1,f2,...` | `token: "missing_with_all:email,password"` | Field must be absent if **all** listed fields are non-empty. |
| `missing_without` | `f1,f2,...` | `state: "missing_without:country"` | Field must be absent if **any** listed field is missing or empty. |
| `missing_without_all` | `f1,f2,...` | `coupon: "missing_without_all:cart,items"` | Field must be absent if **all** listed fields are missing or empty. |
| `present` | — | `notes: "present"` | Field key must exist in input (even if empty or `null`). |
| `present_if` | `field,v1,...` | `reason: "present_if:status,rejected"` | Field key must exist when `field` matches any listed value. |
| `present_unless` | `field,v1,...` | `code: "present_unless:free,true"` | Field key must exist unless `field` matches any listed value. |
| `present_with` | `f1,f2,...` | `unit: "present_with:weight"` | Field key must exist if **any** listed field is non-empty. |
| `present_with_all` | `f1,f2,...` | `currency: "present_with_all:price,tax"` | Field key must exist if **all** listed fields are non-empty. |
| `present_without` | `f1,f2,...` | `alt_email: "present_without:email"` | Field key must exist if **any** listed field is missing or empty. |
| `present_without_all` | `f1,f2,...` | `phone: "present_without_all:email,sms"` | Field key must exist if **all** listed fields are missing or empty. |
| `prohibited` | — | `role: "prohibited"` | Field must be missing or empty. |
| `prohibited_if` | `field,v1,...` | `discount: "prohibited_if:tier,free"` | Field must be missing or empty when `field` matches any listed value. |
| `prohibited_if_accepted` | `field` | `opt_out_reason: "prohibited_if_accepted:marketing"` | Field must be missing or empty when `field` is accepted. |
| `prohibited_if_declined` | `field` | `card_last4: "prohibited_if_declined:save_card"` | Field must be missing or empty when `field` is declined. |
| `prohibited_unless` | `field,v1,...` | `company: "prohibited_unless:type,business"` | Field must be missing or empty unless `field` matches any listed value. |
| `prohibits` | `f1,f2,...` | `is_guest: "prohibits:user_id,password"` | When non-empty, all listed fields must be missing or empty. |

### Flow control, exclusion & composite rules (11)

| Rule | Argument | Example | Description |
|---|---|---|---|
| `bail` | — | `email: "bail\|required\|email"` | Stops running remaining rules on the field after its first failure. |
| `nullable` | — | `iban: "nullable\|iban"` | When the value is `null`, skips remaining rules and keeps `null` in validated output. |
| `sometimes` | — | `nickname: "sometimes\|string"` | Runs rules only when the field key exists in input. |
| `any_of` | `rule;rule;...` | `contact: "any_of:email;phone"` | Passes if **any** `;`-separated rule group passes (groups may include `\|`-chained rules and arguments, e.g. `any_of:email;digits:4`). Sub-rule args must not contain `;`. |
| `exclude` | — | `temp: "exclude"` | Always skips remaining rules and omits the field from `validated()`. |
| `exclude_if` | `field,v1,...` | `card_last4: "exclude_if:payment_method,bank_transfer"` | Excludes field from `validated()` and skips remaining rules when `field` matches any listed value. |
| `exclude_unless` | `field,v1,...` | `iban: "exclude_unless:payment_method,bank_transfer"` | Excludes field unless `field` matches any listed value. |
| `exclude_with` | `f1,f2,...` | `guest_name: "exclude_with:user_id"` | Excludes field if **any** listed field is non-empty. |
| `exclude_with_all` | `f1,f2,...` | `fallback: "exclude_with_all:primary,secondary"` | Excludes field if **all** listed fields are non-empty. |
| `exclude_without` | `f1,f2,...` | `promo_note: "exclude_without:promo_code"` | Excludes field if **any** listed field is missing or empty. |
| `exclude_without_all` | `f1,f2,...` | `shipping_note: "exclude_without_all:city,zip"` | Excludes field unless **all** listed fields are non-empty. |

### Boolean & acceptance rules (5)

| Rule | Argument | Example | Description |
|---|---|---|---|
| `accepted` | — | `terms: "accepted"` | Must be `yes`, `on`, `1`, `"1"`, or `true` (case-insensitive for strings). |
| `accepted_if` | `field,v1,...` | `nda: "accepted_if:role,contractor"` | Must be accepted when `field` matches any listed value. |
| `boolean` | `strict?` | `active: "boolean"` / `"boolean:strict"` | Allows `true`, `false`, `1`, `0`, `"1"`, `"0"`; with `strict`, only native `true`/`false`. |
| `declined` | — | `opt_out: "declined"` | Must be `no`, `off`, `0`, `"0"`, or `false` (case-insensitive for strings). |
| `declined_if` | `field,v1,...` | `ads: "declined_if:plan,pro"` | Must be declined when `field` matches any listed value. |

### String & format rules (38)

| Rule | Argument | Example | Description |
|---|---|---|---|
| `string` | — | `name: "string"` | Value must be a JavaScript `string`. |
| `alpha` | `ascii?` | `first_name: "alpha"` / `"alpha:ascii"` | Only letters (Unicode by default, or ASCII letters with `ascii`). |
| `alpha_dash` | `ascii?` | `sku: "alpha_dash"` / `"alpha_dash:ascii"` | Only letters, numbers, `-`, and `_` (Unicode by default, or ASCII with `ascii`). |
| `alpha_num` | `ascii?` | `coupon: "alpha_num"` / `"alpha_num:ascii"` | Only letters and numbers (Unicode by default, or ASCII with `ascii`). |
| `ascii` | — | `code: "ascii"` | Only 7-bit ASCII characters (`\x00`–`\x7F`). |
| `lowercase` | — | `handle: "lowercase"` | String must equal its lowercase form. |
| `uppercase` | — | `country: "uppercase"` | String must equal its uppercase form. |
| `no_whitespace` | — | `username: "no_whitespace"` | Must not contain any whitespace characters. |
| `starts_with` | `v1,v2,...` | `phone: "starts_with:+1,+44"` | Must start with at least one of the listed prefixes. |
| `doesnt_start_with` | `v1,v2,...` | `username: "doesnt_start_with:admin,root"` | Must not start with any listed prefix. |
| `ends_with` | `v1,v2,...` | `email: "ends_with:@company.com"` | Must end with at least one of the listed suffixes. |
| `doesnt_end_with` | `v1,v2,...` | `file: "doesnt_end_with:.exe,.bat"` | Must not end with any listed suffix. |
| `regex` | `/pattern/flags` | `code: "regex:/^[A-Z]{3}-\\d{2}$/"` | Must match the given regular expression. |
| `not_regex` | `/pattern/flags` | `name: "not_regex:/[0-9]/"` | Must **not** match the given regular expression. |
| `confirmed` | `field?` | `password: "confirmed"` / `"confirmed:pass_confirm"` | Must equal `<field>_confirmation` (or the specified `field`). |
| `email` | — | `email: "email"` | Must match a basic ASCII email regex (`user@domain.tld`). For IDN/Unicode addresses, add a custom `extend` rule. |
| `url` | `protocol1,...?` | `site: "url:http,https"` | Valid URL parsed by `new URL()`. Optional args restrict allowed protocols. |
| `active_url` | — | `site: "active_url"` | Valid URL whose hostname contains a dot (`.`). |
| `safe_url` | — | `link: "safe_url"` | Valid URL using only `http:`, `https:`, or `mailto:` protocol. |
| `data_url` | — | `img: "data_url"` | Valid `data:<mime>[;params][;base64],...` URL. |
| `domain` | — | `host: "domain"` | Valid domain name (e.g. `example.com`, `sub.domain.co`). |
| `ip` | — | `addr: "ip"` | Valid IPv4 or IPv6 address. |
| `ipv4` | — | `addr: "ipv4"` | Valid IPv4 address (`0–255` octets). |
| `ipv6` | — | `addr: "ipv6"` | Valid IPv6 address. |
| `mac_address` | — | `mac: "mac_address"` | Valid colon-separated MAC address (`XX:XX:XX:XX:XX:XX`). |
| `json` | — | `meta: "json"` | Must be valid JSON (`JSON.parse` succeeds). |
| `jwt` | — | `token: "jwt"` | Must match 3 Base64URL dot-separated JWT segments. |
| `base64` | — | `blob: "base64"` | Valid Base64-encoded string with length divisible by 4. |
| `uuid` | `version?` | `id: "uuid"` / `"uuid:4"` | Valid UUID (v1–v8); optional arg enforces a specific version. |
| `ulid` | — | `id: "ulid"` | Valid 26-character Crockford Base32 ULID. |
| `slug` | — | `slug: "slug"` | Lowercase alphanumeric words separated by single hyphens (`my-post-1`). |
| `semver` | — | `version: "semver"` | Valid semantic version (supports optional prerelease and build metadata). |
| `phone` | — | `phone: "phone"` | 7–15 digits with optional leading `+` (ignores spaces, `-`, `(`, `)`, `.`). |
| `iban` | — | `iban: "iban"` | Valid IBAN format and mod-97 checksum (spaces stripped). |
| `credit_card` | — | `card: "credit_card"` | 13–19 digits passing the Luhn checksum (spaces and hyphens stripped). |
| `color` | — | `theme: "color"` | Valid hex (`#RGB`, `#RGBA`, `#RRGGBB`, `#RRGGBBAA`), `rgb()`, `rgba()`, `hsl()`, or `hsla()`. |
| `hex_color` | — | `accent: "hex_color"` | Valid `#RGB` or `#RRGGBB` hexadecimal color. |
| `strong_password` | `min?` | `password: "strong_password:8"` | At least `min` chars (default `8`) with lowercase, uppercase, digit, and non-alphanumeric, non-whitespace symbol. |

### Numbers, size & comparison rules (22)

| Rule | Argument | Example | Description |
|---|---|---|---|
| `numeric` | `strict?` | `amount: "numeric"` / `"numeric:strict"` | Number or numeric string; with `strict`, only native JS `number`. |
| `integer` | `strict?` | `qty: "integer"` / `"integer:strict"` | Integer or integer string; with `strict`, only native JS integer. |
| `decimal` | `min,max?` | `price: "decimal:2"` / `"decimal:1,3"` | Numeric value with exact or bounded decimal places. |
| `positive` | — | `amount: "positive"` | Numeric value strictly greater than `0`. |
| `negative` | — | `delta: "negative"` | Numeric value strictly less than `0`. |
| `even` | — | `count: "even"` | Integer divisible by `2`. |
| `odd` | — | `step: "odd"` | Integer not divisible by `2`. |
| `multiple_of` | `n` | `qty: "multiple_of:5"` | Numeric value evenly divisible by non-zero `n`. |
| `min` | `n` | `password: "min:8"` | Minimum file size (KB), array length, numeric value (for numbers, or strings paired with `numeric`/`integer`/`decimal`), string length, or object key count. |
| `max` | `n` | `bio: "max:255"` | Maximum file size (KB), array length, numeric value (for numbers, or strings paired with `numeric`/`integer`/`decimal`), string length, or object key count. |
| `between` | `min,max` | `age: "between:18,65"` | Value/length/size/key count must be between `min` and `max` inclusive. |
| `size` | `n` | `code: "size:6"` | Exact file size (KB, rounded), array length, numeric value (for numbers, or strings paired with `numeric`/`integer`/`decimal`), string length, or object key count. |
| `digits` | `n` | `pin: "digits:4"` | Exact count of `n` ASCII digits (negative signs fail). |
| `digits_between` | `min,max` | `zip: "digits_between:5,9"` | Digit count between `min` and `max` inclusive (negative signs fail). |
| `min_digits` | `n` | `phone_num: "min_digits:7"` | At least `n` ASCII digits (negative signs fail). |
| `max_digits` | `n` | `ext: "max_digits:4"` | At most `n` ASCII digits (negative signs fail). |
| `gt` | `field\|value` | `max_price: "gt:min_price"` | Greater than another field's value (or literal value) of the same type. |
| `gte` | `field\|value` | `end_num: "gte:start_num"` | Greater than or equal to another field's value (or literal value). |
| `lt` | `field\|value` | `discount: "lt:price"` | Less than another field's value (or literal value). |
| `lte` | `field\|value` | `min_price: "lte:max_price"` | Less than or equal to another field's value (or literal value). |
| `same` | `field` | `password_confirmation: "same:password"` | Strictly equal (`===`) to another field's value. |
| `different` | `field` | `new_email: "different:old_email"` | Strictly not equal (`!==`) to another field's value. |

### Date, time & age rules (10)

| Rule | Argument | Example | Description |
|---|---|---|---|
| `date` | — | `dob: "date"` | Valid date parsable by `new Date(value)`. |
| `date_format` | `format` | `start: "date_format:Y-m-d"` | Matches format tokens: `Y` (4-digit year), `m` (`01`–`12`), `d` (`01`–`31`), `H` (`00`–`23`), `i` (`00`–`59`), `s` (`00`–`59`). |
| `date_equals` | `date\|field` | `event: "date_equals:2026-01-01"` | Timestamp equals the given date literal or field value. |
| `after` | `date\|field` | `end_at: "after:start_at"` | Timestamp is strictly after the given date literal or field value. |
| `after_or_equal` | `date\|field` | `start_at: "after_or_equal:2026-01-01"` | Timestamp is after or equal to the given date literal or field value. |
| `before` | `date\|field` | `start_at: "before:end_at"` | Timestamp is strictly before the given date literal or field value. |
| `before_or_equal` | `date\|field` | `dob: "before_or_equal:2010-12-31"` | Timestamp is before or equal to the given date literal or field value. |
| `age_min` | `years` | `dob: "age_min:18"` | Computed age from date of birth must be at least `years`. |
| `age_max` | `years` | `dob: "age_max:65"` | Computed age from date of birth must not exceed `years`. |
| `timezone` | — | `tz: "timezone"` | Valid IANA timezone accepted by `Intl.DateTimeFormat`. |

### Arrays, objects & list rules (13)

| Rule | Argument | Example | Description |
|---|---|---|---|
| `array` | `key1,key2,...?` | `items: "array"` / `"array:id,name"` | Value must be an array or plain object; optional args restrict allowed keys on plain objects. |
| `list` | — | `tags: "list"` | Value must be a dense (non-sparse) array. |
| `in` | `v1,v2,...` | `currency: "in:USD,EUR,GBP,PKR"` | Value (as string) must match one of the listed options. |
| `not_in` | `v1,v2,...` | `role: "not_in:superadmin,root"` | Value (as string) must not match any listed option. |
| `in_array` | `other_field.*` | `role: "in_array:allowed_roles.*"` | Value (as string) must exist in the referenced array field. |
| `in_array_keys` | `k1,k2,...` | `config: "in_array_keys:host,port"` | Plain object must contain at least one of the listed keys. |
| `required_array_keys` | `k1,k2,...` | `user: "required_array_keys:id,email"` | Plain object must contain all listed own keys. |
| `contains` | `v1,v2,...` | `roles: "contains:read,write"` | Array must contain **all** listed values (compared as strings). |
| `doesnt_contain` | `v1,v2,...` | `roles: "doesnt_contain:banned"` | Array must contain **none** of the listed values (compared as strings). |
| `distinct` | `strict?,ignore_case?` | `tags.*: "distinct:ignore_case"` | Sibling array values must be unique; supports `strict` and `ignore_case`. |
| `unique_items` | `ignore_case?` | `tags: "unique_items:ignore_case"` | All elements in the array must be unique; supports `ignore_case`. |
| `min_keys` | `n` | `meta: "min_keys:1"` | Plain object must have at least `n` own keys. |
| `max_keys` | `n` | `meta: "max_keys:10"` | Plain object must have at most `n` own keys. |

### File & image rules (7)

| Rule | Argument | Example | Description |
|---|---|---|---|
| `file` | — | `doc: "file"` | Value must be a `File` instance. |
| `image` | `allow_svg?` | `avatar: "image"` / `"image:allow_svg"` | **Async.** `File` MIME must be `jpeg`, `png`, `bmp`, `gif`, `webp`, `avif`, `heic`, or `heif` (adds `svg+xml` with `allow_svg`). |
| `dimensions` | `min_width=...`, `max_width=...`, `min_height=...`, `max_height=...`, `width=...`, `height=...`, `ratio=...` | `banner: "dimensions:min_width=800,ratio=16/9"` | **Async (browser).** Checks image pixel dimensions and aspect ratio using `File` + `Image`. |
| `mimes` | `ext1,ext2,...` | `doc: "mimes:pdf,docx"` | `File` name extension (lowercased) must match one of the listed extensions. |
| `mimetypes` | `type1,type2,...` | `upload: "mimetypes:image/*,application/pdf"` | `File.type` must match one of the listed MIME types (supports `type/*` wildcards). |
| `extensions` | `ext1,ext2,...` | `archive: "extensions:zip,tar"` | `File` name extension (lowercased) must match one of the listed extensions. |
| `encoding` | `charset` | `text: "encoding:utf-8"` | Allows `File` objects and `utf-8`/`utf8` (or omitted); fails other encoding values. |

### Async & adapter rules (4)

Run with `validateAsync()` (calling async rules in `validateSync()` fails with an error message asking for `validateAsync()`). Custom adapter names placed in `adapters` (e.g. `adapters: { not_pwned }`) are also invoked automatically with `{ value, field, data, arg, rule }`.

| Rule | Argument | Adapter signature | Description |
|---|---|---|---|
| `unique` | `table,column` | `async ({ value, field, data, arg, rule }) => boolean` | **Requires `adapters.unique`.** Returns `true` when the value is unused. |
| `exists` | `table,column` | `async ({ value, field, data, arg, rule }) => boolean` | **Requires `adapters.exists`.** Returns `true` when the value exists in the target source. |
| `current_password` | — | `async ({ value, field, data, arg, rule }) => boolean` | **Requires `adapters.current_password`.** Returns `true` when `value` matches the user's current password. |
| `enum` | `v1,v2,...` | `async (value, args) => boolean` (optional) | Uses `adapters.enum` if provided; otherwise checks that `String(value)` is in the inline argument list. |

### Custom rules (`extend`)

Custom rules receive `{ value, field, data, arg }` and return `{ valid, meta? }`:

| Field | Type | Description |
|---|---|---|
| `valid` | `boolean` | Whether the value passed |
| `meta.customMessage` | `string` | Optional message that overrides defaults |

### Wildcard arrays

| Pattern | Meaning |
|---|---|
| `items.*.sku` | Applies the rule to every element's `sku` property |
| `:index` in messages | 0-based index of the failing element (`items.1.sku` → `1`) |
| `:position` in messages | 1-based position (`items.1.sku` → `2`) |

### Message keys

| Key format | Purpose |
|---|---|
| `"field.rule"` | Override a specific rule's message for a field |
| `"items.*.rule"` | Override messages for wildcard-expanded fields |
| `"field.rule"` on custom rules | Use `meta.customMessage` inside the rule function |

### Exception types

| Class | HTTP status | Where thrown |
|---|---|---|
| `ValidationException` | `422` | `FormRequest.validate()` when rules fail or unknown fields are rejected |
| `AuthorizationException` | `403` | `FormRequest.validate()` when `authorize()` returns `false` |

Both expose `status`, and `ValidationException` adds `toJSON()` → `{ message, errors }`.

## Error Handling Patterns

### Pattern 1 — Check `fails()` and inspect errors

```js
if (v.fails()) {
  console.log(v.errors().allByField());
}
```

### Pattern 2 — Try/catch a `FormRequest`

```js
try {
  const payload = new SignupRequest(body, { user }).validate();
  save(payload);
} catch (err) {
  if (err instanceof ValidationException) return res.status(422).json(err.toJSON());
  if (err instanceof AuthorizationException) return res.status(403).json({ message: err.message });
  throw err;
}
```

### Pattern 3 — First error per field

```js
const firstErrors = Object.fromEntries(
  Object.entries(v.errors().allByField()).map(([k, [msg]]) => [k, msg]),
);
```

### Pattern 4 — Flat list for toast notifications

```js
const flat = Object.values(v.errors().allByField()).flat();
toast(flat.join("\n"));
```

### Pattern 5 — Per-field helper

```js
const errorFor = (field) => v.errors().first(field) ?? "";
```

### Pattern 6 — Merge into an existing error bag

```js
const bag = req.errorBag ?? {};
Object.assign(bag, v.errors().allByField());
```

## Common Pitfalls & Anti-Patterns

| Pitfall | Why it hurts | Do this instead |
|---|---|---|
| Persisting raw `req.body` after validation | Skips `safe()` / `exclude_if` | Persist `v.safe().toObject()` or `validated` |
| Validating inside the controller repeatedly | Rules scattered, hard to test | Extract a `FormRequest` subclass |
| Trusting `errors().all()` field names for output | Field names may leak internal structure | Map to generic messages for clients |
| Using `required` on boolean `false` expecting fail | `required` allows `false` | Add a custom rule: `extend: { is_true: ({ value }) => ({ valid: value === true }) }` |
| `strong_password:8` only — no breach check | Weak passwords accepted | Add an HIBP adapter (see cookbook) |
| Calling `validateAsync()` without adapters | Async rules silently pass | Define adapters for `unique` / `exists` |
| Using `unique` in `validateSync()` | Skipped silently | Always call `validateAsync()` |
| Writing `unique` SQL by concatenating `value` | SQL injection risk | Parameterize in the adapter |
| Storing `password` in `validated()` | Leaks to logs | `.except(["password"])` on `safe()` |
| Message keys with typos (`emial.email`) | Never overridden | Add tests asserting every message key exists |
| `min:5` on `"42"` expecting numeric compare | String branch checks **length** (2 < 5 → fail) | Use a custom rule or coerce with `Number()` first |

## Comparison

Honest feature-by-feature comparison of **FieldCraft** against seven widely used JavaScript/TypeScript validation libraries: **Zod**, **Valibot**, **Yup**, **Joi**, **VineJS**, **Ajv**, and **validator.js**. This includes areas where competitors are stronger (static type inference, coercion, Standard Schema, JIT compilation, JSON Schema, recursive schemas, and ecosystem resolvers).

> **Legend:** `✅` built-in / first-class · `🟡` partial, requires extra code, or plugin-based · `❌` not built-in

### 1. Core Architecture, Footprint & Standards

| Feature | FieldCraft | Zod | Valibot | Yup | Joi | VineJS | Ajv | validator.js |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Zero runtime dependencies | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ |
| Bundle size (min + gzip, approx.) | **12.36 KB** (all 141 rules) | ~12–14 KB (v3) / ~4–6 KB (v4) | ~1–3 KB (tree-shaken) | ~20–30 KB | ~40+ KB (Node) | ~15–20 KB (Node) | ~35–45 KB | ~5–18 KB |
| Direct `<script>` CDN (UMD) | ✅ | 🟡 | 🟡 | 🟡 | ❌ | ❌ | 🟡 | ✅ |
| Browser + Node + Edge Workers (`globalThis` safe) | ✅ | ✅ | ✅ | ✅ | ❌ (Node-focused) | ❌ (Node-focused) | 🟡 (CSP/`eval` caveat) | ✅ |
| Validation style | Pipe strings / arrays | Chained builders | Modular functions | Chained builders | Chained builders | Chained builders | JSON Schema | String predicates |
| Built-in named rules / checks | **141** | ~45 | ~60+ | ~35 | ~60+ | ~65+ | JSON Schema + `ajv-formats` | ~70+ (strings only) |
| Standard Schema (`@standard-schema/spec`) | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| JIT / AOT schema compilation | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅✅ | ❌ |
| JSON Schema / OpenAPI import & export | ❌ | 🟡 (v4 / converter) | 🟡 (pkg) | ❌ | ❌ | ❌ | ✅✅ | ❌ |
| Official form-library resolvers (RHF / TanStack / Formik) | 🟡 (manual adapter) | ✅ | ✅ | ✅ | ✅ | ❌ | 🟡 | ❌ |

### 2. Type System, Schema Composition & Transforms

| Feature | FieldCraft | Zod | Valibot | Yup | Joi | VineJS | Ajv | validator.js |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Static TS inference from schema (`z.infer` / `InferOutput`) | 🟡 (`FormRequest<TIn, TOut>`) | ✅✅ | ✅✅ | ✅ | 🟡 | ✅ | 🟡 (`JSONSchemaType`) | ❌ |
| Runtime type coercion (`"42"` → `42`, `"true"` → `true`) | 🟡 (`prepareForValidation`) | ✅ (`z.coerce`) | ✅ (`pipe`/`transform`) | ✅ (`transform`) | ✅ (default convert) | ✅ | ✅ (`coerceTypes`) | ❌ |
| Default values & fallback `.catch()` | 🟡 | ✅ | ✅ | ✅ | ✅ | 🟡 | ✅ (`useDefaults`) | ❌ |
| Discriminated unions (`z.discriminatedUnion` / `vine.group`) | 🟡 (`required_if`/`exclude_if`) | ✅ | ✅ | 🟡 | 🟡 | ✅ | ✅ | ❌ |
| Recursive / lazy schemas (trees, comments) | ❌ | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ (`$ref`) | ❌ |
| Schema algebra (`.pick`, `.omit`, `.partial`, `.extend`, `.merge`) | 🟡 (object spread) | ✅ | ✅ | ✅ | ✅ | 🟡 | 🟡 | ❌ |
| Non-JSON JS types (`Map`, `Set`, `BigInt`, `Symbol`, `Tuple`) | ❌ | ✅ | ✅ | 🟡 | 🟡 | ❌ | ❌ | ❌ |
| Built-in / official i18n locale packs | 🟡 (custom `messages` map) | ✅ (v4) | ✅ (`@valibot/i18n`) | 🟡 | 🟡 | ✅ (messages provider) | 🟡 (`ajv-i18n`) | ❌ |
| Post-validation shaping / transform hooks | ✅ (`passedValidation`) | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |

### 3. Built-in String, Format, Date, Number & File Rules

| Feature | FieldCraft | Zod | Valibot | Yup | Joi | VineJS | Ajv | validator.js |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `email`, `url`, `ip` / `ipv4` / `ipv6`, `uuid` | ✅ | ✅ | ✅ | 🟡 (`email`/`url`) | ✅ | ✅ | 🟡 (`ajv-formats`) | ✅ |
| `safe_url` (blocks `javascript:`/`data:`), `data_url`, `active_url` | ✅ | ❌ | ❌ | ❌ | 🟡 (`uri` scheme) | 🟡 (`activeUrl`) | ❌ | 🟡 (partial) |
| `iban` (mod-97 checksum) | ✅ | ❌ | ❌ | ❌ | ❌ | 🟡 (via rule) | ❌ | ✅ |
| `credit_card` (Luhn checksum) | ✅ | ❌ | ✅ (`creditCard`) | ❌ | ✅ (`creditCard`) | ✅ (`creditCard`) | ❌ | ✅ |
| `phone` (international digit check) | ✅ | ❌ | ❌ | ❌ | ❌ | 🟡 (`mobile`) | ❌ | ✅ (`isMobilePhone`) |
| `strong_password` & `confirmed` (`*_confirmation`) | ✅ | ❌ | ❌ | ❌ | ❌ | 🟡 (`confirmed`) | ❌ | 🟡 (`isStrongPassword`) |
| `semver`, `jwt`, `ulid`, `slug`, `base64`, `json`, `mac_address`, `domain` | ✅ (all) | 🟡 (partial) | 🟡 (partial) | 🟡 (partial) | 🟡 (partial) | 🟡 (partial) | 🟡 (partial) | 🟡 (partial) |
| `color` (hex/rgb/rgba/hsl/hsla) & `hex_color` | ✅ | ❌ | ✅ (`hexColor`) | ❌ | ❌ | 🟡 (`hexCode`) | ❌ | 🟡 (`isHexColor`) |
| `alpha`, `alpha_dash`, `alpha_num` (Unicode + `:ascii`), `ascii`, `lowercase`, `uppercase`, `no_whitespace` | ✅ (all) | 🟡 (partial) | 🟡 (partial) | 🟡 (case) | 🟡 (`alphanum`/`case`) | 🟡 (partial) | ❌ | 🟡 (partial) |
| `date`, `date_format` (`Y-m-d H:i:s`), `after`, `after_or_equal`, `before`, `before_or_equal`, `date_equals` | ✅ (all) | 🟡 (basic date) | 🟡 (basic date) | 🟡 (`min`/`max`) | 🟡 (`min`/`max`/`greater`/`less`) | ✅ (`date`) | 🟡 (`ajv-formats`) | 🟡 (partial) |
| `age_min`, `age_max` & IANA `timezone` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `decimal`, `digits`, `digits_between`, `min_digits`, `max_digits`, `even`, `odd`, `multiple_of`, `positive`, `negative` | ✅ (all) | 🟡 (`multipleOf`/`positive`) | 🟡 (`multipleOf`) | 🟡 (`positive`/`negative`) | 🟡 (`multiple`/`precision`) | 🟡 (`decimal`/`positive`/`negative`) | 🟡 (`multipleOf`) | 🟡 (partial) |
| Browser `File` / `Image` (`file`, `image`, `image:allow_svg`, `mimes`, `mimetypes`, `extensions`, `dimensions`) | ✅ (all) | 🟡 (`z.file()` in v4) | 🟡 (`file`/`mimeType`) | ❌ | ❌ | 🟡 (`file`) | ❌ | ❌ |

### 4. Conditional, Relational, Presence & Wildcard Rules

| Feature | FieldCraft | Zod | Valibot | Yup | Joi | VineJS | Ajv | validator.js |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `required_if`, `required_unless`, `required_if_accepted` / `declined` | ✅ | ❌ | ❌ | 🟡 (`when`) | 🟡 (`when`) | 🟡 (`requiredIfExists`/etc.) | 🟡 (`if`/`then`) | ❌ |
| `required_with`, `required_with_all`, `required_without`, `required_without_all`, `required_without_any` | ✅ (all) | ❌ | ❌ | 🟡 (`when`) | 🟡 (`with`/`without`) | 🟡 | 🟡 (`dependentRequired`) | ❌ |
| `present` + 6 conditional `present_*` & `filled` | ✅ | ❌ | ❌ | ❌ | 🟡 (`presence`) | ❌ | ❌ | ❌ |
| `missing` + 6 conditional `missing_*` | ✅ | ❌ | ❌ | ❌ | 🟡 (`forbidden`) | ❌ | 🟡 (`not`/`required`) | ❌ |
| `prohibited`, `prohibited_if`, `prohibited_unless`, `prohibited_if_accepted`/`declined`, `prohibits` | ✅ (all) | ❌ | ❌ | ❌ | 🟡 (`forbidden`) | ❌ | 🟡 (`not`) | ❌ |
| `exclude` + 6 conditional `exclude_*` (auto-strips from validated output) | ✅ | ❌ | ❌ | 🟡 (`strip`) | 🟡 (`strip`) | ❌ | ❌ | ❌ |
| Cross-field comparisons (`same`, `different`, `gt`, `gte`, `lt`, `lte`) | ✅ (all) | 🟡 (`.refine`) | 🟡 (`.check`) | 🟡 (`ref`) | ✅ (`ref`) | 🟡 (`sameAs`/`notSameAs`) | ❌ | ❌ |
| Composite `any_of` inline rule groups (`any_of:email;phone`) | ✅ | ✅ (`union`) | ✅ (`union`) | ❌ | ✅ (`alternatives`) | ✅ (`union`) | ✅ (`anyOf`) | ❌ |
| Wildcard dot-paths (`items.*.sku`) with `:index` / `:position` messages | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Array/object helpers (`distinct`, `unique_items`, `contains`, `doesnt_contain`, `in_array`, `in_array_keys`, `required_array_keys`, `min_keys`, `max_keys`, `list`) | ✅ (all) | 🟡 (custom) | 🟡 (custom) | 🟡 (custom) | 🟡 (`unique`) | 🟡 (`distinct`) | 🟡 (`uniqueItems`/`contains`) | ❌ |
| Flow control (`bail`, `sometimes`, `nullable`, `stopOnFirstFailure`) | ✅ | 🟡 | 🟡 | 🟡 (`abortEarly`) | 🟡 (`abortEarly`) | 🟡 (`bail`) | 🟡 | ❌ |

### 5. Request Lifecycle, HTTP Errors & Async Validation

| Feature | FieldCraft | Zod | Valibot | Yup | Joi | VineJS | Ajv | validator.js |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `FormRequest` lifecycle class (`authorize` → `prepareForValidation` → `rules` → `passedValidation`) | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Built-in HTTP `422` (`ValidationException.toJSON()`) & `403` (`AuthorizationException`) | ✅ | ❌ | ❌ | ❌ | ❌ | 🟡 (422 reporter) | ❌ | ❌ |
| Chainable validated payload builder (`safe().only().except().merge().toObject()`) | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Pluggable async adapters (`unique`, `exists`, `current_password`, custom names) | ✅ | 🟡 (inline `.refine`) | 🟡 (inline `.checkAsync`) | 🟡 (inline `.test`) | 🟡 (`.external`) | 🟡 (custom rule) | 🟡 (`$async`) | ❌ |
| Message templates (`:attribute`, `:other`, `:min`, `:max`, `:values`, `:position`) + attribute/value maps | ✅ | 🟡 (`errorMap`) | 🟡 (`message`) | 🟡 (locale templates) | 🟡 (templates) | 🟡 (messages provider) | 🟡 (`ajv-errors`) | ❌ |
| Cross-field `after` hooks & `failOnUnknownFields` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ (`additionalProperties`) | ❌ |
| Prototype-pollution safe cloning & path setting | ✅ | ✅ | ✅ | 🟡 | ✅ | ✅ | ✅ | N/A |

### Real-World Side-by-Side Example

Scenario: validate a checkout payload with conditional `card_number` vs `iban` (stripping the unused one), Luhn credit card check, IBAN mod-97 check, and wildcard `items.*.sku` uniqueness with a 1-based row number in the error message.

**FieldCraft:**

```js
const v = FieldCraft.make({
  data: payload,
  rules: {
    payment_method: "required|in:card,bank_transfer",
    card_number: "exclude_if:payment_method,bank_transfer|required_if:payment_method,card|credit_card",
    iban: "exclude_if:payment_method,card|required_if:payment_method,bank_transfer|iban",
    items: "required|array|min:1",
    "items.*.sku": "required|alpha_dash|distinct:ignore_case",
  },
  messages: {
    "items.*.sku.distinct": "Row #:position SKU duplicates another item.",
  },
});
// Unused card_number or iban is excluded automatically from v.safe().toObject()
```

**Zod (requires manual Luhn, IBAN, duplicate scan, and exclusion in `.superRefine` / `.transform`):**

```ts
const CheckoutSchema = z.object({
  payment_method: z.enum(["card", "bank_transfer"]),
  card_number: z.string().optional(),
  iban: z.string().optional(),
  items: z.array(z.object({ sku: z.string().regex(/^[A-Za-z0-9_-]+$/) })).min(1),
}).superRefine((data, ctx) => {
  if (data.payment_method === "card" && (!data.card_number || !passesLuhn(data.card_number))) {
    ctx.addIssue({ code: "custom", path: ["card_number"], message: "Invalid card number." });
  }
  if (data.payment_method === "bank_transfer" && (!data.iban || !passesIban(data.iban))) {
    ctx.addIssue({ code: "custom", path: ["iban"], message: "Invalid IBAN." });
  }
  const seen = new Map<string, number>();
  data.items.forEach((it, i) => {
    const key = it.sku.toLowerCase();
    if (seen.has(key)) {
      ctx.addIssue({ code: "custom", path: ["items", i, "sku"], message: `Row #${i + 1} SKU duplicates another item.` });
    }
    seen.set(key, i);
  });
}).transform((data) =>
  data.payment_method === "card" ? { ...data, iban: undefined } : { ...data, card_number: undefined }
);
```

**Yup (uses `.when()` and `.strip()`, still needs custom Luhn, IBAN, and duplicate `.test()`):**

```js
const checkoutSchema = yup.object({
  payment_method: yup.string().oneOf(["card", "bank_transfer"]).required(),
  card_number: yup.string().when("payment_method", {
    is: "card",
    then: (s) => s.required().test("luhn", "Invalid card number.", (v) => passesLuhn(v)),
    otherwise: (s) => s.strip(),
  }),
  iban: yup.string().when("payment_method", {
    is: "bank_transfer",
    then: (s) => s.required().test("iban", "Invalid IBAN.", (v) => passesIban(v)),
    otherwise: (s) => s.strip(),
  }),
  items: yup.array()
    .of(yup.object({ sku: yup.string().matches(/^[A-Za-z0-9_-]+$/).required() }))
    .min(1)
    .test("distinct-sku", "Duplicate SKU found.", (items = []) => {
      const skus = items.map((i) => i.sku?.toLowerCase());
      return new Set(skus).size === skus.length;
    }),
});
```

### One-line verdicts

- **FieldCraft** — best when you want **141 built-in form/API rules**, pipe-string syntax, conditional `required_*`/`exclude_*`, wildcard `:position` errors, `FormRequest` lifecycle, and HTTP `422`/`403` exceptions with zero dependencies in Node, browsers, CDN, and Workers.
- **Zod** — best for **TypeScript-first apps** where the schema *is* the static type (`z.infer`), with Standard Schema and strong ecosystem adoption.
- **Valibot** — best when **minimal tree-shaken bundle size (~1–3 KB)** matters most alongside strong TS inference and modular imports.
- **Yup** — best for **legacy/form-heavy JS apps** already built around Yup transforms, `.when()`, and Formik/RHF resolvers.
- **Joi** — best for **Node.js server APIs** that want mature chained schemas, built-in coercion, and rich object-key rules.
- **VineJS** — best for **Node.js backend throughput** (AdonisJS ecosystem) with JIT-compiled schemas and TS inference.
- **Ajv** — best when **strict JSON Schema / OpenAPI compliance** or peak compiled validation speed is required.
- **validator.js** — best for **isolated, one-off string predicates** (`isEmail`, `isIBAN`) without form or request orchestration.

## Migration Matrix

A field-by-field translation between FieldCraft and validator.js / Zod / Yup.

### Legend

| Symbol | Meaning |
|---|---|
| ✅ | Native, first-class support |
| 🟡 | Possible but requires a helper / adapter / `extend` |
| ❌ | Not supported — use an alternative approach |

### Core concept mapping

| Concept | FieldCraft | validator.js | Zod | Yup |
|---|---|---|---|---|
| Schema / rule definition | `rules` object (pipe strings) | individual calls | `z.object({…})` | `yup.object({…})` |
| Request wrapper | `FormRequest` | — | function + `parse` | function + `validate` |
| Validation entry point | `FieldCraft.make({…})` | `isEmail(v)` | `schema.parse(data)` | `schema.validate(data)` |
| Non-throwing check | `passes()` / `fails()` | `validator.isX(v)` | `schema.safeParse(data)` | `schema.isValid(data)` |
| Async validation | `validateAsync()` | ❌ | `.parseAsync()` | `.validate()` (async) |
| Error accessor | `errors().allByField()` | manual | `result.error.issues` | `err.errors` |
| Error → HTTP 422 | `ValidationException` + `toJSON()` | manual | manual | manual |
| Authorization | `authorize()` → 403 | — | — | — |
| Validated output | `safe().toObject()` / `validated()` | `result.data` | `result.data` | `result` |
| Post-validation shaping | `passedValidation()` | — | `.transform()` | `.transform()` |
| Wildcard array rules | `"items.*.sku"` | — | `z.array(skuSchema)` | `array().of(skuSchema)` |
| Custom rule | `extend: { name: fn }` | compose helpers | `.refine(fn)` | `.test(name, msg, fn)` |
| Cross-field rule | `after: [fn]` | — | `.superRefine((val, ctx) => …)` | `when` / `.test` |
| Async DB check | `adapters: { unique: fn }` | ❌ | `.refine(async …)` | `.test(async …)` |

### Rule-by-rule mapping

#### Presence & type rules

| FieldCraft | validator.js | Zod | Yup |
|---|---|---|---|
| `required` | `!isEmpty(v)` | `z.string().min(1)` or `z.any().refine(Boolean)` | `yup.mixed().required()` |
| `nullable` | — | `.nullable()` / `.optional()` | `.nullable()` / `.notRequired()` |
| `string` | `typeof v === "string"` | `z.string()` | `yup.string()` |
| `numeric` | `isNumeric(v)` | `z.coerce.number()` | `yup.number()` |
| `integer` | `isInt(v)` | `z.number().int()` | `yup.number().integer()` |
| `array` | `Array.isArray(v)` | `z.array(...)` | `yup.array()` |

#### Format rules

| FieldCraft | validator.js | Zod | Yup |
|---|---|---|---|
| `email` | `isEmail(v)` | `z.string().email()` (v3) / `z.email()` (v4) | `yup.string().email()` |
| `iban` | `isIBAN(v)` | `z.string().regex(/^[A-Z]{2}\d{2}…/)` | `yup.string().matches(IBAN_RE)` |
| `alpha_dash` | `isAlphanumeric(v, "en-US", { ignore: "-_" })` | `z.string().regex(/^[\w-]+$/)` | `yup.string().matches(/^[\w-]+$/)` |
| `alpha_num` | `isAlphanumeric(v)` | `z.string().regex(/^[A-Za-z0-9]+$/)` | `yup.string().matches(/^[A-Za-z0-9]+$/)` |
| `digits:n` | `isLength(v,{min:n,max:n}) && isNumeric(v)` | `z.string().length(n).regex(/^\d+$/)` | `yup.string().length(n).matches(/^\d+$/)` |
| `strong_password:n` | 🟡 compose helpers | 🟡 `.regex(...)` × 4 | 🟡 `.matches(...)` × 4 |

#### Length & range rules

| FieldCraft | validator.js | Zod | Yup |
|---|---|---|---|
| `min:n` (string) | `isLength(v,{min:n})` | `.min(n)` | `.min(n)` |
| `max:n` (string) | `isLength(v,{max:n})` | `.max(n)` | `.max(n)` |
| `min:n` (number) | `isFloat(v,{min:n})` | `.gte(n)` | `.min(n)` |
| `max:n` (number) | `isFloat(v,{max:n})` | `.lte(n)` | `.max(n)` |
| `positive` | `isFloat(v,{gt:0})` | `.positive()` | `.positive()` |
| `in:a,b,c` | `isIn(v,[…])` | `z.enum([…])` | `yup.string().oneOf([…])` |

#### Conditional & relational

| FieldCraft | validator.js | Zod | Yup |
|---|---|---|---|
| `required_if:f,v` | ❌ | `.refine(val,ctx)` on parent object | `.when("f", { is: v, then: s => s.required() })` |
| `exclude_if:f,v` | ❌ | `.transform()` / conditional object | `.when("f", { is: v, then: s => s.strip() })` |
| `same:field` | ❌ | `.refine((val, ctx) => val === ctx.parent.field)` | `.oneOf([yup.ref("field")])` |
| `any_of:a;b` | ❌ | `z.union([aSchema, bSchema])` | `yup.mixed().test(...)` |
| `after:[fn]` | ❌ | `.superRefine((val, ctx) => …)` | `.test(name, msg, fn)` |
| `unique:users,email` | ❌ | `.refine(async …)` | `.test(name, msg, async fn)` |
| `exists:users,id` | ❌ | `.refine(async …)` | `.test(name, msg, async fn)` |
| `current_password` | ❌ | `.refine(async …)` | `.test(async …)` |

### Schema-to-`FormRequest` translation examples

#### 1. Zod → FieldCraft

**Before (Zod):**

```ts
const SignupSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email().toLowerCase(),
  password: z.string().min(8),
  password_confirmation: z.string(),
}).refine((d) => d.password === d.password_confirmation, {
  message: "Passwords must match.",
  path: ["password_confirmation"],
});
```

**After (FieldCraft):**

```ts
class SignupRequest extends FormRequest<SignupInput, SignupValidated> {
  failOnUnknownFields = true;

  prepareForValidation(): void {
    this.merge({ email: String(this.input("email", "")).trim().toLowerCase() });
  }

  rules(): RuleSet<SignupInput> {
    return {
      name: "required|string|min:2|max:80",
      email: "required|email",
      password: "required|strong_password:8",
      password_confirmation: "required|same:password",
    };
  }
}

try {
  const validated = new SignupRequest(body).validate();
} catch (err) {
  if (err instanceof ValidationException) {
    return res.status(422).json(err.toJSON());
  }
  throw err;
}
```

| Zod construct | FieldCraft equivalent |
|---|---|
| `z.object({…})` | `rules()` map |
| `.min(2).max(80)` | `min:2\|max:80` |
| `.email().toLowerCase()` | `email` + `prepareForValidation` merge |
| `.refine(match, { path })` | `same:password` (single field) or `after` (cross-field) |
| `.parse(body)` | `new Request(body).validate()` |
| `ZodError` | `ValidationException` with `.status = 422` |

#### 2. Yup → FieldCraft

**Before (Yup):**

```ts
const invoiceSchema = yup.object({
  currency: yup.string().oneOf(["USD", "EUR", "GBP", "PKR"]).required(),
  amount: yup.number().positive().required(),
  iban: yup.string().matches(IBAN_RE).notRequired(),
  payment_method: yup.string().required(),
  card_last4: yup.string().length(4).when("payment_method", {
    is: (m: string) => m !== "bank_transfer",
    then: (s) => s.required(),
    otherwise: (s) => s.strip(true),
  }),
});
```

**After (FieldCraft):**

```js
const v = FieldCraft.make({
  data: req.body,
  rules: {
    currency: "required|in:USD,EUR,GBP,PKR",
    amount: "required|numeric|positive",
    iban: "nullable|iban",
    payment_method: "required|in:card,bank_transfer",
    card_last4: "exclude_if:payment_method,bank_transfer|digits:4",
  },
});

if (v.fails()) return res.status(422).json(v.errors().allByField());
const safeInvoice = v.safe().except(["payment_method"]).toObject();
```

| Yup construct | FieldCraft equivalent |
|---|---|
| `.oneOf([…]).required()` | `required\|in:…` |
| `.positive()` | `positive` |
| `.matches(IBAN_RE).notRequired()` | `nullable\|iban` |
| `.when(…).strip(true)` | `exclude_if:payment_method,bank_transfer` (also short-circuits) |
| `.validate(data, { abortEarly: false })` | `validateSync()` (collects all fields; stops at first failing rule per field) |
| `ValidationError` | `ValidationException` |

#### 3. validator.js → FieldCraft

**Before (validator.js):**

```js
import validator from "validator";

function validateSignup(body) {
  const errors = {};
  if (!body.email || !validator.isEmail(body.email)) {
    errors.email = "Please enter a valid email.";
  }
  if (!body.password || !validator.isStrongPassword(body.password, { minLength: 8 })) {
    errors.password = "Password must be at least 8 characters with mixed cases and a symbol.";
  }
  return errors;
}
```

**After (FieldCraft):**

```js
const v = FieldCraft.make({
  data: body,
  rules: {
    email: "required|email",
    password: "required|strong_password:8",
  },
  messages: {
    "email.email": "Please enter a valid email.",
    "password.strong_password":
      "Password must be at least 8 characters with mixed cases and a symbol.",
  },
});
```

| validator.js helper | FieldCraft rule |
|---|---|
| `isEmail(v)` | `email` |
| `isStrongPassword(v, …)` | `strong_password:8` |
| `isIBAN(v)` | `iban` |
| `isAlphanumeric(v)` | `alpha_num` |
| `isLength(v, { min, max })` | `min:n\|max:n` |
| `isIn(v, […])` | `in:a,b,c` |
| `isNumeric(v)` | `numeric` |
| `isInt(v)` | `integer` |
| `isFloat(v, { gt: 0 })` | `positive` |
| Manual error object | `errors().allByField()` |
| — | `FormRequest` (full lifecycle) |
| — | `ValidationException` (422) |

### Behavior-parity checklist

| Behaviour | FieldCraft | Zod | Yup | validator.js |
|---|---|---|---|---|
| Fails fast per field | ✅ (first failing rule per field) | ✅ (per field) | ✅ (default) | N/A |
| Collects all errors at once | ✅ across fields | ✅ (`safeParse`) | ✅ (`abortEarly: false`) | N/A |
| Coerces `"42"` → `42` | ❌ | ✅ (`coerce`) | ✅ (`transform`) | ❌ |
| Trims whitespace automatically | ❌ (use `prepareForValidation`) | ❌ | ❌ | ❌ |
| Treats `" "` as empty `required` | ✅ | ❌ (needs `.trim()`) | ❌ | ❌ |
| Returns typed output | 🟡 (via `FormRequest<TInput, TValidated>`) | ✅ | ✅ | ❌ |
| Async runs after sync | ✅ | ✅ | ✅ | N/A |
| Non-throw check | ✅ `passes()` | ✅ `safeParse` | ✅ `isValid` | N/A |
| HTTP 422 built-in | ✅ | ❌ | ❌ | ❌ |
| HTTP 403 built-in | ✅ | ❌ | ❌ | ❌ |

## Performance & Bundle Size

Measured bundle sizes from `npm run build` (Node.js built-in `zlib`, zero dependencies):

```
dist/fieldcraft.js        79.84 KB  | gzip: 14.40 KB  | brotli: 12.21 KB
dist/fieldcraft.mjs       79.70 KB  | gzip: 14.36 KB  | brotli: 12.17 KB
dist/fieldcraft.min.js    57.15 KB  | gzip: 12.36 KB  | brotli: 10.84 KB
```

Bundle includes all **141 built-in rules**, `FormRequest`, `MessageBag`, `ValidatedInput`, wildcard expansion, async adapters, and default error messages.

## Browser Compatibility

| Browser | Version | Notes |
|---|---|---|
| Chrome | 90+ | full support |
| Firefox | 88+ | full support |
| Safari | 14+ | full support |
| Edge | 90+ | full support |
| iOS Safari | 14+ | full support |
| Android Chrome | 90+ | full support |
| Node.js | 16+ | ESM + CJS |
| Cloudflare Workers | ✅ | ESM |
| Deno | ✅ | ESM |

Older browsers: use a bundler with `esbuild --target=es2018`.

## TypeScript Utility Types

Exported from `fieldcraft` for authoring your own requests:

```ts
import { FormRequest } from "@richquill/fieldcraft";
import type {
  RuleSet,
  RuleString,
  ErrorMap,
  ValidationErrors,
  SafeBuilder,
  Validator,
  AsyncAdapter,
  AdapterContext,
  CustomRule,
  AfterHookContext,
  MakeOptions,
} from "@richquill/fieldcraft";

function requestFor<TInput, TValidated>(
  rules: RuleSet<TInput>,
): new (input: TInput) => FormRequest<TInput, TValidated> {
  return class extends FormRequest<TInput, TValidated> {
    rules() { return rules; }
  };
}
```

### Discriminated unions for role-based payloads

```ts
type Payload =
  | ({ role: "member"; email: string } & { name: string })
  | { role: "admin"; email: string; permissions: string[] };

const rules: RuleSet<Payload> = {
  email: "required|email",
  role: "required|in:member,admin",
  name: "required_if:role,member",
  permissions: "required_if:role,admin|array",
};
```

## End-to-End Project Structure

```
my-api/
├── src/
│   ├── requests/
│   │   ├── signup-request.ts
│   │   ├── login-request.ts
│   │   └── create-invoice-request.ts
│   ├── rules/
│   │   └── user-rules.ts
│   ├── middleware/
│   │   └── validate.ts
│   └── routes/
│       └── users.ts
├── tests/
│   ├── signup-request.test.ts
│   └── create-invoice-request.test.ts
├── package.json
└── tsconfig.json
```

### `src/requests/signup-request.ts`

```ts
import { FormRequest, type RuleSet } from "@richquill/fieldcraft";

export interface SignupInput {
  name: string;
  email: string;
  password: string;
  password_confirmation: string;
  role?: string;
}

export interface SignupValidated {
  name: string;
  email: string;
  password: string;
  role: "member" | "admin";
}

export class SignupRequest extends FormRequest<SignupInput, SignupValidated> {
  failOnUnknownFields = true;

  prepareForValidation(): void {
    this.merge({ email: String(this.input("email", "")).trim().toLowerCase() });
  }

  rules(): RuleSet<SignupInput> {
    return {
      name: "required|string|min:2",
      email: "required|email",
      password: "required|strong_password:8",
      password_confirmation: "required|same:password",
    };
  }

  passedValidation(): void {
    this.merge({
      role: (this.input("role") as SignupValidated["role"]) ?? "member",
    });
  }
}
```

### `src/middleware/validate.ts`

```ts
import {
  FormRequest,
  ValidationException,
  AuthorizationException,
} from "@richquill/fieldcraft";
import type { Request, Response, NextFunction } from "express";

export function validate<TInput, TValidated>(
  RequestClass: new (input: TInput, ctx?: Record<string, unknown>) => FormRequest<TInput, TValidated>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      (req as any).validated = new RequestClass(req.body, { user: (req as any).user }).validate();
      next();
    } catch (err) {
      if (err instanceof ValidationException) return res.status(422).json(err.toJSON());
      if (err instanceof AuthorizationException) return res.status(403).json({ message: err.message });
      next(err);
    }
  };
}
```

### `src/routes/users.ts`

```ts
import { Router } from "express";
import { SignupRequest } from "../requests/signup-request";
import { validate } from "../middleware/validate";

export const users = Router();

users.post("/users", validate(SignupRequest), (req, res) => {
  res.status(201).json({ user: (req as any).validated });
});
```

## Testing

FieldCraft uses Node's built-in test runner (`node --test`) with zero dev dependencies:

```bash
npm test
```

The suite in `test/fieldcraft.test.js` covers all 141 built-in rules, regression checks for runtime fixes, `FormRequest` lifecycle, async adapters, and multi-target bundles (CJS, standalone ESM, and minified UMD in both browser and Worker `globalThis` contexts).

## CI/CD & Publishing

### GitHub Actions (`.github/workflows/ci.yml`)

```yaml
name: CI
on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        node: [18, 20, 22]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: ${{ matrix.node }} }
      - run: npm ci
      - run: npm test
      - run: npm run build

  publish:
    needs: test
    if: startsWith(github.ref, 'refs/tags/v')
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          registry-url: https://registry.npmjs.org
      - run: npm ci
      - run: npm run build
      - run: npm publish --access public
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
```

### Publishing checklist

1. Bump version in `package.json`
2. Update `CHANGELOG.md`
3. `npm run build` (produces `dist/*`)
4. `npm pack --dry-run` to inspect tarball
5. `npm publish --access public`
6. Tag the release: `git tag vX.Y.Z && git push --tags`

### `package.json` essentials

```json
{
  "name": "@richquill/fieldcraft",
  "version": "1.2.0",
  "main": "./dist/fieldcraft.js",
  "module": "./dist/fieldcraft.mjs",
  "types": "./dist/fieldcraft.d.ts",
  "exports": {
    ".": {
      "import": "./dist/fieldcraft.mjs",
      "require": "./dist/fieldcraft.js",
      "types": "./dist/fieldcraft.d.ts"
    },
    "./min": "./dist/fieldcraft.min.js"
  },
  "files": ["dist", "src", "README.md", "LICENSE"],
  "scripts": {
    "build": "tsc && esbuild src/index.ts --bundle --minify --format=iife --global-name=FieldCraft --outfile=dist/fieldcraft.min.js",
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

## Security Notes

- **Never trust validated data blindly** — `safe()` returns a subset; still parameterize SQL.
- **`unique` / `exists` adapters** should use parameterized queries, not string concatenation.
- **Do not expose raw error messages** to end users in production — map them to localized, generic text.
- **`failOnUnknownFields`** should be enabled on API boundaries to reject unexpected fields.
- **`strong_password`** enforces complexity but doesn't check breach lists — integrate HaveIBeenPwned in `adapters` if needed.
- **`exclude_if`** removes fields from `validated()` but the original `data` still exists — don't persist `data`; persist `validated()`.
- **XSS**: FieldCraft does not escape output. Escape on render (React/Vue/DOM `textContent`).
- **Prototype pollution**: field names are read via plain property access; avoid accepting arbitrary `__proto__` keys in `rules`.
- **DoS via regex**: user-supplied values are only matched against the built-in regexes (no user regex compilation), so ReDoS is not exposed through the public API.
- **Logging**: strip `password` / `token` before logging `validated()`.

## FAQ

**Can I use it with Express, Fastify, Hono, Workers?**  
Yes — it's plain JS. Wrap it in a middleware; see [Recipes](#recipes).

**How are numbers coerced?**  
`numeric` and `integer` accept numeric strings like `"42"` and `"3.14"`, because form data arrives as strings. `min`/`max` on a **string** checks **length**, not numeric value — use a custom rule if you need value comparison.

**What does `required` consider empty?**  
`undefined`, `null`, `""`, whitespace-only strings, and `[]`. `0` and `false` are **not** empty. If you need a strict boolean `true`, add a custom `is_true` rule.

**Does `safe()` mutate the original data?**  
No — `safe()` returns a builder over a shallow copy. `merge()` returns a new builder and accepts any `Record<string, unknown>`.

**Are wildcard messages per-index?**  
Yes — `:index` (0-based) and `:position` (1-based) are interpolated in custom messages.

**Can I add rules at runtime?**  
Yes — pass `extend: { my_rule: ({ value, field, data, arg }) => ({ valid, meta }) }` to `make()`.

**What happens with unknown fields?**  
By default they pass through. Set `failOnUnknownFields = true` on a `FormRequest` to reject them with `ValidationException`.

**Does `validateAsync()` re-run sync rules?**  
Yes — it runs `validateSync()` first, then async adapters.

**Is there a Vue / Svelte / Solid adapter?**  
The library is framework-agnostic. The React recipe shows the pattern — the same shape works for any framework.

**How big is it?**  
~8 KB minified, ~3 KB gzipped. No dependencies.

**Is it tree-shakeable?**  
Yes — ESM build exports named functions (`make`, `FormRequest`, exceptions) for tree-shaking.

**Does it work in Deno / Bun?**  
Yes — import the ESM build: `import FieldCraft from "npm:@richquill/fieldcraft"`.

**Can I extend `FormRequest` with async rules?**  
Yes — override `validate()` in a subclass or add an async helper that calls `FieldCraft.make(...).validateAsync()`.

**How do I localize messages per request?**  
Pass `messages` with translated strings; keys are `"field.rule"`.

**How do I validate array indices individually?**  
Use wildcards — `"items.*.sku": "required"`. The failing field path is `"items.1.sku"` — parse index from the path for custom handling.

**Does `email` handle international addresses?**  
No — it uses a basic ASCII regex. For IDN/Unicode addresses, add a custom `extend` rule.

## API Surface

### Default export

`FieldCraft` (default) carries these properties so both `import FieldCraft, { FormRequest }` and `const { FormRequest } = FieldCraft` work:

| Property | What it is |
|---|---|
| `make(options)` | Validator factory |
| `FormRequest` | Request class |
| `ValidationException` | 422 exception |
| `AuthorizationException` | 403 exception |

### `FieldCraft.make<T>(options)`

| Option | Type | Required | Description |
|---|---|---|---|
| `data` | `Record<string, unknown>` | ✅ | Input to validate |
| `rules` | `RuleSet<T>` | ✅ | Field → pipe-delimited rules |
| `messages` | `Record<string, string>` | — | `"field.rule"` → custom message |
| `adapters` | `Record<string, AsyncAdapter>` | — | Functions for `unique`, `exists`, `current_password`, custom async rules |
| `extend` | `Record<string, CustomRule>` | — | Synchronous custom rules |
| `after` | `AfterHook \| AfterHook[]` | — | Post-validation cross-field checks |
| `context` | `Record<string, unknown>` | — | Free-form context (e.g. `user`) |

### `Validator<T>` methods

| Method | Returns | Description |
|---|---|---|
| `passes()` | `boolean` | Sync check — `true` when no errors |
| `fails()` | `boolean` | Inverse of `passes()` |
| `validateSync()` | `{ valid, validated, errors }` | Run sync rules and return validated subset (does not throw) |
| `validateAsync()` | `Promise<{ valid, validated, errors }>` | Sync rules **+** async adapters |
| `errors()` | `ValidationErrors` | Error accessor (`all`, `allByField`, `first`, `has`) |
| `safe()` | `SafeBuilder<T>` | `.only()`, `.except()`, `.merge()`, `.toObject()` |
| `validated()` | `Partial<T>` | Validated data currently held |

### `FormRequest<TInput, TValidated>`

| Method | Purpose |
|---|---|
| `authorize()` | Return `false` → throws `AuthorizationException` (403) |
| `prepareForValidation()` | Mutate input before rules run |
| `rules()` | Return the rule set |
| `passedValidation()` | Post-validation shaping |
| `validate()` | Runs the full lifecycle, returns `TValidated` |
| `input(key, fallback?)` | Read a field with fallback |
| `all()` | All current data |
| `merge({…})` | Merge into current data |
| `replace({…})` | Replace current data entirely |
| `failOnUnknownFields` (property) | When `true`, reject keys not present in `rules()` |

## Roadmap

- [ ] **v1.2** — `required_without`, `prohibited_if`, `date` / `before` / `after` rules
- [ ] **v1.2** — Regex cache for repeated validations (micro-optimisation)
- [ ] **v1.3** — Official Vue / Svelte bindings
- [ ] **v1.3** — `FieldCraft.defineSchema()` — a schema-object alternative to pipe strings
- [ ] **v1.4** — Browser `<form>` progressive-enhancement helper
- [ ] **v1.4** — `fieldcraft/locales` package with `en`, `ur`, `de`, `fr`, `es`
- [ ] **v2.0** — Optional runtime schema validation via `zod`-style objects
- [ ] **v2.0** — ESM-only build option

## Contributing

```bash
git clone https://github.com/richquill/fieldcraft
cd fieldcraft
npm install
npm test
npm run build
```

Guidelines:

1. One feature per PR.
2. Add tests for every new rule.
3. Update both `src/index.ts` and `README.md`'s Rules Reference.
4. Keep the runtime dependency-free.
5. Follow the existing code style.
6. Run `npm test` and `npm run build` before pushing.

### Commit conventions

- `feat: add before_date rule`
- `fix: correct :position interpolation for nested arrays`
- `docs: add Cloudflare Worker recipe`
- `refactor: extract wildcard expander`
- `test: cover async adapter retry`

## Changelog

### 1.2.0 — 2026-12-30

- Added canonical `src/fieldcraft.js` and zero-dependency `scripts/build.js` generating UMD (`dist/fieldcraft.js`), standalone native ESM (`dist/fieldcraft.mjs` with named `make` export), and minified UMD (`dist/fieldcraft.min.js`, 57.15 KB / 12.36 KB gzip)
- Fixed runtime bugs: wildcard `distinct` on object arrays (`members.*.email`), `:value`/`:values` placeholder collision + missing `meta.values`, `FormRequest.passedValidation()` `merge()`/`replace()` sync, chainable `ValidatedInput` `.only()`/`.except()` + `.toObject()`/`.toJSON()`, `File`/`Blob` preservation in `deepClone`, prototype-pollution guards, async `any_of`, whitespace-only `required`, non-whitespace `strong_password`, negative `digits*`, sparse-array `list`, numeric-string `min`/`max`/`size`, and `globalThis` UMD fallback
- Unified `{ value, field, data, arg, rule }` adapter context, automatic custom async adapters, `FormRequest.extend()`, and `valid` flag on `validateSync()` / `validateAsync()`
- Upgraded `dist/fieldcraft.d.ts` with full TypeScript generics and utility types
- Added zero-dependency `node --test` suite (`test/fieldcraft.test.js`) covering all 141 built-in rules, regressions, and multi-target bundles
- Documented all 141 built-in rules, expanded 8-library comparison, fixed CI `registry-url` & `.gitignore`, standardized framework-agnostic terminology across docs/metadata, and added standalone JS/HTML examples, multi-step wizards, interactive Form Builder, and All-141-Rules playground

### 1.1.1 — 2026-12-29

- Added `FormRequest<TInput, TValidated>` TypeScript generics
- Added `any_of` composite rule
- Added `exclude_if` rule (short-circuits remaining rules)
- Added `:index` / `:position` message interpolation
- Added `safe()` typed builder
- Added `failOnUnknownFields` enforcement
- Added `arg` to `extend` and `adapters` context
- Added `ValidationErrors.all()`, `.first()`, `.has()`
- Full TypeScript declarations in `dist/fieldcraft.d.ts`
- Expanded README with recipes, cookbook, migration matrix, and comparisons
- Audited README for Laravel wording and removed all references
- Standardized library terminology and descriptions across docs and package metadata
- Fixed adapter/custom-rule signature to unified `{ value, field, data, arg }`
- Documented `min`/`max` numeric-string behaviour and `email` ASCII-only limitation
- Documented `strong_password` symbol check excludes whitespace
- Documented `any_of` sub-rule argument support
- Wrapped top-level `await` examples in async IIFEs
- Clarified `FormRequest` lifecycle: `validateSync()` returns, `validate()` throws

### 1.0.0 — 2026-11-30

- Initial release
- Core rules: `required`, `nullable`, `string`, `email`, `numeric`, `integer`, `positive`, `array`, `digits`, `alpha_dash`, `alpha_num`, `iban`, `in`, `min`, `max`, `strong_password`, `same`
- `FormRequest` with `authorize`, `prepareForValidation`, `passedValidation`
- `ValidationException` (422), `AuthorizationException` (403)
- Async adapters: `unique`, `exists`, `current_password`
- Wildcard arrays
- Custom rules via `extend` and `after` hooks

## Credits & Sponsors

- Pipe-delimited rule syntax inspired by standard validator conventions
- Bundling with [esbuild](https://esbuild.github.io/)
- Types designed around [TypeScript's generic inference](https://www.typescriptlang.org/docs/handbook/2/generics.html)

**Sponsors**

FieldCraft is maintained by [RichQuill](https://richquill.com). Sponsor on [GitHub Sponsors](https://github.com/sponsors/richquill) to keep development going.

## License

MIT © RichQuill