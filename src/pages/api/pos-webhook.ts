// POS product-change webhook → Deploy Hook. Logic and contract: src/lib/rebuild/pos-webhook.ts.
import type { APIRoute } from 'astro';
import { handlePosWebhook } from '../../lib/rebuild/pos-webhook.ts';

export const prerender = false;

export const POST: APIRoute = ({ request }) => handlePosWebhook(request, { env: process.env });
