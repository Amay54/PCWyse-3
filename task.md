# Tasks — Enterprise Dispatch Engine & Real-time Matching

- [x] Create database migration `20260715000009_enterprise_logistics_abstraction.sql` for 3PL provider registry
- [x] Resolve PostgreSQL subquery RLS errors using `EXISTS` and `IN` syntax
- [x] Create database migration `20260715000010_smart_technician_dispatch.sql` for technician and courier real-time offers
- [x] Implement provider-independent logistics config, registry, and mock adapters
- [x] Build location-aware Nearest Neighbor routing engine (`geoService.ts`) with Haversine formula
- [x] Implement intelligent real-time offer matching and radius expansion loops (`assignmentEngine.ts`)
- [x] Update Technician Workbench (`TechnicianDashboard.tsx`) with real-time countdown offers and service-flow selection (Onsite vs. Pickup)
- [x] Update Delivery Partner Portal (`DeliveryDashboard.tsx`) with real-time countdown offers and reject/escalate controls
- [x] Update Customer Portal (`CustomerDashboard.tsx`) with detailed technician stats, live travel tracking, and conditional courier timeline steps
- [x] Run production build and verify clean compilation with zero warnings or errors
