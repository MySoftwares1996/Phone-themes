package com.mysoftwares.dialer.data

import com.mysoftwares.dialer.R
import android.accounts.AccountManager
import android.content.ContentProviderOperation
import android.content.ContentResolver
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.ImageDecoder
import android.graphics.drawable.Drawable
import android.media.RingtoneManager
import android.net.Uri
import android.provider.ContactsContract
import android.provider.ContactsContract.AggregationExceptions
import android.provider.ContactsContract.Contacts
import android.provider.ContactsContract.Data
import android.provider.ContactsContract.RawContacts
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import android.provider.ContactsContract.CommonDataKinds as K

/**
 * The app's own contact editor. A contact is read into one editable form and written back in a single
 * batch, so adding and editing contacts never hands off to another Contacts app.
 *
 * Rows that belong to read-only accounts (WhatsApp, Telegram, Meet and other apps that sync contacts)
 * are never edited; their actions ("Voice call on WhatsApp") are listed by [apps] instead.
 */
object ContactStore {
    /** Multi-value kinds. All of them keep value / type / custom label in DATA1 / DATA2 / DATA3. */
    private val MULTI = linkedMapOf(
        "phones" to K.Phone.CONTENT_ITEM_TYPE,
        "emails" to K.Email.CONTENT_ITEM_TYPE,
        "addresses" to K.StructuredPostal.CONTENT_ITEM_TYPE,
        "websites" to K.Website.CONTENT_ITEM_TYPE,
        "events" to K.Event.CONTENT_ITEM_TYPE,
        "relations" to K.Relation.CONTENT_ITEM_TYPE,
    )

    private val STANDARD = setOf(
        K.StructuredName.CONTENT_ITEM_TYPE, K.Phone.CONTENT_ITEM_TYPE, K.Email.CONTENT_ITEM_TYPE, K.Photo.CONTENT_ITEM_TYPE,
        K.Organization.CONTENT_ITEM_TYPE, K.Im.CONTENT_ITEM_TYPE, K.Nickname.CONTENT_ITEM_TYPE, K.Note.CONTENT_ITEM_TYPE,
        K.StructuredPostal.CONTENT_ITEM_TYPE, K.GroupMembership.CONTENT_ITEM_TYPE, K.Website.CONTENT_ITEM_TYPE,
        K.Event.CONTENT_ITEM_TYPE, K.Relation.CONTENT_ITEM_TYPE, K.SipAddress.CONTENT_ITEM_TYPE, K.Identity.CONTENT_ITEM_TYPE,
    )

    /** Apps that add their own (read-only) copy of a contact, in case their sync adapter isn't reported. */
    private val APP_ACCOUNTS = setOf(
        "com.whatsapp", "com.whatsapp.w4b", "org.telegram.messenger", "org.telegram.messenger.web",
        "com.google.android.apps.tachyon", "com.viber.voip", "org.thoughtcrime.securesms", "com.skype.raider",
        "com.facebook.orca", "jp.naver.line.android", "com.imo.android.imoim", "com.truecaller",
    )

    private val ACCOUNT_NAMES = mapOf(
        "com.google" to "Google",
        "com.whatsapp" to "WhatsApp",
        "com.whatsapp.w4b" to "WhatsApp Business",
        "org.telegram.messenger" to "Telegram",
        "org.telegram.messenger.web" to "Telegram",
        "com.google.android.apps.tachyon" to "Meet",
        "com.viber.voip" to "Viber",
        "org.thoughtcrime.securesms" to "Signal",
        "com.xiaomi" to "Xiaomi account",
        "com.samsung.android.mobileservice" to "Samsung account",
    )

    private class Raw(val id: Long, val type: String?, val name: String?, val readOnly: Boolean)

    // ------------------------------------------------------------------ accounts

