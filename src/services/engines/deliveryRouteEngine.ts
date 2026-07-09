export interface RouteCoordinate {
  lat: number;
  lng: number;
}

export interface RouteCalculations {
  distanceKm: number;
  etaMinutes: number;
  waypoints: RouteCoordinate[];
}

/**
 * Delivery Route Engine
 *
 * Responsibilities:
 * - Calculates distance between multiple coordinate coordinates using the Haversine formula.
 * - Computes ETA schedules based on speed and mock traffic multiplier parameters.
 * - Generates waypoint coordinate arrays for path rendering on mapping interfaces.
 * - Future extension: multi-stop routing schedules and real-time mapping traffic API integrations.
 */
export const deliveryRouteEngine = {
  // Default speed: 30 km/h in urban city traffic
  AVERAGE_SPEED_KMH: 30,

  /**
   * Calculates distance between coordinates in km.
   */
  calculateDistance(from: RouteCoordinate, to: RouteCoordinate): number {
    const R = 6371; // Earth's radius in km
    const dLat = this.deg2rad(to.lat - from.lat);
    const dLng = this.deg2rad(to.lng - from.lng);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.deg2rad(from.lat)) *
        Math.cos(this.deg2rad(to.lat)) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c * 100) / 100;
  },

  deg2rad(deg: number): number {
    return deg * (Math.PI / 180);
  },

  /**
   * Computes ETA in minutes, with options to apply traffic delay multipliers.
   */
  calculateETA(distanceKm: number, trafficMultiplier: number = 1.0): number {
    const baseHours = distanceKm / this.AVERAGE_SPEED_KMH;
    const minutes = baseHours * 60 * trafficMultiplier;
    return Math.round(minutes);
  },

  /**
   * Generates mock waypoint coordinates along the route for GPS route plotting.
   */
  generateWaypoints(
    from: RouteCoordinate,
    to: RouteCoordinate,
    stopsCount: number = 5
  ): RouteCoordinate[] {
    const waypoints: RouteCoordinate[] = [from];

    // Linear interpolation with slight random offset to simulate actual roads
    for (let i = 1; i < stopsCount; i++) {
      const t = i / stopsCount;
      const lat = from.lat + (to.lat - from.lat) * t + (Math.random() - 0.5) * 0.002;
      const lng = from.lng + (to.lng - from.lng) * t + (Math.random() - 0.5) * 0.002;
      waypoints.push({ lat, lng });
    }

    waypoints.push(to);
    return waypoints;
  },

  /**
   * Multi-stop routing scheduler (Future Provider abstraction).
   */
  optimizeMultiStopRoute(stops: RouteCoordinate[]): RouteCoordinate[] {
    // Currently returns stops in original order (Shortest path/TSP solver placeholder)
    console.log(`[Route Engine] Optimizing route sequence for ${stops.length} location coordinates.`);
    return stops;
  },
};
export default deliveryRouteEngine;
