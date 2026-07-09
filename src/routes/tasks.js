import { Router } from 'express';
import { supabase } from '../db/supabase.js';

const router = Router();

// Note: accept / submit / confirm no longer live here. Since the poster
// pays at posting time (see payments.js) rather than at acceptance, those
// status changes don't touch money and happen directly from the frontend
// against Supabase, protected by the row-level security policies in
// schema.sql. This file now only handles the two things that benefit from
// running server-side: listing tasks, and enforcing price floors on
// creation (kept here as a reference/alternative to the same check
// duplicated client-side in web/index.html).

router.get('/', async (req, res) => {
  const { category } = req.query;
  let query = supabase.from('tasks').select('*, poster:poster_id(name, id_verified)').eq('status', 'open');
  if (category) query = query.eq('category', category);

  const { data, error } = await query.order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// Tasks are created with status 'payment_pending' -- they only become
// visible/open once payments.js's webhook confirms the poster actually paid.
router.post('/', async (req, res) => {
  const { posterId, category, title, description, priceCents, lat, lng, neededBy } = req.body;

  const { data: floor } = await supabase
    .from('category_floors').select('floor_cents').eq('category', category).single();

  if (floor && priceCents < floor.floor_cents) {
    return res.status(400).json({
      error: `Minimum price for ${category} is ₱${floor.floor_cents / 100}`
    });
  }

  const { data: task, error } = await supabase.from('tasks').insert({
    poster_id: posterId, category, title, description,
    price_cents: priceCents, lat, lng, needed_by: neededBy, status: 'payment_pending'
  }).select().single();

  if (error) return res.status(500).json({ error: error.message });
  res.json(task);
});

export default router;
