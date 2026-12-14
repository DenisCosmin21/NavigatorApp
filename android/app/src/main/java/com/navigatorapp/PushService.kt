package com.navigatorapp

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

// V3: push notifications (friend requests, someone sharing with you, groups, SOS).
// The server sends data messages; this service shows them, also when the app is closed.

class PushModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
    override fun getName() = "Push"

    /** This device's FCM token, or null when push isn't configured in this build. */
    @ReactMethod fun token(p: Promise) {
        if (FirebaseApp.getApps(ctx).isEmpty()) { p.resolve(null); return }
        try {
            FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
                if (task.isSuccessful) p.resolve(task.result) else p.resolve(null)
            }
        } catch (e: Exception) { p.resolve(null) }
    }

    /** Stops this device getting pushes (sign-out); a new token comes on the next sign-in. */
    @ReactMethod fun forget(p: Promise) {
        if (FirebaseApp.getApps(ctx).isEmpty()) { p.resolve(false); return }
        try {
            FirebaseMessaging.getInstance().deleteToken().addOnCompleteListener { p.resolve(it.isSuccessful) }
        } catch (e: Exception) { p.resolve(false) }
    }
}

class PushService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        // The app registers the current token itself when it opens (it needs the signed-in user).
    }

    override fun onMessageReceived(message: RemoteMessage) {
        val data = message.data
        val title = data["title"] ?: message.notification?.title ?: return
        val body = data["body"] ?: message.notification?.body ?: ""
        val sos = data["kind"] == "sos"
        val manager = getSystemService(NotificationManager::class.java)
        val channel = if (sos) "navigator_sos_v1" else "navigator_push_v1"
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(
                if (sos) NotificationChannel(channel, "SOS de la prieteni", NotificationManager.IMPORTANCE_HIGH)
                else NotificationChannel(channel, "Prieteni și grupuri", NotificationManager.IMPORTANCE_DEFAULT)
            )
        }
        val open = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        @Suppress("DEPRECATION")
        val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, channel) else Notification.Builder(this)
        val notification = builder
            .setSmallIcon(if (sos) android.R.drawable.stat_sys_warning else android.R.drawable.ic_menu_mylocation)
            .setContentTitle(title).setContentText(body)
            .setStyle(Notification.BigTextStyle().bigText(body))
            .setContentIntent(open).setAutoCancel(true)
            .build()
        manager.notify((System.currentTimeMillis() % 100000).toInt() + 1000, notification)
    }
}
