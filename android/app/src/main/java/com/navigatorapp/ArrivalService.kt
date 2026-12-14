package com.navigatorapp

import android.Manifest
import android.app.*
import android.content.*
import android.content.pm.PackageManager
import android.location.*
import android.media.*
import android.os.*
import com.facebook.react.bridge.*
import org.json.JSONObject

private const val TRACK = "navigator_tracking_v1"
private const val BELL = "navigator_arrival_v1"
private const val ID = 731
private fun Context.store() = getSharedPreferences("arrival", Context.MODE_PRIVATE)
private fun Context.channels(): NotificationManager {
    val manager = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= 26) {
        manager.createNotificationChannel(NotificationChannel(TRACK, "Monitorizare GPS", NotificationManager.IMPORTANCE_LOW))
        manager.createNotificationChannel(NotificationChannel(BELL, "Sosire", NotificationManager.IMPORTANCE_HIGH).apply {
            enableVibration(true)
            setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
                AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
        })
    }
    return manager
}

class ArrivalModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
    override fun getName() = "Arrival"
    @ReactMethod fun status(p: Promise) {
        val prefs = ctx.store()
        p.resolve(JSONObject().put("saved", prefs.getString("saved", "[]"))
            .put("active", prefs.getString("active", "")).put("ringing", prefs.getString("ringing", ""))
            .put("state", prefs.getString("state",""))
            .put("running", ArrivalService.running).toString())
    }
    @ReactMethod fun save(value: String, p: Promise) {
        if (ctx.store().edit().putString("saved",value).commit()) p.resolve(true)
        else p.reject("SAVE","Salvarea a eșuat.")
    }
    @ReactMethod fun arm(value: String, p: Promise) {
        try {
            val a = JSONObject(value)
            require(a.getDouble("latitude") in -90.0..90.0 && a.getDouble("longitude") in -180.0..180.0 && a.getDouble("km") in 0.1..500.0)
            check(ctx.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {"Permite locația precisă."}
            check(ctx.getSystemService(LocationManager::class.java).isProviderEnabled(LocationManager.GPS_PROVIDER)) {"Activează GPS-ul."}
            val manager = ctx.channels()
            check(manager.areNotificationsEnabled() && (Build.VERSION.SDK_INT < 26 ||
                listOf(TRACK,BELL).all { manager.getNotificationChannel(it).importance != NotificationManager.IMPORTANCE_NONE })) {"Activează notificările GPS și de sosire."}
            val i = Intent(ctx,ArrivalService::class.java).setAction("start").putExtra("alarm",value)
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i) else ctx.startService(i)
            p.resolve(true)
        } catch(e:Exception) {p.reject("ARM",e.message,e)}
    }
    @ReactMethod fun cancel(p: Promise) {
        ctx.store().edit().remove("active").remove("ringing").remove("state").apply()
        ctx.stopService(Intent(ctx,ArrivalService::class.java))
        ctx.channels().cancel(ID)
        p.resolve(true)
    }
}

