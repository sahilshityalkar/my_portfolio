import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "benford",
  index: "058",
  title: "Benford’s law",
  summary:
    "Count the leading digits of powers of two, Fibonacci numbers and factorials against uniform random numbers, change how many terms to count, and see on a log ruler why a 1 comes first about 30% of the time.",
  blurb: "Count leading digits of growing sequences and see why 1 comes first so often.",
  tech: "TypeScript · BigInt · Inline SVG",
  category: "Data",
  notes: [
    "Benford’s law says that in many collections of numbers the leading digit is 1 about 30.1% of the time and 9 only 4.6% of the time, with the share of digit d equal to `log10(1 + 1/d)`. The bars are counted from the real numbers: powers of two, Fibonacci numbers and factorials are computed exactly with `BigInt`, the thousandth factorial has 2,568 digits, and the first character of each is read off. The vermilion ticks are the law.",
    "The ruler shows why. Scale any number into 1 to 10 and place it on a logarithmic ruler: the stretch from 1 to 2 takes 30.1% of the ruler, from 9 to 10 only 4.6%. Doubling a number moves it the same distance along that ruler every time, `log10(2)`, and since that step is irrational the ticks never repeat and spread evenly around it. Even ticks on a log ruler means each digit gets the share of its stretch. Fibonacci numbers grow by the golden ratio, so the same argument holds; factorials grow by ever larger factors and still spread out, a little less evenly.",
    "Uniform random whole numbers from 1 to 999,999 are the control: there are exactly as many starting with 9 as with 1, so on the log ruler they bunch toward the right end and every digit gets about 11%. Benford’s law is a property of quantities that grow by multiplication or span many orders of magnitude, not of numbers in general.",
    "The fit is scored with the mean absolute deviation over the nine digits, judged against Mark Nigrini’s thresholds for first digits (below 0.6 percentage points is close conformity, above 1.5 is nonconformity). Those thresholds assume a large sample: slide down to 30 terms and even powers of two fail, because a few dozen numbers cannot fill nine bars that finely.",
  ],
  controls: ["Terms: arrow keys step by 10, Page Up and Page Down jump", "On the ruler: a select, or click a panel"],
  added: "2026-12-03",
};
