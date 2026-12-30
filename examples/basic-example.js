const FieldCraft = require("../dist/fieldcraft.js");

const rules = {
  name: "required|string|min:3",
  email: "required|email",
  password: "required|strong_password:8|confirmed",
  password_confirmation: "required",
};

const messages = {
  "email.email": "Please enter a valid email.",
  "password.strong_password": "Use 8+ chars with upper, lower, number, and symbol.",
};

// 1. Invalid payload
const invalid = FieldCraft.make({
  data: { name: "Al", email: "bad-email", password: "123", password_confirmation: "456" },
  rules,
  messages,
});
console.log("Invalid passes:", invalid.passes());
console.log("Errors:", invalid.errors().allByField());

// 2. Valid payload + safe() chaining
const valid = FieldCraft.make({
  data: {
    name: "Ayesha",
    email: "ayesha@example.com",
    password: "Strong!Pass1",
    password_confirmation: "Strong!Pass1",
  },
  rules,
  messages,
});
console.log("Valid passes:", valid.passes());
console.log(
  "Safe output:",
  valid.safe().except(["password", "password_confirmation"]).merge({ role: "member" }).toObject(),
);
