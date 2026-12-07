// The only source of the shop's policy claims: src/data/shop-policy.json. Pages and components read
// claims through claimText() and policyPage(); nothing else in the repo writes a policy sentence.
// The data is checked when this module loads, so a bad file fails `astro check`/`astro build`; the
// error names the field (`claims.warranty.confirmedAt: Required`). A claim id typed wrong at a call
// site is a type error (`ClaimId` is the literal union of the JSON keys).
//
// `notOffered` (optional, empty when the file has no such field): services the shop does NOT offer,
// each `{ id, phrases }` ("showroom": ["showroom", "phòng trưng bày"]). The blog gate
// (src/lib/blog/policy-claims.ts, `findNotOfferedServices`) blocks a published sentence holding one
// of the phrases unless it is a stated claim; pages show nothing from it. An empty list blocks
// nothing more. Only the owner adds entries, like claims.
import { z } from 'astro/zod';
import raw from '../../data/shop-policy.json' with { type: 'json' };

export type ClaimId = keyof typeof raw.claims;
export type PolicyTopic = keyof typeof raw.pages;

/** Who confirmed the shop facts. The owner's confirmation is the only accepted one. */
export const CONFIRMED_BY = 'anh Nguyên';

const Claim = z.object({
  // One sentence: starts with a non-space, no line break, ends with ".".
  text: z.string().regex(/^\S[^\n]*\.$/u, 'one sentence ending with "."'),
  confirmedAt: z.string().date(),
  confirmedBy: z.literal(CONFIRMED_BY),
}).strict();

const Page = z.object({
  // One line, no surrounding whitespace: it is the page's h1 and the start of its meta description.
  title: z.string().regex(/^\S(?:[^\n]*\S)?$/u, 'one line without surrounding whitespace'),
  claims: z.array(z.string()).min(1),
}).strict();

const NotOffered = z.object({
  /** Named in the gate's error: lower-case kebab-case. */
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u, 'lower-case kebab-case'),
  /** Words a writer uses for the service, each with at least one letter. */
  phrases: z.array(z.string().regex(/^\S(?:[^\n]*\S)?$/u, 'one line without surrounding whitespace').regex(/\p{L}/u, 'at least one letter')).min(1),
}).strict();

const ShopPolicy = z.object({
  claims: z.record(Claim),
  pages: z.record(Page),
  notOffered: z.array(NotOffered).default([]),
}).strict().superRefine((policy, ctx) => {
  policy.notOffered.forEach((service, i) => {
    if (policy.notOffered.findIndex((s) => s.id === service.id) !== i) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['notOffered', i, 'id'], message: `id "${service.id}" listed twice` });
  });
  for (const [topic, page] of Object.entries(policy.pages)) {
    page.claims.forEach((id, i) => {
      const path = ['pages', topic, 'claims', i];
      if (!Object.hasOwn(policy.claims, id)) ctx.addIssue({ code: z.ZodIssueCode.custom, path, message: `unknown claim id "${id}"` });
      else if (page.claims.indexOf(id) !== i) ctx.addIssue({ code: z.ZodIssueCode.custom, path, message: `claim "${id}" listed twice` });
    });
  }
});

export type ShopPolicyData = z.infer<typeof ShopPolicy>;

/** Validates shop policy data; throws one error listing every bad field by its path. */
export function parseShopPolicy(input: unknown, source = 'src/data/shop-policy.json'): ShopPolicyData {
  const result = ShopPolicy.safeParse(input);
  if (result.success) return result.data;
  const issues = result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`);
  throw new Error(`${source} is invalid:\n  ${issues.join('\n  ')}`);
}

export interface PolicyPageModel {
  topic: string;
  title: string;
  description: string;
  items: { id: string; text: string }[];
}

/** Suggested length of a policy page's meta description (a search snippet shows about this much). */
export const POLICY_DESCRIPTION_MAX = 160;

/**
 * Meta description of a policy page: its title, then its claims in page order, each a whole
 * sentence as the data writes it, as many as fit in `POLICY_DESCRIPTION_MAX` characters. The first
 * claim is always there, so a page whose first claim alone is longer still states one. A claim is
 * never cut, reworded or skipped in favour of a later shorter one: the page itself lists them all.
 */
export function policyDescription(title: string, claimTexts: readonly string[]): string {
  let description = `${title} của Nội Thất Minh Phúc:`;
  for (const [i, text] of claimTexts.entries()) {
    const next = `${description} ${text}`;
    if (i > 0 && next.length > POLICY_DESCRIPTION_MAX) break;
    description = next;
  }
  return description;
}

/** Everything a policy page shows, derived from the data only, claims in the order the page lists them. */
export function buildPolicyPage(policy: ShopPolicyData, topic: string): PolicyPageModel {
  const page = policy.pages[topic];
  if (!page) throw new Error(`unknown policy topic "${topic}"`);
  const items = page.claims.map((id) => ({ id, text: policy.claims[id].text }));
  return { topic, title: page.title, description: policyDescription(page.title, items.map((i) => i.text)), items };
}

const policy = parseShopPolicy(raw);

export const policyTopics = Object.keys(policy.pages) as PolicyTopic[];

export const claimText = (id: ClaimId): string => policy.claims[id].text;

export const policyPage = (topic: PolicyTopic): PolicyPageModel => buildPolicyPage(policy, topic);

/** URL of a policy page (src/pages/chinh-sach-[topic].astro). */
export const policyHref = (topic: PolicyTopic): string => `/chinh-sach-${topic}/`;

/** Every confirmed claim sentence, exactly as the site shows it. */
export const confirmedClaimTexts = (): string[] => Object.values(policy.claims).map((c) => c.text);

/** The title of every policy page ("Chính sách giao hàng"): the topic its claims are about. */
export const policyPageTitles = (): string[] => Object.values(policy.pages).map((p) => p.title);

/** Services the shop does not offer (the optional `notOffered` of the data; empty when it has none). */
export const notOfferedServices = (): ShopPolicyData['notOffered'] => policy.notOffered;
