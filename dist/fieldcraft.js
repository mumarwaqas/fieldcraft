/**
 * FieldCraft - Zero-dependency declarative form and payload validation library for JavaScript and TypeScript.
 * Author: RichQuill
 * License: MIT
 * Version: 1.2.0
 *
 * Features:
 * - 141 built-in pipe-delimited validation rules for strings, numbers, dates, arrays, files, and conditionals
 * - Nested dot-notation & wildcard array expansion (e.g. "users.*.email")
 * - :index and :position placeholders for wildcard array error messages
 * - FormRequest lifecycle: authorize(), prepareForValidation(), rules(), after(), passedValidation()
 * - AuthorizationException (403) & ValidationException (422 structured JSON format)
 * - Customizable error messages, friendly attribute labels, and custom value mappings
 * - Flow-control rules: bail, sometimes, nullable, exclude_*
 * - Sync and async validation modes with adapter support (unique, exists, current_password, enum)
 * - MessageBag error collection and ValidatedInput safe payload helpers
 *
 * @module FieldCraft
 * @version 1.2.0
 * @license MIT
 */

(function (global, factory) {
  if (typeof module === "object" && typeof module.exports === "object") {
    module.exports = factory();
  } else {
    global.FieldCraft = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : typeof self !== "undefined" ? self : this, function () {
"use strict";

  class AuthorizationException extends Error {
    constructor(message = "This action is unauthorized.") {
      super(message);
      this.name = "AuthorizationException";
      this.status = 403;
    }
  }

  class ValidationException extends Error {
    constructor(validator, errorBag = "default") {
      const errors = validator.errors().allByField();
      const allMessages = validator.errors().all();
      const first = allMessages[0] || "The given data was invalid.";
      const extra = allMessages.length - 1;
      const summary =
        extra > 0
          ? `${first} (and ${extra} more ${extra === 1 ? "error" : "errors"})`
          : first;

      super(summary);
      this.name = "ValidationException";
      this.status = 422;
      this.errorBag = errorBag;
      this.errors = errors;
      this.validator = validator;
    }

    toJSON() {
      return {
        message: this.message,
        errors: this.errors,
      };
    }
  }

  class MessageBag {
    constructor(errors = {}) {
      this._errors = deepClone(errors);
    }

    first(field) {
      return this._errors[field]?.[0] ?? null;
    }

    get(field) {
      return Array.isArray(this._errors[field]) ? [...this._errors[field]] : [];
    }

    all() {
      return Object.values(this._errors).flat();
    }

    has(field) {
      return this.get(field).length > 0;
    }

    any() {
      return this.all().length > 0;
    }

    allByField() {
      return deepClone(this._errors);
    }
  }

  class ValidatedInput {
    constructor(data = {}) {
      this._data = deepClone(data);
    }

    only(keys) {
      const out = {};
      for (const key of keys) {
        if (hasPath(this._data, key)) {
          setPath(out, key, getPath(this._data, key));
        }
      }
      return new ValidatedInput(out);
    }

    except(keys) {
      const out = deepClone(this._data);
      for (const key of keys) {
        deletePath(out, key);
      }
      return new ValidatedInput(out);
    }

    all() {
      return deepClone(this._data);
    }

    merge(extra) {
      return new ValidatedInput(deepMerge(this._data, extra || {}));
    }

    collect() {
      return deepClone(this._data);
    }

    toObject() {
      return deepClone(this._data);
    }

    toJSON() {
      return deepClone(this._data);
    }
  }

  class FieldCraft {
    constructor(config = {}) {
      this.data = deepClone(config.data || {});
      this.rules = config.rules || {};
      this.messages = config.messages || {};
      this.attributes = config.attributes || {};
      this.values = config.values || {};
      this.stopOnFirstFailureFlag = Boolean(config.stopOnFirstFailure);
      this.afterCallbacks = Array.isArray(config.after)
        ? [...config.after]
        : [];
      this.extensions = {};

      this.adapters = {
        unique: null,
        exists: null,
        current_password: null,
        enum: null,
        ...config.adapters,
      };

      this._errors = {};
      this._validated = {};
      this._ran = false;
      this._asyncRan = false;

      this._registerBuiltins();

      if (config.extend) {
        for (const [name, fn] of Object.entries(config.extend)) {
          this.extend(name, fn);
        }
      }
    }

    static make(config = {}) {
      return new FieldCraft(config);
    }

    extend(name, fn) {
      this.extensions[name] = fn;
      return this;
    }

    after(callback) {
      if (typeof callback === "function") {
        this.afterCallbacks.push(callback);
      }
      return this;
    }

    setData(data) {
      this.data = deepClone(data || {});
      this._reset();
      return this;
    }

    setRules(rules) {
      this.rules = rules || {};
      this._reset();
      return this;
    }

    setMessages(messages) {
      this.messages = messages || {};
      this._reset();
      return this;
    }

    setAttributes(attributes) {
      this.attributes = attributes || {};
      this._reset();
      return this;
    }

    setValues(values) {
      this.values = values || {};
      this._reset();
      return this;
    }

    stopOnFirstFailure() {
      this.stopOnFirstFailureFlag = true;
      return this;
    }

    addError(field, message) {
      if (!this._errors[field]) this._errors[field] = [];
      this._errors[field].push(message);
      return this;
    }

    errors() {
      return new MessageBag(this._errors);
    }

    validated() {
      return deepClone(this._validated);
    }

    safe() {
      return new ValidatedInput(this._validated);
    }

    passes() {
      this.validateSync();
      return !this.errors().any();
    }

    fails() {
      return !this.passes();
    }

    async passesAsync() {
      await this.validateAsync();
      return !this.errors().any();
    }

    async failsAsync() {
      return !(await this.passesAsync());
    }

    validateSync() {
      this._reset();
      this._validateInternal({ asyncMode: false });
      return this._result();
    }

    async validateAsync() {
      this._reset();
      await this._validateInternal({ asyncMode: true });
      return this._result();
    }

    _result() {
      const hasErrors = this.errors().any();
      return {
        valid: !hasErrors,
        passes: !hasErrors,
        fails: hasErrors,
        errors: this.errors().allByField(),
        validated: this.validated(),
        safe: this.safe(),
      };
    }

    _reset() {
      this._errors = {};
      this._validated = {};
      this._ran = false;
      this._asyncRan = false;
    }

    _expandFieldPattern(pattern) {
      if (!pattern.includes("*")) {
        return [{ path: pattern, pattern, indexes: [] }];
      }

      const segments = toPathSegments(pattern);
      const results = [];

      const walk = (node, idx, currentPath, indexes) => {
        if (idx === segments.length) {
          results.push({ path: currentPath.join("."), pattern, indexes });
          return;
        }
        const seg = segments[idx];
        if (seg === "*" && Array.isArray(node)) {
          node.forEach((item, i) => {
            walk(item, idx + 1, [...currentPath, String(i)], [...indexes, i]);
          });
        } else if (node != null && typeof node === "object") {
          walk(node[seg], idx + 1, [...currentPath, seg], indexes);
        }
      };

      walk(this.data, 0, [], []);
      return results;
    }

    async _validateInternal({ asyncMode }) {
      let stopAll = false;

      for (const rawPattern of Object.keys(this.rules)) {
        if (stopAll) break;

        const rawRules = normalizeRules(this.rules[rawPattern]);
        const parsedRules = rawRules.map(parseRule);
        const targets = this._expandFieldPattern(rawPattern);

        for (const { path: field, pattern, indexes } of targets) {
          if (stopAll) break;

          const exists = hasPath(this.data, field);
          const value = getPath(this.data, field);

          const hasBail = parsedRules.some((r) => r.name === "bail");
          const hasSometimes = parsedRules.some((r) => r.name === "sometimes");
          const hasNullable = parsedRules.some((r) => r.name === "nullable");

          if (hasSometimes && !exists) {
            continue;
          }

          if (hasNullable && value === null) {
            if (exists) setPath(this._validated, field, value);
            continue;
          }

          let fieldFailed = false;
          let fieldExcluded = false;
          const fieldRules = parsedRules.map((r) => r.name);

          for (const rule of parsedRules) {
            if (["bail", "sometimes", "nullable"].includes(rule.name)) {
              continue;
            }

            const result = asyncMode
              ? await this._runRule(rule, field, value, exists, true, pattern, fieldRules)
              : this._runRule(rule, field, value, exists, false, pattern, fieldRules);

            if (result.exclude === true) {
              fieldExcluded = true;
              fieldFailed = false;
              break;
            }

            if (!result.valid) {
              const meta = { ...(result.meta || {}) };
              if (indexes.length > 0) {
                meta.index = meta.index ?? indexes[0];
                meta.position = meta.position ?? indexes[0] + 1;
              }
              this.addError(
                field,
                this._makeMessage(field, pattern, rule, value, meta),
              );
              fieldFailed = true;

              if (this.stopOnFirstFailureFlag) {
                stopAll = true;
                break;
              }

              if (hasBail) {
                break;
              }
            }
          }

          if (!fieldFailed && !fieldExcluded && exists) {
            setPath(this._validated, field, value);
          }
        }
      }

      if (!stopAll) {
        for (const callback of this.afterCallbacks) {
          const maybePromise = callback({
            validator: this,
            data: deepClone(this.data),
            errors: this.errors(),
            validated: this.validated(),
            addError: (field, message) => this.addError(field, message),
          });

          if (asyncMode && isPromise(maybePromise)) {
            await maybePromise;
          }
        }
      }
    }

    _runRule(rule, field, value, exists, asyncMode, pattern = field, fieldRules = []) {
      const handler = this.extensions[rule.name];
      const customAdapter = !handler && typeof this.adapters[rule.name] === "function"
        ? this.adapters[rule.name]
        : null;

      if (!handler && !customAdapter) {
        return { valid: true };
      }

      const payload = {
        rule,
        arg: rule.rawArgString,
        field,
        pattern,
        fieldRules,
        value,
        exists,
        data: this.data,
        validator: this,
        asyncMode,
        get: (path, defaultValue) => getPath(this.data, path, defaultValue),
        has: (path) => hasPath(this.data, path),
        attribute: (path) => this._attributeLabel(path),
        addError: (path, message) => this.addError(path, message),
        adapters: this.adapters,
      };

      const result = handler
        ? handler(payload)
        : (async () => {
            if (isSkippable(value)) return { valid: true };
            const ok = await customAdapter({
              value,
              field,
              data: this.data,
              arg: rule.rawArgString,
              rule,
            });
            return { valid: Boolean(ok) };
          })();

      if (!asyncMode && isPromise(result)) {
        return {
          valid: false,
          meta: {
            customMessage: `Rule "${rule.name}" requires async validation. Use validateAsync().`,
          },
        };
      }

      return result;
    }

    _makeMessage(field, pattern, rule, value, meta = {}) {
      if (meta.customMessage) {
        return meta.customMessage;
      }

      const exactKey = `${field}.${rule.name}`;
      const patternKey = `${pattern}.${rule.name}`;
      const genericKey = rule.name;

      const template =
        this.messages[exactKey] ||
        this.messages[patternKey] ||
        this.messages[genericKey] ||
        defaultMessages[rule.name] ||
        "The :attribute field is invalid.";

      const replacements = {
        attribute: this._attributeLabel(field, pattern),
        other: meta.other || "",
        min: meta.min ?? rule.args[0] ?? "",
        max: meta.max ?? rule.args[1] ?? rule.args[0] ?? "",
        size: meta.size ?? rule.args[0] ?? "",
        value: this._displayValue(field, meta.value ?? value),
        values: meta.values ?? "",
        input: value ?? "",
        date: meta.date ?? rule.args[0] ?? "",
        format: meta.format ?? rule.args[0] ?? "",
        digits: meta.digits ?? rule.args[0] ?? "",
        position: meta.position ?? "",
        index: meta.index ?? "",
      };

      return replacePlaceholders(template, replacements);
    }

    _attributeLabel(field, pattern) {
      return (
        this.attributes[field] ||
        (pattern && this.attributes[pattern]) ||
        field.replace(/\./g, " ").replace(/_/g, " ")
      );
    }

    _displayValue(field, value) {
      const map = this.values[field];
      if (map && Object.prototype.hasOwnProperty.call(map, String(value))) {
        return map[String(value)];
      }
      return value;
    }

    _registerBuiltins() {
      const add = (name, fn) => {
        this.extensions[name] = fn;
      };

      add("accepted", ({ value }) => ({
        valid: ACCEPTED_VALUES.has(normalizeBooleanWord(value)),
      }));

      add("accepted_if", ({ value, rule, get, attribute }) => {
        const otherField = rule.args[0];
        const allowedValues = rule.args.slice(1);
        const otherValue = get(otherField);
        const shouldAccept = allowedValues.includes(String(otherValue));
        return {
          valid:
            !shouldAccept || ACCEPTED_VALUES.has(normalizeBooleanWord(value)),
          meta: { other: attribute(otherField), value: otherValue },
        };
      });

      add("boolean", ({ value, rule }) => ({
        valid:
          isSkippable(value) ||
          isBooleanLike(value, rule.args.includes("strict")),
      }));

      add("declined", ({ value }) => ({
        valid:
          isSkippable(value) ||
          DECLINED_VALUES.has(normalizeBooleanWord(value)),
      }));

      add("declined_if", ({ value, rule, get, attribute }) => {
        const otherField = rule.args[0];
        const allowedValues = rule.args.slice(1);
        const otherValue = get(otherField);
        const shouldDecline = allowedValues.includes(String(otherValue));
        return {
          valid:
            !shouldDecline || DECLINED_VALUES.has(normalizeBooleanWord(value)),
          meta: { other: attribute(otherField), value: otherValue },
        };
      });

      add("active_url", ({ value }) => ({
        valid: isSkippable(value) || isLikelyActiveUrl(String(value)),
      }));

      add("alpha", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        const ascii = rule.args.includes("ascii");
        const re = ascii ? /^[A-Za-z]+$/ : /^[\p{L}\p{M}]+$/u;
        return { valid: re.test(String(value)) };
      });

      add("alpha_dash", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        const ascii = rule.args.includes("ascii");
        const re = ascii ? /^[A-Za-z0-9_-]+$/ : /^[\p{L}\p{M}\p{N}_-]+$/u;
        return { valid: re.test(String(value)) };
      });

      add("alpha_num", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        const ascii = rule.args.includes("ascii");
        const re = ascii ? /^[A-Za-z0-9]+$/ : /^[\p{L}\p{M}\p{N}]+$/u;
        return { valid: re.test(String(value)) };
      });

      add("ascii", ({ value }) => ({
        valid: isSkippable(value) || /^[\x00-\x7F]*$/.test(String(value)),
      }));

      add("base64", ({ value }) => {
        if (isSkippable(value)) return { valid: true };
        const str = String(value);
        return {
          valid:
            str.length % 4 === 0 &&
            /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(str),
        };
      });

      add("color", ({ value }) => {
        if (isSkippable(value)) return { valid: true };
        const s = String(value).trim();
        return {
          valid:
            /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(s) ||
            /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i.test(s) ||
            /^hsla?\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i.test(s),
        };
      });

      add("confirmed", ({ field, value, rule, get, attribute }) => {
        const other = rule.args[0] || `${field}_confirmation`;
        return {
          valid: value === get(other),
          meta: { other: attribute(other) },
        };
      });

      add("credit_card", ({ value }) => {
        if (isSkippable(value)) return { valid: true };
        const digits = String(value).replace(/[\s-]/g, "");
        if (!/^\d{13,19}$/.test(digits)) return { valid: false };
        let sum = 0;
        let shouldDouble = false;
        for (let i = digits.length - 1; i >= 0; i--) {
          let digit = Number(digits[i]);
          if (shouldDouble) {
            digit *= 2;
            if (digit > 9) digit -= 9;
          }
          sum += digit;
          shouldDouble = !shouldDouble;
        }
        return { valid: sum % 10 === 0 };
      });

      add("data_url", ({ value }) => ({
        valid:
          isSkippable(value) ||
          /^data:([a-z]+\/[a-z0-9.+-]+)(;[a-z0-9\-]+=[\w\-]+)*(;base64)?,.*$/i.test(String(value)),
      }));

      add("doesnt_end_with", ({ value, rule }) => ({
        valid:
          isSkippable(value) ||
          !rule.args.some((suffix) => String(value).endsWith(suffix)),
        meta: { values: rule.args.join(", ") },
      }));

      add("doesnt_start_with", ({ value, rule }) => ({
        valid:
          isSkippable(value) ||
          !rule.args.some((prefix) => String(value).startsWith(prefix)),
        meta: { values: rule.args.join(", ") },
      }));

      add("domain", ({ value }) => ({
        valid:
          isSkippable(value) ||
          /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i.test(String(value)),
      }));

      add("email", ({ value }) => ({
        valid: isSkippable(value) || SIMPLE_EMAIL_REGEX.test(String(value)),
      }));

      add("ends_with", ({ value, rule }) => ({
        valid:
          isSkippable(value) ||
          rule.args.some((suffix) => String(value).endsWith(suffix)),
        meta: { values: rule.args.join(", ") },
      }));

      add("hex_color", ({ value }) => ({
        valid:
          isSkippable(value) ||
          /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(String(value)),
      }));

      add("iban", ({ value }) => {
        if (isSkippable(value)) return { valid: true };
        const iban = String(value).replace(/\s+/g, "").toUpperCase();
        if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return { valid: false };
        const rearranged = iban.slice(4) + iban.slice(0, 4);
        const numeric = rearranged.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
        let remainder = 0;
        for (let i = 0; i < numeric.length; i++) {
          remainder = (remainder * 10 + Number(numeric[i])) % 97;
        }
        return { valid: remainder === 1 };
      });

      add("ip", ({ value }) => ({
        valid:
          isSkippable(value) || isIPv4(String(value)) || isIPv6(String(value)),
      }));

      add("ipv4", ({ value }) => ({
        valid: isSkippable(value) || isIPv4(String(value)),
      }));

      add("ipv6", ({ value }) => ({
        valid: isSkippable(value) || isIPv6(String(value)),
      }));

      add("json", ({ value }) => ({
        valid: isSkippable(value) || isJson(String(value)),
      }));

      add("jwt", ({ value }) => ({
        valid:
          isSkippable(value) ||
          /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(String(value)),
      }));

      add("lowercase", ({ value }) => ({
        valid:
          isSkippable(value) || String(value) === String(value).toLowerCase(),
      }));

      add("mac_address", ({ value }) => ({
        valid:
          isSkippable(value) ||
          /^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/.test(String(value)),
      }));

      add("no_whitespace", ({ value }) => ({
        valid: isSkippable(value) || !/\s/.test(String(value)),
      }));

      add("not_regex", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        const regex = makeRegex(rule.rawArgString);
        return { valid: regex ? !regex.test(String(value)) : false };
      });

      add("phone", ({ value }) => {
        if (isSkippable(value)) return { valid: true };
        const cleaned = String(value).replace(/[\s\-().]/g, "");
        return { valid: /^\+?\d{7,15}$/.test(cleaned) };
      });

      add("regex", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        const regex = makeRegex(rule.rawArgString);
        return { valid: regex ? regex.test(String(value)) : false };
      });

      add("safe_url", ({ value }) => {
        if (isSkippable(value)) return { valid: true };
        try {
          const url = new URL(String(value));
          return { valid: ["http:", "https:", "mailto:"].includes(url.protocol) };
        } catch {
          return { valid: false };
        }
      });

      add("semver", ({ value }) => ({
        valid:
          isSkippable(value) ||
          /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.test(
            String(value),
          ),
      }));

      add("slug", ({ value }) => ({
        valid: isSkippable(value) || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(value)),
      }));

      add("starts_with", ({ value, rule }) => ({
        valid:
          isSkippable(value) ||
          rule.args.some((prefix) => String(value).startsWith(prefix)),
        meta: { values: rule.args.join(", ") },
      }));

      add("string", ({ value }) => ({
        valid: isSkippable(value) || typeof value === "string",
      }));

      add("strong_password", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        const s = String(value);
        const minLen = rule.args[0] ? Number(rule.args[0]) : 8;
        const ok =
          s.length >= minLen &&
          /[a-z]/.test(s) &&
          /[A-Z]/.test(s) &&
          /\d/.test(s) &&
          /[^A-Za-z0-9\s]/.test(s);
        return { valid: ok, meta: { min: minLen } };
      });

      add("ulid", ({ value }) => ({
        valid:
          isSkippable(value) ||
          /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(String(value)),
      }));

      add("uppercase", ({ value }) => ({
        valid:
          isSkippable(value) || String(value) === String(value).toUpperCase(),
      }));

      add("url", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        try {
          const url = new URL(String(value));
          if (rule.args.length === 0) return { valid: true };
          const protocol = url.protocol.replace(":", "");
          return { valid: rule.args.includes(protocol) };
        } catch {
          return { valid: false };
        }
      });

      add("uuid", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        const v = String(value);
        const generic =
          /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
            v,
          );
        if (!generic) return { valid: false };
        if (rule.args.length === 0) return { valid: true };
        const version = String(rule.args[0]);
        const actualVersion = v.split("-")[2][0];
        return { valid: version === actualVersion };
      });

      add("after", ({ value, rule, get }) => {
        if (isSkippable(value)) return { valid: true };
        const left = toTime(value);
        const right = resolveDateArg(rule.args[0], get);
        return {
          valid: left !== null && right !== null && left > right,
          meta: { date: rule.args[0] },
        };
      });

      add("after_or_equal", ({ value, rule, get }) => {
        if (isSkippable(value)) return { valid: true };
        const left = toTime(value);
        const right = resolveDateArg(rule.args[0], get);
        return {
          valid: left !== null && right !== null && left >= right,
          meta: { date: rule.args[0] },
        };
      });

      add("age_max", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        const dob = new Date(value);
        if (Number.isNaN(dob.getTime())) return { valid: false, meta: { max: rule.args[0] } };
        const maxAge = Number(rule.args[0]);
        const today = new Date();
        let age = today.getFullYear() - dob.getFullYear();
        const m = today.getMonth() - dob.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
        return { valid: age <= maxAge, meta: { max: maxAge } };
      });

      add("age_min", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        const dob = new Date(value);
        if (Number.isNaN(dob.getTime())) return { valid: false, meta: { min: rule.args[0] } };
        const minAge = Number(rule.args[0]);
        const today = new Date();
        let age = today.getFullYear() - dob.getFullYear();
        const m = today.getMonth() - dob.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
        return { valid: age >= minAge, meta: { min: minAge } };
      });

      add("before", ({ value, rule, get }) => {
        if (isSkippable(value)) return { valid: true };
        const left = toTime(value);
        const right = resolveDateArg(rule.args[0], get);
        return {
          valid: left !== null && right !== null && left < right,
          meta: { date: rule.args[0] },
        };
      });

      add("before_or_equal", ({ value, rule, get }) => {
        if (isSkippable(value)) return { valid: true };
        const left = toTime(value);
        const right = resolveDateArg(rule.args[0], get);
        return {
          valid: left !== null && right !== null && left <= right,
          meta: { date: rule.args[0] },
        };
      });

      add("date", ({ value }) => ({
        valid: isSkippable(value) || isValidDate(value),
      }));

      add("date_equals", ({ value, rule, get }) => {
        if (isSkippable(value)) return { valid: true };
        const left = toTime(value);
        const right = resolveDateArg(rule.args[0], get);
        return {
          valid: left !== null && right !== null && left === right,
          meta: { date: rule.args[0] },
        };
      });

      add("date_format", ({ value, rule }) => ({
        valid:
          isSkippable(value) || matchesDateFormat(String(value), rule.args[0]),
        meta: { format: rule.args[0] },
      }));

      add("timezone", ({ value }) => {
        if (isSkippable(value)) return { valid: true };
        try {
          Intl.DateTimeFormat(undefined, { timeZone: String(value) });
          return { valid: true };
        } catch {
          return { valid: false };
        }
      });

      add("between", ({ value, rule, fieldRules }) => ({
        valid: checkBetween(value, rule.args[0], rule.args[1], hasNumericRule(fieldRules)),
        meta: { min: rule.args[0], max: rule.args[1] },
      }));

      add("decimal", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        if (!isNumeric(value)) return { valid: false };
        const text = String(value);
        const decimals = (text.split(".")[1] || "").length;
        const min = Number(rule.args[0]);
        const max = rule.args[1] !== undefined ? Number(rule.args[1]) : min;
        return {
          valid: decimals >= min && decimals <= max,
          meta: { min, max },
        };
      });

      add("different", ({ value, rule, get, attribute }) => {
        const other = rule.args[0];
        return {
          valid: value !== get(other),
          meta: { other: attribute(other) },
        };
      });

      add("digits", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        const digits = String(value);
        return {
          valid: /^\d+$/.test(digits) && digits.length === Number(rule.args[0]),
          meta: { digits: rule.args[0] },
        };
      });

      add("digits_between", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        const digits = String(value);
        const min = Number(rule.args[0]);
        const max = Number(rule.args[1]);
        return {
          valid:
            /^\d+$/.test(digits) &&
            digits.length >= min &&
            digits.length <= max,
          meta: { min, max },
        };
      });

      add("even", ({ value }) => ({
        valid: isSkippable(value) || (isIntegerLike(value) && Number(value) % 2 === 0),
      }));

      add("gt", ({ value, rule, get }) => ({
        valid: compareSameType(
          value,
          resolveValueOrField(rule.args[0], get),
          ">",
        ),
        meta: { value: rule.args[0] },
      }));

      add("gte", ({ value, rule, get }) => ({
        valid: compareSameType(
          value,
          resolveValueOrField(rule.args[0], get),
          ">=",
        ),
        meta: { value: rule.args[0] },
      }));

      add("integer", ({ value, rule }) => ({
        valid:
          isSkippable(value) ||
          isIntegerLike(value, rule.args.includes("strict")),
      }));

      add("lt", ({ value, rule, get }) => ({
        valid: compareSameType(
          value,
          resolveValueOrField(rule.args[0], get),
          "<",
        ),
        meta: { value: rule.args[0] },
      }));

      add("lte", ({ value, rule, get }) => ({
        valid: compareSameType(
          value,
          resolveValueOrField(rule.args[0], get),
          "<=",
        ),
        meta: { value: rule.args[0] },
      }));

      add("max", ({ value, rule, fieldRules }) => ({
        valid: checkMax(value, rule.args[0], hasNumericRule(fieldRules)),
        meta: { max: rule.args[0] },
      }));

      add("max_digits", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        const digits = String(value);
        return {
          valid: /^\d+$/.test(digits) && digits.length <= Number(rule.args[0]),
          meta: { max: rule.args[0] },
        };
      });

      add("min", ({ value, rule, fieldRules }) => ({
        valid: checkMin(value, rule.args[0], hasNumericRule(fieldRules)),
        meta: { min: rule.args[0] },
      }));

      add("min_digits", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        const digits = String(value);
        return {
          valid: /^\d+$/.test(digits) && digits.length >= Number(rule.args[0]),
          meta: { min: rule.args[0] },
        };
      });

      add("multiple_of", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        if (!isNumeric(value)) return { valid: false, meta: { value: rule.args[0] } };
        const base = Number(rule.args[0]);
        if (base === 0) return { valid: false, meta: { value: rule.args[0] } };
        const quotient = Number(value) / base;
        return {
          valid: Math.abs(quotient - Math.round(quotient)) < 1e-10,
          meta: { value: rule.args[0] },
        };
      });

      add("negative", ({ value }) => ({
        valid: isSkippable(value) || (isNumeric(value) && Number(value) < 0),
      }));

      add("numeric", ({ value, rule }) => ({
        valid:
          isSkippable(value) || isNumeric(value, rule.args.includes("strict")),
      }));

      add("odd", ({ value }) => ({
        valid: isSkippable(value) || (isIntegerLike(value) && Math.abs(Number(value) % 2) === 1),
      }));

      add("positive", ({ value }) => ({
        valid: isSkippable(value) || (isNumeric(value) && Number(value) > 0),
      }));

      add("same", ({ value, rule, get, attribute }) => {
        const other = rule.args[0];
        return {
          valid: value === get(other),
          meta: { other: attribute(other) },
        };
      });

      add("size", ({ value, rule, fieldRules }) => ({
        valid: checkSize(value, rule.args[0], hasNumericRule(fieldRules)),
        meta: { size: rule.args[0] },
      }));

      add("array", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        if (!Array.isArray(value) && !isPlainObject(value))
          return { valid: false };
        if (rule.args.length > 0 && isPlainObject(value)) {
          const keys = Object.keys(value);
          const invalidKey = keys.some((k) => !rule.args.includes(k));
          return { valid: !invalidKey };
        }
        return { valid: true };
      });

      add("contains", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        if (!Array.isArray(value)) return { valid: false, meta: { values: rule.args.join(", ") } };
        return {
          valid: rule.args.every((item) =>
            value.map(String).includes(String(item)),
          ),
          meta: { values: rule.args.join(", ") },
        };
      });

      add("distinct", ({ value, field, pattern, data, validator, rule }) => {
        let list;
        if (pattern && pattern.includes("*")) {
          const targets = validator._expandFieldPattern(pattern);
          list = targets.map((t) => getPath(data, t.path));
        } else {
          const parentPath = parentOfWildcardPath(field);
          if (!parentPath) return { valid: true };
          const parent = getPath(data, parentPath);
          if (!Array.isArray(parent)) return { valid: true };
          list = parent;
        }

        const strict = rule.args.includes("strict");
        const ignoreCase = rule.args.includes("ignore_case");
        const normalized = list.map((v) =>
          ignoreCase && typeof v === "string" ? v.toLowerCase() : v,
        );

        const current =
          ignoreCase && typeof value === "string" ? value.toLowerCase() : value;

        const matches = strict
          ? normalized.filter((v) => v === current).length
          : normalized.filter((v) => String(v) === String(current)).length;

        return { valid: matches <= 1 };
      });

      add("doesnt_contain", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        if (!Array.isArray(value)) return { valid: false, meta: { values: rule.args.join(", ") } };
        return {
          valid: !rule.args.some((item) =>
            value.map(String).includes(String(item)),
          ),
          meta: { values: rule.args.join(", ") },
        };
      });

      add("in", ({ value, rule }) => ({
        valid:
          isSkippable(value) || rule.args.map(String).includes(String(value)),
        meta: { values: rule.args.join(", ") },
      }));

      add("in_array", ({ value, rule, get, attribute }) => {
        const path = (rule.args[0] || "").replace(/\.\*$/, "");
        const list = get(path);
        const meta = { other: attribute(path) };
        if (!Array.isArray(list)) return { valid: false, meta };
        return { valid: list.map(String).includes(String(value)), meta };
      });

      add("in_array_keys", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        if (!isPlainObject(value)) return { valid: false };
        const keys = Object.keys(value);
        return { valid: rule.args.some((key) => keys.includes(key)) };
      });

      add("list", ({ value }) => {
        if (isSkippable(value)) return { valid: true };
        if (!Array.isArray(value)) return { valid: false };
        for (let i = 0; i < value.length; i++) {
          if (!(i in value)) return { valid: false };
        }
        return { valid: true };
      });

      add("max_keys", ({ value, rule }) => ({
        valid: isSkippable(value) || (isPlainObject(value) && Object.keys(value).length <= Number(rule.args[0])),
        meta: { max: rule.args[0] },
      }));

      add("min_keys", ({ value, rule }) => ({
        valid: isSkippable(value) || (isPlainObject(value) && Object.keys(value).length >= Number(rule.args[0])),
        meta: { min: rule.args[0] },
      }));

      add("not_in", ({ value, rule }) => ({
        valid:
          isSkippable(value) || !rule.args.map(String).includes(String(value)),
      }));

      add("required_array_keys", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        const meta = { values: rule.args.join(", ") };
        if (!isPlainObject(value)) return { valid: false, meta };
        return {
          valid: rule.args.every((key) =>
            Object.prototype.hasOwnProperty.call(value, key),
          ),
          meta,
        };
      });

      add("unique_items", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        if (!Array.isArray(value)) return { valid: false };
        const ignoreCase = rule.args.includes("ignore_case");
        const normalized = value.map((item) =>
          ignoreCase && typeof item === "string" ? item.toLowerCase() : item,
        );
        return { valid: new Set(normalized).size === normalized.length };
      });

      add("dimensions", async ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        if (!isFileObject(value)) return { valid: false };
        if (!canReadImageFile()) {
          return {
            valid: false,
            meta: {
              customMessage:
                'Rule "dimensions" requires browser File and Image support.',
            },
          };
        }

        const info = await getImageDimensions(value);
        if (!info) return { valid: false };

        const opts = parseKeyValueArgs(rule.args);
        const { width, height } = info;

        if (opts.min_width && width < Number(opts.min_width)) return { valid: false };
        if (opts.max_width && width > Number(opts.max_width)) return { valid: false };
        if (opts.min_height && height < Number(opts.min_height)) return { valid: false };
        if (opts.max_height && height > Number(opts.max_height)) return { valid: false };
        if (opts.width && width !== Number(opts.width)) return { valid: false };
        if (opts.height && height !== Number(opts.height)) return { valid: false };
        if (opts.ratio) {
          const expected = parseRatio(opts.ratio);
          const actual = width / height;
          if (Math.abs(actual - expected) > 0.01) return { valid: false };
        }

        return { valid: true };
      });

      add("encoding", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        if (isFileObject(value)) return { valid: true };
        const encoding = (rule.args[0] || "").toLowerCase();
        if (!encoding || encoding === "utf-8" || encoding === "utf8") {
          return { valid: true };
        }
        return { valid: false };
      });

      add("extensions", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        const meta = { values: rule.args.join(", ") };
        if (!isFileObject(value)) return { valid: false, meta };
        const ext = getFileExtension(value.name);
        return { valid: rule.args.includes(ext), meta };
      });

      add("file", ({ value }) => ({
        valid: isSkippable(value) || isFileObject(value),
      }));

      add("image", async ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        if (!isFileObject(value)) return { valid: false };
        const allowSvg = rule.args.includes("allow_svg");
        const mime = value.type || "";
        const allowed = allowSvg
          ? /^image\/(jpeg|png|bmp|gif|webp|avif|heic|heif|svg\+xml)$/i
          : /^image\/(jpeg|png|bmp|gif|webp|avif|heic|heif)$/i;
        return { valid: allowed.test(mime) };
      });

      add("mimes", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        const meta = { values: rule.args.join(", ") };
        if (!isFileObject(value)) return { valid: false, meta };
        const ext = getFileExtension(value.name);
        return { valid: rule.args.includes(ext), meta };
      });

      add("mimetypes", ({ value, rule }) => {
        if (isSkippable(value)) return { valid: true };
        const meta = { values: rule.args.join(", ") };
        if (!isFileObject(value)) return { valid: false, meta };
        const mime = value.type || "";
        return {
          valid: rule.args.some((allowed) => mimeMatches(mime, allowed)),
          meta,
        };
      });

      add("current_password", async ({ value, field, data, rule, adapters }) => {
        if (isSkippable(value)) return { valid: true };
        if (typeof adapters.current_password !== "function") {
          return {
            valid: false,
            meta: {
              customMessage:
                'Rule "current_password" requires adapters.current_password.',
            },
          };
        }
        return {
          valid: Boolean(
            await adapters.current_password({
              value,
              field,
              data,
              arg: rule.rawArgString,
              rule,
            }),
          ),
        };
      });

      add("enum", async ({ value, rule, adapters }) => {
        if (isSkippable(value)) return { valid: true };
        if (typeof adapters.enum === "function") {
          return { valid: Boolean(await adapters.enum(value, rule.args)) };
        }
        return { valid: rule.args.includes(String(value)) };
      });

      add("exists", async ({ value, field, data, rule, adapters }) => {
        if (isSkippable(value)) return { valid: true };
        if (typeof adapters.exists !== "function") {
          return {
            valid: false,
            meta: { customMessage: 'Rule "exists" requires adapters.exists.' },
          };
        }
        return {
          valid: Boolean(
            await adapters.exists({
              value,
              field,
              data,
              arg: rule.rawArgString,
              rule,
            }),
          ),
        };
      });

      add("unique", async ({ value, field, data, rule, adapters }) => {
        if (isSkippable(value)) return { valid: true };
        if (typeof adapters.unique !== "function") {
          return {
            valid: false,
            meta: { customMessage: 'Rule "unique" requires adapters.unique.' },
          };
        }
        return {
          valid: Boolean(
            await adapters.unique({
              value,
              field,
              data,
              arg: rule.rawArgString,
              rule,
            }),
          ),
        };
      });

      add("any_of", ({ value, rule, validator, field, pattern, exists, asyncMode }) => {
        const groups = splitAnyOfGroups(rule.rawArgString || "");
        if (groups.length === 0) return { valid: true };

        if (asyncMode) {
          return (async () => {
            for (const group of groups) {
              const tempRules = group.map(parseRule);
              const groupNames = tempRules.map((r) => r.name);
              let ok = true;

              for (const tempRule of tempRules) {
                const res = await validator._runRule(
                  tempRule,
                  field,
                  value,
                  exists,
                  true,
                  pattern,
                  groupNames,
                );
                if (!res.valid) {
                  ok = false;
                  break;
                }
              }

              if (ok) return { valid: true };
            }

            return { valid: false };
          })();
        }

        for (const group of groups) {
          const tempRules = group.map(parseRule);
          const groupNames = tempRules.map((r) => r.name);
          let ok = true;

          for (const tempRule of tempRules) {
            const res = validator._runRule(
              tempRule,
              field,
              value,
              exists,
              false,
              pattern,
              groupNames,
            );
            if (isPromise(res)) {
              return {
                valid: false,
                meta: {
                  customMessage: `Rule "any_of" with async rules requires validateAsync().`,
                },
              };
            }
            if (!res.valid) {
              ok = false;
              break;
            }
          }

          if (ok) return { valid: true };
        }

        return { valid: false };
      });

      add("bail", () => ({ valid: true }));
      add("nullable", () => ({ valid: true }));
      add("sometimes", () => ({ valid: true }));
      add("exclude", () => ({ valid: true, exclude: true }));

      add("exclude_if", ({ rule, get }) => {
        const other = rule.args[0];
        const values = rule.args.slice(1);
        return { valid: true, exclude: values.includes(String(get(other))) };
      });

      add("exclude_unless", ({ rule, get }) => {
        const other = rule.args[0];
        const values = rule.args.slice(1);
        return { valid: true, exclude: !values.includes(String(get(other))) };
      });

      add("exclude_with", ({ rule, get }) => ({
        valid: true,
        exclude: rule.args.some((field) => !isEmptyForRequired(get(field))),
      }));

      add("exclude_with_all", ({ rule, get }) => ({
        valid: true,
        exclude: rule.args.every((field) => !isEmptyForRequired(get(field))),
      }));

      add("exclude_without", ({ rule, get }) => ({
        valid: true,
        exclude: rule.args.some((field) => isEmptyForRequired(get(field))),
      }));

      add("exclude_without_all", ({ rule, get }) => ({
        valid: true,
        exclude: !rule.args.every((field) => !isEmptyForRequired(get(field))),
      }));

      add("filled", ({ exists, value }) => ({
        valid: !exists || !isEmptyForRequired(value),
      }));

      add("missing", ({ exists }) => ({ valid: !exists }));

      add("missing_if", ({ exists, rule, get }) => {
        const other = rule.args[0];
        const values = rule.args.slice(1);
        return { valid: !values.includes(String(get(other))) || !exists };
      });

      add("missing_unless", ({ exists, rule, get }) => {
        const other = rule.args[0];
        const values = rule.args.slice(1);
        return { valid: values.includes(String(get(other))) || !exists };
      });

      add("missing_with", ({ exists, rule, get }) => ({
        valid: !rule.args.some((f) => !isEmptyForRequired(get(f))) || !exists,
      }));

      add("missing_with_all", ({ exists, rule, get }) => ({
        valid: !rule.args.every((f) => !isEmptyForRequired(get(f))) || !exists,
      }));

      add("missing_without", ({ exists, rule, get }) => ({
        valid: !rule.args.some((f) => isEmptyForRequired(get(f))) || !exists,
      }));

      add("missing_without_all", ({ exists, rule, get }) => ({
        valid: !rule.args.every((f) => isEmptyForRequired(get(f))) || !exists,
      }));

      add("present", ({ exists }) => ({ valid: exists }));

      add("present_if", ({ exists, rule, get }) => {
        const other = rule.args[0];
        const values = rule.args.slice(1);
        return { valid: !values.includes(String(get(other))) || exists };
      });

      add("present_unless", ({ exists, rule, get }) => {
        const other = rule.args[0];
        const values = rule.args.slice(1);
        return { valid: values.includes(String(get(other))) || exists };
      });

      add("present_with", ({ exists, rule, get }) => ({
        valid: !rule.args.some((f) => !isEmptyForRequired(get(f))) || exists,
      }));

      add("present_with_all", ({ exists, rule, get }) => ({
        valid: !rule.args.every((f) => !isEmptyForRequired(get(f))) || exists,
      }));

      add("present_without", ({ exists, rule, get }) => ({
        valid: !rule.args.some((f) => isEmptyForRequired(get(f))) || exists,
      }));

      add("present_without_all", ({ exists, rule, get }) => ({
        valid: !rule.args.every((f) => isEmptyForRequired(get(f))) || exists,
      }));

      add("prohibited", ({ exists, value }) => ({
        valid: !exists || isEmptyForRequired(value),
      }));

      add("prohibited_if", ({ exists, value, rule, get }) => {
        const other = rule.args[0];
        const values = rule.args.slice(1);
        const prohibited = values.includes(String(get(other)));
        return { valid: !prohibited || !exists || isEmptyForRequired(value) };
      });

      add("prohibited_if_accepted", ({ exists, value, rule, get }) => {
        const prohibited = ACCEPTED_VALUES.has(
          normalizeBooleanWord(get(rule.args[0])),
        );
        return { valid: !prohibited || !exists || isEmptyForRequired(value) };
      });

      add("prohibited_if_declined", ({ exists, value, rule, get }) => {
        const prohibited = DECLINED_VALUES.has(
          normalizeBooleanWord(get(rule.args[0])),
        );
        return { valid: !prohibited || !exists || isEmptyForRequired(value) };
      });

      add("prohibited_unless", ({ exists, value, rule, get }) => {
        const other = rule.args[0];
        const values = rule.args.slice(1);
        const prohibited = !values.includes(String(get(other)));
        return { valid: !prohibited || !exists || isEmptyForRequired(value) };
      });

      add("prohibits", ({ exists, value, rule, get }) => {
        if (!exists || isEmptyForRequired(value)) return { valid: true };
        return {
          valid: rule.args.every((field) => isEmptyForRequired(get(field))),
        };
      });

      add("required", ({ exists, value }) => ({
        valid: exists && !isEmptyForRequired(value),
      }));

      add("required_if", ({ value, rule, get, attribute }) => {
        const other = rule.args[0];
        const values = rule.args.slice(1);
        const otherValue = get(other);
        const required = values.includes(String(otherValue));
        return {
          valid: !required || !isEmptyForRequired(value),
          meta: { other: attribute(other), value: otherValue },
        };
      });

      add("required_if_accepted", ({ value, rule, get, attribute }) => {
        const other = rule.args[0];
        const required = ACCEPTED_VALUES.has(normalizeBooleanWord(get(other)));
        return {
          valid: !required || !isEmptyForRequired(value),
          meta: { other: attribute(other), value: get(other) },
        };
      });

      add("required_if_declined", ({ value, rule, get, attribute }) => {
        const other = rule.args[0];
        const required = DECLINED_VALUES.has(normalizeBooleanWord(get(other)));
        return {
          valid: !required || !isEmptyForRequired(value),
          meta: { other: attribute(other), value: get(other) },
        };
      });

      add("required_unless", ({ value, rule, get, attribute }) => {
        const other = rule.args[0];
        const allowed = rule.args.slice(1);
        const otherValue = get(other);
        const required = !allowed.includes(String(otherValue));
        return {
          valid: !required || !isEmptyForRequired(value),
          meta: { other: attribute(other), value: otherValue },
        };
      });

      add("required_with", ({ value, rule, get, attribute }) => {
        const related = rule.args;
        const required = related.some((f) => !isEmptyForRequired(get(f)));
        return {
          valid: !required || !isEmptyForRequired(value),
          meta: { other: related.map(attribute).join(", ") },
        };
      });

      add("required_with_all", ({ value, rule, get, attribute }) => {
        const related = rule.args;
        const required = related.every((f) => !isEmptyForRequired(get(f)));
        return {
          valid: !required || !isEmptyForRequired(value),
          meta: { other: related.map(attribute).join(", ") },
        };
      });

      add("required_without", ({ value, rule, get, attribute }) => {
        const related = rule.args;
        const required = related.some((f) => isEmptyForRequired(get(f)));
        return {
          valid: !required || !isEmptyForRequired(value),
          meta: { other: related.map(attribute).join(", ") },
        };
      });

      add("required_without_all", ({ value, rule, get, attribute }) => {
        const related = rule.args;
        const required = related.every((f) => isEmptyForRequired(get(f)));
        return {
          valid: !required || !isEmptyForRequired(value),
          meta: { other: related.map(attribute).join(", ") },
        };
      });

      add("required_without_any", ({ value, rule, get, attribute }) => {
        const related = rule.args;
        const required = related.some((f) => isEmptyForRequired(get(f)));
        return {
          valid: !required || !isEmptyForRequired(value),
          meta: { other: related.map(attribute).join(", ") },
        };
      });
    }
  }

  class FormRequest {
    stopOnFirstFailure = false;
    failOnUnknownFields = false;
    errorBag = "default";

    constructor(data = {}, context = {}) {
      this._data = deepClone(data);
      this.context = context;
      this._validator = null;
      this._validated = null;
    }

    authorize() {
      return true;
    }

    prepareForValidation() { }

    rules() {
      return {};
    }

    messages() {
      return {};
    }

    attributes() {
      return {};
    }

    values() {
      return {};
    }

    adapters() {
      return {};
    }

    extend() {
      return {};
    }

    after() {
      return [];
    }

    passedValidation() { }

    input(key, defaultValue = undefined) {
      return getPath(this._data, key, defaultValue);
    }

    all() {
      return deepClone(this._data);
    }

    merge(partial = {}) {
      this._data = deepMerge(this._data, partial);
      if (this._validated !== null) {
        this._validated = deepMerge(this._validated, partial);
        if (this._validator) {
          this._validator._validated = deepClone(this._validated);
        }
      }
      return this;
    }

    replace(newData = {}) {
      this._data = deepClone(newData);
      if (this._validated !== null) {
        this._validated = deepClone(newData);
        if (this._validator) {
          this._validator._validated = deepClone(this._validated);
        }
      }
      return this;
    }

    _buildValidator() {
      const rules = this.rules();
      const validator = FieldCraft.make({
        data: this._data,
        rules,
        messages: this.messages(),
        attributes: this.attributes(),
        values: this.values(),
        adapters: this.adapters(),
        extend: this.extend(),
        stopOnFirstFailure: this.stopOnFirstFailure,
      });

      const afterHooks = [...this.after()];
      if (this.failOnUnknownFields) {
        const allowedTopKeys = new Set(
          Object.keys(rules).map((k) => toPathSegments(k)[0]),
        );
        afterHooks.push(({ addError }) => {
          for (const key of Object.keys(this._data)) {
            if (!allowedTopKeys.has(key)) {
              addError(key, `The ${key} field is not allowed.`);
            }
          }
        });
      }

      for (const hook of afterHooks) {
        validator.after(hook);
      }

      this._validator = validator;
      return validator;
    }

    validate() {
      if (!this.authorize()) {
        throw new AuthorizationException();
      }
      this.prepareForValidation();

      const validator = this._buildValidator();
      const result = validator.validateSync();

      if (result.fails) {
        throw new ValidationException(validator, this.errorBag);
      }

      this._validated = result.validated;
      this.passedValidation();
      return this.validated();
    }

    async validateAsync() {
      if (!(await this.authorize())) {
        throw new AuthorizationException();
      }
      await this.prepareForValidation();

      const validator = this._buildValidator();
      const result = await validator.validateAsync();

      if (result.fails) {
        throw new ValidationException(validator, this.errorBag);
      }

      this._validated = result.validated;
      await this.passedValidation();
      return this.validated();
    }

    validated() {
      if (!this._validated) {
        return this.validate();
      }
      return deepClone(this._validated);
    }

    safe() {
      this.validated();
      return this._validator.safe();
    }

    errors() {
      return this._validator ? this._validator.errors() : new MessageBag();
    }
  }

  const defaultMessages = {
    accepted: "The :attribute field must be accepted.",
    accepted_if: "The :attribute field must be accepted when :other is :value.",
    active_url: "The :attribute is not a valid URL.",
    after: "The :attribute must be a date after :date.",
    after_or_equal: "The :attribute must be a date after or equal to :date.",
    age_max: "The :attribute must not exceed :max years old.",
    age_min: "You must be at least :min years old for :attribute.",
    alpha: "The :attribute field must only contain letters.",
    alpha_dash: "The :attribute field must only contain letters, numbers, dashes, and underscores.",
    alpha_num: "The :attribute field must only contain letters and numbers.",
    any_of: "The :attribute field is invalid.",
    array: "The :attribute must be an array.",
    ascii: "The :attribute field must only contain ASCII characters.",
    base64: "The :attribute must be a valid Base64 string.",
    before: "The :attribute must be a date before :date.",
    before_or_equal: "The :attribute must be a date before or equal to :date.",
    between: "The :attribute must be between :min and :max.",
    boolean: "The :attribute field must be true or false.",
    color: "The :attribute must be a valid CSS color.",
    confirmed: "The :attribute confirmation does not match.",
    contains: "The :attribute field must contain all required values.",
    credit_card: "The :attribute must be a valid credit card number.",
    current_password: "The password is incorrect.",
    data_url: "The :attribute must be a valid data URL.",
    date: "The :attribute is not a valid date.",
    date_equals: "The :attribute must be a date equal to :date.",
    date_format: "The :attribute does not match the format :format.",
    decimal: "The :attribute must have the correct number of decimal places.",
    declined: "The :attribute field must be declined.",
    declined_if: "The :attribute field must be declined when :other is :value.",
    different: "The :attribute and :other must be different.",
    digits: "The :attribute must be :digits digits.",
    digits_between: "The :attribute must be between :min and :max digits.",
    dimensions: "The :attribute has invalid image dimensions.",
    distinct: "The :attribute field has a duplicate value.",
    doesnt_contain: "The :attribute field contains a forbidden value.",
    doesnt_end_with: "The :attribute field must not end with one of the given values.",
    doesnt_start_with: "The :attribute field must not start with one of the given values.",
    domain: "The :attribute must be a valid domain name.",
    email: "The :attribute must be a valid email address.",
    encoding: "The :attribute has an invalid encoding.",
    ends_with: "The :attribute field must end with one of the given values.",
    enum: "The selected :attribute is invalid.",
    even: "The :attribute must be an even integer.",
    exclude_with_all: "The :attribute field is excluded when all related fields are present.",
    exclude_without_all: "The :attribute field is excluded unless all related fields are present.",
    exists: "The selected :attribute is invalid.",
    extensions: "The :attribute must have a valid file extension.",
    file: "The :attribute must be a file.",
    filled: "The :attribute field must not be empty.",
    gt: "The :attribute must be greater than :value.",
    gte: "The :attribute must be greater than or equal to :value.",
    hex_color: "The :attribute must be a valid hexadecimal color.",
    iban: "The :attribute must be a valid IBAN.",
    image: "The :attribute must be an image.",
    in: "The selected :attribute is invalid.",
    in_array: "The :attribute field does not exist in :other.",
    in_array_keys: "The :attribute field must contain at least one of the specified keys.",
    integer: "The :attribute must be an integer.",
    ip: "The :attribute must be a valid IP address.",
    ipv4: "The :attribute must be a valid IPv4 address.",
    ipv6: "The :attribute must be a valid IPv6 address.",
    json: "The :attribute must be a valid JSON string.",
    jwt: "The :attribute must be a valid JWT.",
    list: "The :attribute must be a list.",
    lowercase: "The :attribute must be lowercase.",
    lt: "The :attribute must be less than :value.",
    lte: "The :attribute must be less than or equal to :value.",
    mac_address: "The :attribute must be a valid MAC address.",
    max: "The :attribute must not be greater than :max.",
    max_digits: "The :attribute must not have more than :max digits.",
    max_keys: "The :attribute must not have more than :max keys.",
    mimetypes: "The :attribute must be a file of type: :values.",
    mimes: "The :attribute must be a file of type: :values.",
    min: "The :attribute must be at least :min.",
    min_digits: "The :attribute must have at least :min digits.",
    min_keys: "The :attribute must have at least :min keys.",
    missing: "The :attribute field must be missing.",
    missing_if: "The :attribute field must be missing when the condition is met.",
    missing_unless: "The :attribute field must be missing unless the condition is met.",
    missing_with: "The :attribute field must be missing when related fields are present.",
    missing_with_all: "The :attribute field must be missing when all related fields are present.",
    missing_without: "The :attribute field must be missing when any related field is missing.",
    missing_without_all: "The :attribute field must be missing when all related fields are missing.",
    multiple_of: "The :attribute must be a multiple of :value.",
    negative: "The :attribute must be a negative number.",
    no_whitespace: "The :attribute must not contain whitespace.",
    not_in: "The selected :attribute is invalid.",
    not_regex: "The :attribute format is invalid.",
    numeric: "The :attribute must be a number.",
    odd: "The :attribute must be an odd integer.",
    phone: "The :attribute must be a valid phone number.",
    positive: "The :attribute must be a positive number.",
    present: "The :attribute field must be present.",
    present_if: "The :attribute field must be present when the condition is met.",
    present_unless: "The :attribute field must be present unless the condition is met.",
    present_with: "The :attribute field must be present when related fields are present.",
    present_with_all: "The :attribute field must be present when all related fields are present.",
    present_without: "The :attribute field must be present when any related field is missing.",
    present_without_all: "The :attribute field must be present when all related fields are missing.",
    prohibited: "The :attribute field is prohibited.",
    prohibited_if: "The :attribute field is prohibited when the condition is met.",
    prohibited_if_accepted: "The :attribute field is prohibited when the condition is accepted.",
    prohibited_if_declined: "The :attribute field is prohibited when the condition is declined.",
    prohibited_unless: "The :attribute field is prohibited unless the condition is met.",
    prohibits: "The :attribute field prohibits the presence of related fields.",
    regex: "The :attribute format is invalid.",
    required: "The :attribute field is required.",
    required_array_keys: "The :attribute field must contain entries for: :values.",
    required_if: "The :attribute field is required when :other is :value.",
    required_if_accepted: "The :attribute field is required when :other is accepted.",
    required_if_declined: "The :attribute field is required when :other is declined.",
    required_unless: "The :attribute field is required unless :other is :value.",
    required_with: "The :attribute field is required when :other is present.",
    required_with_all: "The :attribute field is required when :other is present.",
    required_without: "The :attribute field is required when :other is missing.",
    required_without_all: "The :attribute field is required when :other is missing.",
    required_without_any: "The :attribute field is required when any of :other are missing.",
    safe_url: "The :attribute must be a safe http, https, or mailto URL.",
    same: "The :attribute and :other must match.",
    semver: "The :attribute must be a valid semantic version.",
    size: "The :attribute must be :size.",
    slug: "The :attribute must be a valid URL slug.",
    starts_with: "The :attribute field must start with one of the given values.",
    string: "The :attribute must be a string.",
    strong_password: "The :attribute must be at least :min characters and include uppercase, lowercase, a number, and a symbol.",
    timezone: "The :attribute must be a valid timezone.",
    unique: "The :attribute has already been taken.",
    unique_items: "The :attribute must not contain duplicate items.",
    uppercase: "The :attribute must be uppercase.",
    url: "The :attribute must be a valid URL.",
    ulid: "The :attribute must be a valid ULID.",
    uuid: "The :attribute must be a valid UUID.",
  };

  const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const ACCEPTED_VALUES = new Set(["yes", "on", "1", "true", true, 1]);
  const DECLINED_VALUES = new Set(["no", "off", "0", "false", false, 0]);

  function normalizeRules(rules) {
    if (Array.isArray(rules)) return rules;
    if (typeof rules === "string") return splitRuleString(rules);
    return [];
  }

  function splitRuleString(input) {
    const out = [];
    let current = "";
    let depth = 0;
    let inRegex = false;

    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      const prev = input[i - 1] || "";

      if (!inRegex && ch === "|" && depth === 0) {
        if (current.trim()) out.push(current.trim());
        current = "";
        continue;
      }

      current += ch;

      if (ch === "[" || ch === "(" || ch === "{") depth++;
      if (ch === "]" || ch === ")" || ch === "}") depth--;

      if (current.endsWith("regex:/") || current.endsWith("not_regex:/")) {
        inRegex = true;
      } else if (inRegex && ch === "/" && prev !== "\\") {
        const next = input[i + 1];
        if (!next || next === "|" || /[a-z]/i.test(next)) {
          inRegex = false;
        }
      }
    }

    if (current.trim()) out.push(current.trim());
    return out;
  }

  function parseRule(rule) {
    if (typeof rule !== "string") {
      return { name: String(rule), args: [], rawArgString: "" };
    }

    const idx = rule.indexOf(":");
    if (idx === -1) {
      return { name: rule.trim(), args: [], rawArgString: "" };
    }

    const name = rule.slice(0, idx).trim();
    const rawArgString = rule.slice(idx + 1).trim();
    return {
      name,
      args: splitArgs(rawArgString),
      rawArgString,
    };
  }

  function splitArgs(str) {
    const out = [];
    let current = "";
    let depth = 0;
    let regexMode = false;

    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      const prev = str[i - 1] || "";

      if (!regexMode && ch === "," && depth === 0) {
        out.push(current.trim());
        current = "";
        continue;
      }

      current += ch;

      if (ch === "/" && prev !== "\\" && current.length === 1) {
        regexMode = true;
      } else if (regexMode && ch === "/" && prev !== "\\") {
        regexMode = false;
      }

      if (!regexMode) {
        if (ch === "[" || ch === "(" || ch === "{") depth++;
        if (ch === "]" || ch === ")" || ch === "}") depth--;
      }
    }

    if (current.trim()) out.push(current.trim());
    return out;
  }

  function splitAnyOfGroups(raw) {
    if (!raw) return [];
    return raw
      .split(";")
      .map((group) => group.trim())
      .filter(Boolean)
      .map((group) => splitRuleString(group));
  }

  function replacePlaceholders(template, replacements) {
    let output = template;
    const keys = Object.keys(replacements).sort((a, b) => b.length - a.length);
    for (const key of keys) {
      output = output.replace(
        new RegExp(`:${escapeRegExp(key)}(?![A-Za-z0-9_])`, "g"),
        String(replacements[key] ?? ""),
      );
    }
    return output;
  }

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

  function deepClone(value) {
    if (value === null || typeof value !== "object") {
      return value;
    }
    if (isFileObject(value) || isBlobObject(value)) {
      return value;
    }
    if (value instanceof Date) {
      return new Date(value.getTime());
    }
    if (value instanceof RegExp) {
      return new RegExp(value.source, value.flags);
    }
    if (Array.isArray(value)) {
      return value.map((item) => deepClone(item));
    }
    const out = {};
    for (const key of Object.keys(value)) {
      if (UNSAFE_KEYS.has(key)) continue;
      out[key] = deepClone(value[key]);
    }
    return out;
  }

  function deepMerge(target, source) {
    const out = deepClone(target || {});
    for (const key of Object.keys(source || {})) {
      if (UNSAFE_KEYS.has(key)) continue;
      if (isPlainObject(out[key]) && isPlainObject(source[key])) {
        out[key] = deepMerge(out[key], source[key]);
      } else {
        out[key] = deepClone(source[key]);
      }
    }
    return out;
  }

  function isPlainObject(value) {
    return Object.prototype.toString.call(value) === "[object Object]";
  }

  function isFileObject(value) {
    return typeof File !== "undefined" && value instanceof File;
  }

  function isBlobObject(value) {
    return typeof Blob !== "undefined" && value instanceof Blob;
  }

  function canReadImageFile() {
    return (
      typeof URL !== "undefined" &&
      typeof URL.createObjectURL === "function" &&
      typeof Image !== "undefined"
    );
  }

  function toPathSegments(path) {
    return String(path)
      .replace(/\[(\d+)\]/g, ".$1")
      .split(".")
      .filter(Boolean);
  }

  function hasPath(obj, path) {
    const segments = toPathSegments(path);
    let current = obj;
    for (const segment of segments) {
      if (
        current == null ||
        !Object.prototype.hasOwnProperty.call(current, segment)
      ) {
        return false;
      }
      current = current[segment];
    }
    return true;
  }

  function getPath(obj, path, defaultValue = undefined) {
    const segments = toPathSegments(path);
    let current = obj;
    for (const segment of segments) {
      if (
        current == null ||
        !Object.prototype.hasOwnProperty.call(current, segment)
      ) {
        return defaultValue;
      }
      current = current[segment];
    }
    return current;
  }

  function setPath(obj, path, value) {
    const segments = toPathSegments(path);
    if (segments.some((s) => UNSAFE_KEYS.has(s))) return;
    let current = obj;

    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i];
      const last = i === segments.length - 1;
      const next = segments[i + 1];
      const nextIsIndex = /^\d+$/.test(next);

      if (last) {
        current[segment] = value;
      } else {
        if (!Object.prototype.hasOwnProperty.call(current, segment)) {
          current[segment] = nextIsIndex ? [] : {};
        }
        current = current[segment];
      }
    }
  }

  function deletePath(obj, path) {
    const segments = toPathSegments(path);
    if (segments.some((s) => UNSAFE_KEYS.has(s))) return;
    let current = obj;

    for (let i = 0; i < segments.length - 1; i++) {
      if (
        !current ||
        !Object.prototype.hasOwnProperty.call(current, segments[i])
      ) {
        return;
      }
      current = current[segments[i]];
    }

    delete current[segments[segments.length - 1]];
  }

  function isSkippable(value) {
    return value === undefined || value === null || value === "";
  }

  function isEmptyForRequired(value) {
    return (
      value === undefined ||
      value === null ||
      value === "" ||
      (typeof value === "string" && value.trim() === "") ||
      (Array.isArray(value) && value.length === 0) ||
      (isPlainObject(value) && Object.keys(value).length === 0)
    );
  }

  function isNumeric(value, strict = false) {
    if (strict) {
      return typeof value === "number" && !Number.isNaN(value);
    }
    if (typeof value === "number") return !Number.isNaN(value);
    if (typeof value === "string" && value.trim() !== "")
      return !Number.isNaN(Number(value));
    return false;
  }

  function isIntegerLike(value, strict = false) {
    if (strict) {
      return typeof value === "number" && Number.isInteger(value);
    }
    if (typeof value === "number") return Number.isInteger(value);
    if (typeof value === "string" && value.trim() !== "")
      return /^-?\d+$/.test(value.trim());
    return false;
  }

  function isBooleanLike(value, strict = false) {
    if (strict) return value === true || value === false;
    return [true, false, 1, 0, "1", "0"].includes(value);
  }

  function normalizeBooleanWord(value) {
    if (typeof value === "string") return value.trim().toLowerCase();
    return value;
  }

  function hasNumericRule(fieldRules) {
    if (!Array.isArray(fieldRules)) return false;
    return (
      fieldRules.includes("numeric") ||
      fieldRules.includes("integer") ||
      fieldRules.includes("decimal")
    );
  }

  function checkMin(value, min, isNumericField = false) {
    if (isSkippable(value)) return true;
    const minNum = Number(min);
    if (isFileObject(value)) return value.size / 1024 >= minNum;
    if (Array.isArray(value)) return value.length >= minNum;
    if (typeof value === "number") return !Number.isNaN(value) && value >= minNum;
    if (typeof value === "string") {
      if (isNumericField && isNumeric(value)) return Number(value) >= minNum;
      return value.length >= minNum;
    }
    if (isPlainObject(value)) return Object.keys(value).length >= minNum;
    return false;
  }

  function checkMax(value, max, isNumericField = false) {
    if (isSkippable(value)) return true;
    const maxNum = Number(max);
    if (isFileObject(value)) return value.size / 1024 <= maxNum;
    if (Array.isArray(value)) return value.length <= maxNum;
    if (typeof value === "number") return !Number.isNaN(value) && value <= maxNum;
    if (typeof value === "string") {
      if (isNumericField && isNumeric(value)) return Number(value) <= maxNum;
      return value.length <= maxNum;
    }
    if (isPlainObject(value)) return Object.keys(value).length <= maxNum;
    return false;
  }

  function checkSize(value, size, isNumericField = false) {
    if (isSkippable(value)) return true;
    const sizeNum = Number(size);
    if (isFileObject(value)) return Math.round(value.size / 1024) === sizeNum;
    if (Array.isArray(value)) return value.length === sizeNum;
    if (typeof value === "number") return !Number.isNaN(value) && value === sizeNum;
    if (typeof value === "string") {
      if (isNumericField && isNumeric(value)) return Number(value) === sizeNum;
      return value.length === sizeNum;
    }
    if (isPlainObject(value)) return Object.keys(value).length === sizeNum;
    return false;
  }

  function checkBetween(value, min, max, isNumericField = false) {
    if (isSkippable(value)) return true;
    return checkMin(value, min, isNumericField) && checkMax(value, max, isNumericField);
  }

  function makeRegex(pattern) {
    if (!pattern) return null;
    if (pattern.startsWith("/") && pattern.lastIndexOf("/") > 0) {
      const lastSlash = pattern.lastIndexOf("/");
      const body = pattern.slice(1, lastSlash);
      const flags = pattern.slice(lastSlash + 1);
      return new RegExp(body, flags);
    }
    return new RegExp(pattern);
  }

  function isJson(value) {
    try {
      JSON.parse(value);
      return true;
    } catch {
      return false;
    }
  }

  function isValidDate(value) {
    return toTime(value) !== null;
  }

  function toTime(value) {
    const date = new Date(value);
    const time = date.getTime();
    return Number.isNaN(time) ? null : time;
  }

  function resolveDateArg(arg, get) {
    const asField = get(arg);
    const candidate = asField !== undefined ? asField : arg;
    return toTime(candidate);
  }

  function matchesDateFormat(value, format) {
    if (!format) return false;
    const map = {
      Y: "(\\d{4})",
      m: "(0[1-9]|1[0-2])",
      d: "(0[1-9]|[12][0-9]|3[01])",
      H: "([01][0-9]|2[0-3])",
      i: "([0-5][0-9])",
      s: "([0-5][0-9])",
    };
    let regex = "^";
    for (const ch of format) {
      regex += map[ch] || escapeRegExp(ch);
    }
    regex += "$";
    return new RegExp(regex).test(value);
  }

  function compareSameType(left, right, operator) {
    if (left === undefined || left === null || left === "") return true;
    if (right === undefined || right === null || right === "") return false;

    let a;
    let b;

    if (isNumeric(left) && isNumeric(right)) {
      a = Number(left);
      b = Number(right);
    } else if (typeof left === "string" && typeof right === "string") {
      a = left.length;
      b = right.length;
    } else if (Array.isArray(left) && Array.isArray(right)) {
      a = left.length;
      b = right.length;
    } else if (isFileObject(left) && isFileObject(right)) {
      a = left.size;
      b = right.size;
    } else {
      return false;
    }

    switch (operator) {
      case ">":
        return a > b;
      case ">=":
        return a >= b;
      case "<":
        return a < b;
      case "<=":
        return a <= b;
      default:
        return false;
    }
  }

  function resolveValueOrField(arg, get) {
    const fieldValue = get(arg);
    return fieldValue !== undefined ? fieldValue : arg;
  }

  function parseKeyValueArgs(args) {
    const out = {};
    for (const arg of args) {
      const [key, val] = String(arg).split("=");
      if (key) out[key.trim()] = (val || "").trim();
    }
    return out;
  }

  function parseRatio(ratio) {
    if (String(ratio).includes("/")) {
      const [a, b] = String(ratio).split("/").map(Number);
      return a / b;
    }
    return Number(ratio);
  }

  async function getImageDimensions(file) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const out = { width: img.width, height: img.height };
        URL.revokeObjectURL(url);
        resolve(out);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
  }

  function getFileExtension(name) {
    const parts = String(name).toLowerCase().split(".");
    return parts.length > 1 ? parts.pop() : "";
  }

  function mimeMatches(actual, allowed) {
    if (allowed.endsWith("/*")) {
      return actual.startsWith(allowed.slice(0, -1));
    }
    return actual === allowed;
  }

  function isLikelyActiveUrl(value) {
    try {
      const url = new URL(value);
      return Boolean(url.hostname && url.hostname.includes("."));
    } catch {
      return false;
    }
  }

  function isIPv4(value) {
    const parts = value.split(".");
    if (parts.length !== 4) return false;
    return parts.every(
      (part) => /^\d+$/.test(part) && Number(part) >= 0 && Number(part) <= 255,
    );
  }

  function isIPv6(value) {
    try {
      return (
        /:/.test(value) && new URL(`http://[${value}]`).hostname.length > 0
      );
    } catch {
      return false;
    }
  }

  function parentOfWildcardPath(path) {
    const index = path.lastIndexOf(".");
    if (index === -1) return null;
    return path.slice(0, index);
  }

  function isPromise(value) {
    return value && typeof value.then === "function";
  }

  FieldCraft.MessageBag = MessageBag;
  FieldCraft.ValidatedInput = ValidatedInput;
  FieldCraft.FormRequest = FormRequest;
  FieldCraft.AuthorizationException = AuthorizationException;
  FieldCraft.ValidationException = ValidationException;
  return FieldCraft;
});
