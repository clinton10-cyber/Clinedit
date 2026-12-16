package tech.clinton.clinedit

import android.Manifest
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.view.View
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** Everything the editor page needs from Android. API keys are stored here and never sent to the page. */
class Bridge(private val a: MainActivity) {
    private val prefs = a.getSharedPreferences("clinotes", Context.MODE_PRIVATE)

    // ---- device ------------------------------------------------------------------------------
    @JavascriptInterface
    fun getNet(): String = try {
        val cm = a.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val c = cm.getNetworkCapabilities(cm.activeNetwork)
        if (c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) {
            if (c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) "wifi" else "cell"
        } else "none"
    } catch (_: Throwable) { "none" }

    /** Opens a web page in the browser. Only http(s) links are allowed. */
    @JavascriptInterface
    fun openUrl(url: String): Boolean = try {
        if (!(url.startsWith("https://") || url.startsWith("http://"))) false
        else { a.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true }
    } catch (_: Throwable) { false }

    /** Matches the system bars to the page colour. */
    @JavascriptInterface
    fun setBars(color: String, dark: Boolean) {
        a.runOnUiThread {
            try {
                val c = Color.parseColor(color)
                a.window.statusBarColor = c
                a.window.navigationBarColor = c
                var f = a.window.decorView.systemUiVisibility
                f = if (dark) f and View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR.inv() else f or View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                if (Build.VERSION.SDK_INT >= 26) {
                    f = if (dark) f and View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR.inv() else f or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
                }
                a.window.decorView.systemUiVisibility = f
            } catch (_: Throwable) {}
        }
    }

    @JavascriptInterface fun getPref(k: String): String = prefs.getString("p_$k", "") ?: ""
    @JavascriptInterface fun setPref(k: String, v: String) { prefs.edit().putString("p_$k", v).apply() }

    private class Out(val os: java.io.OutputStream, val uri: Uri?, val file: File?, val coll: Boolean)
    private val outs = HashMap<Int, Out>()
    private var nextHandle = 1

