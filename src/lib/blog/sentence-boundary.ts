// Where a sentence ends, for every check of the blog content gate (policy-claims.ts). One function
// reads the text between two tokens of a block (or after its last token): the marks there belong to
// the boundary between the sentence before and the one after, whatever their order or spacing.
// - A "?" or "？" anywhere in it makes the sentence before a question and ends it ("lâu?", "lâu ?",
//   "lâu … ?", "lâu !?", "lâu? …Xem").
// - "!" ends the sentence wherever it stands in it.
// - "." or "…" ("...") ends it only with a space after it, before the next word, so "TP.HCM",
//   "1.5" and "bền…rẻ" stay one sentence; the end of the text ends it.
// A block (paragraph, heading, list item, quote, table cell, frontmatter string) is a hard boundary:
// no sentence goes on from one block into the next, whatever its last characters are. A claim
// written without its full stop in a list item is a whole claim, and a phrase cut between two blocks
// ("Bảo" / "hành bao lâu?") is not read as one sentence. Nothing joins blocks, and no character of
// the text stands for a boundary.
// No other check splits sentences: tokens, stated claims, policy questions and their answers all
// read these boundaries.

/** What the text between two tokens says about the sentence before it. */
export interface SentenceGap {
  /** The sentence before ends here. */
  ends: boolean;
  /** The sentence before is a question. */
  question: boolean;
  /** Characters of the gap up to and including its last question mark; 0 when it has none. */
  questionLength: number;
}

const QUESTION_MARKS = /[?？]/gu;
const HARD_END = /[!?？]/u;
const SOFT_END = /[.…]\S*\s/u;

/** The boundary in `gap`, the text between two tokens; `last` when no token follows it in the text. */
export function readSentenceGap(gap: string, last = false): SentenceGap {
  const marks = [...gap.matchAll(QUESTION_MARKS)];
  const question = marks.length > 0;
  return {
    ends: last || HARD_END.test(gap) || SOFT_END.test(gap),
    question,
    questionLength: question ? marks.at(-1)!.index + 1 : 0,
  };
}
