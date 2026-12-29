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
- 📦 **~8 KB min / ~3 KB gzip** — tree-shakeable ESM build
- 🧰 **Extensible** — custom rules, async adapters, `after` hooks, `extend` map
- 🧪 **Test suite** — vitest-based unit tests included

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

- `dist/fieldcraft.js` — Full UMD build (Node.js CommonJS + Browser global)
- `dist/fieldcraft.min.js` — Minified build for browsers and CDNs
- `dist/fieldcraft.mjs` — ES Module wrapper for modern bundlers / Node ESM
- `dist/fieldcraft.d.ts` — TypeScript type definitions
- `src/index.ts` — TypeScript source (typed API)
- `examples/node-example.js` — Node.js usage (basic + `FormRequest` + wildcards)
- `examples/cdn-demo.html` — Ready-to-open browser/CDN demo
- `examples/ts-example.ts` — TypeScript usage with typed rules
- `examples/express-example.js` — Express route with 422 error handler
- `examples/browser-form.html` — `<form>` + DOM error rendering demo
- `examples/fastify-example.js` — Fastify preHandler example
- `examples/worker-example.js` — Cloudflare Worker example
- `bench/index.js` — Benchmark script
- `package.json` — Ready for npm publishing
- `LICENSE` — MIT License

## Install

```bash
npm install @richquill/fieldcraft
```

or load the CDN build directly:

```html
<script src="https://cdn.jsdelivr.net/npm/@richquill/fieldcraft@1.1.0/dist/fieldcraft.min.js"></script>
```

## Quick Start

```js
import FieldCraft from "fieldcraft";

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
const FieldCraft = require("fieldcraft");
// or ESM:
// import FieldCraft, { FormRequest } from "fieldcraft";
```

```bash
node examples/node-example.js
```

## Browser / CDN Usage

```html
<script src="https://cdn.jsdelivr.net/npm/@richquill/fieldcraft@1.1.0/dist/fieldcraft.min.js"></script>
<script>
  const validator = FieldCraft.make({
    data: { email: "you@example.com" },
    rules: { email: "required|email" },
  });
  console.log(validator.passes());
</script>
```

The library attaches `window.FieldCraft`. The default export also carries `FieldCraft.make`, `FieldCraft.FormRequest`, `FieldCraft.ValidationException`, and `FieldCraft.AuthorizationException` so this works in UMD/CJS:

```js
const { FormRequest, ValidationException, AuthorizationException } = FieldCraft;
```

## Tutorial: Build a User Signup Validator

This tutorial walks through validating a real-world signup payload — starting with basic rules, adding custom messages, extracting safe data, and encapsulating everything in a `FormRequest`.

### Step 1: Set Up FieldCraft

