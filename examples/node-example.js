const FieldCraft = require("../dist/fieldcraft.js");

const { FormRequest, AuthorizationException, ValidationException } = FieldCraft;

// 1. Basic validation example
const validator = FieldCraft.make({
  data: {
    name: "Umar",
    email: "invalid-email",
    age: 17,
    slug: "my-first-post",
  },
  rules: {
    name: "bail|required|string|min:2|max:100",
    email: ["required", "email"],
    age: "required|integer|between:18,100",
    slug: "required|slug",
  },
  messages: {
    "email.email": "Please enter a valid email address.",
    "age.between": "Age must be between :min and :max.",
  },
});

console.log("Basic passes:", validator.passes());
console.log("Basic errors:", validator.errors().allByField());

// 2. Wildcard + FormRequest example
class StoreTeamRequest extends FormRequest {
  failOnUnknownFields = true;

  authorize() {
    return Boolean(this.context.user?.isAdmin);
  }

  prepareForValidation() {
    const rawSlug = this.input("slug", "");
    this.merge({
      slug: String(rawSlug).toLowerCase().trim().replace(/\s+/g, "-"),
    });
  }

  rules() {
    return {
      slug: "required|slug",
      members: "required|array|min:1",
      "members.*.email": "required|email|distinct",
    };
  }

  messages() {
    return {
      "members.*.email.email": "Member #:position must have a valid email.",
    };
  }
}

try {
  const req = new StoreTeamRequest(
    {
      slug: "Core Team",
      members: [{ email: "ali@example.com" }, { email: "bad-email" }],
    },
    { user: { id: 7, isAdmin: true } }
  );
  console.log("FormRequest valid:", req.validate());
} catch (err) {
  if (err instanceof AuthorizationException) {
    console.log("403:", err.message);
  } else if (err instanceof ValidationException) {
    console.log("422:", err.toJSON());
  }
}
