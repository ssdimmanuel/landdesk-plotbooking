# BhoomiPlot — Live Plot Booking Platform for Indian Real Estate Promoters

A React + Vite + TypeScript + Supabase web application that lets Indian real estate plot promoters showcase approved residential layouts on an interactive, zoomable SVG map and lets multiple buyers book plots simultaneously with **zero double-booking** via atomic Postgres row locking (`SELECT ... FOR UPDATE`) and 5-minute temporary holds.

## Features

- **Multi-Layout Directory**: Browse all layouts developed by the promoter with live available plot counts, starting prices in ₹ Lakhs, DTCP / HMDA / BMRDA & RERA approval badges, and city search/filter.
- **Interactive Zoomable SVG Layout Map**:
  - Zoom in/out, scroll zoom, drag to pan, and reset view.
  - Detailed site plan with roads, parks, clubhouses, entrance arches, and North compass.
  - Plot filtering by availability, facing (East/North/West/South), and Corner plots.
  - Unit switcher for **sq.ft**, **Cents**, and **sq.yd**.
- **Atomic 5-Minute Hold & Concurrency Protection**:
  - Clicking **Hold Plot for 5 Minutes** acquires an atomic Postgres row lock (`SELECT ... FOR UPDATE`) tied to the buyer's `session_id` + `hold_token`.
  - All other connected buyers immediately see the plot turn amber with a live countdown timer and cannot select or book it.
  - A partial unique index (`bookings(plot_id) WHERE status = 'confirmed'`) guarantees double-booking is impossible even at the database constraint layer.
- **Booking Receipt & WhatsApp / PDF Export**: Instant booking confirmation modal with unique Booking Ref (`BP-YYYY-XXXXXX`), **Share on WhatsApp**, and **Print / Save PDF**.
- **Promoter Admin Dashboard**: Manage plot inventory, release active holds or bookings, mark plots as promoter-reserved, view the bookings register, and create new layouts with an auto-generated interactive plot grid.

## Quick Start (Local Multi-Tab Demo Mode)

The app works immediately out of the box without any cloud setup, using Web Locks + `BroadcastChannel` so you can test concurrent multi-tab locking right away:

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in **two browser tabs side by side**, select the same layout, and try holding the same plot from both tabs.

## Connecting Supabase Postgres (Production Atomic Locking & Realtime)

1. Create a new Supabase project at https://supabase.com/dashboard.
2. Open the **SQL Editor** and run:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/seed.sql`
3. Copy `.env.example` to `.env` and fill in your credentials:
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-or-anon-key
   ```
4. Restart `npm run dev`. The header badge will automatically switch to **Supabase Live**.
