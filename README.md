# Restaurant Management System

Angular standalone frontend and Express REST API for restaurant service operations. The backend uses MongoDB by default and can use JSON files as a development/test adapter.

## Requirements

- Node.js 20.19+ (Node.js 22+ recommended)
- npm

## Install

From the repository root:

```powershell
npm --prefix client install
npm --prefix server install
Copy-Item server\.env.example server\.env
```

The Angular dependencies and Express/MongoDB dependencies are declared in `client/package.json` and `server/package.json`. Replace the copied environment placeholders with your local MongoDB URI and unique secrets. Backend environment settings are loaded from `server/.env` regardless of the launch directory; the real `.env` is git-ignored. `RMS_DATA_DIR` may be an absolute path or a path relative to `server/`; without it, JSON files use `server/src/data/` when JSON storage is selected.

## Run locally

Start the backend in one terminal from the repository root:

```powershell
npm run server
```

Start the frontend in a second terminal from the repository root:

```powershell
npm run client
```

Open `http://localhost:4200`. The API listens at `http://localhost:3000/api`; set `PORT` or comma-separated `CORS_ORIGINS` to customize local deployment. If you change the API port or host, update the Angular API base URL in `client/src/app/core/services/api.constants.ts` to match.

### MongoDB

The backend uses MongoDB by default and connects to `mongodb://127.0.0.1:27017/restaurant_management`. For MongoDB Atlas:

1. Create an Atlas cluster and a **database user** (these credentials are separate from your Atlas website login).
2. In **Network Access**, allow only your development machine's current IP address. Avoid `0.0.0.0/0` except for a brief, deliberate test.
3. In **Connect → Drivers**, copy the Node.js connection string. Replace its password placeholder with the database user's password; URL-encode special characters in the password.
4. Put the URI in `server/.env` as `MONGODB_URI`, with the database name in the URI path. The file is git-ignored. Never paste the URI, username, or password into chat or commit them.

Example format only—replace every placeholder locally; it is not a real connection string:

```env
MONGODB_URI=mongodb+srv://<db-user>:<url-encoded-password>@<cluster-host>/restaurant_management?retryWrites=true&w=majority
```

Optionally set `MONGODB_DB_NAME` to override the database name in the URI. The frontend does not connect to Atlas directly: it continues calling the Express API at `http://localhost:3000/api`, and only the backend receives `MONGODB_URI`.

The backend imports the existing categories, menu items, and tables into MongoDB only when those collections are empty. Users, reservations, orders, invoices, payments, and migration records are deliberately not imported automatically. To import all existing JSON collections after confirming the destination and data, set `RMS_MONGODB_IMPORT_JSON=true` for the first MongoDB startup. The import skips any collection that already contains documents.

MongoDB transactions are enabled automatically when connected to a replica set or mongos (as with MongoDB Atlas). For local standalone MongoDB, multi-document operations continue to work but cannot be atomic; set `MONGODB_REQUIRE_TRANSACTIONS=true` to make the backend refuse that configuration instead of running without transaction support. The customer, POS, billing, and staff screens continue using the same authenticated REST API; their data is stored by the selected backend adapter.

Set `RMS_STORAGE=json` to explicitly use the legacy JSON-file adapter for local development. The backend test command selects this adapter automatically.

## Initial administrator and accounts

On the first backend start after upgrading, known legacy demo accounts are disabled, their old passwords are replaced, existing tokens are revoked, and assignments to the seeded waiter are cleared. In local development, the backend provisions five active staff demo accounts once in `server/src/data/users.json`. Demo accounts are never provisioned when `NODE_ENV=production`, even if demo seeding is otherwise enabled. Passwords are bcrypt-hashed, and API responses never include password hashes.

### Temporary demo logins

All five staff accounts use the temporary password **`RmsDemo!2345`**. These are local/demo credentials only; change or deactivate them before exposing the application beyond a trusted development environment.

| Account type | Staff role | Demo email | Temporary password |
|---|---|---|---|
| Admin | Admin | `admin@rms.local` | `RmsDemo!2345` |
| Staff | Manager | `manager@rms.local` | `RmsDemo!2345` |
| Staff | Waiter | `waiter@rms.local` | `RmsDemo!2345` |
| Staff | Kitchen Staff | `kitchen@rms.local` | `RmsDemo!2345` |
| Staff | Cashier | `cashier@rms.local` | `RmsDemo!2345` |