    private fun readOnlyTypes(): Set<String> =
        runCatching {
            ContentResolver.getSyncAdapterTypes()
                .filter { it.authority == ContactsContract.AUTHORITY && !it.supportsUploading() }
                .map { it.accountType }.toSet()
        }.getOrDefault(emptySet())

    private fun isSim(type: String?) = type?.contains("sim", ignoreCase = true) == true
    private fun isLocal(type: String?) =
        type == null || type.contains("local", ignoreCase = true) || type.endsWith(".phone") || type.contains("device", ignoreCase = true)

    private fun readOnly(type: String?, ro: Set<String>) = type != null && (type in ro || type in APP_ACCOUNTS)

    /** Google before the phone itself before anything else; SIM cards last (they hold only a name and a number). */
    private fun rank(type: String?) = when {
        type == "com.google" -> 0
        isLocal(type) -> 1
        isSim(type) -> 3
        else -> 2
    }

    fun accountLabel(ctx: Context, type: String?): String {
        if (type == null || isLocal(type)) return ctx.getString(R.string.dialer_device_storage)
        if (isSim(type)) return ctx.getString(R.string.dialer_sim)
        val pm = ctx.packageManager
        val fromAuthenticator = runCatching {
            val d = AccountManager.get(ctx).authenticatorTypes.firstOrNull { it.type == type }
            d?.let { pm.getResourcesForApplication(it.packageName).getString(it.labelId) }
        }.getOrNull()
        if (!fromAuthenticator.isNullOrBlank()) return fromAuthenticator
        val fromPackage = runCatching { pm.getApplicationLabel(pm.getApplicationInfo(type, 0)).toString() }.getOrNull()
        return fromPackage ?: ACCOUNT_NAMES[type] ?: type.substringAfterLast('.').replaceFirstChar { it.uppercase() }
    }

    private fun raws(ctx: Context, contactId: Long, ro: Set<String>): List<Raw> =
        ctx.contentResolver.query(
            RawContacts.CONTENT_URI,
            arrayOf(RawContacts._ID, RawContacts.ACCOUNT_TYPE, RawContacts.ACCOUNT_NAME),
            "${RawContacts.CONTACT_ID}=? AND ${RawContacts.DELETED}=0", arrayOf(contactId.toString()), null,
        )?.use { c ->
            buildList { while (c.moveToNext()) add(Raw(c.getLong(0), c.getString(1), c.getString(2), readOnly(c.getString(1), ro))) }
        }.orEmpty()

    /** Accounts a new contact can be saved to, most used first; always includes the phone itself. */
    fun accounts(ctx: Context): JSONArray {
        val ro = readOnlyTypes()
        val counts = LinkedHashMap<Pair<String?, String?>, Int>()
        ctx.contentResolver.query(
            RawContacts.CONTENT_URI, arrayOf(RawContacts.ACCOUNT_TYPE, RawContacts.ACCOUNT_NAME), "${RawContacts.DELETED}=0", null, null,
        )?.use { c ->
            while (c.moveToNext()) {
                val k = c.getString(0) to c.getString(1)
                counts[k] = (counts[k] ?: 0) + 1
            }
        }
        runCatching {
            val writable = ContentResolver.getSyncAdapterTypes()
                .filter { it.authority == ContactsContract.AUTHORITY && it.supportsUploading() }.map { it.accountType }.toSet()
            AccountManager.get(ctx).accounts.filter { it.type in writable }.forEach { counts.putIfAbsent(it.type to it.name, 0) }
        }
        val usable = counts.filterKeys { !readOnly(it.first, ro) && !isSim(it.first) }.toMutableMap()
        if (usable.keys.none { isLocal(it.first) }) usable[null to null] = 0
        return JSONArray().apply {
            usable.entries.sortedWith(compareByDescending<Map.Entry<Pair<String?, String?>, Int>> { it.value }.thenBy { rank(it.key.first) })
                .forEach { (k, n) ->
                    put(
                        JSONObject().put("type", k.first ?: JSONObject.NULL).put("name", k.second ?: JSONObject.NULL)
                            .put("label", accountLabel(ctx, k.first)).put("count", n),
                    )
                }
        }
    }

