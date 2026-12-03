// HTML character references as a reader of the built page sees them: Markdown passes `&nbsp;`,
// `&#114;` and `&#x72;` through to HTML, so the content gate decodes them before matching.
// Decoding is a single left-to-right pass ("&amp;nbsp;" becomes the literal text "&nbsp;", as it
// renders). A reference needs its closing ";" (CommonMark's rule); an unknown name is left as is.
// The named table covers the HTML escapes, the space, dash and quote entities and every named
// letter Vietnamese uses; the numeric forms reach any other character.

const NAMED: Record<string, number> = {
  amp: 38, lt: 60, gt: 62, quot: 34, apos: 39,
  nbsp: 0xa0, ensp: 0x2002, emsp: 0x2003, emsp13: 0x2004, emsp14: 0x2005, numsp: 0x2007,
  puncsp: 0x2008, thinsp: 0x2009, ThinSpace: 0x2009, hairsp: 0x200a, VeryThinSpace: 0x200a,
  MediumSpace: 0x205f, NoBreak: 0x2060, ZeroWidthSpace: 0x200b, zwnj: 0x200c, zwj: 0x200d, shy: 0xad,
  Tab: 9, NewLine: 10,
  ndash: 0x2013, mdash: 0x2014, hellip: 0x2026, mldr: 0x2026, laquo: 0xab, raquo: 0xbb,
  lsquo: 0x2018, rsquo: 0x2019, sbquo: 0x201a, ldquo: 0x201c, rdquo: 0x201d, bdquo: 0x201e,
  excl: 33, num: 35, dollar: 36, percnt: 37, lpar: 40, rpar: 41, ast: 42, midast: 42, plus: 43,
  comma: 44, period: 46, sol: 47, colon: 58, semi: 59, equals: 61, quest: 63, commat: 64,
  lsqb: 91, lbrack: 91, bsol: 92, rsqb: 93, rbrack: 93, lowbar: 95, grave: 96, verbar: 124,
  vert: 124, middot: 0xb7, deg: 0xb0, times: 0xd7, divide: 0xf7, copy: 0xa9, reg: 0xae,
};
// Latin-1 letters of Vietnamese: the lowercase entity is 0x20 above the uppercase one.
for (const [name, cp] of Object.entries({
  Agrave: 0xc0, Aacute: 0xc1, Acirc: 0xc2, Atilde: 0xc3, Egrave: 0xc8, Eacute: 0xc9, Ecirc: 0xca,
  Igrave: 0xcc, Iacute: 0xcd, Ograve: 0xd2, Oacute: 0xd3, Ocirc: 0xd4, Otilde: 0xd5, Ugrave: 0xd9,
  Uacute: 0xda, Yacute: 0xdd,
})) {
  NAMED[name] = cp;
  NAMED[name[0].toLowerCase() + name.slice(1)] = cp + 0x20;
}
// Latin Extended-A letters of Vietnamese: the lowercase one follows the uppercase one.
for (const [name, cp] of Object.entries({ Abreve: 0x102, Dstrok: 0x110, Itilde: 0x128, Utilde: 0x168 })) {
  NAMED[name] = cp;
  NAMED[name[0].toLowerCase() + name.slice(1)] = cp + 1;
}

const REFERENCE = /&(?:#[xX]([0-9a-fA-F]{1,8})|#([0-9]{1,10})|([A-Za-z][A-Za-z0-9]{1,31}));/gu;

/** A numeric reference's character; NUL, surrogates and out-of-range values give U+FFFD (HTML). */
function fromCodePoint(cp: number): string {
  return cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff) ? '\uFFFD' : String.fromCodePoint(cp);
}

/** `text` with its named and numeric HTML character references decoded, in one pass. */
export function decodeHtmlEntities(text: string): string {
  return text.replace(REFERENCE, (ref, hex: string | undefined, dec: string | undefined, name: string | undefined) => {
    if (hex !== undefined) return fromCodePoint(parseInt(hex, 16));
    if (dec !== undefined) return fromCodePoint(Number(dec));
    const cp = NAMED[name as string];
    return cp === undefined ? ref : String.fromCodePoint(cp);
  });
}
