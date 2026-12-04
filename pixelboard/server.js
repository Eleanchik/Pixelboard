require('dotenv').config();
const express = require('express');
const fs = require('fs');
const Stripe = require('stripe');
const stripe = Stripe(process.env.STRIPE_SECRET_KEY);
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const N = 1000, HOLD_MS = 30 * 60 * 1000, DB = 'data.json';
let ads = fs.existsSync(DB) ? JSON.parse(fs.readFileSync(DB)) : [];
const save = () => fs.writeFileSync(DB, JSON.stringify(ads));
const active = a => a.status === 'paid' || (a.status === 'pending' && Date.now() - a.created < HOLD_MS);
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const app = express();

// Stripe webhook: needs the raw body, so it is registered before express.json()
app.post('/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET);
  } catch (e) { return res.status(400).send('Bad signature'); }
  if (event.type === 'checkout.session.completed') {
    const ad = ads.find(a => a.id === event.data.object.metadata.adId);
    if (ad && event.data.object.payment_status === 'paid') { ad.status = 'paid'; save(); }
  }
  res.json({ received: true });
});

app.use(express.json());
app.use(express.static('public'));

app.get('/api/ads', (req, res) =>
  res.json(ads.filter(active).map(({ id, x, y, w, h, color, label, link, status }) => ({ id, x, y, w, h, color, label, link, status }))));

app.post('/api/checkout', async (req, res) => {
  try {
    const { x, y, w, h } = req.body;
    if (![x, y, w, h].every(Number.isInteger) || x < 0 || y < 0 || w < 1 || h < 1 || x + w > N || y + h > N)
      return res.status(400).json({ error: 'Invalid selection' });
    const color = /^#[0-9a-f]{6}$/i.test(req.body.color) ? req.body.color : '#ff4d4d';
    const label = String(req.body.label || 'Ad').slice(0, 60);
    const link = String(req.body.link || '');
    if (link && !/^https?:\/\//i.test(link)) return res.status(400).json({ error: 'Link must start with http(s)://' });
    const rect = { x, y, w, h };
    if (ads.filter(active).some(a => overlap(a, rect))) return res.status(409).json({ error: 'Some pixels are already taken' });

    const id = require('crypto').randomUUID();
    const pixels = w * h;
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [{ quantity: pixels, price_data: { currency: 'usd', unit_amount: 100,
        product_data: { name: 'Advertisment Pixel Board pixel', description: `${w}x${h} block at (${x},${y})` } } }],
      metadata: { adId: id },
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      success_url: BASE + '/?paid=1',
      cancel_url: BASE + '/?canceled=1',
    });
    ads.push({ id, ...rect, color, label, link, status: 'pending', created: Date.now(), session: session.id });
    save();
    res.json({ url: session.url });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});

app.listen(process.env.PORT || 3000, () => console.log('Running on ' + BASE));
