const smallNumbers = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const tens = [
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
];
const numberWords = `(?:(?:${tens.join("|")})(?:\\s+(?:${smallNumbers.slice(1, 10).join("|")}))?|(?:${smallNumbers.join("|")}))`;
const units = "(?:ga|gauge|guage|awg|conductors?|conds?|c|pairs?|pr)";
const countBeforeUnit = new RegExp(
  `\\b(${numberWords})(?=\\s+${units}\\b)`,
  "g",
);
const countAfterUnit = new RegExp(
  `\\b(ga|gauge|guage|awg|ft)\\s+(${numberWords})\\b`,
  "g",
);

function numericWords(words: string): string {
  const [first, second] = words.split(" ");
  const small = smallNumbers.indexOf(first);
  return String(
    small >= 0
      ? small
      : (tens.indexOf(first) + 2) * 10 +
          (second ? smallNumbers.indexOf(second) : 0),
  );
}

const normalize = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    // Speech recognition may spell out counts and separate the letters in FT6.
    // Convert number words only alongside specification units, preserving names/SKUs.
    .replace(/\bf\s+t\b/g, "ft")
    .replace(countBeforeUnit, (_, count: string) => numericWords(count))
    .replace(
      countAfterUnit,
      (_, unit: string, count: string) => `${unit} ${numericWords(count)}`,
    )
    // Canonical search tokens preserve the number's meaning, regardless of wording.
    .replace(
      /\b(\d+)\s*(?:ga|gauge|guage|awg)\b/g,
      (_, count: string) => `gauge${BigInt(count)}`,
    )
    .replace(
      /\b(?:ga|gauge|guage|awg)\s*(\d+)\b/g,
      (_, count: string) => `gauge${BigInt(count)}`,
    )
    .replace(
      /\b(\d+)\s*(conductors?|conds?|c|pairs?|pr)\b/g,
      (_, count: string, unit: string) =>
        `conductors${BigInt(count) * (/^(?:pair|pr)/.test(unit) ? 2n : 1n)}`,
    )
    .replace(/\bft\s*(\d+)\b/g, (_, count: string) => `ft${BigInt(count)}`)
    .replace(/\bgrey\b/g, "gray");

const specificationToken = /^(?:gauge|conductors|ft)\d+$/;
const colors = new Set([
  "black",
  "white",
  "red",
  "yellow",
  "blue",
  "green",
  "orange",
  "purple",
  "violet",
  "brown",
  "gray",
  "pink",
  "natural",
  "beige",
  "clear",
  "transparent",
]);
const requestWords = new Set(
  "please can could would you i am m looking look for need want with a an the of and some have do we is there available get me show find search inventory stock cable cables wire wires rated rating color colour in by description".split(
    " ",
  ),
);

/** Extract deterministic cable criteria without guessing missing specifications. */
export function interpretInventoryQuery(query: string): {
  term: string;
  criteria: { label: string; value: string }[];
} {
  const normalized = normalize(query);
  const tokens = normalized.split(" ");
  const structured = tokens.some((token) => specificationToken.test(token));
  const terms = structured
    ? tokens.filter((token) => !requestWords.has(token))
    : tokens;
  const criteria: { label: string; value: string }[] = [];
  for (const token of new Set(terms)) {
    if (/^gauge\d+$/.test(token))
      criteria.push({ label: "Gauge", value: token.slice(5) });
    else if (/^conductors\d+$/.test(token))
      criteria.push({ label: "Conductors", value: token.slice(10) });
    else if (/^ft\d+$/.test(token))
      criteria.push({ label: "Rating", value: token.toUpperCase() });
    else if (structured && colors.has(token))
      criteria.push({ label: "Color", value: token });
  }
  return { term: terms.join(" "), criteria };
}

// Adjacent transpositions count as one typo (for example, "calbe").
function distance(left: string, right: string): number {
  let previousPrevious: number[] = [];
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i++) {
    const current = [i];
    for (let j = 1; j <= right.length; j++) {
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1),
      );
      if (
        i > 1 &&
        j > 1 &&
        left[i - 1] === right[j - 2] &&
        left[i - 2] === right[j - 1]
      )
        current[j] = Math.min(current[j], previousPrevious[j - 2] + 1);
    }
    previousPrevious = previous;
    previous = current;
  }
  return previous[right.length];
}

/** Lower scores rank first; null means no match. All query words must match.
 * Numeric identifiers and short words require literal matches to avoid wrong SKUs.
 */
export function fuzzySearchScore(
  query: string,
  fields: string[],
): number | null {
  const term = interpretInventoryQuery(query).term;
  if (!term) return query.trim() ? null : 0;
  const values = fields.map(normalize).filter(Boolean);
  const words = values.flatMap((value) => value.split(" "));
  // Never confuse 18 GA with 118 GA, or 2 conductors with 12 conductors.
  const tokens = term.split(" ");
  if (
    tokens.some(
      (token) =>
        (specificationToken.test(token) || colors.has(token)) &&
        !words.includes(token),
    )
  )
    return null;
  if (values.some((value) => value === term)) return 0;
  if (values.some((value) => value.includes(term))) return 1;
  // Treat SKU punctuation and dictated spaces equivalently: CB-123 / CB 123 / CB123.
  const compact = term.replaceAll(" ", "");
  if (values.some((value) => value.replaceAll(" ", "").includes(compact)))
    return 1;
  let edits = 0;
  for (const token of tokens) {
    if (words.some((word) => word.includes(token))) continue;
    const limit =
      /\p{N}/u.test(token) || token.length < 4 ? 0 : token.length < 8 ? 1 : 2;
    if (!limit) return null;
    let best = limit + 1;
    for (const word of words) {
      if (/\p{N}/u.test(word) || Math.abs(word.length - token.length) > limit)
        continue;
      best = Math.min(best, distance(token, word));
      if (best === 1) break;
    }
    if (best > limit) return null;
    edits += best;
  }
  return 2 + edits;
}