    // ------------------------------------------------------------------ read

    private fun str(c: android.database.Cursor, i: Int): String = c.getString(i).orEmpty()

    fun ringtoneTitle(ctx: Context, uri: String?): String? =
        uri?.let { runCatching { RingtoneManager.getRingtone(ctx, Uri.parse(it))?.getTitle(ctx) }.getOrNull() }

    /** Everything the contact page and the editor show, as one JSON object. Null when the contact is gone. */
    fun load(ctx: Context, contactId: Long): JSONObject? {
        val cr = ctx.contentResolver
        val ro = readOnlyTypes()
        val all = raws(ctx, contactId, ro)
        if (all.isEmpty()) return null
        val editable = all.filter { !it.readOnly }
        val primary = editable.minByOrNull { rank(it.type) }
        val editableIds = editable.map { it.id }.toSet()

        val out = JSONObject().put("contactId", contactId.toDouble())
            .put("rawContactId", primary?.id?.toDouble() ?: -1.0)
            .put("anyRawContactId", all.first().id.toDouble())
        cr.query(
            ContentUris.withAppendedId(Contacts.CONTENT_URI, contactId),
            arrayOf(Contacts.DISPLAY_NAME, Contacts.PHOTO_URI, Contacts.STARRED, Contacts.CUSTOM_RINGTONE), null, null, null,
        )?.use {
            if (it.moveToFirst()) {
                val ring = it.getString(3)
                out.put("displayName", it.getString(0).orEmpty()).put("photoUri", it.getString(1) ?: JSONObject.NULL)
                    .put("starred", it.getInt(2) == 1).put("ringtone", ring ?: JSONObject.NULL)
                    .put("ringtoneTitle", ringtoneTitle(ctx, ring) ?: JSONObject.NULL)
            }
        }
        out.put(
            "account",
            primary?.let { JSONObject().put("type", it.type ?: JSONObject.NULL).put("name", it.name ?: JSONObject.NULL).put("label", accountLabel(ctx, it.type)) }
                ?: JSONObject.NULL,
        )

        val multi = MULTI.keys.associateWith { JSONArray() }
        val seen = HashMap<String, JSONObject>() // same value in two accounts: one row in the form, both updated on save
        var name: JSONObject? = null
        var nameFromPrimary = false
        var nickname: JSONObject? = null
        var org: JSONObject? = null
        var note: JSONObject? = null
        cr.query(
            Data.CONTENT_URI,
            arrayOf(Data._ID, Data.RAW_CONTACT_ID, Data.MIMETYPE, Data.DATA1, Data.DATA2, Data.DATA3, Data.DATA4, Data.DATA5, Data.DATA6, Data.DATA7, Data.DATA8, Data.DATA9),
            "${Data.CONTACT_ID}=?", arrayOf(contactId.toString()), "${Data.IS_SUPER_PRIMARY} DESC, ${Data._ID} ASC",
        )?.use { c ->
            while (c.moveToNext()) {
                val raw = c.getLong(1)
                if (raw !in editableIds) continue
                val id = c.getLong(0).toDouble()
                val mime = c.getString(2) ?: continue
                when (mime) {
                    K.StructuredName.CONTENT_ITEM_TYPE -> if (name == null || (!nameFromPrimary && raw == primary?.id)) {
                        nameFromPrimary = raw == primary?.id
                        var given = str(c, 4)
                        if (given.isBlank() && str(c, 5).isBlank() && str(c, 7).isBlank()) given = str(c, 3) // display name only
                        name = JSONObject().put("id", id).put("prefix", str(c, 6)).put("given", given).put("middle", str(c, 7))
                            .put("family", str(c, 5)).put("suffix", str(c, 8)).put("phoneticGiven", str(c, 9))
                            .put("phoneticMiddle", str(c, 10)).put("phoneticFamily", str(c, 11))
                    }
                    K.Nickname.CONTENT_ITEM_TYPE -> if (nickname == null) nickname = JSONObject().put("id", id).put("value", str(c, 3))
                    K.Note.CONTENT_ITEM_TYPE -> if (note == null) note = JSONObject().put("id", id).put("value", str(c, 3))
                    K.Organization.CONTENT_ITEM_TYPE -> if (org == null) org = JSONObject().put("id", id).put("company", str(c, 3)).put("title", str(c, 6))
                    else -> {
                        val key = MULTI.entries.firstOrNull { it.value == mime }?.key ?: continue
                        val value = str(c, 3).trim()
                        if (value.isEmpty()) continue
                        val norm = if (key == "phones") value.filter { it.isDigit() }.takeLast(10) else value.lowercase()
                        val dupe = seen["$key|$norm"]
                        if (dupe != null) {
                            dupe.getJSONArray("also").put(id)
                        } else {
                            val item = JSONObject().put("id", id).put("value", value).put("type", c.getInt(4))
                                .put("label", c.getString(5) ?: JSONObject.NULL).put("also", JSONArray())
                            seen["$key|$norm"] = item
                            multi.getValue(key).put(item)
                        }
                    }
                }
            }
        }
        out.put("name", name ?: JSONObject.NULL).put("nickname", nickname ?: JSONObject.NULL)
            .put("org", org ?: JSONObject.NULL).put("note", note ?: JSONObject.NULL)
        multi.forEach { (k, v) -> out.put(k, v) }

        // "Saved in": every account holding a copy of this contact, apps included.
        val sources = all.groupBy { it.type to it.name }
        out.put(
            "sources",
            JSONArray().apply {
                sources.entries.sortedBy { rank(it.key.first) }.forEach { (k, list) ->
                    put(
                        JSONObject().put("label", accountLabel(ctx, k.first)).put("name", k.second ?: JSONObject.NULL)
                            .put("count", list.size).put("readOnly", list.first().readOnly),
                    )
                }
            },
        )
        return out
    }

