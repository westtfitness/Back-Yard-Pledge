import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { loopsCompleted, adminPassword } = req.body;
  if (adminPassword !== process.env.ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const loops = Number(loopsCompleted);
  if (!loops || loops <= 0) return res.status(400).json({ error: 'Invalid loop count' });

  try {
    const { data: pledges, error } = await supabase
      .from('pledges')
      .select('*')
      .eq('status', 'active');

    if (error) throw error;

    const results = [];

    for (const pledge of pledges) {
      let amountPounds = loops * Number(pledge.pledge_per_loop);
      if (pledge.max_cap && amountPounds > Number(pledge.max_cap)) {
        amountPounds = Number(pledge.max_cap);
      }

      const amountPence = Math.round(amountPounds * 100);
      if (amountPence < 30) continue;

      try {
        await stripe.paymentIntents.create({
          amount: amountPence,
          currency: 'gbp',
          customer: pledge.stripe_customer_id,
          payment_method: pledge.stripe_payment_method_id,
          off_session: true,
          confirm: true,
          description: `Backyard Ultra Charity Pledge: ${loops} loops @ £${pledge.pledge_per_loop}/loop`,
        });

        await supabase
          .from('pledges')
          .update({ status: 'charged', charged_amount: amountPounds })
          .eq('id', pledge.id);

        results.push({ name: pledge.name, amount: amountPounds, status: 'charged' });
      } catch (stripeErr) {
        await supabase
          .from('pledges')
          .update({ status: 'failed' })
          .eq('id', pledge.id);

        results.push({ name: pledge.name, error: stripeErr.message, status: 'failed' });
      }
    }

    res.status(200).json({ results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
