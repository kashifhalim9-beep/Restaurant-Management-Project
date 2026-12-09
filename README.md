# Spice Junction Restaurant Management

An Angular frontend and Express API for restaurant operations. The backend stores data in MongoDB (including MongoDB Atlas) by default; a JSON-file adapter is available for local development and tests.

## Screenshots

<p align="center">
  <img src="docs/screenshots/admin-dashboard.png" alt="Admin overview" width="48%">
  <img src="docs/screenshots/menu-management.png" alt="Menu and category management" width="48%">
</p>
<p align="center">
  <img src="docs/screenshots/point-of-sale.png" alt="Point of sale with menu and order ticket" width="48%">
  <img src="docs/screenshots/floor-plan.png" alt="Restaurant floor plan and table status" width="48%">
</p>

## Features

- Role-aware portals for administrators, staff, and customers
- Point of sale, kitchen display, table assignments, and floor plan
- Menu and category management with locally stored, credited food photos
- Customer registration, table reservations, ordering, and order history
- Invoices, payment records, receipts, and restaurant analytics
- MongoDB-backed API with JSON storage available for development and tests
- Indian locale, INR pricing, and configurable GST calculations

## Requirements

- Node.js 20.19 or newer (Node.js 22+ recommended)
- npm
- MongoDB Atlas or a local MongoDB instance

## Quick start

From the repository root, install the frontend and backend dependencies and create your local environment file:

```powershell
npm --prefix client install
npm --prefix server install
if (-not (Test-Path server\.env)) { Copy-Item server\.env.example server\.env }
```

Edit `server/.env` and replace the example values with your own MongoDB URI and unique secrets. Never commit or share the real `.env` file.

Open two terminals at the repository root:

```powershell
npm run server
```

```powershell
npm run client
```

Then open `http://localhost:4200`. The API listens at `http://localhost:3000/api`.

## Environment and MongoDB

The backend loads configuration from `server/.env` regardless of the launch directory. The tracked [`server/.env.example`](server/.env.example) contains placeholders only; it is not a working credential file.

For MongoDB Atlas:

1. Create an Atlas cluster and a **database user**. This is separate from your Atlas website account.
2. In Atlas Network Access, allow only the IP address needed for development.
3. Copy the Node.js connection string from **Connect → Drivers**. Replace the password placeholder and URL-encode special characters in the password.
4. Put the URI in `server/.env` as `MONGODB_URI`, including the database name in the URI path.

The frontend talks only to the Express API; the backend is the only service that needs the MongoDB URI. The API URL defaults to `http://localhost:3000/api`. If you change the API host or port, update `client/src/app/core/services/api.constants.ts` and configure `PORT`/`CORS_ORIGINS` as needed.

MongoDB is the default storage adapter. Set `RMS_STORAGE=json` to explicitly use JSON files during local development; backend tests select JSON storage automatically. `RMS_DATA_DIR` can point to an alternate JSON data directory.

On startup, MongoDB imports categories, menu items, and tables only when those collections are empty. Other JSON collections are not imported automatically. To import all JSON collections, set `RMS_MONGODB_IMPORT_JSON=true` for the first startup and confirm the destination database first. Atlas supports the multi-document transactions used by order and billing workflows.

## Accounts and security

The first administrator is created once through `http://localhost:4200/setup` using `RMS_INITIAL_ADMIN_SETUP_KEY`. Setup is available only while no active administrator exists. To use setup in local development instead of seeded demo accounts, set `RMS_DISABLE_DEMO_ACCOUNTS=true` before the first server start. If a demo administrator already exists, sign in at `/admin/login`; setup is closed. The setup key is not the admin's login password; administrator passwords are stored as bcrypt hashes in the database and should never be placed in `.env` or source control.

For production, set:

- `NODE_ENV=production`
- `MONGODB_URI`
- `JWT_SECRET` to a unique random value of at least 32 bytes
- `RMS_INITIAL_ADMIN_SETUP_KEY` to a unique one-time value of 32–256 bytes
- `RMS_DISABLE_DEMO_ACCOUNTS=true`

Demo accounts are for local development only and are not provisioned in production. In development, the seeded staff accounts use the temporary password `RmsDemo!2345`:

| Role | Demo email |
|---|---|
| Admin | `admin@rms.local` |
| Manager | `manager@rms.local` |
| Waiter | `waiter@rms.local` |
| Kitchen Staff | `kitchen@rms.local` |
| Cashier | `cashier@rms.local` |

Change or deactivate demo credentials before exposing a development environment beyond your trusted machine. Admins can manage staff accounts and reset staff passwords from the Staff Accounts screen.

## Portals

- Admin: `/admin/login`
- Staff: `/staff/login`
- Customer: `/customer/login`
- Customer registration: `/customer/register`

## GST and payments

The sample business state is Maharashtra (`27`). Configure `RMS_BUSINESS_STATE_CODE` for another Indian state. Menu GST rates are configurable per item; the API calculates CGST/SGST for intra-state sales and IGST for inter-state sales.

Payment methods currently create **demo records only**; no money is transferred. The QR code is a non-payable placeholder. Connect a real payment gateway and configure valid business/GST details before accepting payments or issuing production invoices.

## Development checks

Run these commands from the repository root:

```powershell
npm test
npm run test:server
npm run build
```

## Photo credits

Menu photos are local thumbnails sourced from Wikimedia Commons. Authors and applicable licenses are listed in [`client/public/assets/menu/photo-credits.html`](client/public/assets/menu/photo-credits.html).