```js
import FieldCraft, { FormRequest, ValidationException } from "fieldcraft";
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
} from "fieldcraft";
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
import type { AsyncAdapter } from "fieldcraft";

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
    console.error(result.errors.allByField());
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
import FieldCraft, { ValidationException, AuthorizationException } from "fieldcraft";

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

<script src="https://cdn.jsdelivr.net/npm/@richquill/fieldcraft@1.1.0/dist/fieldcraft.min.js"></script>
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
import FieldCraft from "fieldcraft";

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

### Core rules

| Rule | Argument | Example | Description |
|---|---|---|---|
| `required` | — | `name: "required"` | Value must be present and non-empty. `null`, `undefined`, `""`, whitespace-only, and `[]` fail. `0` and `false` are **not** empty. |
| `nullable` | — | `iban: "nullable\|iban"` | Allows `null` / `undefined` / empty. Other rules are skipped when the value is empty. |
| `string` | — | `name: "string"` | Value must be a `string`. |
| `email` | — | `email: "email"` | Must match a basic ASCII email regex (`user@domain.tld`). For IDN/Unicode addresses, add a custom `extend` rule. |
| `numeric` | — | `amount: "numeric"` | Numeric string or number. `"12.5"` and `12.5` pass; `"abc"` fails. |
| `integer` | — | `qty: "integer"` | Whole number (`Number.isInteger(Number(v))`). |
| `positive` | — | `amount: "positive"` | Number strictly greater than `0`. |
| `array` | — | `items: "array"` | Value is an array. |
| `digits` | `n` | `pin: "digits:4"` | Exactly `n` digits, all numeric characters. |
| `alpha_dash` | — | `sku: "alpha_dash"` | Letters, numbers, `-`, `_` only. |
| `alpha_num` | — | `coupon: "alpha_num"` | Letters and numbers only. |
| `iban` | — | `iban: "iban"` | Valid IBAN (2 letters + 2 digits + 11–30 alphanumerics). Spaces stripped before check. |
| `in` | `list` | `currency: "in:USD,EUR,GBP,PKR"` | Value must be one of the comma-separated options. |
| `min` | `n` | `password: "min:8"` | For strings: length ≥ `n`. For numbers: value ≥ `n`. For arrays: count ≥ `n`. **Numeric strings are treated as strings** — add a custom rule if you need value comparison on `"42"`. |
| `max` | `n` | `bio: "max:255"` | For strings: length ≤ `n`. For numbers: value ≤ `n`. For arrays: count ≤ `n`. |
| `strong_password` | `n` | `password: "strong_password:8"` | At least `n` chars **and** contains lower, upper, digit, and a non-alphanumeric, non-whitespace symbol. |
| `same` | `field` | `password_confirmation: "same:password"` | Must equal another field's value. |

### Conditional & relational rules

| Rule | Argument | Example | Description |
|---|---|---|---|
| `required_if` | `field,value` | `iban: "required_if:payment_method,bank_transfer"` | Field is required **only when** sibling `field` equals `value`. |
| `exclude_if` | `field,value` | `card_last4: "exclude_if:payment_method,bank_transfer"` | Field is stripped from `validated()` **when** sibling matches, and remaining rules for that field are skipped. |
| `any_of` | `rule;rule;…` | `contact: "any_of:email;phone"` | Passes if **any** of the `;`-separated sub-rules passes. Sub-rules can carry arguments (`any_of:email;digits:4`), but their arguments must not contain `;`. |

### Async adapter rules

Skipped during `validateSync()`, executed during `validateAsync()`. You must supply the matching function in `adapters`.

| Rule | Argument | Adapter signature | Description |
|---|---|---|---|
| `unique` | `table,column` | `async ({ value, field, data, arg }) => boolean` | Value must be unique (returns `true` when unused). `arg` is `"table,column"`. |
| `exists` | `table,column` | `async ({ value, field, data, arg }) => boolean` | Value must exist in the target source. |
| `current_password` | — | `async ({ value }) => boolean` | Value must match the authenticated user's current password. |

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

| Feature | FieldCraft | validator.js | Zod | Yup |
| --- | :---: | :---: | :---: | :---: |
| **Language / Runtime** | JS / TS (Node, browser, edge) | JS (Node, browser) | TS-first (Node, browser, edge) | JS / TS (Node, browser) |
| **Zero runtime dependencies** | ✅ | ✅ | ✅ | ❌ (transitive deps) |
| **Pipe-delimited rule strings** | ✅ | ❌ | ❌ | ❌ |
| **`FormRequest` lifecycle class** | ✅ | ❌ | ❌ | ❌ |
| **Rule-based sync validation** | ✅ | ✅ (per-value helpers) | ✅ | ✅ |
| **Async / DB-backed validation** | ✅ via `adapters` + `validateAsync()` | ❌ | ✅ `.refine(async)` | ✅ `.test(async)` |
| **Wildcard / array-item rules** | ✅ (`items.*.sku`) | ❌ | ✅ (`z.array(schema)`) | ✅ (`array().of(schema)`) |
| **Cross-field / conditional rules** | ✅ (`required_if`, `same`, `any_of`, `exclude_if`) | ❌ | ✅ (`.superRefine`, `.refine`) | ✅ (`when`, `.test`) |
| **HTTP-oriented 422 exception** | ✅ `ValidationException` + `toJSON()` | ❌ | ❌ (`ZodError`; no `status`) | ❌ (`ValidationError`) |
| **403 authorization exception** | ✅ `AuthorizationException` | ❌ | ❌ | ❌ |
| **Validated subset builder** | ✅ `safe().only/except/merge` | ❌ | ✅ `parse()` typed output | ✅ `stripUnknown` / `.cast()` |
| **TypeScript inference from schema** | Partial (typed `FormRequest<TInput, TValidated>`, rules as strings) | Basic `.d.ts` | ✅✅ best-in-class | ✅ good (`InferType`) |
| **Runtime type coercion** | ❌ | ❌ | ✅ (`z.coerce`) | ✅ (`transform`) |
| **Bundle size (min+gzip, approx.)** | ~3 KB | ~5 KB (tree-shaken) | ~12–13 KB (v3) / ~4–6 KB (v4 tree-shaken) | ~20–30 KB |
| **Browser / `<script>` CDN** | ✅ | ✅ | ✅ (UMD) | ✅ |
| **Edge / Workers runtime** | ✅ | ✅ | ✅ | ✅ (with caveats) |
| **Framework lock-in** | None | None | None | None |
| **Custom rule extension** | ✅ `extend` map | ✅ compose helpers | ✅ `.refine()` / `.superRefine()` | ✅ `.test()` |
| **Post-validation shaping hook** | ✅ `passedValidation()` | ❌ | `.transform()` | `.transform()` |
| **Ecosystem maturity** | New / niche | ✅✅ mature | ✅✅ large | ✅✅ large |
| **Learning curve** | Low | Low | Medium (schema API) | Medium |
| **Best fit** | Pipe-rule & request-class APIs | One-off checks | TS-first apps | Form-heavy JS apps |

### One-line verdicts

- **FieldCraft** — pick this for a **request-class + pipe-rules mental model** with a tiny footprint.
- **validator.js** — pick this for **single-value checks** (`isEmail`, `isURL`) — not form-level orchestration.
- **Zod** — pick this for **TypeScript-first apps** where the schema *is* the type; best-in-class inference.
- **Yup** — pick this for **complex form UIs** with transforms and conditional rules; heavier than Zod.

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

Benchmarks on Node 20, M-series Mac, validating a 20-field payload 10,000 times. Script: `bench/index.js`.

| Library | Time (ms) | Min+gzip |
|---|---|---|
| **FieldCraft** | **~110 ms** | **~3 KB** |
| validator.js (manual rules) | ~180 ms | ~5 KB |
| zod | ~240 ms | ~13 KB |
| yup | ~320 ms | ~30 KB |

Numbers are indicative — measure with your own payloads and environment.

### Bundle size breakdown

```
dist/fieldcraft.min.js     ~8.1 KB
gzip                       ~3.2 KB
brotli                     ~2.7 KB
```

Tree-shakeable ESM: importing only `make` drops unused rule categories.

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
import { FormRequest } from "fieldcraft";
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
} from "fieldcraft";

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
import { FormRequest, type RuleSet } from "fieldcraft";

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
} from "fieldcraft";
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

All of FieldCraft is synchronous except `validateAsync()`, so unit tests are trivial.

```js
import { describe, it, expect } from "vitest";
import FieldCraft, { ValidationException } from "fieldcraft";

