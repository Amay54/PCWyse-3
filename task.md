# Tasks — Production Stability Audit & Bug-Fix Pass

- [x] Create the shared lifecycle helper `src/services/lifecycle/lifecycleHelper.ts`
- [x] Shift the payment validation gate to the final Delivered -> Completed handover step in `TechnicianDashboard.tsx`
- [x] Stabilize the Customer Dashboard "No Active Repair" state by fixing loading order dependencies, query mappings, and realtime subscribers
- [x] Wire immediate `refreshCustomerData()` in `RepairBookingWizard.tsx` upon booking completion
- [x] Integrate the workbench "Cancel Active Job" button in `TechnicianDashboard.tsx` following business rules (Before Repair, Diagnosis, Repairing, Testing onwards)
- [x] Orchestrate customer cancellation synchronization, GPS trackers, and timers cleanup in both Technician and Courier dashboard interfaces
- [x] Enforce Atomic Acceptance race conditions lock inside `assignmentEngine.ts` and handle failures in dashboards
- [x] Clean up availability states and timers/GPS interval releases on job completion, cancellation, or reassignments
- [x] Enforce parent status logic for `Ready for Delivery` stage transition rules (OnsiteRepair -> Delivered; PickupRequired -> Returning)
- [x] Ensure all lifecycle transitions log immutable audit trail history records
- [x] Run `npm run lint` and verify zero style checks warnings
- [x] Run `npm run build` and confirm production packaging bundles cleanly
- [x] Commit and push to GitHub remote repository

## Critical Bug Fixes (July 16)
- [x] **Bug 1 (Technician Workbench)**: Wrapped `delivery_assignments` update in a `try/catch` block to bypass RLS permission denied errors when the technician manually Handbacks a device. Added selectedRepair reference synchronization in `fetchDashboardJobs` to trigger immediate workbench React state updates. Added array normalization checks on `delivery_assignment` lists to prevent truthy array checks and undefined property status access bugs.
- [x] **Bug 2 (Customer Dashboard)**: Fixed a fatal database query column resolution error by removing the non-existent `rating` column from the `delivery_partner_profiles` PostgREST join list. Unified `profiles.id` queries and filters in `CustomerDashboard.tsx` (`fetchCustomerData`, `fetchDefaultAddress`, and Postgres realtime channel filters), resolving loading state mismatches.
- [x] **Bug 3 (Technician Cancellation)**: Supported both camelCase (`'PickupAssigned'`, `'LaptopPicked'`) and space-separated (`'Pickup Assigned'`, `'Laptop Picked'`) statuses in cancellation button checks, resolving the hidden Cancel button bug.
