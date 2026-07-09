import React from 'react';
import { cn } from '@/lib/utils';

export interface Location {
  lat: number;
  lng: number;
}

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  label: string;
  role: 'customer' | 'technician' | 'delivery_partner' | 'hub';
}

export interface MapProps {
  customerLocation?: Location;
  technicianLocation?: Location;
  deliveryLocation?: Location;
  multipleMarkers?: MapMarker[];
  routeDrawing?: boolean;
  className?: string;
}

export const Map: React.FC<MapProps> = ({
  customerLocation,
  technicianLocation,
  deliveryLocation,
  multipleMarkers = [],
  routeDrawing = false,
  className,
}) => {
  // Aggregate all locations to show in status summary
  const markersList: MapMarker[] = [...multipleMarkers];
  
  if (customerLocation) {
    markersList.push({
      id: 'customer-marker',
      ...customerLocation,
      label: 'Customer Drop-off',
      role: 'customer',
    });
  }
  if (technicianLocation) {
    markersList.push({
      id: 'technician-marker',
      ...technicianLocation,
      label: 'Technician Hub',
      role: 'technician',
    });
  }
  if (deliveryLocation) {
    markersList.push({
      id: 'delivery-marker',
      ...deliveryLocation,
      label: 'Delivery Partner',
      role: 'delivery_partner',
    });
  }

  const roleColors = {
    customer: 'bg-primary border-primary text-white shadow-primary/20',
    technician: 'bg-success border-success text-white shadow-success/20',
    delivery_partner: 'bg-warning border-warning text-white shadow-warning/20',
    hub: 'bg-slate-900 border-slate-900 text-white shadow-slate-900/20',
  };

  return (
    <div
      className={cn(
        'relative w-full h-[300px] border border-slate-200 bg-slate-100 rounded-lg overflow-hidden flex flex-col items-center justify-center p-6 shadow-inner',
        className
      )}
    >
      {/* Decorative Canvas Simulation Background grid */}
      <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#2563eb_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />
      
      {/* Mock Map Info Panel */}
      <div className="relative z-10 flex flex-col items-center max-w-md bg-white/90 backdrop-blur border border-slate-200 rounded-lg p-5 text-center shadow-lg">
        <div className="h-10 w-10 flex items-center justify-center rounded-full bg-primary/10 text-primary mb-3">
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L16 4m0 13V4m0 0L9 7" />
          </svg>
        </div>
        <h4 className="text-sm font-bold text-slate-800">PCWyse Live Tracking Hub</h4>
        <p className="text-xs text-neutral mt-1 leading-normal">
          {routeDrawing
            ? 'Optimal route mapping calculation active.'
            : 'Interactive tracking coordinates mapped successfully.'}
        </p>
        
        {/* Markers Mapped List */}
        {markersList.length > 0 && (
          <div className="mt-3 flex flex-col w-full text-left space-y-1.5 border-t pt-3 max-h-28 overflow-y-auto">
            {markersList.map((m) => (
              <div key={m.id} className="flex items-center justify-between text-[11px] font-semibold">
                <div className="flex items-center space-x-1.5">
                  <span className={cn('h-2.5 w-2.5 rounded-full border', roleColors[m.role] || 'bg-slate-400')} />
                  <span className="text-slate-700">{m.label}</span>
                </div>
                <span className="text-neutral-light font-mono">
                  {m.lat.toFixed(4)}, {m.lng.toFixed(4)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      
      {/* Decorative route simulator indicator */}
      {routeDrawing && (
        <div className="absolute bottom-3 left-3 bg-slate-900/80 text-white rounded px-2.5 py-1 text-[10px] font-mono tracking-wider uppercase font-bold animate-pulse z-10">
          Route Routing Simulator: Active
        </div>
      )}
    </div>
  );
};
export default Map;