@Suppress("DEPRECATION")
class ArrivalService : Service(), LocationListener {
    companion object { @Volatile var running = false }
    private val gps by lazy { getSystemService(LocationManager::class.java) }
    private val handler = Handler(Looper.getMainLooper())
    private var alarm = JSONObject()
    private var route: RoutePath? = null
    private var ringing = false
    private var inForeground = false
    private var lastFix = 0L
    private var snoozeUntil = 0L
    private var sound: Ringtone? = null
    private val watch = object: Runnable {
        override fun run() {
            if (!ringing) {
                if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                    notifyState("Permisiune GPS pierdută. Reactivează alarma.")
                    stopSelf()
                    return
                }
                if (SystemClock.elapsedRealtime() - lastFix > 45000L) notifyState("Semnal GPS indisponibil. Aștept poziția.")
            }
            handler.postDelayed(this,15000)
        }
    }
    override fun onBind(intent:Intent?) : IBinder? = null
    private fun notification(message:String):Notification {
        val ch = if(ringing) BELL else TRACK
        val b = if(Build.VERSION.SDK_INT >= 26) Notification.Builder(this,ch) else Notification.Builder(this)
        val flags = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        fun command(action:String) = PendingIntent.getService(this,ID,Intent(this,ArrivalService::class.java).setAction(action).putExtra("alarm",alarm.toString()),flags)
        b.setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle(if(ringing) "Te apropii de destinație" else "Alarmă GPS · ${alarm.optDouble("km")} km")
            .setContentText(message).setStyle(Notification.BigTextStyle().bigText(message))
            .setContentIntent(PendingIntent.getActivity(this,ID,Intent(this,MainActivity::class.java),flags))
            .setOngoing(true).setOnlyAlertOnce(!ringing).setVisibility(Notification.VISIBILITY_PRIVATE)
            .addAction(android.R.drawable.ic_delete,"Oprește",command("stop"))
        if(ringing) {
            b.setCategory(Notification.CATEGORY_ALARM).setPriority(Notification.PRIORITY_MAX)
                .addAction(android.R.drawable.ic_lock_idle_alarm,"Amână 2 min",command("snooze"))
            if(Build.VERSION.SDK_INT < 26) b.setDefaults(Notification.DEFAULT_SOUND or Notification.DEFAULT_VIBRATE)
        }
        return b.build()
    }
    private fun notifyState(message:String) {
        store().edit().putString("state",message).apply()
        val n = notification(message)
        if (inForeground) {
            // Android 14+ forbids (re)starting a location FGS from the background,
            // so once running we only update the existing notification in place.
            getSystemService(NotificationManager::class.java).notify(ID,n)
        } else {
            startForeground(ID,n)
            inForeground = true
        }
    }
    private fun quiet() {
        sound?.stop()
        sound=null
        getSystemService(Vibrator::class.java)?.cancel()
        ringing=false
    }
    override fun onStartCommand(intent:Intent?, flags:Int, startId:Int):Int {
        if(intent?.action=="stop") {
            store().edit().remove("active").remove("state").apply()
            stopSelf()
            return START_NOT_STICKY
        }
        try {
            channels()
            val value = intent?.getStringExtra("alarm") ?: store().getString("active",null) ?: run {stopSelf();return START_NOT_STICKY}
            alarm=JSONObject(value)
            route=RoutePath.parse(alarm.optJSONArray("route"))
            quiet()
            handler.removeCallbacksAndMessages(null)
            gps.removeUpdates(this)
            snoozeUntil=when(intent?.action) {
                "snooze" -> System.currentTimeMillis()+120000
                "start" -> 0L
                else -> store().getLong("snooze",0L)
            }
            store().edit().putString("active",value).putLong("snooze",snoozeUntil).apply()
            notifyState(if(snoozeUntil>System.currentTimeMillis()) "Amânată 2 minute" else "Caut semnal GPS · "+alarm.getString("name"))
            running=true
            lastFix=SystemClock.elapsedRealtime()
            gps.requestLocationUpdates(LocationManager.GPS_PROVIDER,3000L,0f,this,Looper.getMainLooper())
            handler.postDelayed(watch,15000)
        } catch(e:Exception) {
            store().edit().putString("state","Nu se poate monitoriza. Reactivează alarma din aplicație.").apply()
            stopSelf()
            return START_NOT_STICKY
        }
        return START_STICKY
    }
    override fun onLocationChanged(point:Location) {
        if(ringing || !point.hasAccuracy()) return
        val radius=alarm.getDouble("km")*1000
        val age=(SystemClock.elapsedRealtimeNanos()-point.elapsedRealtimeNanos)/1000000
        if(age !in 0L..20000L || point.accuracy>minOf(150.0,radius/2)) return
        lastFix=SystemClock.elapsedRealtime()
        val (left,onRoute)=distanceToGo(route,point.latitude,point.longitude,alarm.getDouble("latitude"),alarm.getDouble("longitude"))
        val shown=if(left>=1000) String.format(java.util.Locale.US,"%.1f km",left/1000) else "${left.toInt()} m"
        val message=alarm.getString("name")+" · "+shown+(if(onRoute) " pe traseu" else " în linie dreaptă")
        if(System.currentTimeMillis()<snoozeUntil) return
        if(left>radius) {notifyState(message);return}
        ringing=true
        gps.removeUpdates(this)
        store().edit().remove("active").putString("ringing",alarm.toString()).apply()
        notifyState(message)
        try {
            val channel = if(Build.VERSION.SDK_INT>=26) channels().getNotificationChannel(BELL) else null
            if(channel==null || channel.sound!=null) {
                sound=RingtoneManager.getRingtone(this, channel?.sound ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM))
                sound?.audioAttributes=AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build()
                if(Build.VERSION.SDK_INT>=28) sound?.isLooping=true
                sound?.play()
            }
            if(channel==null || channel.shouldVibrate()) getSystemService(Vibrator::class.java)?.vibrate(longArrayOf(0,600,500),0)
        } catch (_:Exception) { /* Notification remains available. */ }
        handler.postDelayed({quiet();stopSelf()},90000)
    }
    override fun onProviderDisabled(provider:String) {if(!ringing) notifyState("GPS oprit. Reactivează localizarea.")}
    override fun onProviderEnabled(provider:String) {}
    override fun onStatusChanged(provider:String,status:Int,extras:Bundle?) {}
    override fun onDestroy() {
        store().edit().remove("ringing").apply()
        running=false
        handler.removeCallbacksAndMessages(null)
        gps.removeUpdates(this)
        quiet()
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }
}