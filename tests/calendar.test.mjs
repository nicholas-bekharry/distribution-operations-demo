import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = ts.transpileModule(
  await readFile(new URL("../src/utils/calendar.ts", import.meta.url), "utf8"),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2023,
    },
  },
).outputText;
const {
  calendarDays,
  calendarDateKey,
  calendarMonthSelection,
  localDateTimeValue,
} = await import(
  `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`
);

test("month navigation clamps the selected day rather than overflowing into another month", () => {
  assert.equal(
    calendarDateKey(calendarMonthSelection(new Date(2026, 0, 31), 2026, 1)),
    "2026-1-28",
  );
  assert.equal(
    calendarDateKey(calendarMonthSelection(new Date(2028, 0, 31), 2028, 1)),
    "2028-1-29",
  );
  assert.equal(
    calendarDateKey(calendarMonthSelection(new Date(2026, 11, 31), 2026, 12)),
    "2027-0-31",
  );
  assert.equal(
    calendarDateKey(calendarMonthSelection(new Date(2026, 0, 15), 2026, -1)),
    "2025-11-15",
  );
});

test("month grids cover all dates in six complete Sunday-to-Saturday weeks", () => {
  for (const month of [
    new Date(2026, 1, 1),
    new Date(2026, 7, 1),
    new Date(2028, 1, 1),
  ]) {
    const cells = calendarDays(month);
    assert.equal(cells.length, 42);
    assert.equal(cells[0].getDay(), 0);
    assert.equal(cells.at(-1).getDay(), 6);
    assert.equal(new Set(cells.map(calendarDateKey)).size, 42);
    const inMonth = cells.filter((day) => day.getMonth() === month.getMonth());
    assert.equal(
      inMonth.length,
      new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate(),
    );
    assert.equal(inMonth[0].getDate(), 1);
  }
});

test("calendar cells stay on consecutive local dates across daylight saving transitions", () => {
  const previousZone = process.env.TZ;
  process.env.TZ = "America/Toronto";
  try {
    for (const month of [new Date(2026, 2, 1), new Date(2026, 10, 1)]) {
      const cells = calendarDays(month);
      for (let i = 1; i < cells.length; i++) {
        const previous = cells[i - 1];
        assert.equal(
          calendarDateKey(cells[i]),
          calendarDateKey(
            new Date(
              previous.getFullYear(),
              previous.getMonth(),
              previous.getDate() + 1,
            ),
          ),
        );
        assert.equal(cells[i].getHours(), 0);
      }
    }
    assert.equal(
      localDateTimeValue(new Date("2026-07-15T13:30:00Z")),
      "2026-07-15T09:30",
    );
    assert.equal(
      localDateTimeValue(new Date("2026-01-15T14:30:00Z")),
      "2026-01-15T09:30",
    );
  } finally {
    if (previousZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousZone;
  }
});
