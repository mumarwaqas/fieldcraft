const FieldCraft = require("../dist/fieldcraft.js");

const takenEmails = new Set(["admin@example.com", "root@example.com"]);
const teamIds = new Set([1, 2, 3]);
const leakedTokens = new Set(["password123", "qwerty"]);

async function main() {
  const validator = FieldCraft.make({
    data: {
      email: "admin@example.com",
      team_id: 99,
      current_password: "secret",
      token: "password123",
    },
    rules: {
      email: "required|email|unique:users,email",
      team_id: "required|integer|exists:teams,id",
      current_password: "required|current_password",
      token: "required|not_pwned:hibp",
    },
    adapters: {
      unique: async ({ value, field, arg }) => {
        console.log(`Checking unique on ${field} (${arg}) = ${value}`);
        return !takenEmails.has(value);
      },
      exists: async ({ value, field, arg }) => {
        console.log(`Checking exists on ${field} (${arg}) = ${value}`);
        return teamIds.has(Number(value));
      },
      current_password: async ({ value }) => value === "correct-pass",
      // Custom adapter name works automatically in validateAsync()
      not_pwned: async ({ value, arg }) => {
        console.log(`Checking custom adapter (${arg})`);
        return !leakedTokens.has(value);
      },
    },
  });

  const res = await validator.validateAsync();
  console.log("Valid:", res.valid);
  console.log("Errors:", res.errors);
}

main();
