"use strict";

const FieldCraft = require("../dist/fieldcraft.js");

const makeFile = (content, name, type) => new File([content], name, { type });

const pngFile = () => makeFile("png-bytes", "avatar.png", "image/png");
const svgFile = () => makeFile("<svg/>", "icon.svg", "image/svg+xml");
const pdfFile = () => makeFile("pdf-bytes", "doc.pdf", "application/pdf");

// All 141 built-in rules organized into 10 categories.
// Each entry demonstrates a valid case and a failing (or effect) case.
const RULE_EXAMPLES = [
  // 1. Required (10)
  { cat: "Required", name: "required", rules: { a: "required" }, pass: { a: "hello" }, fail: { a: "   " } },
  { cat: "Required", name: "required_if", rules: { b: "required_if:a,yes" }, pass: { a: "yes", b: "ok" }, fail: { a: "yes" } },
  { cat: "Required", name: "required_if_accepted", rules: { b: "required_if_accepted:a" }, pass: { a: "yes", b: "sig" }, fail: { a: true } },
  { cat: "Required", name: "required_if_declined", rules: { b: "required_if_declined:a" }, pass: { a: "no", b: "reason" }, fail: { a: false } },
  { cat: "Required", name: "required_unless", rules: { b: "required_unless:a,skip" }, pass: { a: "skip" }, fail: { a: "go" } },
  { cat: "Required", name: "required_with", rules: { b: "required_with:a" }, pass: { a: "1", b: "2" }, fail: { a: "1" } },
  { cat: "Required", name: "required_with_all", rules: { c: "required_with_all:a,b" }, pass: { a: "1" }, fail: { a: "1", b: "2" } },
  { cat: "Required", name: "required_without", rules: { b: "required_without:a" }, pass: { a: "1" }, fail: {} },
  { cat: "Required", name: "required_without_all", rules: { c: "required_without_all:a,b" }, pass: { a: "1" }, fail: {} },
  { cat: "Required", name: "required_without_any", rules: { c: "required_without_any:a,b" }, pass: { a: "1", b: "2" }, fail: { a: "1" } },

  // 2. Presence & Prohibited (21)
  { cat: "Presence", name: "filled", rules: { a: "filled" }, pass: {}, fail: { a: "   " } },
  { cat: "Presence", name: "missing", rules: { a: "missing" }, pass: {}, fail: { a: 1 } },
  { cat: "Presence", name: "missing_if", rules: { b: "missing_if:a,yes" }, pass: { a: "yes" }, fail: { a: "yes", b: 1 } },
  { cat: "Presence", name: "missing_unless", rules: { b: "missing_unless:a,ok" }, pass: { a: "ok", b: 1 }, fail: { a: "no", b: 1 } },
  { cat: "Presence", name: "missing_with", rules: { b: "missing_with:a" }, pass: { a: "1" }, fail: { a: "1", b: "2" } },
  { cat: "Presence", name: "missing_with_all", rules: { c: "missing_with_all:a,b" }, pass: { a: "1", c: "3" }, fail: { a: "1", b: "2", c: "3" } },
  { cat: "Presence", name: "missing_without", rules: { b: "missing_without:a" }, pass: { a: "1", b: "2" }, fail: { b: "2" } },
  { cat: "Presence", name: "missing_without_all", rules: { c: "missing_without_all:a,b" }, pass: { a: "1", c: "3" }, fail: { c: "3" } },
  { cat: "Presence", name: "present", rules: { a: "present" }, pass: { a: null }, fail: {} },
  { cat: "Presence", name: "present_if", rules: { b: "present_if:a,yes" }, pass: { a: "yes", b: "" }, fail: { a: "yes" } },
  { cat: "Presence", name: "present_unless", rules: { b: "present_unless:a,skip" }, pass: { a: "skip" }, fail: { a: "go" } },
  { cat: "Presence", name: "present_with", rules: { b: "present_with:a" }, pass: { a: "1", b: "" }, fail: { a: "1" } },
  { cat: "Presence", name: "present_with_all", rules: { c: "present_with_all:a,b" }, pass: { a: "1" }, fail: { a: "1", b: "2" } },
  { cat: "Presence", name: "present_without", rules: { b: "present_without:a" }, pass: { a: "1" }, fail: {} },
  { cat: "Presence", name: "present_without_all", rules: { c: "present_without_all:a,b" }, pass: { a: "1" }, fail: {} },
  { cat: "Presence", name: "prohibited", rules: { a: "prohibited" }, pass: { a: "" }, fail: { a: "no" } },
  { cat: "Presence", name: "prohibited_if", rules: { b: "prohibited_if:a,free" }, pass: { a: "free" }, fail: { a: "free", b: 10 } },
  { cat: "Presence", name: "prohibited_if_accepted", rules: { b: "prohibited_if_accepted:a" }, pass: { a: "yes" }, fail: { a: "yes", b: "x" } },
  { cat: "Presence", name: "prohibited_if_declined", rules: { b: "prohibited_if_declined:a" }, pass: { a: "no" }, fail: { a: "no", b: "x" } },
  { cat: "Presence", name: "prohibited_unless", rules: { b: "prohibited_unless:a,pro" }, pass: { a: "pro", b: "x" }, fail: { a: "free", b: "x" } },
  { cat: "Presence", name: "prohibits", rules: { a: "prohibits:b" }, pass: { a: true }, fail: { a: true, b: 1 } },

  // 3. Flow & Exclusion (11)
  { cat: "Flow", name: "bail", rules: { a: "bail|required|email|min:5" }, pass: { a: "u@example.com" }, fail: { a: "" } },
  { cat: "Flow", name: "nullable", rules: { a: "nullable|email" }, pass: { a: null }, fail: { a: "bad" } },
  { cat: "Flow", name: "sometimes", rules: { a: "sometimes|min:3" }, pass: {}, fail: { a: "x" } },
  { cat: "Flow", name: "any_of", rules: { a: "any_of:email;phone" }, pass: { a: "+15551234567" }, fail: { a: "nope" } },
  { cat: "Flow", name: "exclude", mode: "exclude", rules: { a: "exclude|email" }, pass: { a: "ignored" } },
  { cat: "Flow", name: "exclude_if", mode: "exclude", rules: { a: "exclude_if:t,bank|iban" }, pass: { t: "bank", a: "ignored" } },
  { cat: "Flow", name: "exclude_unless", mode: "exclude", rules: { a: "exclude_unless:t,bank|iban" }, pass: { t: "card", a: "ignored" } },
  { cat: "Flow", name: "exclude_with", mode: "exclude", rules: { a: "exclude_with:b|email" }, pass: { b: "1", a: "ignored" } },
  { cat: "Flow", name: "exclude_with_all", mode: "exclude", rules: { a: "exclude_with_all:b,c|email" }, pass: { b: "1", c: "2", a: "ignored" } },
  { cat: "Flow", name: "exclude_without", mode: "exclude", rules: { a: "exclude_without:b|email" }, pass: { a: "ignored" } },
  { cat: "Flow", name: "exclude_without_all", mode: "exclude", rules: { a: "exclude_without_all:b,c|email" }, pass: { b: "1", a: "ignored" } },

  // 4. Boolean (5)
  { cat: "Boolean", name: "accepted", rules: { a: "accepted" }, pass: { a: "yes" }, fail: { a: "no" } },
  { cat: "Boolean", name: "accepted_if", rules: { b: "accepted_if:a,dev" }, pass: { a: "dev", b: true }, fail: { a: "dev", b: false } },
  { cat: "Boolean", name: "boolean", rules: { a: "boolean" }, pass: { a: "1" }, fail: { a: "maybe" } },
  { cat: "Boolean", name: "declined", rules: { a: "declined" }, pass: { a: "off" }, fail: { a: "on" } },
  { cat: "Boolean", name: "declined_if", rules: { b: "declined_if:a,pro" }, pass: { a: "pro", b: false }, fail: { a: "pro", b: true } },

  // 5. String & Format (38)
  { cat: "String", name: "string", rules: { a: "string" }, pass: { a: "text" }, fail: { a: 123 } },
  { cat: "String", name: "alpha", rules: { a: "alpha:ascii" }, pass: { a: "Hello" }, fail: { a: "Hello1" } },
  { cat: "String", name: "alpha_dash", rules: { a: "alpha_dash:ascii" }, pass: { a: "my_slug-1" }, fail: { a: "my slug" } },
  { cat: "String", name: "alpha_num", rules: { a: "alpha_num:ascii" }, pass: { a: "abc123" }, fail: { a: "abc-123" } },
  { cat: "String", name: "ascii", rules: { a: "ascii" }, pass: { a: "hello!" }, fail: { a: "héllo" } },
  { cat: "String", name: "lowercase", rules: { a: "lowercase" }, pass: { a: "hello" }, fail: { a: "Hello" } },
  { cat: "String", name: "uppercase", rules: { a: "uppercase" }, pass: { a: "HELLO" }, fail: { a: "Hello" } },
  { cat: "String", name: "no_whitespace", rules: { a: "no_whitespace" }, pass: { a: "nospace" }, fail: { a: "has space" } },
  { cat: "String", name: "starts_with", rules: { a: "starts_with:+1,+44" }, pass: { a: "+1555123" }, fail: { a: "+92300" } },
  { cat: "String", name: "doesnt_start_with", rules: { a: "doesnt_start_with:admin,root" }, pass: { a: "ayesha" }, fail: { a: "admin1" } },
  { cat: "String", name: "ends_with", rules: { a: "ends_with:@co.com" }, pass: { a: "u@co.com" }, fail: { a: "u@other.com" } },
  { cat: "String", name: "doesnt_end_with", rules: { a: "doesnt_end_with:.exe,.bat" }, pass: { a: "pic.png" }, fail: { a: "run.exe" } },
  { cat: "String", name: "regex", rules: { a: "regex:/^[A-Z]{2}-\\d{2}$/" }, pass: { a: "AB-12" }, fail: { a: "ab-1" } },
  { cat: "String", name: "not_regex", rules: { a: "not_regex:/\\d/" }, pass: { a: "hello" }, fail: { a: "hello1" } },
  { cat: "String", name: "confirmed", rules: { a: "confirmed" }, pass: { a: "secret", a_confirmation: "secret" }, fail: { a: "secret", a_confirmation: "other" } },
  { cat: "String", name: "email", rules: { a: "email" }, pass: { a: "u@example.com" }, fail: { a: "bad-email" } },
  { cat: "String", name: "url", rules: { a: "url:http,https" }, pass: { a: "https://example.com" }, fail: { a: "ftp://example.com" } },
  { cat: "String", name: "active_url", rules: { a: "active_url" }, pass: { a: "https://example.com" }, fail: { a: "http://localhost" } },
  { cat: "String", name: "safe_url", rules: { a: "safe_url" }, pass: { a: "https://example.com" }, fail: { a: "javascript:alert(1)" } },
  { cat: "String", name: "data_url", rules: { a: "data_url" }, pass: { a: "data:text/plain;base64,SGVsbG8=" }, fail: { a: "https://example.com" } },
  { cat: "String", name: "domain", rules: { a: "domain" }, pass: { a: "sub.example.com" }, fail: { a: "not_a_domain" } },
  { cat: "String", name: "ip", rules: { a: "ip" }, pass: { a: "192.168.1.1" }, fail: { a: "999.1.1.1" } },
  { cat: "String", name: "ipv4", rules: { a: "ipv4" }, pass: { a: "10.0.0.1" }, fail: { a: "::1" } },
  { cat: "String", name: "ipv6", rules: { a: "ipv6" }, pass: { a: "2001:db8::1" }, fail: { a: "10.0.0.1" } },
  { cat: "String", name: "mac_address", rules: { a: "mac_address" }, pass: { a: "00:1A:2B:3C:4D:5E" }, fail: { a: "00-1A-2B" } },
  { cat: "String", name: "json", rules: { a: "json" }, pass: { a: '{"ok":true}' }, fail: { a: "{bad}" } },
  { cat: "String", name: "jwt", rules: { a: "jwt" }, pass: { a: "aaa.bbb.ccc" }, fail: { a: "not-a-jwt" } },
  { cat: "String", name: "base64", rules: { a: "base64" }, pass: { a: "SGVsbG8=" }, fail: { a: "not!base64" } },
  { cat: "String", name: "uuid", rules: { a: "uuid:4" }, pass: { a: "550e8400-e29b-41d4-a716-446655440000" }, fail: { a: "550e8400-e29b-11d4-a716-446655440000" } },
  { cat: "String", name: "ulid", rules: { a: "ulid" }, pass: { a: "01ARZ3NDEKTSV4RRFFQ69G5FAV" }, fail: { a: "12345" } },
  { cat: "String", name: "slug", rules: { a: "slug" }, pass: { a: "my-first-post-1" }, fail: { a: "My First Post" } },
  { cat: "String", name: "semver", rules: { a: "semver" }, pass: { a: "1.2.3-beta.1+build" }, fail: { a: "1.2" } },
  { cat: "String", name: "phone", rules: { a: "phone" }, pass: { a: "+1 (555) 123-4567" }, fail: { a: "123" } },
  { cat: "String", name: "iban", rules: { a: "iban" }, pass: { a: "GB82 WEST 1234 5698 7654 32" }, fail: { a: "GB00WEST12345698765432" } },
  { cat: "String", name: "credit_card", rules: { a: "credit_card" }, pass: { a: "4532-0151-1283-0366" }, fail: { a: "4532-0151-1283-0367" } },
  { cat: "String", name: "color", rules: { a: "color" }, pass: { a: "rgba(255, 0, 128, 0.5)" }, fail: { a: "notacolor" } },
  { cat: "String", name: "hex_color", rules: { a: "hex_color" }, pass: { a: "#1f2328" }, fail: { a: "rgb(0,0,0)" } },
  { cat: "String", name: "strong_password", rules: { a: "strong_password:8" }, pass: { a: "Strong!Pass1" }, fail: { a: "Abcdef1 " } },

  // 6. Number & Comparison (22)
  { cat: "Number", name: "numeric", rules: { a: "numeric" }, pass: { a: "12.5" }, fail: { a: "abc" } },
  { cat: "Number", name: "integer", rules: { a: "integer" }, pass: { a: "42" }, fail: { a: 42.5 } },
  { cat: "Number", name: "decimal", rules: { a: "decimal:2" }, pass: { a: "12.34" }, fail: { a: "12.345" } },
  { cat: "Number", name: "positive", rules: { a: "positive" }, pass: { a: 5 }, fail: { a: 0 } },
  { cat: "Number", name: "negative", rules: { a: "negative" }, pass: { a: -5 }, fail: { a: 0 } },
  { cat: "Number", name: "even", rules: { a: "even" }, pass: { a: 4 }, fail: { a: 3 } },
  { cat: "Number", name: "odd", rules: { a: "odd" }, pass: { a: 3 }, fail: { a: 4 } },
  { cat: "Number", name: "multiple_of", rules: { a: "multiple_of:5" }, pass: { a: 15 }, fail: { a: 14 } },
  { cat: "Number", name: "min", rules: { a: "min:5" }, pass: { a: 10 }, fail: { a: "42" } },
  { cat: "Number", name: "max", rules: { a: "max:10" }, pass: { a: 5 }, fail: { a: 15 } },
  { cat: "Number", name: "between", rules: { a: "between:1,10" }, pass: { a: 5 }, fail: { a: 20 } },
  { cat: "Number", name: "size", rules: { a: "size:4" }, pass: { a: "abcd" }, fail: { a: "ab" } },
  { cat: "Number", name: "digits", rules: { a: "digits:4" }, pass: { a: "1234" }, fail: { a: "-1234" } },
  { cat: "Number", name: "digits_between", rules: { a: "digits_between:4,6" }, pass: { a: "12345" }, fail: { a: "12" } },
  { cat: "Number", name: "min_digits", rules: { a: "min_digits:4" }, pass: { a: "1234" }, fail: { a: "12" } },
  { cat: "Number", name: "max_digits", rules: { a: "max_digits:4" }, pass: { a: "1234" }, fail: { a: "12345" } },
  { cat: "Number", name: "gt", rules: { b: "gt:a" }, pass: { a: 5, b: 10 }, fail: { a: 5, b: 5 } },
  { cat: "Number", name: "gte", rules: { b: "gte:a" }, pass: { a: 5, b: 5 }, fail: { a: 5, b: 4 } },
  { cat: "Number", name: "lt", rules: { b: "lt:a" }, pass: { a: 10, b: 5 }, fail: { a: 10, b: 10 } },
  { cat: "Number", name: "lte", rules: { b: "lte:a" }, pass: { a: 10, b: 10 }, fail: { a: 10, b: 11 } },
  { cat: "Number", name: "same", rules: { b: "same:a" }, pass: { a: "x", b: "x" }, fail: { a: "x", b: "y" } },
  { cat: "Number", name: "different", rules: { b: "different:a" }, pass: { a: "x", b: "y" }, fail: { a: "x", b: "x" } },

  // 7. Date & Age (10)
  { cat: "Date", name: "date", rules: { a: "date" }, pass: { a: "2026-05-01" }, fail: { a: "not-a-date" } },
  { cat: "Date", name: "date_format", rules: { a: "date_format:Y-m-d" }, pass: { a: "2026-05-01" }, fail: { a: "01/05/2026" } },
  { cat: "Date", name: "date_equals", rules: { a: "date_equals:2026-05-01" }, pass: { a: "2026-05-01" }, fail: { a: "2026-05-02" } },
  { cat: "Date", name: "after", rules: { b: "after:a" }, pass: { a: "2026-01-01", b: "2026-02-01" }, fail: { a: "2026-02-01", b: "2026-01-01" } },
  { cat: "Date", name: "after_or_equal", rules: { b: "after_or_equal:a" }, pass: { a: "2026-01-01", b: "2026-01-01" }, fail: { a: "2026-02-01", b: "2026-01-01" } },
  { cat: "Date", name: "before", rules: { a: "before:b" }, pass: { a: "2026-01-01", b: "2026-02-01" }, fail: { a: "2026-02-01", b: "2026-01-01" } },
  { cat: "Date", name: "before_or_equal", rules: { a: "before_or_equal:b" }, pass: { a: "2026-01-01", b: "2026-01-01" }, fail: { a: "2026-02-01", b: "2026-01-01" } },
  { cat: "Date", name: "age_min", rules: { a: "age_min:18" }, pass: { a: "1990-01-01" }, fail: { a: "2025-01-01" } },
  { cat: "Date", name: "age_max", rules: { a: "age_max:65" }, pass: { a: "2010-01-01" }, fail: { a: "1920-01-01" } },
  { cat: "Date", name: "timezone", rules: { a: "timezone" }, pass: { a: "Asia/Karachi" }, fail: { a: "Mars/Phobos" } },

  // 8. Array & Object (13)
  { cat: "Array", name: "array", rules: { a: "array:id,name" }, pass: { a: { id: 1 } }, fail: { a: { bad: 1 } } },
  { cat: "Array", name: "list", rules: { a: "list" }, pass: { a: [1, 2, 3] }, fail: { a: [1, , 3] } }, // eslint-disable-line no-sparse-arrays
  { cat: "Array", name: "in", rules: { a: "in:USD,EUR,GBP" }, pass: { a: "USD" }, fail: { a: "JPY" } },
  { cat: "Array", name: "not_in", rules: { a: "not_in:root,super" }, pass: { a: "member" }, fail: { a: "root" } },
  { cat: "Array", name: "in_array", rules: { v: "in_array:list.*" }, pass: { list: ["a", "b"], v: "a" }, fail: { list: ["a", "b"], v: "c" } },
  { cat: "Array", name: "in_array_keys", rules: { a: "in_array_keys:host,port" }, pass: { a: { host: "x" } }, fail: { a: { foo: "x" } } },
  { cat: "Array", name: "required_array_keys", rules: { a: "required_array_keys:id,email" }, pass: { a: { id: 1, email: "a@b.co" } }, fail: { a: { id: 1 } } },
  { cat: "Array", name: "contains", rules: { a: "contains:read,write" }, pass: { a: ["read", "write", "admin"] }, fail: { a: ["read"] } },
  { cat: "Array", name: "doesnt_contain", rules: { a: "doesnt_contain:banned" }, pass: { a: ["active"] }, fail: { a: ["banned"] } },
  { cat: "Array", name: "distinct", rules: { "items.*.sku": "distinct:ignore_case" }, pass: { items: [{ sku: "A" }, { sku: "B" }] }, fail: { items: [{ sku: "A" }, { sku: "a" }] } },
  { cat: "Array", name: "unique_items", rules: { a: "unique_items:ignore_case" }, pass: { a: ["a", "b"] }, fail: { a: ["a", "A"] } },
  { cat: "Array", name: "min_keys", rules: { a: "min_keys:2" }, pass: { a: { x: 1, y: 2 } }, fail: { a: { x: 1 } } },
  { cat: "Array", name: "max_keys", rules: { a: "max_keys:1" }, pass: { a: { x: 1 } }, fail: { a: { x: 1, y: 2 } } },

  // 9. File & Image (7)
  { cat: "File", name: "file", rules: { a: "file" }, pass: { a: pngFile() }, fail: { a: "not-a-file" } },
  { cat: "File", name: "image", rules: { a: "image" }, pass: { a: pngFile() }, fail: { a: svgFile() } },
  { cat: "File", name: "dimensions", mode: "browser_only", rules: { a: "dimensions:min_width=100" }, fail: { a: pngFile() } },
  { cat: "File", name: "mimes", rules: { a: "mimes:pdf,docx" }, pass: { a: pdfFile() }, fail: { a: pngFile() } },
  { cat: "File", name: "mimetypes", rules: { a: "mimetypes:image/*" }, pass: { a: pngFile() }, fail: { a: pdfFile() } },
  { cat: "File", name: "extensions", rules: { a: "extensions:pdf,txt" }, pass: { a: pdfFile() }, fail: { a: pngFile() } },
  { cat: "File", name: "encoding", rules: { a: "encoding:utf-8" }, pass: { a: "hello" }, fail: { a: "hello" }, failRules: { a: "encoding:latin1" } },

  // 10. Async & Adapter (4)
  {
    cat: "Async",
    name: "unique",
    rules: { a: "unique:users,email" },
    pass: { a: "free@example.com" },
    fail: { a: "taken@example.com" },
    adapters: { unique: async ({ value }) => value !== "taken@example.com" },
  },
  {
    cat: "Async",
    name: "exists",
    rules: { a: "exists:users,id" },
    pass: { a: 1 },
    fail: { a: 999 },
    adapters: { exists: async ({ value }) => value === 1 },
  },
  {
    cat: "Async",
    name: "current_password",
    rules: { a: "current_password" },
    pass: { a: "secret" },
    fail: { a: "wrong" },
    adapters: { current_password: async ({ value }) => value === "secret" },
  },
  {
    cat: "Async",
    name: "enum",
    rules: { a: "enum:open,closed" },
    pass: { a: "open" },
    fail: { a: "pending" },
  },
];