For deployment, configure a strong JWT secret and the one-time setup key before starting the backend. `JWT_SECRET` must contain at least 32 bytes. Demo logins remain available only in local development.

```powershell
Set-Location server
$env:RMS_DISABLE_DEMO_ACCOUNTS = "true"
$env:RMS_INITIAL_ADMIN_SETUP_KEY = "replace-with-at-least-32-random-characters"
$env:JWT_SECRET = "replace-with-a-separate-long-random-signing-secret"
npm run dev
```

Open `http://localhost:4200/setup` and enter the setup key, administrator name, email, and a password of at least 12 characters. The setup endpoint works only while no active administrator exists and cannot be used again after setup. Keep both secrets out of source control; use a secret manager in production. Later staff accounts are managed by an Admin from the Users & Staff screen. Passwords are bcrypt-hashed, account changes invalidate existing tokens, and inactive accounts cannot authenticate or access protected APIs. Customers can register at `/customer/register` and sign in at `/customer/login`. Staff sign in at `/staff/login` and select their assigned sub-role; the Admin login is at `/admin/login`. Existing `/login` continues to route to the Staff portal. Each login is authenticated against the stored role, and navigation is redirected to that account's portal.

The Customer portal supports menu browsing, table bookings and reservation history, cart checkout, order tracking/history, and customer-owned invoice payment records. Bookings appear in the Admin/Manager Reservations area with the customer's name and selected table. Orders, invoices, payments, and reservations are stored through the selected backend adapter. Payment methods currently create clearly labeled demo records only; no money is transferred.

### India localization and demo payments

The interface is branded as **Spice Junction Restaurant**, uses the Indian English locale (`en-IN`), formats money in INR, and displays dates in Indian Standard Time (`Asia/Kolkata`). The sample menu uses Indian dishes and numeric rupee prices. Menu GST rates are configurable per item at 5%, 12%, 18%, or 28%; the backend calculates CGST + SGST for the restaurant's state and IGST for a different supply state. The default business state code is Maharashtra (`27`); set `RMS_BUSINESS_STATE_CODE` to another valid two-digit Indian state code when configuring the business.

Cash, UPI, QR code, debit card, credit card, and net banking are currently simulated payment methods. Customer and billing screens label these as demo payments; the QR display is a decorative, non-payable placeholder. A recorded demo payment updates the application's records but **does not transfer money**. The receipt shows fictional Pune contact details and explicitly asks the operator to configure applicable GST registration details before using it as a tax invoice. Configure a real payment gateway and valid business/GST details before accepting payments or issuing production invoices.

Signed-in users can update their own name and email from **My account**. Changing an email requires a valid, unused address. Changing a password requires the current password and a new password of at least 12 characters. Admins can update other accounts, change staff roles, deactivate accounts, and reset staff passwords from **Staff accounts**; admin password resets do not require the staff member's current password. Passwords are bcrypt-hashed, and self-service email/password changes revoke old tokens while issuing a renewed session to the user.

## Useful commands

```powershell
# Angular production build and tests (repository root)
npm run build
npm test

# Express tests (repository root)
npm run test:server
```

Angular CLI alternatives (from `client/`): `npx ng serve`, `npx ng build`, and `npx ng test`.

## Implemented areas

- Role-aware sign-in, guarded routes, session token interceptor, and server-side authorization
- Customer portal supports registration, table booking, menu browsing, checkout, order tracking/history, and customer-owned invoice payments; customers cannot access staff or administrative APIs
- POS menu search/categories, ticket quantities and kitchen notes, tax/service-charge calculation, table assignment, split tender, and payment
- Kitchen kanban with elapsed ticket timers and persisted status transitions
- Menu item/category, table, reservation, and staff management screens
- Billing with invoice/payment history, partial payments, and printable itemized receipts
- Manager/admin analytics backed by current backend records
- MongoDB-backed REST CRUD endpoints under `/api`, with request validation, consistent response envelopes, and explicit error responses; JSON-file storage remains selectable for development/tests

The built-in menu and table samples in Angular services are used only when the API cannot be reached; the normal data source is the Express API.
