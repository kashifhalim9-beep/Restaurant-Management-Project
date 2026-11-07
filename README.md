# Restaurant Management System

Angular standalone frontend and Express REST API for restaurant service operations. The backend persists users, menu, categories, tables, reservations, orders, invoices, and payments as JSON files in `backend/src/data/`; no database server is used.

## Requirements

- Node.js 20.19+ (Node.js 22+ recommended)
- npm

## Install

From the repository root:

```powershell
npm install
Set-Location backend
npm install
Set-Location ..
```

The Angular dependencies and Express dependencies are already declared in the two package manifests. No additional database or styling packages are required. Backend environment settings are loaded from `backend/.env` regardless of the launch directory. `RMS_DATA_DIR` may be an absolute path or a path relative to `backend/`; without it, JSON files use `backend/src/data/`.

## Run locally

Start the backend in one terminal:

```powershell
Set-Location backend
npm run dev
```

Start Angular in a second terminal:

```powershell
npm start
```

Open `http://localhost:4200`. The API listens at `http://localhost:3000/api`; set `PORT` or comma-separated `CORS_ORIGINS` to customize local deployment. The Angular API base URL is defined in `src/app/core/services/api.constants.ts`.

## Initial administrator and accounts

On the first backend start after upgrading, known legacy demo accounts are disabled, their old passwords are replaced, existing tokens are revoked, and assignments to the seeded waiter are cleared. In local development, the backend provisions five active staff demo accounts once in `backend/src/data/users.json`. Demo accounts are never provisioned when `NODE_ENV=production`, even if demo seeding is otherwise enabled. Passwords are bcrypt-hashed, and API responses never include password hashes.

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
Set-Location backend
$env:RMS_DISABLE_DEMO_ACCOUNTS = "true"
$env:RMS_INITIAL_ADMIN_SETUP_KEY = "replace-with-at-least-32-random-characters"
$env:JWT_SECRET = "replace-with-a-separate-long-random-signing-secret"
npm run dev
```

Open `http://localhost:4200/setup` and enter the setup key, administrator name, email, and a password of at least 12 characters. The setup endpoint works only while no active administrator exists and cannot be used again after setup. Keep both secrets out of source control; use a secret manager in production. Later staff accounts are managed by an Admin from the Users & Staff screen. Passwords are bcrypt-hashed, account changes invalidate existing tokens, and inactive accounts cannot authenticate or access protected APIs. Customers can register at `/customer/register` and sign in at `/customer/login`. Staff sign in at `/staff/login` and select their assigned sub-role; the Admin login is at `/admin/login`. Existing `/login` continues to route to the Staff portal. Each login is authenticated against the stored role, and navigation is redirected to that account's portal.

The Customer portal supports menu browsing, cart checkout, order tracking/history, and customer-owned invoice payment records. Orders, invoices, and payments are persisted in the existing JSON collections. Payment methods currently create clearly labeled demo records only; no money is transferred.

### India localization and demo payments

The interface is branded as **Spice Junction Restaurant**, uses the Indian English locale (`en-IN`), formats money in INR, and displays dates in Indian Standard Time (`Asia/Kolkata`). The JSON menu uses Indian dishes and numeric rupee prices. Menu GST rates are configurable per item at 5%, 12%, 18%, or 28%; the backend calculates CGST + SGST for the restaurant's state and IGST for a different supply state. The default business state code is Maharashtra (`27`); set `RMS_BUSINESS_STATE_CODE` to another valid two-digit Indian state code when configuring the business.

Cash, UPI, QR code, debit card, credit card, and net banking are currently simulated payment methods. Customer and billing screens label these as demo payments; the QR display is a decorative, non-payable placeholder. A recorded demo payment updates the application's JSON records but **does not transfer money**. The receipt shows fictional Pune contact details and explicitly asks the operator to configure applicable GST registration details before using it as a tax invoice. Configure a real payment gateway and valid business/GST details before accepting payments or issuing production invoices.

Signed-in users can update their own name and email from **My account**. Changing an email requires a valid, unused address. Changing a password requires the current password and a new password of at least 12 characters. Admins can update other accounts, change staff roles, deactivate accounts, and reset staff passwords from **Staff accounts**; admin password resets do not require the staff member's current password. Passwords are bcrypt-hashed, and self-service email/password changes revoke old tokens while issuing a renewed session to the user.

## Useful commands

```powershell
# Angular production build and tests (repository root)
npm run build
npm test

# Express tests (backend folder)
npm test
```

Angular CLI alternatives: `npx ng serve`, `npx ng build`, and `npx ng test`.

## Implemented areas

- Role-aware sign-in, guarded routes, session token interceptor, and server-side authorization
- Customer portal supports registration, menu browsing, checkout, order tracking/history, and customer-owned invoice payments; customers cannot access staff or administrative APIs
- POS menu search/categories, ticket quantities and kitchen notes, tax/service-charge calculation, table assignment, split tender, and payment
- Kitchen kanban with elapsed ticket timers and persisted status transitions
- Menu item/category, table, reservation, and staff management screens
- Billing with invoice/payment history, partial payments, and printable itemized receipts
- Manager/admin analytics backed by current JSON records
- JSON-backed REST CRUD endpoints under `/api`, with request validation, consistent response envelopes, and explicit error responses

The built-in menu and table samples in Angular services are used only when the API cannot be reached; the normal data source is the Express API.
