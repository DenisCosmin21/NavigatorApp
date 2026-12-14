package com.navigatorapp

import org.json.JSONArray
import kotlin.math.*

/**
 * A route polyline (from the app's Routes API result) and "how far is left along it".
 * Points are given as [[lat,lng],...]. Distances in meters.
 */
class RoutePath(points: JSONArray) {
    private val lat = DoubleArray(points.length()) { points.getJSONArray(it).getDouble(0) }
    private val lng = DoubleArray(points.length()) { points.getJSONArray(it).getDouble(1) }
    /** remaining[i] = distance along the route from point i to the end. */
    private val remaining = DoubleArray(lat.size)

    init {
        require(lat.size >= 2)
        for (i in lat.size - 2 downTo 0) remaining[i] = remaining[i + 1] + meters(lat[i], lng[i], lat[i + 1], lng[i + 1])
    }

    val length get() = remaining[0]
    val endLat get() = lat.last()
    val endLng get() = lng.last()

    /** Distance from the point to the route, and distance left along the route from there. */
    fun locate(pLat: Double, pLng: Double): Pair<Double, Double> {
        var bestOff = Double.MAX_VALUE
        var bestLeft = length
        val kx = cos(Math.toRadians(pLat)) * 111320.0
        val ky = 110540.0
        for (i in 0 until lat.size - 1) {
            // Local flat projection around the point is plenty for route-scale segments.
            val ax = (lng[i] - pLng) * kx; val ay = (lat[i] - pLat) * ky
            val bx = (lng[i + 1] - pLng) * kx; val by = (lat[i + 1] - pLat) * ky
            val dx = bx - ax; val dy = by - ay
            val len2 = dx * dx + dy * dy
            val t = if (len2 == 0.0) 0.0 else (-(ax * dx + ay * dy) / len2).coerceIn(0.0, 1.0)
            val cx = ax + t * dx; val cy = ay + t * dy
            val off = sqrt(cx * cx + cy * cy)
            if (off < bestOff) {
                bestOff = off
                bestLeft = remaining[i + 1] + sqrt(len2) * (1 - t)
            }
        }
        return Pair(bestOff, bestLeft)
    }

    /**
     * "lat,lng;lat,lng…" of the route still ahead of the point, at most MAX_PATH_POINTS + 1 points,
     * or null when off route. Same as aheadPath() in components/map/pathMath.ts.
     */
    fun ahead(pLat: Double, pLng: Double): String? {
        var bestOff = Double.MAX_VALUE
        var bestIndex = 0
        val kx = cos(Math.toRadians(pLat)) * 111320.0
        val ky = 110540.0
        for (i in 0 until lat.size - 1) {
            val ax = (lng[i] - pLng) * kx; val ay = (lat[i] - pLat) * ky
            val dx = (lng[i + 1] - lng[i]) * kx; val dy = (lat[i + 1] - lat[i]) * ky
            val len2 = dx * dx + dy * dy
            val t = if (len2 == 0.0) 0.0 else (-(ax * dx + ay * dy) / len2).coerceIn(0.0, 1.0)
            val off = hypot(ax + t * dx, ay + t * dy)
            if (off < bestOff) { bestOff = off; bestIndex = i + 1 }
        }
        if (bestOff > OFF_ROUTE_M) return null
        val count = lat.size - bestIndex
        val step = (count + MAX_PATH_POINTS - 2) / (MAX_PATH_POINTS - 1)
        val out = StringBuilder(String.format(java.util.Locale.US, "%.5f,%.5f", pLat, pLng))
        for (k in 0 until count) {
            if (k % step != 0 && k != count - 1) continue
            out.append(String.format(java.util.Locale.US, ";%.5f,%.5f", lat[bestIndex + k], lng[bestIndex + k]))
        }
        return out.toString()
    }

    companion object {
        const val MAX_PATH_POINTS = 150

        /** Farther than this from the route counts as "off route" (fall back to a straight line). */
        const val OFF_ROUTE_M = 250.0

        fun meters(aLat: Double, aLng: Double, bLat: Double, bLng: Double): Double {
            val dLat = Math.toRadians(bLat - aLat)
            val dLng = Math.toRadians(bLng - aLng)
            val h = sin(dLat / 2).pow(2) + cos(Math.toRadians(aLat)) * cos(Math.toRadians(bLat)) * sin(dLng / 2).pow(2)
            return 2 * 6371000.0 * asin(sqrt(h))
        }

        fun parse(points: JSONArray?): RoutePath? =
            try { if (points != null && points.length() >= 2) RoutePath(points) else null } catch (_: Exception) { null }
    }
}

/**
 * Distance still to go to (destLat, destLng): along the route while on it, else in a straight line.
 * Returns the distance and whether it was measured along the route.
 */
fun distanceToGo(route: RoutePath?, pLat: Double, pLng: Double, destLat: Double, destLng: Double): Pair<Double, Boolean> {
    val straight = RoutePath.meters(pLat, pLng, destLat, destLng)
    if (route == null) return Pair(straight, false)
    val (off, left) = route.locate(pLat, pLng)
    if (off > RoutePath.OFF_ROUTE_M) return Pair(straight, false)
    return Pair(left + RoutePath.meters(route.endLat, route.endLng, destLat, destLng), true)
}
