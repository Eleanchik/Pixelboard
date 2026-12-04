# Advertisment Pixel Board (Stripe)

1. Install Node 18+, then in this folder: `npm install`
2. Copy `.env.example` to `.env` and add your Stripe **test** secret key.
3. Webhook (local): `stripe listen --forward-to localhost:3000/webhook` and put the printed `whsec_...` in `.env`.
   In production, add an endpoint `https://YOURDOMAIN/webhook` for the `checkout.session.completed` event.
4. `npm start`, open http://localhost:3000. Test card: 4242 4242 4242 4242.

Pixels are held for 30 minutes during checkout and only become permanent when Stripe confirms payment.
Sales are stored in `data.json`; use a real database for production.
