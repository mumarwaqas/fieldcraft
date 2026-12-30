const FieldCraft = require("../dist/fieldcraft.js");

const validator = FieldCraft.make({
  data: {
    order: { reference: "ORD-2026-01" },
    items: [
      { sku: "BOX-10", qty: 2 },
      { sku: "box-10", qty: 0 },
      { sku: "", qty: -1 },
    ],
  },
  rules: {
    "order.reference": "required|alpha_dash|min:6",
    items: "required|array|min:1",
    "items.*.sku": "required|alpha_dash|distinct:ignore_case",
    "items.*.qty": "required|integer|positive",
  },
  messages: {
    "items.*.sku.required": "Item #:position SKU is required.",
    "items.*.sku.distinct": "Item #:position SKU duplicates another row.",
    "items.*.qty.positive": "Item #:position qty must be greater than 0.",
  },
});

const res = validator.validateSync();
console.log("Valid:", res.valid);
console.log("Errors:", res.errors);
