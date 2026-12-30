"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { pathToFileURL } = require("node:url");

const FieldCraft = require("../dist/fieldcraft.js");
const {
  FormRequest,
  ValidationException,
  AuthorizationException,
  MessageBag,
  ValidatedInput,
} = FieldCraft;

const ROOT = path.resolve(__dirname, "..");

function makeValidator(data, rules, extra = {}) {
  return FieldCraft.make({ data, rules, ...extra });
}

function makeFile(content, name, type) {
  return new File([content], name, { type });
}

// Track every rule tested so we can assert 100% coverage of all 141 built-in rules.
const testedRules = new Set();

async function assertRulePass(ruleName, data, rules, extra = {}) {
  testedRules.add(ruleName);
  const v = makeValidator(data, rules, extra);
  const res = await v.validateAsync();
  assert.equal(
    res.valid,
    true,
    `Expected rule "${ruleName}" to PASS for ${JSON.stringify(rules)}, got errors: ${JSON.stringify(res.errors)}`,
  );
  assert.equal(res.passes, true);
  assert.equal(res.fails, false);
}

async function assertRuleFail(ruleName, data, rules, extra = {}) {
  testedRules.add(ruleName);
  const v = makeValidator(data, rules, extra);
  const res = await v.validateAsync();
  assert.equal(
    res.valid,
    false,
    `Expected rule "${ruleName}" to FAIL for ${JSON.stringify(rules)}, but it passed`,
  );
  assert.equal(res.passes, false);
  assert.equal(res.fails, true);
}

