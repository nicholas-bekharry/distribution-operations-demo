export function calendarDateKey(value: Date) {
  return `${value.getFullYear()}-${value.getMonth()}-${value.getDate()}`;
}

export function calendarMonthSelection(
  selected: Date,
  year: number,
  month: number,
) {
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(selected.getDate(), lastDay));
}

export function calendarDays(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  return Array.from(
    { length: 42 },
    (_, index) =>
      new Date(
        first.getFullYear(),
        first.getMonth(),
        index - first.getDay() + 1,
      ),
  );
}

export function localDateTimeValue(value: Date) {
  return new Date(value.getTime() - value.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}
