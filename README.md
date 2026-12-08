# Shridevi Agency – Petrol & Diesel Bunk Daily Accounts Dashboard

A complete, production-ready web-based Daily Accounts Management Dashboard built specifically for **Shridevi Agency – Petrol & Diesel Bunk**.

## Features

- **Dashboard Overview**: Real-time auto-updating summary cards for MS Sales, HSD Sales, 2T Oil, Lubricants, Total Fuel Sales, Expenses, Cash/UPI/Card Collections, Grand Total Sales, Pending Settlements, and Shortage/Excess/Matched status + interactive Recharts visualizations.
- **MS (Petrol) & HSD (Diesel) Sales**: 4 separate nozzle entries each (`MS 1–4`, `HSD 1–4`) with Opening Meter, Closing Meter, auto-calculated Litres Sold & Sales Amount, editable per-nozzle or bulk Price/Litre, and automatic previous-day closing meter carry-forward.
- **2T Oil & Lubricants**: Stock-based or direct sold-quantity tracking for 2T Oil plus multi-product Lubricants entry with configurable catalog presets.
- **Daily Expenses**: Multi-entry expense register across 7 bunk categories (`Staff Salary`, `Tea / Food`, `Transport`, `Electricity`, `Maintenance`, `Bunk Expenses`, `Other Expenses`) with `Cash` / `UPI` / `Bank` payment modes and live category/mode summaries.
- **UFill Account**: Dedicated multi-entry UFill register tracked separately across reconciliation and closing reports.
- **PhonePe UPI & Pine Labs Card Settlements**: Strict separation between Yesterday's T+1 Pending Settlements and Today's Digital Sales (preventing double-counting), charges support, auto-pending calculation, and date-wise settlement history.
- **Daily Payment Reconciliation**: Cash (with Drawer Cash calculator), UPI, Card, UFill, and Other Receipts reconciled automatically against Total Sales to display **Shortage**, **Excess**, or **Matched**.
- **Daily Closing Report**: Auto-generated closing statement with editable remarks, Day Close/Reopen lock, crisp A4 **Print**, **Export PDF**, and **Export Excel (`.xlsx`)**.
- **Monthly Accounts**: Month or custom date-range analytics, charts, clickable daily ledger, and Excel/PDF exports.
- **SQLite Persistence, Backup & Security**: Local relational SQLite database (`data/shridevi_agency.db`), full JSON Backup & Restore, and salted `scrypt` Admin Authentication.

## Quick Start

```bash
# Install dependencies
npm install

# Run in development mode (Vite frontend on :5173 + Express API on :3001)
npm run dev

# Or build and run production server (serves both UI & API on http://localhost:3001)
npm run build
npm start
```

## Default Admin Login

- **Username**: `admin`
- **Password**: `shridevi@2026`

Change the password anytime in **Settings → Change Admin Password**.
