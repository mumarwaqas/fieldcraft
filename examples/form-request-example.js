const {
  FormRequest,
  AuthorizationException,
  ValidationException,
} = require("../dist/fieldcraft.js");

class SignupRequest extends FormRequest {
  failOnUnknownFields = true;

  authorize() {
    return Boolean(this.context.allowSignup);
  }

  prepareForValidation() {
    this.merge({
      email: String(this.input("email", "")).trim().toLowerCase(),
    });
  }

  rules() {
    return {
      name: "required|string|min:2",
      email: "required|email|allowed_domain",
    };
  }

  extend() {
    return {
      allowed_domain: ({ value }) => ({
        valid: String(value).endsWith("@example.com"),
        meta: { customMessage: "Only @example.com emails are allowed." },
      }),
    };
  }

  passedValidation() {
    this.merge({ role: "member" });
  }
}

function run(label, input, ctx) {
  try {
    const data = new SignupRequest(input, ctx).validate();
    console.log(label, "-> OK:", data);
  } catch (err) {
    if (err instanceof AuthorizationException) {
      console.log(label, `-> ${err.status}:`, err.message);
    } else if (err instanceof ValidationException) {
      console.log(label, `-> ${err.status}:`, err.toJSON());
    } else {
      throw err;
    }
  }
}

run("1. Unauthorized", { name: "Ali", email: "ali@example.com" }, { allowSignup: false });
run("2. Unknown + bad domain", { name: "Ali", email: "ali@other.com", extra: true }, { allowSignup: true });
run("3. Valid", { name: "Ali", email: "  ALI@EXAMPLE.COM " }, { allowSignup: true });
