import { Router } from 'express';
import { supabase } from '../db/supabase.js';

const router = Router();

router.post('/', async (req, res) => {
  const { taskId, raterId, rateeId, stars, comment } = req.body;

  const { data, error } = await supabase
    .from('ratings').insert({ task_id: taskId, rater_id: raterId, ratee_id: rateeId, stars, comment })
    .select().single();

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

export default router;
