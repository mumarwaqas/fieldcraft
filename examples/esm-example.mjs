import { make } from "../dist/fieldcraft.mjs";

const res = make({
  data: {
    payment_method: "bank_transfer",
    amount: "149.95",
    card_number: "not-used-and-excluded",
    iban: "GB82 WEST 1234 5698 7654 32",
    contact: "buyer@example.com",
  },
  rules: {
    payment_method: "required|in:card,bank_transfer",
    amount: "required|numeric|positive|decimal:0,2",
    card_number: "exclude_if:payment_method,bank_transfer|required_if:payment_method,card|credit_card",
    iban: "exclude_if:payment_method,card|required_if:payment_method,bank_transfer|iban",
    contact: "required|any_of:email;phone",
  },
}).validateSync();

console.log("Valid:", res.valid);
console.log("Safe output (card_number excluded):", res.safe.toObject());