    // ------------------------------------------------------------------ apps (WhatsApp, Meet, Telegram…)

    private val iconCache = java.util.concurrent.ConcurrentHashMap<String, String>() // read from several IO threads

    private fun iconData(d: Drawable): String {
        val s = 96
        val bmp = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888)
        d.setBounds(0, 0, s, s)
        d.draw(Canvas(bmp))
        val out = ByteArrayOutputStream()
        bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
        return "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    }

    /** 0 message / profile, 1 voice call, 2 video call. */
    private fun kindOf(mime: String): Int = when {
        mime.contains("video", ignoreCase = true) || mime.endsWith("tachyon.phone") -> 2
        mime.contains("voip", ignoreCase = true) || mime.contains("audio", ignoreCase = true) || mime.contains("call", ignoreCase = true) -> 1
        else -> 0
    }

    private fun intentFor(dataId: Long, mime: String) =
        Intent(Intent.ACTION_VIEW).setDataAndType(ContentUris.withAppendedId(Data.CONTENT_URI, dataId), mime)

    /** Actions other apps added to this contact, grouped by app, only for apps that are installed. */
    fun apps(ctx: Context, contactId: Long): JSONArray {
        val pm = ctx.packageManager
        class Action(val id: Long, val mime: String, val label: String, val kind: Int)
        class App(val pkg: String, val name: String, val icon: String?, val actions: MutableList<Action> = ArrayList())
        val apps = LinkedHashMap<String, App>()
        val labels = HashSet<String>()
        ctx.contentResolver.query(
            Data.CONTENT_URI, arrayOf(Data._ID, Data.MIMETYPE, Data.DATA1, Data.DATA2, Data.DATA3),
            "${Data.CONTACT_ID}=?", arrayOf(contactId.toString()), "${Data._ID} ASC",
        )?.use { c ->
            while (c.moveToNext()) {
                val mime = c.getString(1) ?: continue
                if (mime in STANDARD) continue
                val id = c.getLong(0)
                val ri = runCatching { pm.resolveActivity(intentFor(id, mime), 0) }.getOrNull() ?: continue
                val pkg = ri.activityInfo?.packageName ?: continue
                val app = apps.getOrPut(pkg) {
                    val appName = runCatching { ri.activityInfo.applicationInfo.loadLabel(pm).toString() }.getOrDefault(pkg)
                    val icon = iconCache[pkg] ?: runCatching { iconData(ri.activityInfo.applicationInfo.loadIcon(pm)) }.getOrNull()?.also { iconCache[pkg] = it }
                    App(pkg, appName, icon)
                }
                val kind = kindOf(mime)
                val digits = c.getString(2).orEmpty().substringBefore('@').filter { it.isDigit() || it == '+' }
                val verb = ctx.getString(listOf(R.string.dialer_action_message, R.string.dialer_action_voice, R.string.dialer_action_video)[kind])
                val fallback = if (digits.isNotEmpty()) "$verb $digits" else verb
                val label = c.getString(4)?.takeIf { it.isNotBlank() } ?: fallback
                if (labels.add("$pkg|$label")) app.actions += Action(id, mime, label, kind)
            }
        }
        return JSONArray().apply {
            apps.values.filter { it.actions.isNotEmpty() }.forEach { a ->
                put(
                    JSONObject().put("pkg", a.pkg).put("name", a.name).put("icon", a.icon ?: JSONObject.NULL).put(
                        "actions",
                        JSONArray().apply {
                            a.actions.sortedBy { it.kind }.forEach {
                                put(JSONObject().put("id", it.id.toDouble()).put("mime", it.mime).put("label", it.label).put("kind", it.kind))
                            }
                        },
                    ),
                )
            }
        }
    }

