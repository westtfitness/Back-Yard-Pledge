import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { name, email, pledgePerLoop, maxCap } = req.body;

  try {
    const customer = await stripe.customers.create({ name, email });

    const setupIntent = await stripe.setupIntents.create({
      customer: customer.id,
      payment_method_types: ['card'],
      usage: 'off_session',
    });

    const { data, error } = await supabase
      .from('pledges')
      .insert([{
        name,
        email,
        pledge_per_loop: Number(pledgePerLoop),
        max_cap: maxCap ? Number(maxCap) : null,
        stripe_customer_id: customer.id,
        status: 'pending_auth'
      }])
      .select()
      .single();

    if (error) throw error;

    res.status(200).json({ clientSecret: setupIntent.client_secret, pledgeId: data.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
