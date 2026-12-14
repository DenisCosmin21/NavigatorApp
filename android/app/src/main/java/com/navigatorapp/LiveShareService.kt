package com.navigatorapp

import android.Manifest
import android.app.*
import android.content.*
import android.content.pm.PackageManager
import android.location.*
import android.os.*
import com.facebook.react.bridge.*
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.Executors

// V3: live location sharing that keeps going with the app in the background or closed.
// A location foreground service writes live/<uid> through the Realtime Database REST API,
// refreshing the user's Firebase ID token itself, and removes the entry when it stops.

private const val SHARE_CHANNEL = "navigator_share_v1"
private const val SHARE_ID = 732
private const val WRITE_EVERY_MS = 10_000L
private const val ARRIVAL_M = 80.0
// Zone alerts (same rules as components/map/zoneMath.ts).
private const val ZONE_EXIT_MARGIN_M = 40.0
private const val ZONE_MAX_ACCURACY_M = 100f
private fun Context.shareStore() = getSharedPreferences("live_share", Context.MODE_PRIVATE)

class LiveShareModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
    override fun getName() = "LiveShare"

    /** config: uid, paths, dbUrl, dbQuery, tokenUrl, apiKey, idToken, refreshToken, until, title?, sos?, meta?, dest?, route?, routeMeters?, routeSeconds? */
    @ReactMethod fun start(config: String, p: Promise) {
        try {
            val c = JSONObject(config)
            check(ctx.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {"Permite locația precisă."}
            // A new share learns which zones I'm in again, without alerting for where I already am.
            ctx.shareStore().edit().putString("config", config).putLong("startedAt", System.currentTimeMillis()).remove("state").remove("eta").remove("zoneState").apply()
            val i = Intent(ctx, LiveShareService::class.java).setAction("start")
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i) else ctx.startService(i)
            p.resolve(c.getLong("until").toDouble())
        } catch (e: Exception) { p.reject("SHARE", e.message, e) }
    }

    /** A random, unguessable id for a public tracking link. */
    @ReactMethod fun newToken(p: Promise) {
        val bytes = ByteArray(24).also { java.security.SecureRandom().nextBytes(it) }
        p.resolve(android.util.Base64.encodeToString(bytes, android.util.Base64.URL_SAFE or android.util.Base64.NO_WRAP or android.util.Base64.NO_PADDING))
    }

    /** Also publish to another path while sharing (e.g. a public link), with extra fields for it. */
    @ReactMethod fun addPath(path: String, extras: String, p: Promise) {
        try {
            val prefs = ctx.shareStore()
            val c = JSONObject(prefs.getString("config", null) ?: throw IllegalStateException("Nu partajezi acum."))
            val paths = c.optJSONArray("paths") ?: org.json.JSONArray().put("live/" + c.getString("uid"))
            if ((0 until paths.length()).none { paths.getString(it) == path }) paths.put(path)
            c.put("paths", paths)
            c.put("pathExtras", (c.optJSONObject("pathExtras") ?: JSONObject()).put(path, JSONObject(extras)))
            prefs.edit().putString("config", c.toString()).apply()
            if (LiveShareService.running) ctx.startService(Intent(ctx, LiveShareService::class.java).setAction("reload"))
            p.resolve(true)
        } catch (e: Exception) { p.reject("SHARE", e.message, e) }
    }

    /** My places changed (or the zone-alert switch): applies to the running share at once. */
    @ReactMethod fun setZones(zones: String, enabled: Boolean, p: Promise) {
        try {
            val prefs = ctx.shareStore()
            val saved = prefs.getString("config", null)
            if (saved == null) { p.resolve(false); return }
            val c = JSONObject(saved).put("zones", JSONArray(zones)).put("zoneAlerts", enabled)
            prefs.edit().putString("config", c.toString()).apply()
            if (LiveShareService.running) ctx.startService(Intent(ctx, LiveShareService::class.java).setAction("reload"))
            p.resolve(true)
        } catch (e: Exception) { p.reject("SHARE", e.message, e) }
    }

    @ReactMethod fun stop(p: Promise) {
        if (LiveShareService.running) ctx.startService(Intent(ctx, LiveShareService::class.java).setAction("stop"))
        else ctx.shareStore().edit().remove("config").apply()
        p.resolve(true)
    }

    @ReactMethod fun status(p: Promise) {
        val prefs = ctx.shareStore()
        val c = prefs.getString("config", null)?.let { JSONObject(it) }
        // Just started: the service may not have reached onStartCommand yet.
        val starting = c != null && System.currentTimeMillis() - prefs.getLong("startedAt", 0) < 10_000
        val running = LiveShareService.running || starting
        val out = JSONObject().put("running", running).put("state", prefs.getString("state", ""))
        if (c != null && running) {
            out.put("uid", c.optString("uid")).put("until", c.optLong("until")).put("sos", c.optBoolean("sos"))
            c.optJSONObject("meta")?.let { out.put("meta", it) }
            c.optJSONArray("paths")?.let { out.put("paths", it) }
            c.optJSONObject("dest")?.let { out.put("dest", it) }
            if (prefs.contains("eta")) out.put("eta", prefs.getLong("eta", 0))
        }
        p.resolve(out.toString())
    }
}