    /**
     * Ways to open one of those actions, best first: the app's own handler for the data row (aimed at that
     * app's screen, so no chooser), then for a WhatsApp chat its wa.me link, which every WhatsApp build accepts.
     */
    /** True when a contact data row's type names this app: "vnd.android.cursor.item/vnd.com.whatsapp.voip.call" is com.whatsapp's. */
    fun ownsMime(pkg: String, mime: String): Boolean = mime.substringAfter("/vnd.", "").startsWith("$pkg.")

    fun actionIntents(ctx: Context, dataId: Long, mime: String): List<Intent> {
        val view = intentFor(dataId, mime)
        // Every app that handles the row. With a cloned app installed (two WhatsApps) Android would show a chooser,
        // so aim straight at the original: the package named in the data type, e.g. ...vnd.com.whatsapp.profile.
        val found = runCatching { ctx.packageManager.queryIntentActivities(view, 0).map { it.activityInfo } }.getOrDefault(emptyList())
            .filter { it.packageName != "android" && it.exported }
            .sortedByDescending { if (ownsMime(it.packageName, mime)) it.packageName.length else 0 } // the longest name wins (w4b over plain)
        val target = found.firstOrNull()
        val pkg = target?.packageName
        val out = ArrayList<Intent>()
        for (t in found) out += Intent(view).setClassName(t.packageName, t.name)
        out += view
        if (kindOf(mime) == 0 && mime.contains("whatsapp", ignoreCase = true)) {
            val digits = runCatching {
                ctx.contentResolver.query(ContentUris.withAppendedId(Data.CONTENT_URI, dataId), arrayOf(Data.DATA1), null, null, null)
                    ?.use { if (it.moveToFirst()) it.getString(0) else null }
            }.getOrNull().orEmpty().substringBefore('@').filter { it.isDigit() }
            if (digits.length >= 6) {
                val wa = Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/$digits"))
                out += if (pkg != null) Intent(wa).setPackage(pkg) else wa
            }
        }
        return out
    }

    // ------------------------------------------------------------------ write

