import { createClient } from '@supabase/supabase-js';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { pledgeId, paymentMethodId } = req.body;

  try {
    const { error } = await supabase
      .from('pledges')
      .update({ stripe_payment_method_id: paymentMethodId, status: 'active' })
      .eq('id', pledgeId);

    if (error) throw error;
    res.status(200).json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
