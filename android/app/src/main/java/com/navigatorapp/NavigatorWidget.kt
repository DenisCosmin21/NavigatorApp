package com.navigatorapp

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import org.json.JSONArray

// V3: home-screen widget with up to four places (the car, "Acasă", favorites).
// The app hands the list over with Widget.update(json); a tap opens the app at
// navigator://place?lat=..&lng=..&name=.. and the map selects that place.

private const val PREFS = "navigator_widget"
private val SLOTS = intArrayOf(R.id.widget_place0, R.id.widget_place1, R.id.widget_place2, R.id.widget_place3)

class WidgetModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
    override fun getName() = "Widget"

    /** places: [{name, latitude, longitude}] (first four are shown). */
    @ReactMethod fun update(places: String, p: Promise) {
        try {
            JSONArray(places) // must parse
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("places", places).apply()
            NavigatorWidget.refresh(ctx)
            p.resolve(true)
        } catch (e: Exception) { p.reject("WIDGET", e.message, e) }
    }

    /** Asks the launcher to add the widget (system dialog). "added": already on a home screen; false: not supported. */
    @ReactMethod fun requestPin(p: Promise) {
        try {
            val manager = AppWidgetManager.getInstance(ctx)
            val provider = ComponentName(ctx, NavigatorWidget::class.java)
            when {
                manager.getAppWidgetIds(provider).isNotEmpty() -> p.resolve("added")
                android.os.Build.VERSION.SDK_INT >= 26 && manager.isRequestPinAppWidgetSupported ->
                    p.resolve(if (manager.requestPinAppWidget(provider, null, null)) "asked" else "unsupported")
                else -> p.resolve("unsupported")
            }
        } catch (e: Exception) { p.reject("WIDGET", e.message, e) }
    }
}

class NavigatorWidget : AppWidgetProvider() {
    companion object {
        fun refresh(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, NavigatorWidget::class.java))
            if (ids.isNotEmpty()) render(context, manager, ids)
        }

        private fun open(context: Context, code: Int, uri: Uri?): PendingIntent {
            val intent = Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            if (uri != null) intent.setAction(Intent.ACTION_VIEW).setData(uri)
            return PendingIntent.getActivity(context, code, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        }

        fun render(context: Context, manager: AppWidgetManager, ids: IntArray) {
            val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("places", "[]")
            val places = try { JSONArray(raw) } catch (e: Exception) { JSONArray() }
            val views = RemoteViews(context.packageName, R.layout.navigator_widget)
            views.setOnClickPendingIntent(R.id.widget_title, open(context, 100, null))
            SLOTS.forEachIndexed { i, slot ->
                val place = places.optJSONObject(i)
                if (place == null) {
                    views.setViewVisibility(slot, View.GONE)
                } else {
                    val uri = Uri.Builder().scheme("navigator").authority("place")
                        .appendQueryParameter("lat", place.optDouble("latitude").toString())
                        .appendQueryParameter("lng", place.optDouble("longitude").toString())
                        .appendQueryParameter("name", place.optString("name"))
                        .build()
                    views.setViewVisibility(slot, View.VISIBLE)
                    views.setTextViewText(slot, place.optString("label", place.optString("name")))
                    views.setOnClickPendingIntent(slot, open(context, 101 + i, uri))
                }
            }
            views.setViewVisibility(R.id.widget_empty, if (places.length() == 0) View.VISIBLE else View.GONE)
            views.setOnClickPendingIntent(R.id.widget_empty, open(context, 100, null))
            ids.forEach { manager.updateAppWidget(it, views) }
        }
    }

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = render(context, manager, ids)
}
