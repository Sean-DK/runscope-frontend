export interface Waypoint {
    id: string
    coordinates: [number, number] // [longitude, latitude]
    order: number
}

export interface RouteSegment {
    fromWaypointId: string
    toWaypointId: string
    path: [number, number][] // road geometry from Mapbox
    distance: number // meters
}

export interface Route {
    id: string
    name: string
    waypoints: Waypoint[]
    segments: RouteSegment[]
    totalDistance: number // meters
    createdAt: string
    updatedAt: string
}

// A route as the routes list sends it: everything but the road geometry,
// which only comes with a single route (routesApi.getById)
export type RouteSummary = Omit<Route, 'segments'>

export type RouteBuidlerMode = 'create' | 'edit' | 'view'