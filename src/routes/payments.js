import { Router } from 'express';
import { paymongoRequest } from '../lib/paymongo.js';
import { supabase } from '../db/supabase.js';

const router = Router();
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5500';

// Called right after a poster's task row is inserted (status: payment_pending).
// Creates a PayMongo-hosted Checkout Session covering GCash and cards, and
// returns the URL to redirect the poster to. We don't touch card numbers or
// GCash flows ourselves -- PayMongo's hosted page handles all of that,
// including PCI compliance and GCash's redirect/deep-link quirks.
router.post('/create-checkout', async (req, res) => {
  const { taskId } = req.body;
  const { data: task } = await supabase.from('tasks').select('*').eq('id', taskId).single();
  if (!task) return res.status(404).json({ error: 'task not found' });

  try {
    const session = await paymongoRequest('POST', '/checkout_sessions', {
      send_email_receipt: false,
      show_line_items: true,
      line_items: [{
        name: task.title,
        amount: task.price_cents,
        currency: 'PHP',
        quantity: 1,
      }],
      payment_method_types: ['gcash', 'card'],
      success_url: `${CLIENT_URL}/index.html?paid=1&task=${taskId}`,
      cancel_url: `${CLIENT_URL}/index.html?paid=0&task=${taskId}`,
      description: `Sugod task: ${task.title}`,
    });

    await supabase.from('tasks').update({ checkout_session_id: session.id }).eq('id', taskId);
    res.json({ checkoutUrl: session.attributes.checkout_url });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PayMongo webhook -- the trustworthy way to confirm a payment actually
// succeeded (never trust the success_url redirect alone, since a poster
// could reach it without actually paying). Mounted with a raw body parser
// in index.js so the signature can be verified against the unparsed payload.
//
// NOTE: the exact event `type` string and payload shape for Checkout
// Sessions should be double-checked against a real test webhook in your
// PayMongo dashboard (Developers -> Webhooks -> send a test event) before
// relying on this in production -- API details can shift, and this was
// written from current docs, not a live test against your account.
export async function paymongoWebhookHandler(req, res) {
  let event;
  try {
    event = JSON.parse(req.body.toString());
  } catch {
    return res.status(400).json({ error: 'invalid payload' });
  }

  // TODO: verify the `Paymongo-Signature` header against
  // PAYMONGO_WEBHOOK_SECRET per https://developers.paymongo.com/docs/webhooks
  // before trusting this in production.

  const type = event.data?.attributes?.type;
  const checkoutSessionId = event.data?.attributes?.data?.id;

  if (type === 'checkout_session.payment.paid' && checkoutSessionId) {
    await supabase.from('tasks')
      .update({ status: 'open' })
      .eq('checkout_session_id', checkoutSessionId)
      .eq('status', 'payment_pending');
  }

  res.json({ received: true });
}

// ---- Paying the worker out -----------------------------------------------
// Requires PayMongo's Wallet + Disbursement feature, which is a separate
// approval from standard payment acceptance -- email PayMongo support to
// request it once you have a registered, live account. The exact request
// shape depends on what they enable for your account, so this is
// deliberately left as a stub rather than guessed at.
router.post('/:taskId/disburse', async (req, res) => {
  res.status(501).json({
    error: 'Not wired up yet -- requires PayMongo Wallet/Disbursement access. '
      + 'Email PayMongo support to request it, then this endpoint sends the worker their share.',
  });
});

export default router;