async function main() {
  const byCategory = {};
  let passedChecks = 0;

  for (const ex of RULE_EXAMPLES) {
    byCategory[ex.cat] = (byCategory[ex.cat] || 0) + 1;

    if (ex.mode === "exclude") {
      const res = await FieldCraft.make({ data: ex.pass, rules: ex.rules }).validateAsync();
      if (!res.valid || Object.prototype.hasOwnProperty.call(res.validated, "a")) {
        throw new Error(`Rule "${ex.name}" failed exclude check: ${JSON.stringify(res)}`);
      }
      passedChecks++;
      continue;
    }

    if (ex.mode === "browser_only") {
      const res = await FieldCraft.make({ data: ex.fail, rules: ex.rules }).validateAsync();
      if (res.valid) {
        throw new Error(`Rule "${ex.name}" should fail cleanly in Node (no browser Image API)`);
      }
      console.log(`  [NOTE] ${ex.name}: ${res.errors.a[0]}`);
      passedChecks++;
      continue;
    }

    const passRes = await FieldCraft.make({
      data: ex.pass,
      rules: ex.rules,
      adapters: ex.adapters,
    }).validateAsync();

    if (!passRes.valid) {
      throw new Error(`Rule "${ex.name}" PASS case failed: ${JSON.stringify(passRes.errors)}`);
    }

    const failRes = await FieldCraft.make({
      data: ex.fail,
      rules: ex.failRules || ex.rules,
      adapters: ex.adapters,
    }).validateAsync();

    if (failRes.valid) {
      throw new Error(`Rule "${ex.name}" FAIL case unexpectedly passed!`);
    }

    passedChecks++;
  }

  console.log("\nFieldCraft — All 141 Built-In Rules Summary:");
  for (const [cat, count] of Object.entries(byCategory)) {
    console.log(`  ${cat.padEnd(10)} ${count} rules OK`);
  }
  console.log(`\nTOTAL: ${passedChecks} / ${RULE_EXAMPLES.length} rules demonstrated and verified.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
