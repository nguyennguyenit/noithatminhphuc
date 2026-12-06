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
// block. chainBlocks gives the blocks of a post as chains: a chain is the run of blocks that go on
// into one another, each a list of parts (strings), so an edge between two blocks is where one part
// ends and the next begins, never a character of the text: nothing a writer types can be an edge.
// The gate reads a chain as one block of parts, besides each block alone, so a phrase or a value cut
// by block edges ("Giá" / "sỉ từ 10 ghế.", "Đổi trả" / "trong 30 ngày.", "Bảo hành 2" / "năm.", a
// question "Bảo" / "hành bao lâu?") is read as the uncut sentence; a service word gives its rule to
// the values of its clause only across an edge. The caller says which blocks may join: content-gate.ts
// joins paragraphs, list items and quotes, never a heading (a title: "## Chọn vị trí đặt" /
// "Cọc tre …"), a table cell, in Markdown or in HTML with or without a paragraph inside (a field of
// its row: "| Vị trí đặt | Cọc trang trí |") or a frontmatter string. A claim may start or end at an
// edge, see policy-claims.ts.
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

const TRAILING = /[^\p{L}\p{N}]*$/u;
const END_MARK = /[.!?？…]/u;

/** One block as the checks read it: a text, or the parts of blocks that go on into one another (an edge between two parts). */
export type Block = string | readonly string[];

/** Whether the text after the last word of `block` ends its sentence. */
export function blockEndsSentence(block: string): boolean {
  return END_MARK.test(block.match(TRAILING)![0]);
}

/**
 * The blocks of `blocks` as chains of parts, in order: a block that does not end its sentence goes
 * on into the next one when both are `joinable`, and so on. A block that goes on into nothing is a
 * chain of one part.
 */
export function chainBlocks(blocks: readonly string[], joinable: readonly boolean[] = blocks.map(() => true)): string[][] {
  const chains: string[][] = [];
  blocks.forEach((block, i) => {
    if (i > 0 && joinable[i] && joinable[i - 1] && !blockEndsSentence(blocks[i - 1])) chains.at(-1)!.push(block);
    else chains.push([block]);
  });
  return chains;
}