    private fun JSONObject.text(key: String): String? = if (isNull(key)) null else optString(key).trim().ifEmpty { null }

    /**
     * Writes the form back in one batch. Returns the contact id as it is after the write (Android may join or
     * split contacts when a name changes, which gives a new id) and whether the photo could not be stored.
     */
    fun save(ctx: Context, f: JSONObject): JSONObject {
        val cr = ctx.contentResolver
        val ops = ArrayList<ContentProviderOperation>()
        val contactId0 = f.optLong("contactId", -1)
        val rawId0 = f.optLong("rawContactId", -1)
        val isNew = contactId0 <= 0
        val back = isNew || rawId0 <= 0 // a raw contact is inserted first and data rows refer back to it

        if (back) {
            val acc = f.optJSONObject("account")
            ops += ContentProviderOperation.newInsert(RawContacts.CONTENT_URI)
                .withValue(RawContacts.ACCOUNT_TYPE, acc?.text("type"))
                .withValue(RawContacts.ACCOUNT_NAME, acc?.text("name"))
                .build()
            val join = f.optLong("anyRawContactId", -1)
            if (!isNew && join > 0) {
                // Only read-only copies existed (e.g. WhatsApp): keep the new editable copy joined to them.
                ops += ContentProviderOperation.newUpdate(AggregationExceptions.CONTENT_URI)
                    .withValue(AggregationExceptions.TYPE, AggregationExceptions.TYPE_KEEP_TOGETHER)
                    .withValue(AggregationExceptions.RAW_CONTACT_ID1, join)
                    .withValueBackReference(AggregationExceptions.RAW_CONTACT_ID2, 0)
                    .build()
            }
        }

        fun insert(mime: String): ContentProviderOperation.Builder {
            val b = ContentProviderOperation.newInsert(Data.CONTENT_URI).withValue(Data.MIMETYPE, mime)
            return if (back) b.withValueBackReference(Data.RAW_CONTACT_ID, 0) else b.withValue(Data.RAW_CONTACT_ID, rawId0)
        }
        fun update(id: Long) = ContentProviderOperation.newUpdate(Data.CONTENT_URI).withSelection("${Data._ID}=?", arrayOf(id.toString()))
        fun delete(id: Long) = ContentProviderOperation.newDelete(Data.CONTENT_URI).withSelection("${Data._ID}=?", arrayOf(id.toString())).build()

        fun single(o: JSONObject?, mime: String, values: Map<String, String?>, onInsert: Map<String, Any> = emptyMap()) {
            if (o == null) return
            val id = o.optLong("id", -1)
            val blank = values.values.all { it == null }
            when {
                id > 0 && blank -> ops += delete(id)
                id > 0 -> ops += update(id).apply { values.forEach { (k, v) -> withValue(k, v) } }.build()
                !blank -> ops += insert(mime).apply {
                    values.forEach { (k, v) -> withValue(k, v) }
                    onInsert.forEach { (k, v) -> withValue(k, v) }
                }.build()
            }
        }

        f.optJSONObject("name")?.let { n ->
            single(
                n, K.StructuredName.CONTENT_ITEM_TYPE,
                mapOf(
                    K.StructuredName.PREFIX to n.text("prefix"), K.StructuredName.GIVEN_NAME to n.text("given"),
                    K.StructuredName.MIDDLE_NAME to n.text("middle"), K.StructuredName.FAMILY_NAME to n.text("family"),
                    K.StructuredName.SUFFIX to n.text("suffix"), K.StructuredName.PHONETIC_GIVEN_NAME to n.text("phoneticGiven"),
                    K.StructuredName.PHONETIC_MIDDLE_NAME to n.text("phoneticMiddle"), K.StructuredName.PHONETIC_FAMILY_NAME to n.text("phoneticFamily"),
                ),
            )
        }
        f.optJSONObject("nickname")?.let { single(it, K.Nickname.CONTENT_ITEM_TYPE, mapOf(K.Nickname.NAME to it.text("value"))) }
        f.optJSONObject("note")?.let { single(it, K.Note.CONTENT_ITEM_TYPE, mapOf(K.Note.NOTE to it.text("value"))) }
        f.optJSONObject("org")?.let {
            single(
                it, K.Organization.CONTENT_ITEM_TYPE,
                mapOf(K.Organization.COMPANY to it.text("company"), K.Organization.TITLE to it.text("title")),
                mapOf(K.Organization.TYPE to K.Organization.TYPE_WORK),
            )
        }

        for ((key, mime) in MULTI) {
            val arr = f.optJSONArray(key) ?: continue
            for (i in 0 until arr.length()) {
                val item = arr.getJSONObject(i)
                val value = item.text("value")
                val type = item.optInt("type", 0)
                val label = if (type == 0) item.text("label") else null
                val ids = buildList {
                    item.optLong("id", -1).takeIf { it > 0 }?.let { add(it) }
                    item.optJSONArray("also")?.let { a -> for (j in 0 until a.length()) add(a.getLong(j)) }
                }
                when {
                    ids.isEmpty() -> if (value != null) {
                        ops += insert(mime).withValue(Data.DATA1, value).withValue(Data.DATA2, type).withValue(Data.DATA3, label).build()
                    }
                    value == null -> ids.forEach { ops += delete(it) }
                    item.optBoolean("changed", true) -> ids.forEach {
                        ops += update(it).withValue(Data.DATA1, value).withValue(Data.DATA2, type).withValue(Data.DATA3, label).build()
                    }
                }
            }
        }
        f.optJSONArray("removed")?.let { a -> for (i in 0 until a.length()) ops += delete(a.getLong(i)) }

        if (f.optBoolean("removePhoto") && !isNew) {
            val ro = readOnlyTypes()
            val editable = raws(ctx, contactId0, ro).filter { !it.readOnly }.map { it.id }
            if (editable.isNotEmpty()) {
                ops += ContentProviderOperation.newDelete(Data.CONTENT_URI).withSelection(
                    "${Data.MIMETYPE}=? AND ${Data.RAW_CONTACT_ID} IN (${editable.joinToString(",")})",
                    arrayOf(K.Photo.CONTENT_ITEM_TYPE),
                ).build()
            }
        }

        var rawId = rawId0
        if (ops.isNotEmpty()) {
            val res = cr.applyBatch(ContactsContract.AUTHORITY, ops)
            if (back) rawId = res[0].uri?.let { ContentUris.parseId(it) } ?: -1
        }
        if (isNew && rawId <= 0) throw IllegalStateException("The contact could not be created.")
        val contactId = contactIdOf(ctx, rawId).takeIf { it > 0 } ?: contactId0

        // The contact itself is saved by now: a picture or ringtone that fails must not report the whole save
        // as failed, or saving again would make a second copy of a new contact.
        var photoFailed = false
        f.optString("newPhoto").takeIf { it.isNotBlank() && rawId > 0 }?.let {
            photoFailed = runCatching { writePhoto(ctx, rawId, it.removePrefix("file://")) }.getOrDefault(false) != true
        }
        if (f.optBoolean("ringtoneChanged") && contactId > 0) {
            runCatching {
                cr.update(
                    ContentUris.withAppendedId(Contacts.CONTENT_URI, contactId),
                    android.content.ContentValues().apply { put(Contacts.CUSTOM_RINGTONE, f.text("ringtone")) }, null, null,
                )
            }
        }
        return JSONObject().put("contactId", contactId.toDouble()).put("photoFailed", photoFailed)
    }

