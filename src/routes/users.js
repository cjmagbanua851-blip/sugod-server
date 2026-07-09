import { Router } from 'express';
import { supabase } from '../db/supabase.js';

const router = Router();

// No login route anymore — Supabase Auth handles signup/signin directly
// from the web app (see web/index.html). A `profiles` row is created
// automatically via the database trigger in schema.sql whenever someone
// verifies their email or signs in with Google.

router.get('/:userId', async (req, res) => {
  const { data, error } = await supabase
    .from('profiles').select('*, worker_categories(*)').eq('id', req.params.userId).single();
  if (error) return res.status(404).json({ error: 'not found' });
  res.json(data);
});

// Home-entry tasks require ID verification + a track record — this is a
// trust/safety boundary, so it's enforced here server-side, not just hidden
// in the UI. Call this once you've built a real ID-verification step
// (Persona/Onfido) that sets id_verified = true on the profile.
router.post('/:userId/categories', async (req, res) => {
  const { userId } = req.params;
  const { category } = req.body;
  const validCategories = ['basic', 'vehicle', 'labor', 'home'];
  if (!validCategories.includes(category)) {
    return res.status(400).json({ error: 'invalid category' });
  }

  if (category === 'home') {
    const { data: profile } = await supabase.from('profiles').select('id_verified').eq('id', userId).single();
    const { data: basicCat } = await supabase
      .from('worker_categories').select('completed_count, avg_rating')
      .eq('user_id', userId).eq('category', 'basic').maybeSingle();

    const qualifies = profile?.id_verified && basicCat?.completed_count >= 5 && basicCat?.avg_rating >= 4;
    if (!qualifies) {
      return res.status(403).json({
        error: 'Home-entry tasks require ID verification and 5+ completed basic errands at 4★ or higher.'
      });
    }
  }

  const { data, error } = await supabase
    .from('worker_categories')
    .upsert({ user_id: userId, category }, { onConflict: 'user_id,category' })
    .select().single();

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

export default router;