    /** Starts a file written in pieces (used for videos). kind: "video" -> Movies/Clinedit, "pic" -> Pictures/Clinedit, else Download/Clinedit. */
    @JavascriptInterface
    @Synchronized
    fun fileOpen(name: String, mime: String, kind: String): Int = try {
        val fn = name.replace(Regex("[^A-Za-z0-9._-]"), "_")
        val o: Out
        if (Build.VERSION.SDK_INT >= 29) {
            val cv = ContentValues()
            val coll: Uri
            when (kind) {
                "video" -> { cv.put(MediaStore.Video.Media.DISPLAY_NAME, fn); cv.put(MediaStore.Video.Media.MIME_TYPE, mime); cv.put(MediaStore.Video.Media.RELATIVE_PATH, "Movies/Clinedit"); cv.put(MediaStore.Video.Media.IS_PENDING, 1); coll = MediaStore.Video.Media.EXTERNAL_CONTENT_URI }
                "pic" -> { cv.put(MediaStore.Images.Media.DISPLAY_NAME, fn); cv.put(MediaStore.Images.Media.MIME_TYPE, mime); cv.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/Clinedit"); coll = MediaStore.Images.Media.EXTERNAL_CONTENT_URI }
                else -> { cv.put(MediaStore.Downloads.DISPLAY_NAME, fn); cv.put(MediaStore.Downloads.MIME_TYPE, mime); cv.put(MediaStore.Downloads.RELATIVE_PATH, "Download/Clinedit"); coll = MediaStore.Downloads.EXTERNAL_CONTENT_URI }
            }
            val uri = a.contentResolver.insert(coll, cv)!!
            o = Out(a.contentResolver.openOutputStream(uri)!!, uri, null, kind == "video")
        } else {
            val base = a.getExternalFilesDir(when (kind) { "video" -> Environment.DIRECTORY_MOVIES; "pic" -> Environment.DIRECTORY_PICTURES; else -> Environment.DIRECTORY_DOWNLOADS })
            val d = File(base, "Clinedit"); d.mkdirs()
            val f = File(d, fn)
            o = Out(f.outputStream().buffered(), null, f, false)
        }
        val h = nextHandle++
        outs[h] = o
        h
    } catch (_: Throwable) { 0 }

    @JavascriptInterface
    @Synchronized
    fun fileWrite(handle: Int, b64: String): Boolean = try {
        outs[handle]?.os?.write(Base64.decode(b64, Base64.DEFAULT)); outs.containsKey(handle)
    } catch (_: Throwable) { false }

    @JavascriptInterface
    @Synchronized
    fun fileClose(handle: Int, keep: Boolean): Boolean {
        val o = outs.remove(handle) ?: return false
        return try {
            o.os.flush(); o.os.close()
            if (o.uri != null) {
                if (!keep) { a.contentResolver.delete(o.uri, null, null) }
                else if (o.coll && Build.VERSION.SDK_INT >= 29) {
                    val cv = ContentValues(); cv.put(MediaStore.Video.Media.IS_PENDING, 0)
                    a.contentResolver.update(o.uri, cv, null, null)
                }
            } else if (!keep) o.file?.delete()
            keep
        } catch (_: Throwable) { false }
    }

    /** Saves a small file in one go. kind "pic" goes to Pictures/Clinedit, anything else to Download/Clinedit. */
    @JavascriptInterface
    fun saveFile(b64: String, name: String, mime: String, kind: String): Boolean {
        val h = fileOpen(name, mime, kind)
        if (h == 0) return false
        val w = fileWrite(h, b64)
        return fileClose(h, w) && w
    }

    // ---- AI keys (one profile per provider, kept only in Kotlin SharedPreferences) ---------------
    private fun load(): MutableList<AiProfile> {
        val out = ArrayList<AiProfile>()
        try {
            val arr = JSONArray(prefs.getString("ai_profiles", "[]") ?: "[]")
            for (i in 0 until arr.length()) out.add(AiProfile.fromStore(arr.getJSONObject(i)))
        } catch (_: Exception) {}
        return out
    }

    private fun store(list: List<AiProfile>) {
        val arr = JSONArray(); list.forEach { arr.put(it.toStore()) }
        prefs.edit().putString("ai_profiles", arr.toString()).apply()
    }

    private fun activeId(list: List<AiProfile>): String {
        val s = prefs.getString("ai_active", "") ?: ""
        if (list.any { it.id == s && it.usable() }) return s
        return list.firstOrNull { it.usable() }?.id ?: ""
    }

    private fun ok(): String = JSONObject().put("ok", true).toString()
    private fun err(m: String): String = JSONObject().put("ok", false).put("error", m).toString()

    @JavascriptInterface
    fun hasAI(): Boolean = load().any { it.usable() }

    /** Saved providers with the key masked. */
    @JavascriptInterface
    @Synchronized
    fun aiList(): String {
        val list = load(); val act = activeId(list)
        val arr = JSONArray()
        list.forEach { p ->
            arr.put(p.toPublic(p.id == act).put("audio", AiClient.supportsAudio(p)).put("usable", p.usable()))
        }
        return arr.toString()
    }

    @JavascriptInterface
    @Synchronized
    fun aiSave(provider: String, key: String, model: String, baseUrl: String): String {
        if (provider !in Providers.ids) return err("Unknown provider")
        val list = load()
        val old = list.firstOrNull { it.id == provider }
        val k = key.trim().ifEmpty { old?.key ?: "" }
        val m = model.trim().ifEmpty { Providers.defaultModel(provider) }
        val p = AiProfile(provider, Providers.label(provider), provider, k, m, baseUrl.trim(), true)
        if (provider == "custom") {
            if (p.baseUrl.isBlank() || p.model.isBlank()) return err("Enter the server address and a model name")
        } else if (k.isBlank()) return err("Paste your API key first")
        list.removeAll { it.id == provider }
        list.add(p)
        store(list)
        if (activeId(list).isEmpty() || list.size == 1) prefs.edit().putString("ai_active", provider).apply()
        return ok()
    }

    @JavascriptInterface
    @Synchronized
    fun aiRemove(provider: String): String {
        val list = load(); list.removeAll { it.id == provider }; store(list)
        if ((prefs.getString("ai_active", "") ?: "") == provider) prefs.edit().putString("ai_active", activeId(list)).apply()
        return ok()
    }

    @JavascriptInterface
    @Synchronized
    fun aiActive(provider: String): String {
        if (load().none { it.id == provider && it.usable() }) return err("Save a key for that provider first")
        prefs.edit().putString("ai_active", provider).apply()
        return ok()
    }

    private fun run(id: String, p: AiProfile?, system: String, prompt: String, maxTokens: Int) {
        Thread {
            val res = JSONObject()
            if (p == null) {
                res.put("ok", false).put("error", "Add an API key in Settings first.")
            } else {
                try {
                    res.put("ok", true).put("text", AiClient.call(p, system, prompt, maxTokens, 110000)).put("via", p.name)
                } catch (e: AiException) {
                    res.put("ok", false).put("error", e.message ?: "Request failed")
                } catch (_: Throwable) {
                    res.put("ok", false).put("error", "Request failed")
                }
            }
            a.js("window.__ai(${JSONObject.quote(id)}, ${JSONObject.quote(res.toString())})")
        }.start()
    }

    /** Runs a prompt on the active provider. The answer comes back through window.__ai(id, json). */
    @JavascriptInterface
    fun aiAsk(id: String, system: String, prompt: String, maxTokens: Int) {
        val list = load(); val act = activeId(list)
        run(id, list.firstOrNull { it.id == act }, system, prompt, maxTokens.coerceIn(100, 6000))
    }

    /** Sends a tiny request with one provider's saved key so the person knows it works. */
    @JavascriptInterface
    fun aiTest(id: String, provider: String) {
        val p = load().firstOrNull { it.id == provider && it.usable() }
        run(id, p, "Reply with the single word OK.", "Say OK.", 30)
    }

    /** Timed captions for one piece of audio (base64 WAV). The answer comes back through window.__ai(id, json) as {ok, segments:[{s,e,t}]}. */
    @JavascriptInterface
    fun aiTranscribe(id: String, wavB64: String) {
        val list = load(); val act = activeId(list)
        val ok = list.filter { it.usable() && AiClient.supportsAudio(it) }
        val p = ok.firstOrNull { it.id == act } ?: ok.firstOrNull()
        Thread {
            val res = JSONObject()
            if (p == null) {
                res.put("ok", false).put("error", "Add a Gemini, OpenAI or Groq key in Settings to make captions.")
            } else {
                try {
                    val wav = Base64.decode(wavB64, Base64.DEFAULT)
                    res.put("ok", true).put("segments", AiClient.transcribeSegments(p, wav, 120000)).put("via", p.name)
                } catch (e: AiException) { res.put("ok", false).put("error", e.message ?: "Request failed") }
                catch (_: Throwable) { res.put("ok", false).put("error", "Request failed") }
            }
            a.js("window.__ai(${JSONObject.quote(id)}, ${JSONObject.quote(res.toString())})")
        }.start()
    }
}
