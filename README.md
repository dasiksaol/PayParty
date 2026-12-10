# PayParty

PayParty is a bill splitting app for my Back-End Development 2 final project. You make a party, add the people in it, add receipts, and pick who had what. The app works out how much each person owes and lets you track who has paid.

Tech: Angular (frontend), Express/Node (backend), MongoDB Atlas (database). Deployed on Render.

- Live app: https://payparty.onrender.com
- API: https://payparty-api.onrender.com/api/v1
- Health check: https://payparty-api.onrender.com/api/v1/health

Note: the API is on Render's free plan, so it goes to sleep. The first request can take about a minute.

## Features

- Register and login (passwords hashed with bcrypt, JWT tokens)
- Create, edit and delete parties and their members. You only see your own parties
- Add receipts with items, fees (tax/tip) and who paid
- Split items between the people who had them, with a preview before saving
- Money is stored in cents so the shares always add up to the total. Extra cents go to the payer
- Payment status for each person: Unpaid, Awaiting, Paid
- Once someone is Awaiting or Paid, the receipt is locked and can't be edited or deleted
- Balances page in each party showing who owes who

## Folder structure

```
payparty/
  client/   Angular app (pages, components, services in src/app)
  server/   Express API (models, controllers, routes, middleware, utils in src)
```

## How to run it locally

You need Node.js, the Angular CLI (`npm install -g @angular/cli`) and a MongoDB connection string.

Backend:

```
cd server
npm install
copy .env.example .env
npm run dev
```

Put your own values in `server/.env`:

- `MONGODB_URI` - MongoDB connection string
- `JWT_SECRET` - any long random string
- `PORT` - optional, defaults to 3000
- `CORS_ORIGIN` - optional, defaults to http://localhost:4200

Frontend (in another terminal):

```
cd client
npm install
ng serve
```

Then open http://localhost:4200.

## Tests

```
cd server
npm test
```

18 tests with Jest and Supertest (split math, balances, and some API checks).

```
cd client
ng test --watch=false
```

24 tests with Vitest.

## API routes

Everything starts with `/api/v1`. The `/parties` routes need a `Bearer` token.

- `GET /health`
- `POST /auth/register`, `POST /auth/login`, `GET /auth/me`
- `GET/POST /parties`
- `GET/PATCH/DELETE /parties/:id`
- `GET/POST /parties/:partyId/receipts`
- `GET/PATCH/DELETE /parties/:partyId/receipts/:receiptId`
- `GET /parties/:partyId/payments`
- `PATCH /parties/:partyId/payments/:paymentId`
- `GET /parties/:partyId/balances`

## Deployment

- Backend: Render Web Service, root `server`, build `npm ci`, start `npm start`. Env vars `MONGODB_URI`, `JWT_SECRET`, `CORS_ORIGIN` are set in Render.
- Frontend: Render Static Site, root `client`, build `npm ci && npm run build`, publish folder `dist/client/browser`. Added a rewrite from `/*` to `/index.html` so refreshing a page doesn't 404.
- Database: MongoDB Atlas.
