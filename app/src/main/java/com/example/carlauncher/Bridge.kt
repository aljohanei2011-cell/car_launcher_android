package com.example.carlauncher

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.provider.Settings
import android.util.Base64
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream

/**
 * الجسر بين الواجهة (HTML) والنظام. الواجهة تناديه باسم Native.
 * كل الدوال تعمل بدون إنترنت.
 */
class Bridge(private val act: MainActivity) {

    companion object {
        fun drawableToDataUrl(d: Drawable, size: Int): String {
            val bmp = if (d is BitmapDrawable && d.bitmap != null) Bitmap.createScaledBitmap(d.bitmap, size, size, true)
            else Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888).also {
                val c = Canvas(it); d.setBounds(0, 0, size, size); d.draw(c)
            }
            val o = ByteArrayOutputStream()
            bmp.compress(Bitmap.CompressFormat.PNG, 100, o)
            return "data:image/png;base64," + Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP)
        }
    }

    private val ctx: Context get() = act.applicationContext
    private val iconCache = HashMap<String, String>()
    private var server: UploadServer? = null
    private var artKey = ""
    private var artUrl = ""

    // ===== التطبيقات =====
    @JavascriptInterface
    fun apps(): String {
        val pm = ctx.packageManager
        val i = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val list = pm.queryIntentActivities(i, 0)
        val arr = JSONArray()
        list.filter { it.activityInfo.packageName != ctx.packageName }
            .map { JSONObject().put("pkg", it.activityInfo.packageName).put("label", it.loadLabel(pm).toString()) }
            .distinctBy { it.getString("pkg") }
            .sortedBy { it.getString("label") }
            .forEach { arr.put(it) }
        return arr.toString()
    }

    @JavascriptInterface
    fun appIcon(pkg: String): String {
        iconCache[pkg]?.let { return it }
        return try {
            val d = ctx.packageManager.getApplicationIcon(pkg)
            val url = drawableToDataUrl(d, 96)
            iconCache[pkg] = url
            url
        } catch (e: Exception) { "" }
    }

    @JavascriptInterface
    fun launch(pkg: String): Boolean {
        val i = ctx.packageManager.getLaunchIntentForPackage(pkg) ?: return false
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        NavResume.mark(ctx, pkg)
        return try { act.runOnUiThread { act.startActivity(i) }; true } catch (e: Exception) { false }
    }

    @JavascriptInterface
    fun installed(pkg: String): Boolean = try {
        ctx.packageManager.getPackageInfo(pkg, 0); true
    } catch (e: PackageManager.NameNotFoundException) { false }

    // ===== الموسيقى: ما يُشغَّل الآن =====
    private fun controller(): MediaController? {
        val msm = ctx.getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager
        val list = msm.getActiveSessions(ComponentName(ctx, MediaListener::class.java))
        return list.firstOrNull { it.playbackState?.state == PlaybackState.STATE_PLAYING } ?: list.firstOrNull()
    }

    @JavascriptInterface
    fun media(): String {
        val o = JSONObject()
        try {
            val c = controller()
            o.put("access", true)
            if (c != null) {
                val md = c.metadata
                o.put("playing", c.playbackState?.state == PlaybackState.STATE_PLAYING)
                o.put("title", md?.getString(MediaMetadata.METADATA_KEY_TITLE) ?: "")
                o.put("artist", md?.getString(MediaMetadata.METADATA_KEY_ARTIST) ?: md?.getString(MediaMetadata.METADATA_KEY_ALBUM) ?: "")
                o.put("pkg", c.packageName)
                // مدة المقطع وموضع التشغيل (لشريط التقدم)
                val dur = md?.getLong(MediaMetadata.METADATA_KEY_DURATION) ?: 0L
                val st = c.playbackState
                if (dur > 0 && st != null && st.position >= 0) {
                    o.put("duration", dur)
                    o.put("position", st.position)
                    o.put("at", System.currentTimeMillis() - (android.os.SystemClock.elapsedRealtime() - st.lastPositionUpdateTime))
                }
                // صورة الألبوم (تُحفظ مؤقتاً حتى لا تُرسل كل ثانية إلا عند تغيّر المقطع)
                val key = c.packageName + "|" + (md?.getString(MediaMetadata.METADATA_KEY_TITLE) ?: "")
                if (key != artKey || artUrl.isEmpty()) {
                    artKey = key
                    artUrl = try {
                        val bmp = md?.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART) ?: md?.getBitmap(MediaMetadata.METADATA_KEY_ART) ?: md?.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON)
                        if (bmp != null) {
                            val sc = Bitmap.createScaledBitmap(bmp, 200, 200 * bmp.height / maxOf(1, bmp.width), true)
                            val out = ByteArrayOutputStream(); sc.compress(Bitmap.CompressFormat.JPEG, 80, out)
                            "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
                        } else ""
                    } catch (e: Exception) { "" }
                }
                if (artUrl.isNotEmpty()) o.put("art", artUrl)
                o.put("app", try { ctx.packageManager.getApplicationLabel(ctx.packageManager.getApplicationInfo(c.packageName, 0)).toString() } catch (e: Exception) { "" })
            }
        } catch (e: SecurityException) {
            o.put("access", false)
        } catch (e: Exception) {
            o.put("access", true)
        }
        return o.toString()
    }

    @JavascriptInterface
    fun mediaCmd(cmd: String) {
        try {
            val t = controller()?.transportControls ?: return
            when (cmd) {
                "play" -> t.play(); "pause" -> t.pause()
                "next" -> t.skipToNext(); "prev" -> t.skipToPrevious()
            }
        } catch (e: Exception) {}
    }

    /** «تشغيل الموسيقى»: بعد فتح تطبيق الموسيقى بلحظات نرسل زر التشغيل (الواجهة متوقفة وقتها فلا تستطيع هي إرساله) */
    @JavascriptInterface
    fun playAfter(ms: Int) {
        android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
            try {
                val am = ctx.getSystemService(android.content.Context.AUDIO_SERVICE) as android.media.AudioManager
                if (am.isMusicActive) return@postDelayed
                am.dispatchMediaKeyEvent(android.view.KeyEvent(android.view.KeyEvent.ACTION_DOWN, android.view.KeyEvent.KEYCODE_MEDIA_PLAY))
                am.dispatchMediaKeyEvent(android.view.KeyEvent(android.view.KeyEvent.ACTION_UP, android.view.KeyEvent.KEYCODE_MEDIA_PLAY))
            } catch (e: Exception) {}
        }, ms.coerceIn(0, 10000).toLong())
    }

    @JavascriptInterface
    fun openNotificationAccess() {
        act.runOnUiThread {
            try { act.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) } catch (e: Exception) {}
        }
    }

    // ===== الصور =====
    @JavascriptInterface fun images(): String = Images.list(ctx)
    @JavascriptInterface fun fonts(): String = Fonts.list(ctx)
    @JavascriptInterface fun videos(): String = Videos.list(ctx)
    @JavascriptInterface fun deleteVideo(name: String) = Videos.delete(ctx, name)
    @JavascriptInterface fun deleteFont(name: String) = Fonts.delete(ctx, name)
    @JavascriptInterface fun saveImage(slot: String, dataUrl: String): String = Images.saveDataUrl(ctx, slot, dataUrl) ?: ""
    @JavascriptInterface fun deleteImage(name: String) = Images.delete(ctx, name)

    // ===== الرفع من الجوال =====
    @JavascriptInterface
    fun serverStart(): String {
        val dm = act.resources.displayMetrics
        val w = maxOf(dm.widthPixels, dm.heightPixels); val h = minOf(dm.widthPixels, dm.heightPixels)
        val s = server?.takeIf { it.isRunning } ?: UploadServer(ctx, w, h).also { server = it }
        val ok = s.start()
        return JSONObject()
            .put("ok", ok)
            .put("port", UploadServer.PORT)
            .put("token", s.token)
            .put("ips", JSONArray(UploadServer.localIps()))
            .toString()
    }

    @JavascriptInterface fun serverStop() { server?.stop(); server = null }
    @JavascriptInterface fun autoBackup(webJson: String): Boolean = Backup.autoSave(ctx, webJson)
    @JavascriptInterface fun autoBackups(): String = Backup.autoList(ctx)
    @JavascriptInterface fun autoRestore(name: String): Boolean = Backup.autoRestore(ctx, name)
    @JavascriptInterface fun serverRunning(): Boolean = server?.isRunning == true
    @JavascriptInterface fun uploadCount(): Int = server?.uploads ?: 0
    @JavascriptInterface fun uploadLast(): String {
        val s = server ?: return "{}"
        return JSONObject().put("count", s.uploads).put("type", s.lastType).put("name", s.lastName).toString()
    }

    // ===== الشاشة =====
    @JavascriptInterface
    fun screen(): String {
        val dm = act.resources.displayMetrics
        return JSONObject().put("w", maxOf(dm.widthPixels, dm.heightPixels)).put("h", minOf(dm.widthPixels, dm.heightPixels)).toString()
    }

    // ===== الرحلة والتنبيهات =====
    @JavascriptInterface fun trip(): String = TripStore.state(ctx).toString()
    @JavascriptInterface fun tripLog(): String = TripStore.log(ctx)
    @JavascriptInterface fun tripReset() = TripStore.reset(ctx)
    @JavascriptInterface fun setConfig(json: String) = Prefs.setConfig(ctx, json)
    @JavascriptInterface fun setPrayers(json: String) = Prefs.setPrayers(ctx, json)
    @JavascriptInterface fun hasLocation(): Boolean = act.hasLocationPermission()

    // ===== الإصدار والتحديث =====
    @JavascriptInterface
    fun version(): String = JSONObject().put("code", BuildConfig.VERSION_CODE).put("name", BuildConfig.VERSION_NAME).put("lite", LightMode.on(ctx)).toString()
    @JavascriptInterface fun updateCheck() = Updater.check(ctx)
    @JavascriptInterface fun isLite(): Boolean = LightMode.on(ctx)
    @JavascriptInterface fun lightMode(): String = LightMode.mode(ctx)
    @JavascriptInterface fun setLightMode(m: String) = LightMode.setMode(ctx, m)
    @JavascriptInterface fun updChannel(): String = Updater.channel(ctx)
    @JavascriptInterface fun updateDownload() = Updater.download(ctx)
    @JavascriptInterface fun updateState(): String = Updater.state()

    // ===== تثبيت التطبيقات المرفوعة =====
    @JavascriptInterface fun apks(): String = Apks.list(ctx)
    @JavascriptInterface fun installApk(name: String): Boolean {
        val f = Apks.file(ctx, name) ?: return false
        Installer.install(ctx, f); return true
    }
    @JavascriptInterface fun deleteApk(name: String) { Apks.file(ctx, name)?.delete() }
    @JavascriptInterface fun installStatus(): String = Installer.status
    @JavascriptInterface fun clearInstallStatus() { Installer.status = "" }
    @JavascriptInterface fun canInstall(): Boolean = ctx.packageManager.canRequestPackageInstalls()
    @JavascriptInterface fun openInstallSettings() {
        act.runOnUiThread {
            try {
                act.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, android.net.Uri.parse("package:" + ctx.packageName)))
            } catch (e: Exception) {}
        }
    }

    // ===== النسخ الاحتياطي =====
    @JavascriptInterface fun backupPrepare(webJson: String): Boolean = Backup.prepare(ctx, webJson)
    @JavascriptInterface fun pendingRestore(): String = Backup.takePendingWeb(ctx)
    /** نسخة احتياطية على USB: نجهّز الملف ثم نفتح نافذة الحفظ في النظام */
    @JavascriptInterface fun usbBackup(webJson: String): Boolean {
        if (!Backup.prepare(ctx, webJson)) return false
        act.runOnUiThread { act.usbBackupStart() }
        return true
    }
    @JavascriptInterface fun usbRestore() { act.runOnUiThread { act.usbRestoreStart() } }

    // ===== صوت التنبيه =====
    @JavascriptInterface fun hasSound(): Boolean = Sounds.current(ctx) != null
    @JavascriptInterface fun deleteSound() { Sounds.dir(ctx).listFiles()?.forEach { it.delete() } }
    @JavascriptInterface fun testSound() = TripService.testSound(ctx)

    // ===== التشغيل =====
    /** رقم ثابت لكل تشغيل للشاشة: لتنفيذ «عند التشغيل» مرة واحدة فقط */
    @JavascriptInterface fun bootId(): Long = (System.currentTimeMillis() - android.os.SystemClock.elapsedRealtime()) / 120_000L
    @JavascriptInterface fun mediaKey(cmd: String) {
        val am = ctx.getSystemService(Context.AUDIO_SERVICE) as android.media.AudioManager
        val code = when (cmd) { "play" -> android.view.KeyEvent.KEYCODE_MEDIA_PLAY; "pause" -> android.view.KeyEvent.KEYCODE_MEDIA_PAUSE; else -> android.view.KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE }
        am.dispatchMediaKeyEvent(android.view.KeyEvent(android.view.KeyEvent.ACTION_DOWN, code))
        am.dispatchMediaKeyEvent(android.view.KeyEvent(android.view.KeyEvent.ACTION_UP, code))
    }


    // ===== المكالمات والرسائل (الاسم فقط) =====
    @JavascriptInterface fun notifs(): String = Notifs.json()
    @JavascriptInterface fun callAction(i: Int): Boolean = Notifs.action(i)

    // ===== البحث في الخرائط والملاحة =====
    /** «أقرب مسجد» وما شابه: يفتح تطبيق الخرائط المختار (أو أي تطبيق خرائط) على البحث */
    @JavascriptInterface
    fun mapSearch(q: String, lat: Double, lng: Double, pkg: String): Boolean {
        val enc = android.net.Uri.encode(q)
        val tries = mutableListOf<Intent>()
        if (pkg.contains("waze")) tries.add(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://waze.com/ul?q=$enc")).setPackage(pkg))
        val geo = android.net.Uri.parse("geo:$lat,$lng?q=$enc")
        if (pkg.isNotEmpty()) tries.add(Intent(Intent.ACTION_VIEW, geo).setPackage(pkg))
        tries.add(Intent(Intent.ACTION_VIEW, geo))
        for (i in tries) {
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            val rc = i.resolveActivity(ctx.packageManager); if (rc != null) { NavResume.mark(ctx, rc.packageName); act.runOnUiThread { try { act.startActivity(i) } catch (e: Exception) {} }; return true }
        }
        return false
    }
    @JavascriptInterface
    fun navigateTo(lat: Double, lng: Double, label: String, pkg: String): Boolean {
        val tries = mutableListOf<Intent>()
        if (pkg.contains("waze")) tries.add(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://waze.com/ul?ll=$lat,$lng&navigate=yes")).setPackage(pkg))
        tries.add(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("google.navigation:q=$lat,$lng")).apply { if (pkg.isNotEmpty() && !pkg.contains("waze")) setPackage(pkg) })
        tries.add(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("geo:$lat,$lng?q=$lat,$lng(" + android.net.Uri.encode(label) + ")")))
        for (i in tries) {
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            val rc = i.resolveActivity(ctx.packageManager); if (rc != null) { NavResume.mark(ctx, rc.packageName); act.runOnUiThread { try { act.startActivity(i) } catch (e: Exception) {} }; return true }
        }
        return false
    }

    // ===== اللوحة السريعة: الصوت والسطوع والبلوتوث =====
    @JavascriptInterface
    fun volume(): String {
        val am = ctx.getSystemService(Context.AUDIO_SERVICE) as android.media.AudioManager
        return JSONObject().put("v", am.getStreamVolume(android.media.AudioManager.STREAM_MUSIC)).put("max", am.getStreamMaxVolume(android.media.AudioManager.STREAM_MUSIC)).toString()
    }
    @JavascriptInterface
    fun setVolume(v: Int) {
        val am = ctx.getSystemService(Context.AUDIO_SERVICE) as android.media.AudioManager
        try { am.setStreamVolume(android.media.AudioManager.STREAM_MUSIC, v.coerceIn(0, am.getStreamMaxVolume(android.media.AudioManager.STREAM_MUSIC)), android.media.AudioManager.FLAG_SHOW_UI) } catch (e: Exception) {}
    }
    @JavascriptInterface
    fun brightness(): Int = try { Settings.System.getInt(ctx.contentResolver, Settings.System.SCREEN_BRIGHTNESS, 200) * 100 / 255 } catch (e: Exception) { -1 }
    @JavascriptInterface
    fun setBrightness(pct: Int): Boolean {
        if (!Settings.System.canWrite(ctx)) return false
        return try {
            Settings.System.putInt(ctx.contentResolver, Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL)
            Settings.System.putInt(ctx.contentResolver, Settings.System.SCREEN_BRIGHTNESS, pct.coerceIn(3, 100) * 255 / 100); true
        } catch (e: Exception) { false }
    }
    @Suppress("DEPRECATION", "MissingPermission")
    @JavascriptInterface
    fun btToggle(): Boolean = try {
        val a = android.bluetooth.BluetoothAdapter.getDefaultAdapter()
        if (a == null) false else { if (a.isEnabled) a.disable() else a.enable(); true }
    } catch (e: Exception) { false }
    /** لوحات النظام السريعة (أندرويد 10+): الإنترنت، الصوت، الواي فاي */
    @JavascriptInterface
    fun openPanel(which: String) {
        val action = if (android.os.Build.VERSION.SDK_INT >= 29) when (which) {
            "wifi" -> Settings.Panel.ACTION_WIFI
            "volume" -> Settings.Panel.ACTION_VOLUME
            else -> Settings.Panel.ACTION_INTERNET_CONNECTIVITY
        } else if (which == "volume") Settings.ACTION_SOUND_SETTINGS else Settings.ACTION_WIFI_SETTINGS
        act.runOnUiThread { try { act.startActivity(Intent(action)) } catch (e: Exception) { try { act.startActivity(Intent(Settings.ACTION_WIRELESS_SETTINGS)) } catch (x: Exception) {} } }
    }


    // ===== OBD (قطعة ELM327 بلوتوث) =====
    @JavascriptInterface fun obd(): String = Obd.json(ctx)
    @JavascriptInterface fun roadLimit(): String = RoadLimit.json()
    /** الاسم الدقيق لكود العطل بالإنجليزية من بيانات OBDex المفتوحة (CC0)، يُقرأ سطراً سطراً بلا تحميل الملف كله */
    @JavascriptInterface fun obdCodeEn(code: String): String = try {
        val k = code.trim().uppercase() + "\t"
        ctx.assets.open("obd_codes_en.tsv").bufferedReader().useLines { s -> s.firstOrNull { it.startsWith(k) }?.substringAfter('\t') ?: "" }
    } catch (e: Exception) { "" }
    @JavascriptInterface fun obdDevices(): String = Obd.devices()
    @JavascriptInterface fun obdStart(addr: String) = Obd.start(ctx, addr)
    @JavascriptInterface fun obdStop() = Obd.stop()
    @JavascriptInterface fun obdReadDtc() = Obd.readDtc()
    @JavascriptInterface fun obdClearDtc() = Obd.clearDtc()

    // ===== رسالة واتساب جاهزة (المستخدم يضغط إرسال بنفسه) =====
    @JavascriptInterface
    fun whatsapp(phone: String, text: String): Boolean {
        val num = phone.filter { it.isDigit() }
        val u = android.net.Uri.parse("https://wa.me/" + num + "?text=" + android.net.Uri.encode(text))
        for (pkg in listOf("com.whatsapp", "com.whatsapp.w4b", "")) {
            val i = Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            if (pkg.isNotEmpty()) i.setPackage(pkg)
            val rc = i.resolveActivity(ctx.packageManager); if (rc != null) { NavResume.mark(ctx, rc.packageName); act.runOnUiThread { try { act.startActivity(i) } catch (e: Exception) {} }; return true }
        }
        return false
    }


    @JavascriptInterface fun askLocation() = act.askLocation()

    // ===== الأوامر الصوتية =====
    @JavascriptInterface fun voiceCaps(): String = Voice.caps(ctx)
    @JavascriptInterface fun voiceEnabled(): Boolean = Voice.enabled(ctx)
    @JavascriptInterface fun setVoiceEnabled(on: Boolean) = Voice.setEnabled(ctx, on)
    @JavascriptInterface fun voicePerm() = Voice.requestPermission(act)
    @JavascriptInterface fun voiceListen(preferOffline: Boolean) = Voice.listen(ctx, preferOffline)
    @JavascriptInterface fun voiceTone(up: Boolean) = Voice.tone(up)
    @JavascriptInterface fun voiceStop() = Voice.stop()
    @JavascriptInterface fun voiceStopListening() = Voice.stopListening()
    @JavascriptInterface fun voiceListenUi() { act.runOnUiThread { Voice.startUi(act) { i -> act.speechUi.launch(i) } } }
    /** اختصار «اتصل بـ…»: يفتح الاتصال بالرقم (تطبيق هاتف الشاشة/البلوتوث) */
    @JavascriptInterface fun dial(number: String) {
        val n = number.filter { it.isDigit() || it == '+' }
        if (n.isEmpty()) return
        act.runOnUiThread { try { act.startActivity(Intent(Intent.ACTION_DIAL, android.net.Uri.parse("tel:$n")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: Exception) {} }
    }
    @JavascriptInterface fun voiceOpts(json: String) { try { Voice.opts = JSONObject(json) } catch (e: Exception) {} }
    @JavascriptInterface fun openTtsSettings() {
        act.runOnUiThread { try { act.startActivity(Intent("com.android.settings.TTS_SETTINGS").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: Exception) { try { act.startActivity(Intent(Settings.ACTION_SETTINGS)) } catch (x: Exception) {} } }
    }
    @JavascriptInterface fun openVoiceData() {
        act.runOnUiThread {
            val tries = listOf(
                Intent().setClassName("com.google.android.googlequicksearchbox", "com.google.android.voicesearch.greco3.languagepack.InstallActivity"),
                Intent("com.google.android.voicesearch.action.SETTINGS"), Intent("android.speech.action.LANGUAGE_DETAILS"),
                Intent(Settings.ACTION_VOICE_INPUT_SETTINGS), Intent(Settings.ACTION_SETTINGS))
            for (i in tries) { try { act.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); break } catch (e: Exception) {} }
        }
    }
    @JavascriptInterface fun voiceState(): String = Voice.stateJson()
    @JavascriptInterface fun voiceWake(on: Boolean) = Voice.setWake(ctx, on)
    @JavascriptInterface fun speak(text: String) = Voice.speak(ctx, text)
    @JavascriptInterface fun ttsCheck() = Voice.checkTts(ctx)

    // ===== الإضاءة الليلية =====
    @JavascriptInterface fun canWriteSettings(): Boolean = Settings.System.canWrite(ctx)
    @JavascriptInterface fun openWriteSettings() {
        act.runOnUiThread {
            try { act.startActivity(Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, android.net.Uri.parse("package:" + ctx.packageName))) } catch (e: Exception) {}
        }
    }
    /** ليلاً: نحفظ إضاءة النهار ثم نخفضها. نهاراً: نعيدها كما كانت */
    @JavascriptInterface
    fun applyNight(night: Boolean, nightPct: Int) {
        if (!Settings.System.canWrite(ctx)) return
        val sp = Prefs.sp(ctx)
        val cr = ctx.contentResolver
        val was = sp.getBoolean("isNightBright", false)
        try {
            if (night && !was) {
                sp.edit().putInt("dayBright", Settings.System.getInt(cr, Settings.System.SCREEN_BRIGHTNESS, 200))
                    .putInt("dayMode", Settings.System.getInt(cr, Settings.System.SCREEN_BRIGHTNESS_MODE, 0))
                    .putBoolean("isNightBright", true).apply()
                Settings.System.putInt(cr, Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL)
                Settings.System.putInt(cr, Settings.System.SCREEN_BRIGHTNESS, (nightPct.coerceIn(5, 100) * 255 / 100))
            } else if (night && was) {
                Settings.System.putInt(cr, Settings.System.SCREEN_BRIGHTNESS, (nightPct.coerceIn(5, 100) * 255 / 100))
            } else if (!night && was) {
                Settings.System.putInt(cr, Settings.System.SCREEN_BRIGHTNESS, sp.getInt("dayBright", 200))
                Settings.System.putInt(cr, Settings.System.SCREEN_BRIGHTNESS_MODE, sp.getInt("dayMode", 0))
                sp.edit().putBoolean("isNightBright", false).apply()
            }
        } catch (e: Exception) {}
    }

    // ===== أيقونات الحالة =====
    @JavascriptInterface fun status(): String = StatusInfo.read(ctx).toString()
    @JavascriptInterface fun openSystem(which: String) {
        val action = when (which) {
            "bt" -> Settings.ACTION_BLUETOOTH_SETTINGS
            "wifi" -> Settings.ACTION_WIFI_SETTINGS
            "gps" -> Settings.ACTION_LOCATION_SOURCE_SETTINGS
            "sound" -> Settings.ACTION_SOUND_SETTINGS
            "display" -> Settings.ACTION_DISPLAY_SETTINGS
            else -> Settings.ACTION_SETTINGS
        }
        act.runOnUiThread { try { act.startActivity(Intent(action)) } catch (e: Exception) {} }
    }

    // ===== الطقس =====
    @JavascriptInterface fun weather(): String = Weather.get(ctx)
    @JavascriptInterface fun weatherRefresh(lat: Double, lng: Double) = Weather.refresh(ctx, lat, lng)

    // ===== راديو الإنترنت =====

    // ===== ما يصل من الجوال (ملاحظات، تذكيرات، محطات) =====
    @JavascriptInterface fun inbox(): String = Inbox.take(ctx)

    // ===== التذكيرات الشخصية في الخلفية =====
    @JavascriptInterface fun setReminders(json: String) = Prefs.setReminders(ctx, json)

    // ===== تعلّم أزرار المقود =====
    @JavascriptInterface fun learnKeys(on: Boolean) { KeyLearn.on = on }

    // ===== موقف السيارة =====
    @JavascriptInterface fun park(): String = TripStore.park(ctx)

    // ===== الواجهة الافتراضية (الشاشة الرئيسية) =====
    @JavascriptInterface
    fun isDefaultHome(): Boolean = try {
        val i = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
        ctx.packageManager.resolveActivity(i, PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName == ctx.packageName
    } catch (e: Exception) { false }

    /** واجهات الشاشة الأخرى (واجهة المصنع غالباً) للخروج المؤقت إليها */
    @JavascriptInterface
    fun otherLaunchers(): String {
        val arr = org.json.JSONArray()
        try {
            val i = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
            val pm = ctx.packageManager
            for (r in pm.queryIntentActivities(i, 0)) {
                val pkg = r.activityInfo?.packageName ?: continue
                if (pkg == ctx.packageName || pkg == "com.android.settings" || r.activityInfo.name.contains("FallbackHome")) continue
                arr.put(org.json.JSONObject().put("pkg", pkg).put("cls", r.activityInfo.name).put("label", r.loadLabel(pm).toString()))
            }
        } catch (e: Exception) {}
        return arr.toString()
    }

    /** فتح واجهة أخرى مرة واحدة دون تغيير الافتراضي: زر الرئيسية يرجع لرفيق الطريق */
    @JavascriptInterface
    fun openLauncher(pkg: String, cls: String) {
        act.runOnUiThread {
            try {
                act.startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).setClassName(pkg, cls).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            } catch (e: Exception) {
                try { act.startActivity(Intent(Settings.ACTION_HOME_SETTINGS)) } catch (x: Exception) {}
            }
        }
    }

    @JavascriptInterface
    fun makeDefaultHome() {
        act.runOnUiThread {
            try {
                if (android.os.Build.VERSION.SDK_INT >= 29) {
                    val rm = act.getSystemService(android.app.role.RoleManager::class.java)
                    if (rm != null && rm.isRoleAvailable(android.app.role.RoleManager.ROLE_HOME) && !rm.isRoleHeld(android.app.role.RoleManager.ROLE_HOME)) {
                        @Suppress("DEPRECATION")
                        act.startActivityForResult(rm.createRequestRoleIntent(android.app.role.RoleManager.ROLE_HOME), 77)
                        return@runOnUiThread
                    }
                }
                act.startActivity(Intent(Settings.ACTION_HOME_SETTINGS))
            } catch (e: Exception) {
                try { act.startActivity(Intent(Settings.ACTION_SETTINGS)) } catch (x: Exception) {}
            }
        }
    }

    // ===== إعادة التعيين =====
    /** all=false: الإعدادات فقط. all=true: كل البيانات (الرحلات، الصور، الأصوات، التطبيقات المرفوعة، رمز التحديث) */
    @JavascriptInterface
    fun resetNative(all: Boolean) {
        mirrorClear()
        listOf("launcher", "inbox", "weather").forEach { ctx.getSharedPreferences(it, Context.MODE_PRIVATE).edit().clear().apply() }
        if (all) {
            listOf("trip", "secure").forEach { ctx.getSharedPreferences(it, Context.MODE_PRIVATE).edit().clear().apply() }
            listOf(Images.dir(ctx), Sounds.dir(ctx), Apks.dir(ctx), Fonts.dir(ctx), Videos.dir(ctx)).forEach { d -> d.listFiles()?.forEach { it.delete() } }
            Backup.file(ctx).delete()
        }
    }

    /** إشارات التهدئة التلقائية: توفير الطاقة، الحرارة، الذاكرة المنخفضة */
    @JavascriptInterface
    fun calmHint(): String {
        val o = JSONObject()
        try {
            val pm = ctx.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager
            o.put("ps", pm.isPowerSaveMode)
            if (android.os.Build.VERSION.SDK_INT >= 29) o.put("thermal", pm.currentThermalStatus)
            val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager
            val mi = android.app.ActivityManager.MemoryInfo(); am.getMemoryInfo(mi)
            o.put("low", mi.lowMemory || (mi.totalMem > 0 && mi.availMem * 100 / mi.totalMem < 10))
        } catch (e: Exception) {}
        return o.toString()
    }

    // ===== الذاكرة (RAM) =====
    @JavascriptInterface
    fun memInfo(): String {
        val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager
        val mi = android.app.ActivityManager.MemoryInfo(); am.getMemoryInfo(mi)
        return JSONObject().put("total", mi.totalMem).put("avail", mi.availMem).put("low", mi.lowMemory).toString()
    }

    @Volatile private var ramResult = "{}"
    @JavascriptInterface fun ramResult(): String = ramResult

    /**
     * يغلق تطبيقات المستخدم التي تعمل في الخلفية فقط (لا يقترب من تطبيقات النظام والراديو والكان باص،
     * ولا من تطبيق الموسيقى الذي يعمل الآن)، ثم يفرّغ ذاكرة الواجهة المؤقتة.
     */
    @JavascriptInterface
    fun freeRam() {
        ramResult = JSONObject().put("busy", true).toString()
        val keep = HashSet<String>()
        keep.add(ctx.packageName)
        try { controller()?.packageName?.let { keep.add(it) } } catch (e: Exception) {}
        // لا نغلق أبداً خدمة التعرف على الكلام وخدمة النطق (وإلا يتعطل «تحدّث»)
        try {
            val pm = ctx.packageManager
            pm.queryIntentServices(Intent(android.speech.RecognitionService.SERVICE_INTERFACE), 0).forEach { keep.add(it.serviceInfo.packageName) }
            pm.queryIntentServices(Intent(android.speech.tts.TextToSpeech.Engine.INTENT_ACTION_TTS_SERVICE), 0).forEach { keep.add(it.serviceInfo.packageName) }
        } catch (e: Exception) {}
        keep.add("com.google.android.googlequicksearchbox"); keep.add("com.google.android.tts")
        kotlin.concurrent.thread {
            val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager
            val before = android.app.ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }.availMem
            var count = 0
            try {
                for (ai in ctx.packageManager.getInstalledApplications(0)) {
                    val sys = (ai.flags and (android.content.pm.ApplicationInfo.FLAG_SYSTEM or android.content.pm.ApplicationInfo.FLAG_UPDATED_SYSTEM_APP)) != 0
                    if (sys || ai.packageName in keep) continue
                    try { am.killBackgroundProcesses(ai.packageName); count++ } catch (e: Exception) {}
                }
            } catch (e: Exception) {}
            act.clearWebCache()
            System.gc()
            Thread.sleep(1500)
            val after = android.app.ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }.availMem
            ramResult = JSONObject().put("busy", false).put("freed", maxOf(0L, after - before)).put("apps", count).put("at", System.currentTimeMillis()).toString()
        }
    }

    // ===== إغلاق التطبيقات بضغطة (مثل الجوال) =====
    @JavascriptInterface fun cleanAvail(): Boolean = CleanService.enabled(ctx)
    @JavascriptInterface fun cleanResult(): String = CleanService.result
    /** يوقف تطبيقات الخلفية دائماً، ويمسح قائمة «الأخيرة» إن كانت الخدمة مفعّلة. يرجع true إذا سيمسح القائمة */
    @JavascriptInterface fun cleanAll(): Boolean {
        freeRam()
        val s = CleanService.instance ?: return false
        s.clearRecents(); return true
    }
    @JavascriptInterface fun openA11y() {
        act.runOnUiThread { try { act.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) } catch (e: Exception) {} }
    }

    @JavascriptInterface fun keepOn(on: Boolean) = act.keepScreenOn(on)

    // ===== سجل الأعطال ومراقب الإغلاق =====
    @JavascriptInterface fun logError(msg: String) = CrashLog.add(ctx, "page", msg)
    @JavascriptInterface fun crashLog(): String = CrashLog.read(ctx)

    // ===== نسخة ثانية من الإعدادات داخل التطبيق =====
    // ذاكرة الصفحات قد تتلف إذا انقطعت الكهرباء لحظة الحفظ (عند تشغيل السيارة)، فنحفظ نسخة في ملف
    // بطريقة آمنة (ملف مؤقت ثم إعادة تسمية) ونستعيدها تلقائياً إذا وُجدت الإعدادات فارغة أو تالفة.
    private fun mirrorFile() = java.io.File(ctx.filesDir, "mirror.json")
    @JavascriptInterface fun mirrorSet(json: String) {
        try {
            JSONObject(json)
            val tmp = java.io.File(ctx.filesDir, "mirror.tmp")
            java.io.FileOutputStream(tmp).use { it.write(json.toByteArray()); it.fd.sync() }
            if (!tmp.renameTo(mirrorFile())) { mirrorFile().delete(); tmp.renameTo(mirrorFile()) }
        } catch (e: Exception) {}
    }
    @JavascriptInterface fun mirrorGet(): String = try { mirrorFile().takeIf { it.exists() }?.readText() ?: "" } catch (e: Exception) { "" }
    @JavascriptInterface fun mirrorClear() { try { mirrorFile().delete() } catch (e: Exception) {} }

    // ===== التنبيهات الزجاجية وسجل الأحداث =====
    @JavascriptInterface fun alertsTake(): String = Alerts.take()
    @JavascriptInterface fun events(): String = Events.read(ctx)
    @JavascriptInterface fun eventsClear() = Events.clear(ctx)
    @JavascriptInterface fun logEvent(msg: String) = Events.add(ctx, msg.take(160))
    @JavascriptInterface fun setRestOpen(open: Boolean) { RestGuard.restOpen = open }
    @JavascriptInterface fun ready() = act.pageReady()
    @JavascriptInterface fun openNativeRest(cfg: String) = act.openNativeRest(cfg)
    @JavascriptInterface fun restKilledRecently(): Boolean =
        System.currentTimeMillis() - ctx.getSharedPreferences("watchdog", Context.MODE_PRIVATE).getLong("restKill", 0L) < 6 * 3600_000L
    @JavascriptInterface fun setOverlay(open: Boolean) { act.overlayOpen = open }

    // ===== المباريات =====
    @JavascriptInterface fun matchesConfig(): String = Matches.config(ctx).toString()
    @JavascriptInterface fun setMatchesConfig(json: String) = Matches.setConfig(ctx, json)
    @JavascriptInterface fun matchesState(): String = Matches.state(ctx)
    @JavascriptInterface fun matchesTeams(league: String): String = Matches.teams(ctx, league)
    @JavascriptInterface fun matchesTeamsFetch(league: String) = Matches.fetchTeams(ctx, league)
    /** البطاقة والصفحة تطلبان التحميل بنفسيهما، فلا يعتمد على خدمة الخلفية (لا تعمل بدون إذن الموقع) */
    @JavascriptInterface fun matchesTick() { try { Matches.tick(ctx) } catch (e: Exception) {} }
    @JavascriptInterface fun matchesRefresh() { Matches.setConfig(ctx, Matches.config(ctx).toString()); Matches.tick(ctx) }
    @JavascriptInterface fun clearCrashLog() = CrashLog.clear(ctx)
    @JavascriptInterface fun canOverlay(): Boolean = Watchdog.canOverlay(ctx)
    @JavascriptInterface fun openOverlaySettings() {
        act.runOnUiThread {
            try { act.startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, android.net.Uri.parse("package:" + ctx.packageName))) } catch (e: Exception) {}
        }
    }

    @JavascriptInterface fun memKills(): Int = CrashLog.memKills(ctx)
    @JavascriptInterface fun memKillsWeek(): Int = CrashLog.memKills(ctx, 7)
}
