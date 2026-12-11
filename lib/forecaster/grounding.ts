// "No invented facts" guard. Every reason an AI gives must come with evidence. We check
// that each number in that evidence really appears in the data we sent. Reasons whose
// numbers we can't find are marked unverified and are never used as headline reasons.

export type Grounding = "verified" | "qualitative" | "unverified";

const NUM = /[-+]?\d{1,3}(?:[,\s]\d{3})+(?:\.\d+)?|[-+]?\d+(?:\.\d+)?/g;

export function numbersIn(text: string): number[] {
  return (text.match(NUM) ?? []).map((s) => Number(s.replace(/[,\s+]/g, ""))).filter((n) => Number.isFinite(n));
}

export function makeChecker(source: string) {
  const known = numbersIn(source).map(Math.abs);
  const has = (x: number) => {
    const a = Math.abs(x);
    if (a === 0) return true;
    return known.some((k) => Math.abs(k - a) <= Math.max(0.051, a * 0.02)); // allow rounding
  };
  return (evidence: string): Grounding => {
    const nums = numbersIn(evidence);
    if (!nums.length) return "qualitative";
    return nums.every(has) ? "verified" : "unverified";
  };
}
