// Where a sentence ends, for every check of the blog content gate (policy-claims.ts). One function
// reads the text between two tokens of a block (or after its last token): the marks there belong to
// the boundary between the sentence before and the one after, whatever their order or spacing.
// - A "?" or "？" anywhere in it makes the sentence before a question and ends it ("lâu?", "lâu ?",
//   "lâu … ?", "lâu !?", "lâu? …Xem").
// - "!" ends the sentence wherever it stands in it.
// - "." or "…" ("...") ends it only with a space after it, before the next word, so "TP.HCM",
//   "1.5" and "bền…rẻ" stay one sentence; the end of the text ends it.
// A block (paragraph, heading, list item, table cell, frontmatter string) whose text after its last
// word holds none of ". ! ? ？ …" does not end its sentence: its last sentence goes on in the next
// block. cutBlockPairs gives each such block joined to the next, with BLOCK_EDGE between them, and
// the gate reads those pairs besides the blocks, so a phrase or a value cut by one block edge
// ("Giá" / "sỉ từ 10 ghế.", "Đổi trả" / "trong 30 ngày.", "Bảo hành 2" / "năm.") is read as the uncut
// sentence. Only two blocks at a time, and a service word gives its rule to the values of its clause
// only across the edge. The caller says which blocks may join: content-gate.ts joins paragraphs,
// list items and quotes, never a heading (a title: "## Chọn vị trí đặt" / "Cọc tre …"), a table
// cell (a field of its row: "| Vị trí đặt | Cọc trang trí |") or a frontmatter string. A claim may
// start or end at the edge, see policy-claims.ts.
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

/** Stands between two blocks joined by cutBlockPairs: one character, no word, no space, kept by normalize; read as a space by the value parsers. */
export const BLOCK_EDGE = '\u001e';
const TRAILING = /[^\p{L}\p{N}]*$/u;
const END_MARK = /[.!?？…]/u;

/** Whether the text after the last word of `block` ends its sentence. */
export function blockEndsSentence(block: string): boolean {
  return END_MARK.test(block.match(TRAILING)![0]);
}

/** Each block of `blocks` that does not end its sentence, joined to the next block with BLOCK_EDGE, when both are `joinable`. */
export function cutBlockPairs(blocks: readonly string[], joinable: readonly boolean[] = blocks.map(() => true)): string[] {
  return blocks.flatMap((block, i) => (i + 1 < blocks.length && joinable[i] && joinable[i + 1] && !blockEndsSentence(block) ? [`${block}${BLOCK_EDGE}${blocks[i + 1]}`] : []));
}