@Suppress("DEPRECATION")
class LiveShareService : Service(), LocationListener {
    companion object { @Volatile var running = false }

    private val gps by lazy { getSystemService(LocationManager::class.java) }
    private val handler = Handler(Looper.getMainLooper())
    private val net = Executors.newSingleThreadExecutor()
    private var config = JSONObject()
    private var route: RoutePath? = null
    private var lastWrite = 0L
    private var idToken = ""
    private var tokenExpires = 0L
    private var stopping = false
    private var zoneState = JSONObject()

    override fun onBind(intent: Intent?): IBinder? = null

    private fun channel(): NotificationManager {
        val manager = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 26)
            manager.createNotificationChannel(NotificationChannel(SHARE_CHANNEL, "Locație live", NotificationManager.IMPORTANCE_LOW))
        return manager
    }

    private fun notification(text: String): Notification {
        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, SHARE_CHANNEL) else Notification.Builder(this)
        val flags = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        val stop = PendingIntent.getService(this, SHARE_ID, Intent(this, LiveShareService::class.java).setAction("stop"), flags)
        return b.setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle(config.optString("title", "Prietenii îți văd locația"))
            .setContentText(text).setStyle(Notification.BigTextStyle().bigText(text))
            .setContentIntent(PendingIntent.getActivity(this, SHARE_ID, Intent(this, MainActivity::class.java), flags))
            .setOngoing(true).setOnlyAlertOnce(true)
            .addAction(android.R.drawable.ic_delete, "Oprește", stop)
            .build()
    }

    private fun show(text: String) {
        shareStore().edit().putString("state", text).apply()
        channel().notify(SHARE_ID, notification(text))
    }

    private fun clock(ms: Long) = java.text.SimpleDateFormat("HH:mm", java.util.Locale.getDefault()).format(java.util.Date(ms))

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == "stop") { finish("Partajare oprită."); return START_NOT_STICKY }
        val saved = shareStore().getString("config", null)
        if (saved == null) { stopSelf(); return START_NOT_STICKY }
        try {
            config = JSONObject(saved)
            route = RoutePath.parse(config.optJSONArray("route"))
            idToken = config.optString("idToken")
            tokenExpires = if (intent?.action == "start") System.currentTimeMillis() + 50 * 60_000L else 0L
            stopping = false
            lastWrite = 0L
            zoneState = shareStore().getString("zoneState", null)?.let { JSONObject(it) } ?: JSONObject()
            val until = config.getLong("until")
            val dest = config.optJSONObject("dest")
            val text = (if (dest != null) "Spre ${dest.optString("name")} · " else "") + "până la ${clock(until)}"
            channel()
            startForeground(SHARE_ID, notification(text))
            running = true
            gps.removeUpdates(this)
            gps.requestLocationUpdates(LocationManager.GPS_PROVIDER, 3000L, 0f, this, Looper.getMainLooper())
            handler.removeCallbacksAndMessages(null)
            handler.postDelayed({ finish("Timpul de partajare s-a încheiat.") }, maxOf(0L, until - System.currentTimeMillis()))
        } catch (e: Exception) {
            shareStore().edit().remove("config").putString("state", "Nu am putut porni partajarea.").apply()
            stopSelf()
            return START_NOT_STICKY
        }
        return START_STICKY
    }

    override fun onLocationChanged(point: Location) {
        if (stopping) return
        val now = System.currentTimeMillis()
        checkZones(point)
        val dest = config.optJSONObject("dest")
        var eta: Long? = null
        if (dest != null) {
            val (left, onRoute) = distanceToGo(route, point.latitude, point.longitude, dest.getDouble("latitude"), dest.getDouble("longitude"))
            if (RoutePath.meters(point.latitude, point.longitude, dest.getDouble("latitude"), dest.getDouble("longitude")) <= ARRIVAL_M) {
                // "Am ajuns" (if switched on): queued before finish() removes my position.
                if (config.optBoolean("arrivalNotify")) {
                    val name = dest.optString("name").take(60)
                    net.execute { notifyServer(JSONObject().put("type", "arrived").put("dest", name)) }
                }
                finish("Ai ajuns la ${dest.optString("name")}. Partajarea s-a oprit.")
                return
            }
            // ETA from the route's planned average speed; off route, roads are ~30% longer than the straight line.
            val meters = config.optDouble("routeMeters", 0.0)
            val seconds = config.optDouble("routeSeconds", 0.0)
            if (meters > 0 && seconds > 0) eta = now + ((if (onRoute) left else left * 1.3) / (meters / seconds) * 1000).toLong()
        }
        if (now - lastWrite < WRITE_EVERY_MS) return
        lastWrite = now
        val body = JSONObject()
            .put("latitude", point.latitude).put("longitude", point.longitude)
            .put("updatedAt", JSONObject().put(".sv", "timestamp"))
            .put("until", config.getLong("until"))
        if (dest != null) body.put("dest", dest.optString("name").take(100))
        if (config.optBoolean("sos")) body.put("sos", true)
        if (eta != null) body.put("eta", minOf(eta, config.getLong("until")))
        // The way still ahead, so friends see the route I'm taking, not only where I am.
        if (dest != null) route?.ahead(point.latitude, point.longitude)?.let { body.put("path", it) }
        val etaText = eta?.let { " · ajungi ~${clock(it)}" } ?: ""
        if (eta != null) shareStore().edit().putLong("eta", eta).apply()
        net.execute {
            val extras = config.optJSONObject("pathExtras")
            // Only the friends/group paths decide success; a failing public link must not stop sharing.
            val results = paths().map { path ->
                val each = JSONObject(body.toString())
                // A public link shows the position only.
                if (path.startsWith("shared/")) each.remove("path")
                extras?.optJSONObject(path)?.let { e -> e.keys().forEach { k -> each.put(k, e.get(k)) } }
                path to request("PUT", path, each.toString())
            }
            val ok = results.filter { !it.first.startsWith("shared/") }.all { it.second }
            handler.post {
                if (stopping) return@post
                if (ok) show((if (dest != null) "Spre ${dest.optString("name")}$etaText" else "Până la ${clock(config.getLong("until"))}") + " · actualizat ${clock(now)}")
                else show("Nu am putut trimite locația. Reîncerc…")
            }
        }
    }

    /**
     * Zone alerts: the first good fix only learns which of my places I'm in; afterwards each
     * border crossing (with a margin against GPS jitter) tells the people who see me.
     */
    private fun checkZones(point: Location) {
        if (!config.optBoolean("zoneAlerts")) return
        val zones = config.optJSONArray("zones") ?: return
        if (point.hasAccuracy() && point.accuracy > ZONE_MAX_ACCURACY_M) return
        val next = JSONObject()
        val events = mutableListOf<JSONObject>()
        for (i in 0 until zones.length()) {
            val z = zones.optJSONObject(i) ?: continue
            val id = z.optString("id")
            val radius = z.optDouble("radius", 0.0)
            if (id.isEmpty() || radius <= 0) continue
            val distance = RoutePath.meters(point.latitude, point.longitude, z.optDouble("latitude"), z.optDouble("longitude"))
            val known = zoneState.has(id)
            val before = zoneState.optBoolean(id)
            val inside = if (known && before) distance <= radius + ZONE_EXIT_MARGIN_M else distance <= radius
            next.put(id, inside)
            if (known && before != inside) {
                val event = JSONObject().put("type", "zone").put("name", z.optString("name").take(40)).put("enter", inside)
                groupId()?.let { event.put("gid", it) }
                events.add(event)
            }
        }
        zoneState = next
        shareStore().edit().putString("zoneState", next.toString()).apply()
        events.forEach { e -> net.execute { notifyServer(e) } }
    }

    /** The group I'm sharing with, or null when it's my friends. */
    private fun groupId(): String? {
        val audience = config.optJSONObject("meta")?.optJSONObject("audience") ?: return null
        return if (audience.optString("kind") == "group") audience.optString("groupId").ifEmpty { null } else null
    }

    /** Tells the notification server (Cloudflare Worker) what happened; best effort, on the net thread. */
    private fun notifyServer(event: JSONObject) {
        val base = config.optString("notifyUrl").trimEnd('/')
        if (base.isEmpty()) return
        try {
            if (System.currentTimeMillis() > tokenExpires - 60_000L) refreshToken()
            val c = URL("$base/notify").openConnection() as HttpURLConnection
            c.requestMethod = "POST"
            c.connectTimeout = 10_000; c.readTimeout = 15_000
            c.doOutput = true
            c.setRequestProperty("Content-Type", "application/json")
            c.setRequestProperty("Authorization", "Bearer $idToken")
            c.outputStream.use { it.write(event.toString().toByteArray()) }
            c.responseCode
            c.disconnect()
        } catch (_: Exception) {}
    }

    /** Where to publish: live/<uid> (friends) and/or glive/<gid>/<uid> (a group). */
    private fun paths(): List<String> {
        val list = config.optJSONArray("paths") ?: return listOf("live/" + config.getString("uid"))
        return (0 until list.length()).map { list.getString(it) }
    }

    /** REST call on a path of the database; refreshes the ID token first when needed. */
    private fun request(method: String, path: String, body: String?): Boolean = try {
        if (System.currentTimeMillis() > tokenExpires - 60_000L) refreshToken()
        val url = config.getString("dbUrl") + "/" + path + ".json?auth=" +
            URLEncoder.encode(idToken, "UTF-8") + config.optString("dbQuery").let { if (it.isEmpty()) "" else "&$it" }
        val c = URL(url).openConnection() as HttpURLConnection
        c.requestMethod = method
        c.connectTimeout = 10_000; c.readTimeout = 10_000
        if (body != null) {
            c.doOutput = true
            c.setRequestProperty("Content-Type", "application/json")
            c.outputStream.use { it.write(body.toByteArray()) }
        }
        val code = c.responseCode
        c.disconnect()
        code in 200..299
    } catch (_: Exception) { false }

    private fun refreshToken() {
        val c = URL(config.getString("tokenUrl") + "?key=" + URLEncoder.encode(config.getString("apiKey"), "UTF-8")).openConnection() as HttpURLConnection
        c.requestMethod = "POST"
        c.doOutput = true
        c.connectTimeout = 10_000; c.readTimeout = 10_000
        c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
        val form = "grant_type=refresh_token&refresh_token=" + URLEncoder.encode(config.getString("refreshToken"), "UTF-8")
        c.outputStream.use { it.write(form.toByteArray()) }
        val reply = JSONObject(c.inputStream.bufferedReader().readText())
        c.disconnect()
        idToken = reply.getString("id_token")
        tokenExpires = System.currentTimeMillis() + reply.optString("expires_in", "3600").toLong() * 1000
    }

    /** Removes live/<uid> (best effort), then stops. */
    private fun finish(message: String) {
        if (stopping) return
        stopping = true
        gps.removeUpdates(this)
        handler.removeCallbacksAndMessages(null)
        val targets = if (config.has("uid")) paths() else emptyList()
        shareStore().edit().remove("config").remove("eta").putString("state", message).apply()
        net.execute {
            targets.forEach { request("DELETE", it, null) }
            handler.post { stopSelf() }
        }
    }

    override fun onProviderDisabled(provider: String) { if (!stopping) show("GPS oprit. Prietenii văd ultima poziție.") }
    override fun onProviderEnabled(provider: String) {}
    override fun onStatusChanged(provider: String, status: Int, extras: Bundle?) {}

    override fun onDestroy() {
        running = false
        handler.removeCallbacksAndMessages(null)
        gps.removeUpdates(this)
        net.shutdown()
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }
}
