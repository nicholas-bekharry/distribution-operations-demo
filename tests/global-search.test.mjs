import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const fuzzySource = ts.transpileModule(
  await readFile(
    new URL("../src/utils/fuzzy-search.ts", import.meta.url),
    "utf8",
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2023,
    },
  },
).outputText;
const fuzzyUrl = `data:text/javascript;base64,${Buffer.from(fuzzySource).toString("base64")}`;
const { fuzzySearchScore, interpretInventoryQuery } = await import(fuzzyUrl);
const source = ts
  .transpileModule(
    await readFile(
      new URL("../src/utils/global-search.ts", import.meta.url),
      "utf8",
    ),
    {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2023,
      },
    },
  )
  .outputText.replace(/(['"])\.\/fuzzy-search\1/g, JSON.stringify(fuzzyUrl));
const { searchRecords, summarizeResults } = await import(
  `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`
);
const customers = [
  {
    id: "c1",
    name: "Acme Electrical",
    location: "Toronto",
    email: "sales@example.invalid",
    phone: "4165551234",
  },
];
const products = [
  {
    id: "p1",
    name: "Copper cable",
    sku: "CB-123",
    description: "Outdoor cable",
    stock: 240,
  },
];
const orders = [
  { id: "o1", number: "INV-42", customerId: "c1", status: "Pending" },
];
const find = (query, salesAccess = true) =>
  searchRecords(query, customers, products, orders, salesAccess);

test("typed searches cover contacts, product descriptions, SKUs, and orders", () => {
  assert.deepEqual(
    find(" ACME ").map((r) => r.kind),
    ["customer", "order"],
  );
  for (const query of ["sales@example", "Toronto", "416555"])
    assert.equal(find(query)[0].kind, "customer");
  for (const query of ["cb-123", "outdoor"])
    assert.equal(find(query)[0].id, "p1");
  assert.equal(find("INV-42")[0].id, "o1");
  for (const query of ["", "   ", "?", "missing"])
    assert.equal(find(query).length, 0);
});
test("voice phrases constrain search to the requested record type", () => {
  assert.deepEqual(
    find("Find customer Acme.").map((r) => r.kind),
    ["customer"],
  );
  assert.deepEqual(
    find("show me orders Acme").map((r) => r.kind),
    ["order"],
  );
  for (const query of [
    "check stock for CB-123",
    "stock of copper",
    "how much copper cable do we have?",
    "how many copper cable are available?",
    "find product Copper",
    "search for outdoor",
  ]) {
    assert.equal(find(query)[0].id, "p1", query);
  }
});
test("warehouse searches and spoken responses exclude customers and orders even if cached", () => {
  for (const query of ["Acme", "find customer Acme", "order INV-42", "Toronto"])
    assert.deepEqual(find(query, false), []);
  assert.equal(find("copper", false)[0].id, "p1");
});
test("inventory voice searches match product descriptions for sales and warehouse users", () => {
  for (const salesAccess of [true, false]) {
    for (const query of [
      "search inventory by description outdoor cable",
      "find inventory description outdoor",
      "inventory for outdoor",
      "search inventory by description: OUTDOOR.",
      "find product by description outdoor",
    ]) {
      assert.deepEqual(
        find(query, salesAccess).map((r) => r.id),
        ["p1"],
        query,
      );
    }
    assert.deepEqual(
      find("search inventory by description missing", salesAccess),
      [],
    );
  }
});
test("spoken responses use stock data and limit long result lists", () => {
  assert.match(summarizeResults(find("copper")), /240 units available/);
  assert.match(summarizeResults([]), /No matching records/);
  const results = Array.from({ length: 15 }, (_, index) => ({
    spoken: `Match ${index}.`,
  }));
  const summary = summarizeResults(results);
  assert.match(summary, /^15 matches found/);
  assert.match(summary, /Match 2/);
  assert.doesNotMatch(summary, /Match 3/);
  assert.match(summary, /More results are available on screen/);
});
test("inventory matching tolerates typos, transpositions, reordered words, and accents", () => {
  for (const query of [
    "outdor cabl",
    "outdoro cable",
    "cable outdoor",
    "outdoor copper",
    "CB123",
    "CB 123",
  ]) {
    assert.equal(
      find(`search inventory by description ${query}`)[0]?.id,
      "p1",
      query,
    );
  }
  assert.equal(fuzzySearchScore("blinde", ["Câble blindé"]), 1);
  assert.equal(fuzzySearchScore("cabl", ["Cable"]), 1);
  assert.equal(fuzzySearchScore("calbe", ["Cable"]), 3);
  assert.equal(fuzzySearchScore("", ["Cable"]), 0);
  for (const query of [
    "missing cable",
    "wire",
    "CB124",
    "CB 124",
    "#",
    "   ###   ",
  ])
    assert.equal(find(query).length, 0, query);
  assert.equal(fuzzySearchScore("cat", ["Cable"]), null);
});
test("inventory results rank literal matches ahead of fuzzy matches", () => {
  const variants = [
    { ...products[0], id: "fuzzy", description: "Outdoor calbe" },
    { ...products[0], id: "exact", description: "Outdoor cable" },
    { ...products[0], id: "words", description: "Cable for outdoor use" },
  ].map((p) => ({ ...p, name: "Product", sku: p.id }));
  const results = searchRecords(
    "inventory outdoor cable",
    customers,
    variants,
    orders,
    false,
  );
  assert.deepEqual(
    results.map((r) => r.id),
    ["exact", "words", "fuzzy"],
  );
  assert.match(summarizeResults(results), /240 units available/);
});
test("gauge and pair/conductor aliases work in both directions and combine with fuzzy words", () => {
  const aliases = [
    "18 GA 1 PAIR",
    "18 gauge 1 pair",
    "18 guage 2 conductors",
    "18 AWG 2 conductor",
    "AWG 18 1 PR",
    "18GA 2C",
    "018 GA 02 COND",
  ];
  for (const query of aliases) {
    for (const field of aliases)
      assert.notEqual(
        fuzzySearchScore(query, [field]),
        null,
        `${query} -> ${field}`,
      );
  }
  assert.notEqual(
    fuzzySearchScore("18 ga 1 pair outdor", [
      "18 guage 2 conductors outdoor cable",
    ]),
    null,
  );
  assert.notEqual(
    fuzzySearchScore("22 ga 2 pairs", ["22 AWG 4 conductors"]),
    null,
  );
  assert.notEqual(
    fuzzySearchScore("18 gauge 2 conductors", [
      "18 GA",
      "1 PAIR outdoor cable",
    ]),
    null,
  );
  // Searches must preserve gauge/count, including when a query is a substring of a larger count.
  for (const description of [
    "16 GA 1 PAIR",
    "118 GA 1 PAIR",
    "180 GA 1 PAIR",
    "18 GA 2 PAIR",
    "18 GA 12 CONDUCTORS",
    "18 GA 20 CONDUCTORS",
    "18 GA 1 CONDUCTOR",
  ]) {
    assert.equal(
      fuzzySearchScore("18 GA 1 PAIR", [description]),
      null,
      description,
    );
  }
  assert.equal(fuzzySearchScore("CB-124", ["CB-123"]), null);
});
test("voice inventory description search applies cable aliases before matching", () => {
  const cables = [
    {
      ...products[0],
      id: "correct",
      name: "Control cable",
      sku: "CTRL-A",
      description: "18 GUAGE 2 CONDUCTORS OUTDOOR",
    },
    {
      ...products[0],
      id: "wrong-gauge",
      name: "Control cable",
      sku: "CTRL-B",
      description: "16 GA 1 PAIR OUTDOOR",
    },
    {
      ...products[0],
      id: "wrong-count",
      name: "Control cable",
      sku: "CTRL-C",
      description: "18 GA 2 PAIR OUTDOOR",
    },
  ];
  for (const salesAccess of [true, false]) {
    const results = searchRecords(
      "search inventory by description 18 GA 1 PAIR",
      customers,
      cables,
      orders,
      salesAccess,
    );
    assert.deepEqual(
      results.map((r) => r.id),
      ["correct"],
    );
    assert.match(summarizeResults(results), /240 units available/);
  }
});
test("spoken number words and FT6 formatting match the reported inventory search", () => {
  const query = "18 guage two conductors ft6 yellow";
  const description = "18 GA 1 PAIR FT6 YELLOW";
  for (const variant of [
    query,
    "eighteen gauge two conductors ft six yellow",
    "18 AWG one pair FT 6 yellow",
    "eighteen guage two conductors f t six yellow",
  ]) {
    assert.notEqual(fuzzySearchScore(variant, [description]), null, variant);
    assert.notEqual(fuzzySearchScore(description, [variant]), null, variant);
    const results = searchRecords(
      variant,
      [],
      [{ ...products[0], description }],
      [],
      false,
    );
    assert.deepEqual(
      results.map((result) => result.id),
      ["p1"],
    );
  }
  for (const wrong of [
    "16 GA 1 PAIR FT6 YELLOW",
    "18 GA 2 PAIR FT6 YELLOW",
    "18 GA 1 PAIR FT4 YELLOW",
    "18 GA 1 PAIR FT60 YELLOW",
    "18 GA 1 PAIR FT6 BLUE",
  ]) {
    assert.equal(fuzzySearchScore(query, [wrong]), null, wrong);
  }
  assert.notEqual(
    fuzzySearchScore("twenty two gauge twelve conductors ft six", [
      "22 GA 6 PAIR FT6",
    ]),
    null,
  );
  assert.equal(
    fuzzySearchScore("CB two", ["CB 2"]),
    null,
    "number words outside cable specifications stay literal",
  );
});
test("structured cable requests tolerate conversational wording and expose the exact criteria", () => {
  const query =
    "Please can you find me eighteen gauge cable with two conductors rated FT six in yellow";
  const interpreted = interpretInventoryQuery(query);
  assert.deepEqual(interpreted.criteria, [
    { label: "Gauge", value: "18" },
    { label: "Conductors", value: "2" },
    { label: "Rating", value: "FT6" },
    { label: "Color", value: "yellow" },
  ]);
  assert.equal(interpreted.term, "gauge18 conductors2 ft6 yellow");
  assert.notEqual(fuzzySearchScore(query, ["18 GA 1 PAIR FT6 YELLOW"]), null);
  assert.equal(fuzzySearchScore(query, ["18 GA 1 PAIR FT4 YELLOW"]), null);
  assert.equal(fuzzySearchScore(query, ["18 GA 1 PAIR FT6 BLUE"]), null);
  assert.equal(fuzzySearchScore("18 gauge gray", ["18 GA GREY"]), 0);
  assert.equal(fuzzySearchScore("18 gauge red", ["18 GA infrared"]), null);
  assert.equal(fuzzySearchScore("18 gauge not yellow", ["18 GA YELLOW"]), null);
  assert.equal(
    interpretInventoryQuery("Yellow Cable Company").term,
    "yellow cable company",
  );
  const records = [{ ...products[0], description: "18 GA 1 PAIR FT6 YELLOW" }];
  assert.equal(searchRecords(query, [], records, [], false)[0].id, "p1");
});