    private fun contactIdOf(ctx: Context, rawId: Long): Long {
        if (rawId <= 0) return -1
        return ctx.contentResolver.query(
            ContentUris.withAppendedId(RawContacts.CONTENT_URI, rawId), arrayOf(RawContacts.CONTACT_ID), null, null, null,
        )?.use { if (it.moveToFirst()) it.getLong(0) else -1 } ?: -1
    }

    private fun writePhoto(ctx: Context, rawId: Long, path: String): Boolean {
        // Only pictures preparePhoto() made: never read an arbitrary path handed over from JS.
        val dir = File(ctx.cacheDir, "photos").canonicalFile
        val file = File(path).canonicalFile.takeIf { it.isFile && it.parentFile == dir } ?: return false
        val bytes = file.readBytes()
        val uri = Uri.withAppendedPath(ContentUris.withAppendedId(RawContacts.CONTENT_URI, rawId), RawContacts.DisplayPhoto.CONTENT_DIRECTORY)
        val fd = ctx.contentResolver.openAssetFileDescriptor(uri, "rw") ?: return false
        fd.use { d -> d.createOutputStream().use { it.write(bytes) } }
        runCatching { file.delete() }
        return true
    }

    /**
     * Joins contacts into one person the way the system Contacts app's "Link" does: nothing is deleted or rewritten,
     * the address book just treats them as the same person, and they can be unlinked there later.
     */
    fun link(ctx: Context, contactIds: List<Long>): Boolean {
        if (contactIds.size < 2) return false
        val raws = ArrayList<Long>()
        ctx.contentResolver.query(
            ContactsContract.RawContacts.CONTENT_URI, arrayOf(ContactsContract.RawContacts._ID),
            "${ContactsContract.RawContacts.CONTACT_ID} IN (${contactIds.joinToString(",")}) AND ${ContactsContract.RawContacts.DELETED}=0",
            null, null,
        )?.use { while (it.moveToNext()) raws += it.getLong(0) }
        if (raws.size < 2) return false
        val first = raws.first()
        val ops = ArrayList<ContentProviderOperation>()
        for (other in raws.drop(1)) {
            ops += ContentProviderOperation.newUpdate(ContactsContract.AggregationExceptions.CONTENT_URI)
                .withValue(ContactsContract.AggregationExceptions.TYPE, ContactsContract.AggregationExceptions.TYPE_KEEP_TOGETHER)
                .withValue(ContactsContract.AggregationExceptions.RAW_CONTACT_ID1, first)
                .withValue(ContactsContract.AggregationExceptions.RAW_CONTACT_ID2, other)
                .build()
        }
        ctx.contentResolver.applyBatch(ContactsContract.AUTHORITY, ops)
        return true
    }

