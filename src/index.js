import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import usersRouter from './routes/users.js';
import tasksRouter from './routes/tasks.js';
import ratingsRouter from './routes/ratings.js';
import paymentsRouter, { paymongoWebhookHandler } from './routes/payments.js';

dotenv.config();

const app = express();
app.use(cors());

// IMPORTANT: this must be registered with a raw body parser BEFORE the
// general express.json() below -- PayMongo's webhook signature is computed
// over the raw, unparsed request body. If express.json() runs first, the
// body arrives already-parsed and signature verification won't work.
app.post('/payments/webhook', express.raw({ type: 'application/json' }), paymongoWebhookHandler);

app.use(express.json());

app.use('/users', usersRouter);
app.use('/tasks', tasksRouter);
app.use('/ratings', ratingsRouter);
app.use('/payments', paymentsRouter);

app.get('/health', (req, res) => res.json({ ok: true }));

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`Sugod server running on http://localhost:${port}`));
