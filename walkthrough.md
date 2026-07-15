# Walkthrough — Enterprise Dispatch Engine & Real-time Matching

I have successfully refactored and enhanced the Technician and Delivery dispatch engines to support intelligent, provider-independent real-time offers and location-aware proximity loops.

---

## 🛠️ Summary of Changes

### 1. Database Schema (`20260715000010_smart_technician_dispatch.sql`)
- **Offers Tables**: Created `technician_offers` and `delivery_offers` containing:
  - `expires_at`: 30-second countdown timestamp.
  - `status`: State tracker (`Pending`, `Accepted`, `Rejected`, `Expired`).
  - Row Level Security (RLS) policies allowing partners to view and claim their own active offers.
- **Repair Request Columns**: Appended `search_radius`, `assignment_status` (dispatch engine progress), `service_flow` (`OnsiteRepair` / `PickupRequired`), `delivery_search_radius`, and `delivery_assignment_status`.

### 2. Proximity Dispatch Loops (`assignmentEngine.ts` & `geoService.ts`)
- **Proximity Search**: Uses the Haversine formula to find online, available, verified, and qualified technicians or delivery partners within the current search radius.
- **Recursive Radius Expansion**:
  - Automatically dispatches an offer to the highest-ranked candidate within `10 KM` with a 30-second timeout.
  - If rejected or timed out, the radius expands through steps: `10 -> 20 -> 30 -> 40 -> 50 -> 75 -> 100 KM`.
  - If still unmatched, flags status as `WaitingForManualAssignment` for Admin intervention.
- **Reactive Escalation**: Implemented `checkAndEscalateOffers` running periodic sweeps to identify expired pending offers and trigger the next radius search round.

### 3. Technician Choice Workflow (`TechnicianDashboard.tsx`)
- **Offers View**: Updates dashboard queries to fetch pending offers from `technician_offers` and display them with an active countdown timer.
- **Service Flow Selection**:
  - Upon acceptance, the technician decides how to perform the repair:
    - **Option A (Onsite Repair)**: Courier pickup is disabled (`delivery_required = false`). The technician workbench shows Travelling and Reached transit progress control buttons.
    - **Option B (Courier Pickup)**: Dispatches the logistics assignment engine immediately to find a nearby courier.
  - Controls travelling and arrival actions in the control panel to display only if `service_flow === 'OnsiteRepair'`.

### 4. Courier Offers Workflow (`DeliveryDashboard.tsx`)
- **Offers View**: Queries active offers from `delivery_offers` for the logged-in courier.
- **Card Interface**: Displays incoming offers with an active `Auto-rejects in {seconds}s` countdown timer and standard Reject/Accept action triggers.

### 5. Customer Portal Tracking Updates (`CustomerDashboard.tsx`)
- **Reactive Details**: Displays comprehensive technician statistics (name, shop name, experience years, rating, distance, ETA) immediately after acceptance.
- **Logistics Status**: Displays `"Searching nearby courier..."` if search is active. Shows full courier details once accepted.
- **Timeline Adaptation**: Filters out courier-specific timeline steps dynamically if `service_flow === 'OnsiteRepair'`.
- **Live Location Map**: Automatically switches Leaflet routing and coordinates subscription to track either the courier or the travelling technician depending on the active service flow.

---

## 🧪 Verification Results
- **npm run build**: Clean compilation success.
- **npm run lint**: Zero warnings or errors.