describe("FieldCraft — all 141 built-in rules", () => {
  it("required rules (10)", async () => {
    await assertRulePass("required", { a: "ok" }, { a: "required" });
    await assertRulePass("required", { a: 0 }, { a: "required" });
    await assertRulePass("required", { a: false }, { a: "required" });
    await assertRuleFail("required", { a: "" }, { a: "required" });
    await assertRuleFail("required", { a: "   " }, { a: "required" });
    await assertRuleFail("required", {}, { a: "required" });

    await assertRulePass("required_if", { t: "bank", iban: "DE123" }, { iban: "required_if:t,bank" });
    await assertRuleFail("required_if", { t: "bank" }, { iban: "required_if:t,bank" });

    await assertRulePass("required_if_accepted", { terms: "yes", sig: "Ali" }, { sig: "required_if_accepted:terms" });
    await assertRuleFail("required_if_accepted", { terms: true }, { sig: "required_if_accepted:terms" });

    await assertRulePass("required_if_declined", { ok: "no", reason: "busy" }, { reason: "required_if_declined:ok" });
    await assertRuleFail("required_if_declined", { ok: false }, { reason: "required_if_declined:ok" });

    await assertRulePass("required_unless", { c: "US" }, { tax: "required_unless:c,US" });
    await assertRuleFail("required_unless", { c: "PK" }, { tax: "required_unless:c,US" });

    await assertRulePass("required_with", { a: "1", b: "2" }, { b: "required_with:a" });
    await assertRuleFail("required_with", { a: "1" }, { b: "required_with:a" });

    await assertRulePass("required_with_all", { a: "1" }, { c: "required_with_all:a,b" });
    await assertRuleFail("required_with_all", { a: "1", b: "2" }, { c: "required_with_all:a,b" });

    await assertRulePass("required_without", { a: "1" }, { b: "required_without:a" });
    await assertRuleFail("required_without", {}, { b: "required_without:a" });

    await assertRulePass("required_without_all", { a: "1" }, { c: "required_without_all:a,b" });
    await assertRuleFail("required_without_all", {}, { c: "required_without_all:a,b" });

    await assertRulePass("required_without_any", { a: "1", b: "2" }, { c: "required_without_any:a,b" });
    await assertRuleFail("required_without_any", { a: "1" }, { c: "required_without_any:a,b" });
  });

  it("presence, missing, filled & prohibited rules (21)", async () => {
    await assertRulePass("filled", {}, { a: "filled" });
    await assertRulePass("filled", { a: "x" }, { a: "filled" });
    await assertRuleFail("filled", { a: "   " }, { a: "filled" });

    await assertRulePass("missing", {}, { a: "missing" });
    await assertRuleFail("missing", { a: 1 }, { a: "missing" });

    await assertRulePass("missing_if", { t: "a" }, { b: "missing_if:t,a" });
    await assertRuleFail("missing_if", { t: "a", b: 1 }, { b: "missing_if:t,a" });

    await assertRulePass("missing_unless", { t: "a", b: 1 }, { b: "missing_unless:t,a" });
    await assertRuleFail("missing_unless", { t: "b", b: 1 }, { b: "missing_unless:t,a" });

    await assertRulePass("missing_with", { a: "1" }, { b: "missing_with:a" });
    await assertRuleFail("missing_with", { a: "1", b: "2" }, { b: "missing_with:a" });

    await assertRulePass("missing_with_all", { a: "1", c: "3" }, { c: "missing_with_all:a,b" });
    await assertRuleFail("missing_with_all", { a: "1", b: "2", c: "3" }, { c: "missing_with_all:a,b" });

    await assertRulePass("missing_without", { a: "1", b: "2" }, { b: "missing_without:a" });
    await assertRuleFail("missing_without", { b: "2" }, { b: "missing_without:a" });

    await assertRulePass("missing_without_all", { a: "1", c: "3" }, { c: "missing_without_all:a,b" });
    await assertRuleFail("missing_without_all", { c: "3" }, { c: "missing_without_all:a,b" });

    await assertRulePass("present", { a: null }, { a: "present" });
    await assertRuleFail("present", {}, { a: "present" });

    await assertRulePass("present_if", { t: "a", b: "" }, { b: "present_if:t,a" });
    await assertRuleFail("present_if", { t: "a" }, { b: "present_if:t,a" });

    await assertRulePass("present_unless", { t: "a" }, { b: "present_unless:t,a" });
    await assertRuleFail("present_unless", { t: "b" }, { b: "present_unless:t,a" });

    await assertRulePass("present_with", { a: "1", b: "" }, { b: "present_with:a" });
    await assertRuleFail("present_with", { a: "1" }, { b: "present_with:a" });

    await assertRulePass("present_with_all", { a: "1" }, { c: "present_with_all:a,b" });
    await assertRuleFail("present_with_all", { a: "1", b: "2" }, { c: "present_with_all:a,b" });

    await assertRulePass("present_without", { a: "1" }, { b: "present_without:a" });
    await assertRuleFail("present_without", {}, { b: "present_without:a" });

    await assertRulePass("present_without_all", { a: "1" }, { c: "present_without_all:a,b" });
    await assertRuleFail("present_without_all", {}, { c: "present_without_all:a,b" });

    await assertRulePass("prohibited", { a: "" }, { a: "prohibited" });
    await assertRuleFail("prohibited", { a: "no" }, { a: "prohibited" });

    await assertRulePass("prohibited_if", { t: "free" }, { discount: "prohibited_if:t,free" });
    await assertRuleFail("prohibited_if", { t: "free", discount: 10 }, { discount: "prohibited_if:t,free" });

    await assertRulePass("prohibited_if_accepted", { opt: "yes" }, { note: "prohibited_if_accepted:opt" });
    await assertRuleFail("prohibited_if_accepted", { opt: "yes", note: "x" }, { note: "prohibited_if_accepted:opt" });

    await assertRulePass("prohibited_if_declined", { opt: "no" }, { note: "prohibited_if_declined:opt" });
    await assertRuleFail("prohibited_if_declined", { opt: "no", note: "x" }, { note: "prohibited_if_declined:opt" });

    await assertRulePass("prohibited_unless", { t: "pro", feat: "x" }, { feat: "prohibited_unless:t,pro" });
    await assertRuleFail("prohibited_unless", { t: "free", feat: "x" }, { feat: "prohibited_unless:t,pro" });

    await assertRulePass("prohibits", { guest: true }, { guest: "prohibits:user_id" });
    await assertRuleFail("prohibits", { guest: true, user_id: 5 }, { guest: "prohibits:user_id" });
  });

  it("flow control, exclusion & composite rules (11)", async () => {
    testedRules.add("bail");
    const vBail = makeValidator({ email: "" }, { email: "bail|required|email|min:5" });
    assert.equal(vBail.fails(), true);
    assert.equal(vBail.errors().get("email").length, 1);

    testedRules.add("nullable");
    const vNull = makeValidator({ iban: null }, { iban: "nullable|iban" });
    assert.equal(vNull.passes(), true);
    assert.deepEqual(vNull.validated(), { iban: null });

    testedRules.add("sometimes");
    assert.equal(makeValidator({}, { nick: "sometimes|min:3" }).passes(), true);
    assert.equal(makeValidator({ nick: "a" }, { nick: "sometimes|min:3" }).fails(), true);

    await assertRulePass("any_of", { c: "u@example.com" }, { c: "any_of:email;digits:4" });
    await assertRulePass("any_of", { c: "1234" }, { c: "any_of:email;digits:4" });
    await assertRuleFail("any_of", { c: "nope" }, { c: "any_of:email;digits:4" });

    testedRules.add("exclude");
    const vEx = makeValidator({ tmp: "abc" }, { tmp: "exclude|email" });
    assert.equal(vEx.passes(), true);
    assert.deepEqual(vEx.validated(), {});

    testedRules.add("exclude_if");
    const vExIf = makeValidator({ m: "bank", card: "bad" }, { m: "required", card: "exclude_if:m,bank|digits:4" });
    assert.equal(vExIf.passes(), true);
    assert.deepEqual(vExIf.validated(), { m: "bank" });

    testedRules.add("exclude_unless");
    const vExUn = makeValidator({ m: "card", iban: "bad" }, { m: "required", iban: "exclude_unless:m,bank|iban" });
    assert.equal(vExUn.passes(), true);
    assert.deepEqual(vExUn.validated(), { m: "card" });

    testedRules.add("exclude_with");
    assert.deepEqual(
      makeValidator({ a: "1", b: "bad" }, { a: "required", b: "exclude_with:a|email" }).validateSync().validated,
      { a: "1" },
    );

    testedRules.add("exclude_with_all");
    assert.deepEqual(
      makeValidator({ a: "1", b: "2", c: "bad" }, { a: "required", b: "required", c: "exclude_with_all:a,b|email" }).validateSync().validated,
      { a: "1", b: "2" },
    );

    testedRules.add("exclude_without");
    assert.deepEqual(
      makeValidator({ c: "bad" }, { c: "exclude_without:a|email" }).validateSync().validated,
      {},
    );

    testedRules.add("exclude_without_all");
    assert.deepEqual(
      makeValidator({ a: "1", c: "bad" }, { a: "required", c: "exclude_without_all:a,b|email" }).validateSync().validated,
      { a: "1" },
    );
  });

  it("boolean & acceptance rules (5)", async () => {
    await assertRulePass("accepted", { t: "yes" }, { t: "accepted" });
    await assertRuleFail("accepted", { t: "no" }, { t: "accepted" });

    await assertRulePass("accepted_if", { r: "dev", t: true }, { t: "accepted_if:r,dev" });
    await assertRuleFail("accepted_if", { r: "dev", t: false }, { t: "accepted_if:r,dev" });

    await assertRulePass("boolean", { b: "1" }, { b: "boolean" });
    await assertRuleFail("boolean", { b: "1" }, { b: "boolean:strict" });

    await assertRulePass("declined", { d: "off" }, { d: "declined" });
    await assertRuleFail("declined", { d: "on" }, { d: "declined" });

    await assertRulePass("declined_if", { p: "pro", ads: false }, { ads: "declined_if:p,pro" });
    await assertRuleFail("declined_if", { p: "pro", ads: true }, { ads: "declined_if:p,pro" });
  });

  it("string & format rules (38)", async () => {
    await assertRulePass("string", { s: "hi" }, { s: "string" });
    await assertRuleFail("string", { s: 123 }, { s: "string" });

    await assertRulePass("alpha", { s: "Hello" }, { s: "alpha:ascii" });
    await assertRuleFail("alpha", { s: "Hello1" }, { s: "alpha" });

    await assertRulePass("alpha_dash", { s: "a_b-1" }, { s: "alpha_dash:ascii" });
    await assertRuleFail("alpha_dash", { s: "a b" }, { s: "alpha_dash" });

    await assertRulePass("alpha_num", { s: "abc123" }, { s: "alpha_num:ascii" });
    await assertRuleFail("alpha_num", { s: "abc-1" }, { s: "alpha_num" });

    await assertRulePass("ascii", { s: "hello!" }, { s: "ascii" });
    await assertRuleFail("ascii", { s: "héllo" }, { s: "ascii" });

    await assertRulePass("lowercase", { s: "abc" }, { s: "lowercase" });
    await assertRuleFail("lowercase", { s: "Abc" }, { s: "lowercase" });

    await assertRulePass("uppercase", { s: "ABC" }, { s: "uppercase" });
    await assertRuleFail("uppercase", { s: "Abc" }, { s: "uppercase" });

    await assertRulePass("no_whitespace", { s: "nospace" }, { s: "no_whitespace" });
    await assertRuleFail("no_whitespace", { s: "has space" }, { s: "no_whitespace" });

    await assertRulePass("starts_with", { s: "+1234" }, { s: "starts_with:+1,+44" });
    await assertRuleFail("starts_with", { s: "9999" }, { s: "starts_with:+1,+44" });

    await assertRulePass("doesnt_start_with", { s: "user" }, { s: "doesnt_start_with:admin,root" });
    await assertRuleFail("doesnt_start_with", { s: "admin1" }, { s: "doesnt_start_with:admin,root" });

    await assertRulePass("ends_with", { s: "a@co.com" }, { s: "ends_with:@co.com" });
    await assertRuleFail("ends_with", { s: "a@other.com" }, { s: "ends_with:@co.com" });

    await assertRulePass("doesnt_end_with", { s: "pic.png" }, { s: "doesnt_end_with:.exe,.bat" });
    await assertRuleFail("doesnt_end_with", { s: "run.exe" }, { s: "doesnt_end_with:.exe,.bat" });

    await assertRulePass("regex", { s: "AB-12" }, { s: "regex:/^[A-Z]{2}-\\d{2}$/" });
    await assertRuleFail("regex", { s: "bad" }, { s: "regex:/^[A-Z]{2}-\\d{2}$/" });

    await assertRulePass("not_regex", { s: "hello" }, { s: "not_regex:/\\d/" });
    await assertRuleFail("not_regex", { s: "hello1" }, { s: "not_regex:/\\d/" });

    await assertRulePass("confirmed", { p: "x", p_confirmation: "x" }, { p: "confirmed" });
    await assertRuleFail("confirmed", { p: "x", p_confirmation: "y" }, { p: "confirmed" });

    await assertRulePass("email", { e: "u@example.com" }, { e: "email" });
    await assertRuleFail("email", { e: "bad-email" }, { e: "email" });

    await assertRulePass("url", { u: "https://example.com" }, { u: "url:https" });
    await assertRuleFail("url", { u: "ftp://example.com" }, { u: "url:https" });

    await assertRulePass("active_url", { u: "https://example.com" }, { u: "active_url" });
    await assertRuleFail("active_url", { u: "http://localhost" }, { u: "active_url" });

    await assertRulePass("safe_url", { u: "https://example.com" }, { u: "safe_url" });
    await assertRuleFail("safe_url", { u: "javascript:alert(1)" }, { u: "safe_url" });

    await assertRulePass("data_url", { u: "data:text/plain;base64,SGVsbG8=" }, { u: "data_url" });
    await assertRuleFail("data_url", { u: "https://example.com" }, { u: "data_url" });

    await assertRulePass("domain", { d: "sub.example.com" }, { d: "domain" });
    await assertRuleFail("domain", { d: "not_a_domain" }, { d: "domain" });

    await assertRulePass("ip", { i: "192.168.1.1" }, { i: "ip" });
    await assertRuleFail("ip", { i: "999.999.1.1" }, { i: "ip" });

    await assertRulePass("ipv4", { i: "10.0.0.1" }, { i: "ipv4" });
    await assertRuleFail("ipv4", { i: "::1" }, { i: "ipv4" });

    await assertRulePass("ipv6", { i: "2001:db8::1" }, { i: "ipv6" });
    await assertRuleFail("ipv6", { i: "10.0.0.1" }, { i: "ipv6" });

    await assertRulePass("mac_address", { m: "00:1A:2B:3C:4D:5E" }, { m: "mac_address" });
    await assertRuleFail("mac_address", { m: "invalid" }, { m: "mac_address" });

    await assertRulePass("json", { j: '{"a":1}' }, { j: "json" });
    await assertRuleFail("json", { j: "{bad}" }, { j: "json" });

    await assertRulePass("jwt", { t: "aaa.bbb.ccc" }, { t: "jwt" });
    await assertRuleFail("jwt", { t: "not-a-jwt" }, { t: "jwt" });

    await assertRulePass("base64", { b: "SGVsbG8=" }, { b: "base64" });
    await assertRuleFail("base64", { b: "not!base64" }, { b: "base64" });

    await assertRulePass("uuid", { u: "550e8400-e29b-41d4-a716-446655440000" }, { u: "uuid:4" });
    await assertRuleFail("uuid", { u: "550e8400-e29b-11d4-a716-446655440000" }, { u: "uuid:4" });

    await assertRulePass("ulid", { u: "01ARZ3NDEKTSV4RRFFQ69G5FAV" }, { u: "ulid" });
    await assertRuleFail("ulid", { u: "12345" }, { u: "ulid" });

    await assertRulePass("slug", { s: "my-first-post-1" }, { s: "slug" });
    await assertRuleFail("slug", { s: "My First Post" }, { s: "slug" });

    await assertRulePass("semver", { v: "1.2.3-beta.1+exp" }, { v: "semver" });
    await assertRuleFail("semver", { v: "1.2" }, { v: "semver" });

    await assertRulePass("phone", { p: "+1 (555) 123-4567" }, { p: "phone" });
    await assertRuleFail("phone", { p: "123" }, { p: "phone" });

    await assertRulePass("iban", { i: "GB82 WEST 1234 5698 7654 32" }, { i: "iban" });
    await assertRuleFail("iban", { i: "GB00WEST12345698765432" }, { i: "iban" });

    await assertRulePass("credit_card", { c: "4532-0151-1283-0366" }, { c: "credit_card" });
    await assertRuleFail("credit_card", { c: "4532-0151-1283-0367" }, { c: "credit_card" });

    await assertRulePass("color", { c: "rgba(255, 0, 128, 0.5)" }, { c: "color" });
    await assertRuleFail("color", { c: "notacolor" }, { c: "color" });

    await assertRulePass("hex_color", { c: "#ff00aa" }, { c: "hex_color" });
    await assertRuleFail("hex_color", { c: "rgb(0,0,0)" }, { c: "hex_color" });

    await assertRulePass("strong_password", { p: "Abcdef1!" }, { p: "strong_password:8" });
    await assertRuleFail("strong_password", { p: "Abcdef1 " }, { p: "strong_password:8" });
  });

  it("numbers, size & comparison rules (22)", async () => {
    await assertRulePass("numeric", { n: "12.5" }, { n: "numeric" });
    await assertRuleFail("numeric", { n: "12.5" }, { n: "numeric:strict" });

    await assertRulePass("integer", { n: "42" }, { n: "integer" });
    await assertRuleFail("integer", { n: 42.5 }, { n: "integer" });

    await assertRulePass("decimal", { n: "12.34" }, { n: "decimal:2" });
    await assertRuleFail("decimal", { n: "12.345" }, { n: "decimal:2" });

    await assertRulePass("positive", { n: 5 }, { n: "positive" });
    await assertRuleFail("positive", { n: 0 }, { n: "positive" });

    await assertRulePass("negative", { n: -5 }, { n: "negative" });
    await assertRuleFail("negative", { n: 0 }, { n: "negative" });

    await assertRulePass("even", { n: 4 }, { n: "even" });
    await assertRuleFail("even", { n: 3 }, { n: "even" });

    await assertRulePass("odd", { n: 3 }, { n: "odd" });
    await assertRuleFail("odd", { n: 4 }, { n: "odd" });

    await assertRulePass("multiple_of", { n: 15 }, { n: "multiple_of:5" });
    await assertRuleFail("multiple_of", { n: 14 }, { n: "multiple_of:5" });

    await assertRulePass("min", { n: 10 }, { n: "min:5" });
    await assertRuleFail("min", { n: 3 }, { n: "min:5" });

    await assertRulePass("max", { n: 5 }, { n: "max:10" });
    await assertRuleFail("max", { n: 15 }, { n: "max:10" });

    await assertRulePass("between", { n: 5 }, { n: "between:1,10" });
    await assertRuleFail("between", { n: 20 }, { n: "between:1,10" });

    await assertRulePass("size", { s: "abcd" }, { s: "size:4" });
    await assertRuleFail("size", { s: "ab" }, { s: "size:4" });

    await assertRulePass("digits", { d: "1234" }, { d: "digits:4" });
    await assertRuleFail("digits", { d: "-1234" }, { d: "digits:4" });

    await assertRulePass("digits_between", { d: "12345" }, { d: "digits_between:4,6" });
    await assertRuleFail("digits_between", { d: "-12345" }, { d: "digits_between:4,6" });

    await assertRulePass("min_digits", { d: "1234" }, { d: "min_digits:4" });
    await assertRuleFail("min_digits", { d: "-1234" }, { d: "min_digits:4" });

    await assertRulePass("max_digits", { d: "1234" }, { d: "max_digits:4" });
    await assertRuleFail("max_digits", { d: "-1234" }, { d: "max_digits:4" });

    await assertRulePass("gt", { a: 5, b: 10 }, { b: "gt:a" });
    await assertRuleFail("gt", { a: 5, b: 5 }, { b: "gt:a" });

    await assertRulePass("gte", { a: 5, b: 5 }, { b: "gte:a" });
    await assertRuleFail("gte", { a: 5, b: 4 }, { b: "gte:a" });

    await assertRulePass("lt", { a: 10, b: 5 }, { b: "lt:a" });
    await assertRuleFail("lt", { a: 10, b: 10 }, { b: "lt:a" });

    await assertRulePass("lte", { a: 10, b: 10 }, { b: "lte:a" });
    await assertRuleFail("lte", { a: 10, b: 11 }, { b: "lte:a" });

    await assertRulePass("same", { a: "x", b: "x" }, { b: "same:a" });
    await assertRuleFail("same", { a: "x", b: "y" }, { b: "same:a" });

    await assertRulePass("different", { a: "x", b: "y" }, { b: "different:a" });
    await assertRuleFail("different", { a: "x", b: "x" }, { b: "different:a" });
  });

  it("date, time & age rules (10)", async () => {
    await assertRulePass("date", { d: "2026-05-01" }, { d: "date" });
    await assertRuleFail("date", { d: "not-a-date" }, { d: "date" });

    await assertRulePass("date_format", { d: "2026-05-01" }, { d: "date_format:Y-m-d" });
    await assertRuleFail("date_format", { d: "01/05/2026" }, { d: "date_format:Y-m-d" });

    await assertRulePass("date_equals", { d: "2026-05-01" }, { d: "date_equals:2026-05-01" });
    await assertRuleFail("date_equals", { d: "2026-05-02" }, { d: "date_equals:2026-05-01" });

    await assertRulePass("after", { s: "2026-01-01", e: "2026-02-01" }, { e: "after:s" });
    await assertRuleFail("after", { s: "2026-02-01", e: "2026-01-01" }, { e: "after:s" });

    await assertRulePass("after_or_equal", { s: "2026-01-01", e: "2026-01-01" }, { e: "after_or_equal:s" });
    await assertRuleFail("after_or_equal", { s: "2026-02-01", e: "2026-01-01" }, { e: "after_or_equal:s" });

    await assertRulePass("before", { s: "2026-01-01", e: "2026-02-01" }, { s: "before:e" });
    await assertRuleFail("before", { s: "2026-02-01", e: "2026-01-01" }, { s: "before:e" });

    await assertRulePass("before_or_equal", { s: "2026-01-01", e: "2026-01-01" }, { s: "before_or_equal:e" });
    await assertRuleFail("before_or_equal", { s: "2026-02-01", e: "2026-01-01" }, { s: "before_or_equal:e" });

    await assertRulePass("age_min", { dob: "1990-01-01" }, { dob: "age_min:18" });
    await assertRuleFail("age_min", { dob: "2025-01-01" }, { dob: "age_min:18" });

    await assertRulePass("age_max", { dob: "2010-01-01" }, { dob: "age_max:65" });
    await assertRuleFail("age_max", { dob: "1920-01-01" }, { dob: "age_max:65" });

    await assertRulePass("timezone", { tz: "UTC" }, { tz: "timezone" });
    await assertRuleFail("timezone", { tz: "Invalid/Zone" }, { tz: "timezone" });
  });

  it("arrays, objects & list rules (13)", async () => {
    await assertRulePass("array", { a: [1, 2] }, { a: "array" });
    await assertRulePass("array", { a: { id: 1 } }, { a: "array:id,name" });
    await assertRuleFail("array", { a: { bad: 1 } }, { a: "array:id,name" });

    await assertRulePass("list", { a: [1, 2, 3] }, { a: "list" });
    const sparse = [1, , 3]; // eslint-disable-line no-sparse-arrays
    await assertRuleFail("list", { a: sparse }, { a: "list" });

    await assertRulePass("in", { c: "USD" }, { c: "in:USD,EUR" });
    await assertRuleFail("in", { c: "JPY" }, { c: "in:USD,EUR" });

    await assertRulePass("not_in", { r: "user" }, { r: "not_in:root,super" });
    await assertRuleFail("not_in", { r: "root" }, { r: "not_in:root,super" });

    await assertRulePass("in_array", { allowed: ["a", "b"], v: "a" }, { v: "in_array:allowed.*" });
    await assertRuleFail("in_array", { allowed: ["a", "b"], v: "c" }, { v: "in_array:allowed.*" });

    await assertRulePass("in_array_keys", { o: { host: "x" } }, { o: "in_array_keys:host,port" });
    await assertRuleFail("in_array_keys", { o: { foo: "x" } }, { o: "in_array_keys:host,port" });

    await assertRulePass("required_array_keys", { o: { id: 1, email: "a" } }, { o: "required_array_keys:id,email" });
    await assertRuleFail("required_array_keys", { o: { id: 1 } }, { o: "required_array_keys:id,email" });

    await assertRulePass("contains", { a: ["read", "write"] }, { a: "contains:read" });
    await assertRuleFail("contains", { a: ["read"] }, { a: "contains:write" });

    await assertRulePass("doesnt_contain", { a: ["ok"] }, { a: "doesnt_contain:bad" });
    await assertRuleFail("doesnt_contain", { a: ["bad"] }, { a: "doesnt_contain:bad" });

    await assertRulePass("distinct", { tags: ["a", "b"] }, { "tags.*": "distinct" });
    await assertRuleFail("distinct", { tags: ["a", "a"] }, { "tags.*": "distinct" });

    await assertRulePass("unique_items", { tags: ["a", "b"] }, { tags: "unique_items" });
    await assertRuleFail("unique_items", { tags: ["a", "A"] }, { tags: "unique_items:ignore_case" });

    await assertRulePass("min_keys", { o: { a: 1, b: 2 } }, { o: "min_keys:2" });
    await assertRuleFail("min_keys", { o: { a: 1 } }, { o: "min_keys:2" });

    await assertRulePass("max_keys", { o: { a: 1 } }, { o: "max_keys:1" });
    await assertRuleFail("max_keys", { o: { a: 1, b: 2 } }, { o: "max_keys:1" });
  });

  it("file & image rules (7)", async () => {
    const png = makeFile("png-bytes", "avatar.png", "image/png");
    const svg = makeFile("<svg/>", "icon.svg", "image/svg+xml");
    const pdf = makeFile("pdf-bytes", "doc.pdf", "application/pdf");

    await assertRulePass("file", { f: png }, { f: "file" });
    await assertRuleFail("file", { f: "not-a-file" }, { f: "file" });

    await assertRulePass("image", { f: png }, { f: "image" });
    await assertRuleFail("image", { f: svg }, { f: "image" });
    await assertRulePass("image", { f: svg }, { f: "image:allow_svg" });

    // In Node.js there is no browser Image constructor, so dimensions fails cleanly
    await assertRuleFail("dimensions", { f: png }, { f: "dimensions:min_width=100" });

    await assertRulePass("mimes", { f: pdf }, { f: "mimes:pdf,docx" });
    await assertRuleFail("mimes", { f: png }, { f: "mimes:pdf,docx" });

    await assertRulePass("mimetypes", { f: png }, { f: "mimetypes:image/*" });
    await assertRuleFail("mimetypes", { f: pdf }, { f: "mimetypes:image/*" });

    await assertRulePass("extensions", { f: pdf }, { f: "extensions:pdf,txt" });
    await assertRuleFail("extensions", { f: png }, { f: "extensions:pdf,txt" });

    await assertRulePass("encoding", { s: "hello" }, { s: "encoding:utf-8" });
    await assertRuleFail("encoding", { s: "hello" }, { s: "encoding:latin1" });
  });

  it("async & adapter rules (4)", async () => {
    await assertRulePass(
      "unique",
      { email: "free@example.com" },
      { email: "unique:users,email" },
      { adapters: { unique: async ({ value }) => value !== "taken@example.com" } },
    );
    await assertRuleFail(
      "unique",
      { email: "taken@example.com" },
      { email: "unique:users,email" },
      { adapters: { unique: async ({ value }) => value !== "taken@example.com" } },
    );

    await assertRulePass(
      "exists",
      { id: 1 },
      { id: "exists:users,id" },
      { adapters: { exists: async ({ value }) => value === 1 } },
    );
    await assertRuleFail(
      "exists",
      { id: 999 },
      { id: "exists:users,id" },
      { adapters: { exists: async ({ value }) => value === 1 } },
    );

    await assertRulePass(
      "current_password",
      { p: "secret" },
      { p: "current_password" },
      { adapters: { current_password: async ({ value }) => value === "secret" } },
    );
    await assertRuleFail(
      "current_password",
      { p: "wrong" },
      { p: "current_password" },
      { adapters: { current_password: async ({ value }) => value === "secret" } },
    );

    await assertRulePass("enum", { s: "open" }, { s: "enum:open,closed" });
    await assertRuleFail("enum", { s: "pending" }, { s: "enum:open,closed" });
  });

  it("covers every single rule registered in src/fieldcraft.js", () => {
    const src = fs.readFileSync(path.join(ROOT, "src", "fieldcraft.js"), "utf8");
    const defined = [...new Set([...src.matchAll(/add\("([^"]+)"/g)].map((m) => m[1]))];
    const untested = defined.filter((r) => !testedRules.has(r));
    assert.deepEqual(untested, [], `Untested built-in rules: ${untested.join(", ")}`);
    assert.equal(defined.length, 141);
  });
});

describe("FieldCraft — regression & lifecycle checks", () => {
  it("distinct detects duplicates on wildcard object arrays (members.*.email)", () => {
    const v = makeValidator(
      { members: [{ email: "ali@example.com" }, { email: "ALI@example.com" }] },
      { "members.*.email": "required|email|distinct:ignore_case" },
    );
    assert.equal(v.fails(), true);
    assert.ok(v.errors().has("members.0.email"));
    assert.ok(v.errors().has("members.1.email"));

    const vStrict = makeValidator(
      { members: [{ email: "1" }, { email: 1 }] },
      { "members.*.email": "distinct:strict" },
    );
    assert.equal(vStrict.passes(), true);
  });

  it(":value placeholder does not corrupt :values in mimes, mimetypes, required_array_keys", () => {
    const vMimes = makeValidator({ doc: "hello" }, { doc: "mimes:pdf,docx" });
    assert.equal(vMimes.fails(), true);
    assert.equal(vMimes.errors().first("doc"), "The doc must be a file of type: pdf, docx.");

    const vTypes = makeValidator({ doc: "hello" }, { doc: "mimetypes:image/*,application/pdf" });
    assert.equal(vTypes.fails(), true);
    assert.equal(
      vTypes.errors().first("doc"),
      "The doc must be a file of type: image/*, application/pdf.",
    );

    const vKeys = makeValidator({ o: {} }, { o: "required_array_keys:id,email" });
    assert.equal(vKeys.fails(), true);
    assert.equal(
      vKeys.errors().first("o"),
      "The o field must contain entries for: id, email.",
    );
  });

  it("min/max/size treat numeric strings as strings unless numeric/integer/decimal is present", () => {
    assert.equal(makeValidator({ code: "42" }, { code: "min:5" }).fails(), true);
    assert.equal(makeValidator({ code: "42" }, { code: "numeric|min:5" }).passes(), true);
    assert.equal(makeValidator({ code: "42" }, { code: "integer|min:42" }).passes(), true);
    assert.equal(makeValidator({ code: "42.5" }, { code: "decimal:1|max:50" }).passes(), true);
    assert.equal(makeValidator({ code: "42" }, { code: "size:2" }).passes(), true);
    assert.equal(makeValidator({ code: "42" }, { code: "numeric|size:42" }).passes(), true);
    assert.equal(makeValidator({ code: 42 }, { code: "min:5" }).passes(), true);
  });

  it("any_of supports async sub-rules inside validateAsync()", async () => {
    const vPass = makeValidator(
      { contact: "free@example.com" },
      { contact: "any_of:phone;email|unique:users,email" },
      { adapters: { unique: async ({ value }) => value === "free@example.com" } },
    );
    const resPass = await vPass.validateAsync();
    assert.equal(resPass.valid, true);

    const vFail = makeValidator(
      { contact: "taken@example.com" },
      { contact: "any_of:phone;email|unique:users,email" },
      { adapters: { unique: async () => false } },
    );
    const resFail = await vFail.validateAsync();
    assert.equal(resFail.valid, false);
  });

  it("unified adapter context and custom adapters work automatically", async () => {
    const seen = {};
    const v = makeValidator(
      { email: "a@b.com", id: 7, pw: "secret", token: "bad" },
      {
        email: "unique:users,email",
        id: "exists:users,id",
        pw: "current_password",
        token: "not_pwned:hibp",
      },
      {
        adapters: {
          unique: async (ctx) => {
            seen.unique = ctx;
            return true;
          },
          exists: async (ctx) => {
            seen.exists = ctx;
            return true;
          },
          current_password: async (ctx) => {
            seen.current_password = ctx;
            return true;
          },
          not_pwned: async (ctx) => {
            seen.not_pwned = ctx;
            return false;
          },
        },
      },
    );

    const res = await v.validateAsync();
    assert.equal(res.valid, false);
    assert.ok(res.errors.token);

    for (const [name, ctx] of Object.entries(seen)) {
      assert.ok("value" in ctx, `${name} missing value`);
      assert.ok("field" in ctx, `${name} missing field`);
      assert.ok("data" in ctx, `${name} missing data`);
      assert.ok("arg" in ctx, `${name} missing arg`);
    }
    assert.equal(seen.unique.arg, "users,email");
    assert.equal(seen.unique.field, "email");
    assert.equal(seen.not_pwned.arg, "hibp");
  });

  it("ValidatedInput supports chaining and toObject()/toJSON()", () => {
    const v = makeValidator(
      { name: "Umar", email: "umar@example.com", password_confirmation: "123" },
      { name: "required", email: "required|email", password_confirmation: "required" },
    );
    assert.equal(v.passes(), true);

    const a = v.safe().except(["password_confirmation"]).merge({ role: "member" }).toObject();
    assert.deepEqual(a, { name: "Umar", email: "umar@example.com", role: "member" });

    const b = v.safe().only(["name"]).merge({ ok: true }).toObject();
    assert.deepEqual(b, { name: "Umar", ok: true });

    assert.equal(
      JSON.stringify(v.safe().only(["name"])),
      JSON.stringify({ name: "Umar" }),
    );
    assert.ok(v.safe() instanceof ValidatedInput);
    assert.ok(v.errors() instanceof MessageBag);
  });

  it("FormRequest lifecycle: authorize 403, failOnUnknownFields 422, extend, passedValidation merge", () => {
    class DeniedRequest extends FormRequest {
      authorize() {
        return false;
      }
      rules() {
        return { name: "required" };
      }
    }
    assert.throws(
      () => new DeniedRequest({ name: "Ali" }).validate(),
      (err) => err instanceof AuthorizationException && err.status === 403,
    );

    class SignupRequest extends FormRequest {
      failOnUnknownFields = true;
      rules() {
        return { name: "required|is_ali" };
      }
      extend() {
        return {
          is_ali: ({ value }) => ({ valid: value === "Ali" }),
        };
      }
      passedValidation() {
        this.merge({ role: "member" });
      }
    }

    assert.throws(
      () => new SignupRequest({ name: "Ali", extra: 1 }).validate(),
      (err) => err instanceof ValidationException && err.status === 422 && Boolean(err.toJSON().errors.extra),
    );

    const req = new SignupRequest({ name: "Ali" });
    const out = req.validate();
    assert.deepEqual(out, { name: "Ali", role: "member" });
    assert.deepEqual(req.validated(), { name: "Ali", role: "member" });
    assert.deepEqual(req.safe().toObject(), { name: "Ali", role: "member" });
  });

  it("guards deepClone, deepMerge, and setPath against prototype pollution", () => {
    const evil = JSON.parse('{"__proto__":{"polluted":"yes"},"name":"safe"}');
    const v = makeValidator(evil, { name: "required" });
    assert.equal(v.passes(), true);
    assert.equal(({}).polluted, undefined);

    const s = v.safe().merge(JSON.parse('{"__proto__":{"polluted2":"yes"}}')).toObject();
    assert.equal(({}).polluted2, undefined);
    assert.equal(s.name, "safe");
  });
});

describe("FieldCraft — multi-target bundles", () => {
  it("standalone native ESM bundle (dist/fieldcraft.mjs) exports all APIs", async () => {
    const url = pathToFileURL(path.join(ROOT, "dist", "fieldcraft.mjs")).href;
    const mod = await import(url);
    assert.equal(typeof mod.default, "function");
    assert.equal(typeof mod.make, "function");
    assert.equal(typeof mod.FormRequest, "function");
    assert.equal(typeof mod.MessageBag, "function");
    assert.equal(typeof mod.ValidatedInput, "function");
    assert.equal(typeof mod.AuthorizationException, "function");
    assert.equal(typeof mod.ValidationException, "function");

    const v = mod.make({ data: { email: "a@b.co" }, rules: { email: "required|email" } });
    assert.equal(v.validateSync().valid, true);
  });

  it("minified UMD bundle works in simulated browser (window) and Worker (globalThis)", () => {
    const minCode = fs.readFileSync(path.join(ROOT, "dist", "fieldcraft.min.js"), "utf8");

    // 1. Simulated browser window (in real browsers, globalThis === window)
    const browserCtx = { console, URL, Intl, File, Blob };
    browserCtx.window = browserCtx;
    browserCtx.globalThis = browserCtx;
    vm.createContext(browserCtx);
    vm.runInContext(minCode, browserCtx);
    assert.equal(typeof browserCtx.window.FieldCraft.make, "function");
    assert.equal(
      browserCtx.window.FieldCraft.make({
        data: { email: "a@b.co" },
        rules: { email: "required|email" },
      }).passes(),
      true,
    );

    // 2. Simulated Worker / edge runtime (no window, only globalThis)
    const workerGlobal = { console, URL, Intl, File, Blob };
    workerGlobal.globalThis = workerGlobal;
    vm.createContext(workerGlobal);
    vm.runInContext(minCode, workerGlobal);
    assert.equal(typeof workerGlobal.FieldCraft.make, "function");
    assert.equal(
      workerGlobal.FieldCraft.make({
        data: { email: "bad" },
        rules: { email: "required|email" },
      }).fails(),
      true,
    );
  });
});
