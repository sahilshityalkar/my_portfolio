/** The examples on the page: sample data, invented for it. */

const order = `{
  "id": "ord_7Hq2",
  "created": "2026-11-28T09:14:03Z",
  "customer": {
    "account": "acct_301",
    "email": "orders@example.com",
    "tags": ["wholesale", "net-30"]
  },
  "items": [
    { "sku": "PEN-05-GRA", "name": "Drafting pencil, 0.5 mm", "qty": 12, "unit-price": 2.4 },
    { "sku": "RUL-300", "name": "Steel rule, 300 mm", "qty": 2, "unit-price": 14.5 },
    { "sku": "PAP-A3-100", "name": "Tracing paper, A3, 100 sheets", "qty": 1, "unit-price": 21 }
  ],
  "shipping": {
    "method": "courier",
    "address": null,
    "tracking": 98765432109876543210
  },
  "paid": true,
  "note": "Leave it at the drafting room, second floor"
}
`;

const trailing = order.replace(`"unit-price": 21 }\n  ]`, `"unit-price": 21 },\n  ]`);

const literal = `{
  id: 'ord_7Hq2',
  // copied from a JavaScript file
  paid: true,
  total: 79.8,
}
`;

const pitfalls = `{
  "price": 10,
  "currency": "EUR",
  "price": 12,
  "id": 9007199254740993,
  "huge": 1e400,
  "tiny": 1e-400,
  "caf\\u00e9": "written with an escape",
  "": "an empty name is allowed",
  "a/b~c": "a JSON Pointer escapes / and ~"
}
`;

export type Sample = "order" | "trailing" | "literal" | "pitfalls" | "custom";
export const samples: Record<Exclude<Sample, "custom">, string> = { order, trailing, literal, pitfalls };
export const sampleOptions = [
  { value: "order", label: "An order (sample data)" },
  { value: "trailing", label: "Broken: a trailing comma" },
  { value: "literal", label: "Broken: a JavaScript literal" },
  { value: "pitfalls", label: "Valid, but JSON.parse loses things" },
  { value: "custom", label: "Your own" },
] as const satisfies readonly { value: Sample; label: string }[];

/** What each example opens with selected, so the paths show something worth reading. */
export const firstPick: Record<Exclude<Sample, "custom">, string> = {
  order: "/items/1/unit-price",
  trailing: "",
  literal: "",
  pitfalls: "/id",
};

/** Branches each example opens with closed, to keep the first view short. */
export const firstClosed: Record<Exclude<Sample, "custom">, string[]> = {
  order: ["/customer"],
  trailing: [],
  literal: [],
  pitfalls: [],
};