    fun delete(ctx: Context, contactId: Long): Boolean =
        ctx.contentResolver.delete(ContentUris.withAppendedId(Contacts.CONTENT_URI, contactId), null, null) > 0

    /** Square-crops and shrinks a picked picture to 720 px and returns a file:// URI the editor can preview. */
    fun preparePhoto(ctx: Context, uri: Uri): String {
        val bmp = ImageDecoder.decodeBitmap(ImageDecoder.createSource(ctx.contentResolver, uri)) { dec, info, _ ->
            val s = info.size
            val scale = 1080f / maxOf(s.width, s.height)
            if (scale < 1f) dec.setTargetSize((s.width * scale).toInt().coerceAtLeast(1), (s.height * scale).toInt().coerceAtLeast(1))
            dec.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        }
        val side = minOf(bmp.width, bmp.height)
        val square = Bitmap.createBitmap(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side)
        val out = if (side > 720) Bitmap.createScaledBitmap(square, 720, 720, true) else square
        val dir = File(ctx.cacheDir, "photos").apply { mkdirs() }
        dir.listFiles()?.filter { System.currentTimeMillis() - it.lastModified() > 86_400_000L }?.forEach { it.delete() }
        val file = File(dir, "contact_${System.currentTimeMillis()}.jpg")
        file.outputStream().use { out.compress(Bitmap.CompressFormat.JPEG, 90, it) }
        return "file://${file.absolutePath}"
    }
}
