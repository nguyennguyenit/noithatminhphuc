// Word count of a rendered post body (BlogPosting.wordCount): the text of every block of the HTML
// (content-gate.ts `htmlBlocks`, the same reading the content gate makes, so words never run
// across two blocks and hidden script/style text is left out), split on whitespace; a word is a
// run holding at least one letter or digit, so punctuation and symbols alone do not count.
import { htmlBlocks, INVISIBLE } from './content-gate.ts';

const WORD = /[\p{L}\p{N}]/u;

export function wordCount(html: string): number {
  return htmlBlocks(html)
    .flatMap((block) => block.replace(INVISIBLE, '').split(/\s+/u))
    .filter((token) => WORD.test(token)).length;
}