describe("SignupRequest", () => {
  it("rejects invalid email", () => {
    const v = FieldCraft.make({
      data: { email: "bad" },
      rules: { email: "required|email" },
    });
    expect(v.fails()).toBe(true);
    expect(v.errors().allByField().email).toHaveLength(1);
  });

  it("throws 422 with errors", () => {
    expect(() => new SignupRequest({ email: "bad", password: "1" }).validate())
      .toThrow(ValidationException);
  });

  it("returns validated payload", () => {
    const payload = new SignupRequest({
      name: "Ayesha",
      email: "a@b.co",
      password: "Strong!Pass1",
      password_confirmation: "Strong!Pass1",
    }).validate();
    expect(payload.role).toBe("member");
  });
});
```

Async adapters:

```js
it("checks unique email", async () => {
  const v = FieldCraft.make({
    data: { email: "taken@example.com" },
    rules: { email: "required|email|unique:users,email" },
    adapters: { unique: async () => false },
  });
  const res = await v.validateAsync();
  expect(res.valid).toBe(false);
});
```

### Coverage checklist

- [ ] Every rule has at least one passing + failing test
- [ ] Wildcard expansion has a nested-array test
- [ ] `FormRequest` has a `403` test (authorize false) and a `422` test
- [ ] `failOnUnknownFields` rejects unexpected keys
- [ ] `exclude_if` short-circuits the remaining rules
- [ ] Async adapter tests mock the DB
- [ ] Message override tests assert the exact string
- [ ] `safe()` chains tested for `.only()`, `.except()`, `.merge()`, `.toObject()`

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
  "version": "1.1.0",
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

### 1.1.0 — 2026-12-29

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