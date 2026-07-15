# PCWyse Logistics Abstraction & 3PL Integration Architecture

This document explains the PCWyse Logistics Abstraction Layer and details how to manage, customize, and extend the engine for third-party logistics (3PL) providers like Shiprocket, Porter, Borzo, Delhivery, Shadowfax, Blue Dart, and DTDC.

---

## 1. High-Level Logistics Architecture

```mermaid
graph TD
    Booking[Client Repair Booking] -->|Trigger| AssignEngine[assignmentEngine]
    AssignEngine -->|Smart Search| Geo[geoService]
    Geo -->|Proximity ranking| Match[Auto Assign Nearest Tech]
    
    TechAccept[Technician Workbench Acceptance] -->|Ready for Delivery| Dispatch[Logistics Dispatcher]
    Dispatch -->|Select Provider| Registry[logisticsRegistry]
    Registry -->|Loads DB configs| DBProviders[(logistics_providers Table)]
    
    Registry -->|Return Adapter| Adapter[LogisticsProvider Interface]
    
    Adapter -->|Route Job| Internal[Internal Provider Adapter]
    Adapter -->|Route Job| Shiprocket[Shiprocket Mock Adapter]
    Adapter -->|Route Job| Porter[Porter Mock Adapter]
    Adapter -->|Route Job| Borzo[Borzo Mock Adapter]
    Adapter -->|Route Job| Shadowfax[Shadowfax Mock Adapter]
    
    Internal -->|Insert| Assignments[(delivery_assignments Table)]
    Assignments -->|Realtime Update| ClientUI[Client Map Tracking UI]
```

---

## 2. Common Provider Interface (`LogisticsProvider`)

Every adapter must implement the following contract defined in `logisticsTypes.ts`:

```typescript
export interface LogisticsProvider {
  id: string; // Unique key e.g. 'internal', 'shiprocket'
  name: string; // Human readable name
  
  assignJob(request: LogisticsJobRequest): Promise<LogisticsJobResult>;
  cancelJob(repairId: string, trackingId: string): Promise<boolean>;
  trackShipment(trackingId: string): Promise<UnifiedTrackingModel>;
  estimateCost(request: LogisticsJobRequest): Promise<{ cost: number; providerFee: number; tax: number }>;
  estimateETA(request: LogisticsJobRequest): Promise<number>; // returns minutes
  
  generateLabel?(trackingId: string): Promise<{ labelUrl: string }>;
  supportsCOD(): boolean;
  supportsInsurance(): boolean;
  supportsReversePickup(): boolean;
  syncWebhook?(payload: any): Promise<void>;
  completeDelivery?(trackingId: string): Promise<void>;
}
```

---

## 3. Database-Driven Provider Registry

Providers are managed dynamically using the `logistics_providers` table.
- To enable or disable a provider at runtime, flip the `is_enabled` boolean column.
- Priority controls the fallback order (`priority ASC`) if selection strategies return multiple matches.

---

## 4. Location-Aware Selection Strategy

Proximity and geographical selection calculations are encapsulated inside the `geoService`.
The selection strategy parses repair request details to choose the optimal provider:
- **Internal Only**: Fallback to PCWyse internal courier network.
- **Cheapest**: Dispatches mock cost inquiries and selects the adapter returning the lowest overall cost.
- **Fastest ETA**: Dispatches mock travel estimations and selects the fastest transit adapter.
- **Distance Threshold**: Recommends Porter/Borzo for short distances under 15 KM, and Shiprocket for long distances.

---

## 5. Unified Location & Tracking Model

The client portal consumes the `UnifiedTrackingModel` mapping:
```json
{
  "trackingId": "assignment-uuid",
  "provider": "shiprocket",
  "status": "In Transit",
  "latitude": 28.6139,
  "longitude": 77.2090,
  "eta": "2026-07-15T18:00:00Z",
  "updatedAt": "2026-07-15T17:00:00Z",
  "events": [
    {
      "status": "In Transit",
      "remarks": "Courier picked up device from technician lab.",
      "timestamp": "2026-07-15T17:00:00Z"
    }
  ]
}
```
All React Leaflet maps read directly from this unified object, allowing UI tracking to remain provider-agnostic.

---

## 6. Future Third-Party Integrations Guide

### A. How to Integrate Shiprocket (or any other 3PL)
When API credentials become available:
1. Create a secure vault entry or add credentials safely to your Supabase Vault config.
2. Edit `src/services/providers/ShiprocketProvider.ts` to implement the network API calls inside `assignJob()` and `trackShipment()`.
3. Map the returned Shiprocket coordinate payload into the `UnifiedTrackingModel`.

### B. Storage of API Keys
- Never store API keys in frontend environment variables.
- Place keys inside **Supabase Vault** or backend environment variables, and invoke them via edge functions / RPC calls to keep them hidden from the browser.

### C. Webhooks Endpoint Configuration
Create a secure endpoint on your server (e.g. `/api/webhooks/logistics`).
Route incoming webhooks (e.g., from Shiprocket or Porter) to the webhook parser:
```typescript
app.post('/api/webhooks/logistics', async (req, res) => {
  const { provider, payload } = req.body;
  const adapter = logisticsRegistry.getProvider(provider);
  if (adapter.syncWebhook) {
    await adapter.syncWebhook(payload);
  }
  res.sendStatus(200);
});
```

### D. PostGIS Database Migration Guidelines
Currently, proximity calculations use the Haversine formula inside `geoService.ts`.
To migrate to PostGIS in the future:
1. Enable the postgis extension in Supabase: `CREATE EXTENSION postgis;`
2. Convert the coordinates columns to PostGIS `geography(Point, 4326)`.
3. Replace the proximity function calls inside `geoService.ts` with Supabase queries calling `ST_DistanceSphere` or `ST_DWithin`.
4. No React component or business logic outside `geoService.ts` will require modification.
