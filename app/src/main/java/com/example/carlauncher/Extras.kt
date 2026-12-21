package com.example.carlauncher

import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothProfile
import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/** حالة البلوتوث والواي فاي والإنترنت (لأيقونات الشريط العلوي) */
object StatusInfo {
    @Suppress("DEPRECATION", "MissingPermission")
    fun read(c: Context): JSONObject {
        val o = JSONObject()
        // البلوتوث
        try {
            val bt = BluetoothAdapter.getDefaultAdapter()
            if (bt == null) o.put("bt", "none")
            else if (!bt.isEnabled) o.put("bt", "off")
            else {
                // 11 = A2DP_SINK و 16 = HEADSET_CLIENT (شاشات السيارات تستقبل الصوت من الجوال)
                val profiles = intArrayOf(BluetoothProfile.A2DP, BluetoothProfile.HEADSET, 11, 16)
                val connected = profiles.any {
                    try { bt.getProfileConnectionState(it) == BluetoothProfile.STATE_CONNECTED } catch (e: Exception) { false }
                }
                o.put("bt", if (connected) "connected" else "on")
            }
        } catch (e: Exception) { o.put("bt", "unknown") }
        // الواي فاي والإنترنت
        try {
            val cm = c.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val caps = cm.getNetworkCapabilities(cm.activeNetwork)
            val wifi = caps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
            o.put("wifi", wifi)
            o.put("internet", caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true)
            if (wifi) {
                val wm = c.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
                o.put("wifiLevel", WifiManager.calculateSignalLevel(wm.connectionInfo.rssi, 4))
            }
        } catch (e: Exception) { o.put("wifi", false) }
        return o
    }
}

/** الطقس من Open-Meteo (مجاني بدون مفتاح). يحتاج إنترنت، ونحفظ آخر قراءة */
object Weather {
    private fun sp(c: Context) = c.getSharedPreferences("weather", Context.MODE_PRIVATE)
    @Volatile private var busy = false

    fun get(c: Context): String = sp(c).getString("data", "{}") ?: "{}"

    fun refresh(c: Context, lat: Double, lng: Double) {
        if (busy) return
        busy = true
        thread {
            try {
                val u = "https://api.open-meteo.com/v1/forecast?latitude=%.2f&longitude=%.2f".format(java.util.Locale.US, lat, lng) +
                    "&current=temperature_2m,weather_code,wind_speed_10m,relative_humidity_2m,visibility,wind_gusts_10m&daily=temperature_2m_max,temperature_2m_min&hourly=temperature_2m&forecast_hours=8&timezone=auto&forecast_days=1"
                val conn = URL(u).openConnection() as HttpURLConnection
                conn.connectTimeout = 10_000; conn.readTimeout = 15_000
                conn.setRequestProperty("User-Agent", "rafiq-car-launcher")
                if (conn.responseCode != 200) throw Exception("HTTP " + conn.responseCode)
                val j = JSONObject(conn.inputStream.bufferedReader().use { it.readText() })
                val cur = j.getJSONObject("current")
                val d = j.optJSONObject("daily")
                val o = JSONObject()
                    .put("ok", true).put("at", System.currentTimeMillis()).put("lat", lat).put("lng", lng)
                    .put("temp", cur.optDouble("temperature_2m")).put("code", cur.optInt("weather_code"))
                    .put("wind", cur.optDouble("wind_speed_10m")).put("hum", cur.optInt("relative_humidity_2m"))
                cur.optDouble("visibility").let { if (!it.isNaN()) o.put("vis", it) }
                cur.optDouble("wind_gusts_10m").let { if (!it.isNaN()) o.put("gust", it) }
                // الغبار من خدمة جودة الهواء (اختياري: لو فشل يكمل بدونه)
                try {
                    val aq = URL("https://air-quality-api.open-meteo.com/v1/air-quality?latitude=%.2f&longitude=%.2f&current=dust,pm10".format(java.util.Locale.US, lat, lng)).openConnection() as HttpURLConnection
                    aq.connectTimeout = 8_000; aq.readTimeout = 10_000
                    aq.setRequestProperty("User-Agent", "rafiq-car-launcher")
                    if (aq.responseCode == 200) {
                        val ac = JSONObject(aq.inputStream.bufferedReader().use { it.readText() }).optJSONObject("current")
                        if (ac != null) { ac.optDouble("dust").let { if (!it.isNaN()) o.put("dust", it) }; ac.optDouble("pm10").let { if (!it.isNaN()) o.put("pm10", it) } }
                    }
                } catch (e: Exception) {}
                // حرارة الساعات القادمة لمنحنى بطاقة الطقس: [[الساعة، الحرارة], ...]
                j.optJSONObject("hourly")?.let { h ->
                    val tm = h.optJSONArray("time"); val tp = h.optJSONArray("temperature_2m")
                    if (tm != null && tp != null) {
                        val arr = org.json.JSONArray()
                        for (i in 0 until minOf(tm.length(), tp.length(), 8)) {
                            val hh = tm.optString(i).substringAfter('T').substringBefore(':').toIntOrNull() ?: continue
                            val v = tp.optDouble(i); if (v.isNaN()) continue
                            arr.put(org.json.JSONArray().put(hh).put(v))
                        }
                        if (arr.length() > 0) o.put("hours", arr)
                    }
                }
                if (d != null) {
                    o.put("max", d.optJSONArray("temperature_2m_max")?.optDouble(0))
                    o.put("min", d.optJSONArray("temperature_2m_min")?.optDouble(0))
                }
                sp(c).edit().putString("data", o.toString()).apply()
            } catch (e: Exception) {
                val old = try { JSONObject(get(c)) } catch (x: Exception) { JSONObject() }
                old.put("lastError", System.currentTimeMillis())
                sp(c).edit().putString("data", old.toString()).apply()
            } finally { busy = false }
        }
    }
}

/** صندوق وارد: ملاحظات وتذكيرات ومحطات تصل من الجوال، تأخذها الواجهة وتحفظها */
object Inbox {
    private fun sp(c: Context) = c.getSharedPreferences("inbox", Context.MODE_PRIVATE)
    @Synchronized
    fun add(c: Context, type: String, payload: JSONObject) {
        val a = try { JSONArray(sp(c).getString("items", "[]")) } catch (e: Exception) { JSONArray() }
        a.put(JSONObject().put("type", type).put("data", payload).put("at", System.currentTimeMillis()))
        sp(c).edit().putString("items", a.toString()).apply()
    }
    @Synchronized
    fun take(c: Context): String {
        val s = sp(c).getString("items", "[]") ?: "[]"
        sp(c).edit().putString("items", "[]").apply()
        return s
    }
}
