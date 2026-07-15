import React from 'react';
import L from 'leaflet';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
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
  onMarkerDragEnd?: (coords: Location) => void;
  className?: string;
}

// Custom Leaflet DivIcon Creators (Prevents broken default assets path bundler errors)
const createCustomIcon = (color: string, borderClass: string, label: string) => {
  return L.divIcon({
    html: `
      <div class="relative flex flex-col items-center">
        <div class="h-9 w-9 rounded-full ${color} border-2 ${borderClass} flex items-center justify-center shadow-lg text-white font-black text-xs tracking-wide">
          ${label}
        </div>
        <div class="w-2.5 h-2.5 ${color} rotate-45 -mt-1.5 border-r-2 border-b-2 ${borderClass}"></div>
      </div>
    `,
    className: 'custom-leaflet-icon-wrapper',
    iconSize: [36, 42],
    iconAnchor: [18, 42],
  });
};

const icons = {
  customer: createCustomIcon('bg-rose-600', 'border-white', 'C'),
  technician: createCustomIcon('bg-emerald-600', 'border-white', 'T'),
  delivery_partner: createCustomIcon('bg-amber-500', 'border-white', 'D'),
  hub: createCustomIcon('bg-slate-900', 'border-white', 'H'),
};

// Map Controller to dynamically transition and fly map view when coords props update
const MapViewController: React.FC<{ center: [number, number]; zoom?: number }> = ({ center, zoom = 14 }) => {
  const map = useMap();
  React.useEffect(() => {
    map.setView(center, map.getZoom() || zoom);
  }, [center, map, zoom]);
  return null;
};

// Hook to smoothly animate/interpolate coordinates over time (prevents jumping)
function useAnimatedCoords(targetCoords: Location | undefined, durationMs: number = 1000) {
  const [currentCoords, setCurrentCoords] = React.useState<Location | undefined>(targetCoords);
  const animationRef = React.useRef<number | null>(null);
  const startCoordsRef = React.useRef<Location | null>(null);
  const startTimeRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    if (!targetCoords) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCurrentCoords(undefined);
      return;
    }

    if (!currentCoords) {
      setCurrentCoords(targetCoords);
      return;
    }

    if (currentCoords.lat === targetCoords.lat && currentCoords.lng === targetCoords.lng) {
      return;
    }

    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
    }

    startCoordsRef.current = { ...currentCoords };
    startTimeRef.current = performance.now();

    const animate = (time: number) => {
      if (!startTimeRef.current || !startCoordsRef.current) return;
      const elapsed = time - startTimeRef.current;
      const progress = Math.min(elapsed / durationMs, 1);

      // Ease-in-out quadratic interpolation
      const ease = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;

      const nextLat = startCoordsRef.current.lat + (targetCoords.lat - startCoordsRef.current.lat) * ease;
      const nextLng = startCoordsRef.current.lng + (targetCoords.lng - startCoordsRef.current.lng) * ease;

      setCurrentCoords({ lat: nextLat, lng: nextLng });

      if (progress < 1) {
        animationRef.current = requestAnimationFrame(animate);
      } else {
        animationRef.current = null;
      }
    };

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [targetCoords]); // eslint-disable-line react-hooks/exhaustive-deps

  return currentCoords;
}

export const Map: React.FC<MapProps> = ({
  customerLocation,
  technicianLocation,
  deliveryLocation,
  multipleMarkers = [],
  routeDrawing = false,
  onMarkerDragEnd,
  className,
}) => {
  // Animate delivery partner movement smoothly
  const animatedDeliveryLoc = useAnimatedCoords(deliveryLocation, 1200);

  // Compute map center (prioritize delivery partner -> customer -> technician -> Delhi NCR default)
  const defaultCenter: [number, number] = [28.6139, 77.2090];
  let center: [number, number] = defaultCenter;

  if (deliveryLocation) {
    center = [deliveryLocation.lat, deliveryLocation.lng];
  } else if (customerLocation) {
    center = [customerLocation.lat, customerLocation.lng];
  } else if (technicianLocation) {
    center = [technicianLocation.lat, technicianLocation.lng];
  } else if (multipleMarkers.length > 0) {
    center = [multipleMarkers[0].lat, multipleMarkers[0].lng];
  }

  // Build route polyline array
  const polylinePositions: [number, number][] = [];
  if (animatedDeliveryLoc) {
    polylinePositions.push([animatedDeliveryLoc.lat, animatedDeliveryLoc.lng]);
  }
  if (customerLocation) {
    polylinePositions.push([customerLocation.lat, customerLocation.lng]);
  }
  if (technicianLocation) {
    polylinePositions.push([technicianLocation.lat, technicianLocation.lng]);
  }

  // Handle draggable customer marker event callbacks
  const customerMarkerRef = React.useRef<L.Marker>(null);
  const dragHandlers = React.useMemo(
    () => ({
      dragend() {
        const marker = customerMarkerRef.current;
        if (marker != null && onMarkerDragEnd) {
          const latLng = marker.getLatLng();
          onMarkerDragEnd({ lat: latLng.lat, lng: latLng.lng });
        }
      },
    }),
    [onMarkerDragEnd]
  );

  return (
    <div className={cn('relative w-full h-[300px] border border-slate-200 rounded-lg overflow-hidden shadow-inner', className)}>
      <MapContainer
        center={center}
        zoom={14}
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%', zIndex: 1 }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapViewController center={center} />

        {/* 1. Customer Marker */}
        {customerLocation && (
          <Marker
            position={[customerLocation.lat, customerLocation.lng]}
            icon={icons.customer}
            draggable={!!onMarkerDragEnd}
            eventHandlers={dragHandlers}
            ref={customerMarkerRef}
          >
            <Popup>
              <div className="text-xs font-bold text-slate-800">
                {onMarkerDragEnd ? 'Drag pin to update pickup address' : 'Customer Pickup Location'}
              </div>
            </Popup>
          </Marker>
        )}

        {/* 2. Technician Marker */}
        {technicianLocation && (
          <Marker position={[technicianLocation.lat, technicianLocation.lng]} icon={icons.technician}>
            <Popup>
              <div className="text-xs font-bold text-slate-800">Technician Shop</div>
            </Popup>
          </Marker>
        )}

        {/* 3. Smooth Animated Delivery Partner Marker */}
        {animatedDeliveryLoc && (
          <Marker position={[animatedDeliveryLoc.lat, animatedDeliveryLoc.lng]} icon={icons.delivery_partner}>
            <Popup>
              <div className="text-xs font-bold text-slate-800">Courier Partner</div>
            </Popup>
          </Marker>
        )}

        {/* 4. Multiple Markers (Support list mappings) */}
        {multipleMarkers.map((marker) => (
          <Marker key={marker.id} position={[marker.lat, marker.lng]} icon={icons[marker.role] || icons.hub}>
            <Popup>
              <div className="text-xs font-bold text-slate-800">{marker.label}</div>
            </Popup>
          </Marker>
        ))}

        {/* 5. Route Polyline Tracing */}
        {routeDrawing && polylinePositions.length > 1 && (
          <Polyline
            positions={polylinePositions}
            pathOptions={{
              color: '#f59e0b',
              weight: 4,
              opacity: 0.85,
              dashArray: '6, 6',
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
        )}
      </MapContainer>
    </div>
  );
};

export default Map;
