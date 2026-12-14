package com.navigatorapp

import android.app.*
import android.content.*
import android.os.Build
import com.facebook.react.bridge.*

private const val CHANNEL = "navigator_parking_v1"
private const val NOTIFICATION_ID = 741

/** One-shot "parking is about to expire" reminder, delivered even when the app is closed. */
class ParkingReminderModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
    override fun getName() = "ParkingReminder"

    private fun pending(text: String?): PendingIntent {
        val intent = Intent(ctx, ParkingReminderReceiver::class.java).putExtra("text", text ?: "")
        return PendingIntent.getBroadcast(ctx, NOTIFICATION_ID, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }

    /** Fires at [atMillis] (epoch ms). Replaces any earlier reminder. */
    @ReactMethod fun schedule(atMillis: Double, text: String, p: Promise) {
        try {
            val manager = ctx.getSystemService(AlarmManager::class.java)
            manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMillis.toLong(), pending(text))
            p.resolve(true)
        } catch (e: Exception) { p.reject("PARKING", e.message, e) }
    }

    @ReactMethod fun cancel(p: Promise) {
        try {
            ctx.getSystemService(AlarmManager::class.java).cancel(pending(null))
            ctx.getSystemService(NotificationManager::class.java).cancel(NOTIFICATION_ID)
            p.resolve(true)
        } catch (e: Exception) { p.reject("PARKING", e.message, e) }
    }
}

class ParkingReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val manager = context.getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(NotificationChannel(CHANNEL, "Parcare", NotificationManager.IMPORTANCE_HIGH))
        }
        val text = intent.getStringExtra("text").orEmpty().ifEmpty { "Parcarea expiră în curând." }
        val open = PendingIntent.getActivity(context, NOTIFICATION_ID, Intent(context, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(context, CHANNEL) else Notification.Builder(context)
        b.setSmallIcon(android.R.drawable.ic_menu_mylocation).setContentTitle("Parcarea expiră")
            .setContentText(text).setStyle(Notification.BigTextStyle().bigText(text))
            .setContentIntent(open).setAutoCancel(true)
        manager.notify(NOTIFICATION_ID, b.build())
    }
}
