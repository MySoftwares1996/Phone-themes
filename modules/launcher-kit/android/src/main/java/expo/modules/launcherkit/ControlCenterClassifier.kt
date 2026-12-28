package expo.modules.launcherkit

/**
 * Sorts a notification by the app that sent it and the words in it, all on the phone, and removes one-time codes,
 * passwords and long card or account numbers before anything is saved. Word lists, so sometimes wrong; rules let
 * the user correct it.
 */
object ControlCenterClassifier {
  data class Result(val category: String, val kind: String, val title: String, val text: String)

  /** The kind of a well-known app, by its package; null for one not listed. */
  fun appKind(packageName: String): String? = apps[packageName]

  private val apps: Map<String, String> = buildMap {
    fun all(category: String, vararg packages: String) = packages.forEach { put(it, category) }
    all("banking", "com.sbi.lotusintouch", "com.sbi.SBIFreedomPlus", "com.csam.icici.bank.imobile", "com.snapwork.hdfc",
      "com.hdfcbank.android.now", "com.axis.mobile", "com.msf.kbank.mobile", "com.bankofbaroda.mconnect",
      "com.canarabank.mobility", "com.idfcfirstbank.optimus")
    all("payments", "com.google.android.apps.nbu.paisa.user", "com.phonepe.app", "net.one97.paytm", "in.org.npci.upiapp",
      "com.dreamplug.androidapp", "com.mobikwik_new", "com.paypal.android.p2pmobile")
    all("shopping", "com.amazon.mShop.android.shopping", "in.amazon.mShop.android.shopping", "com.flipkart.android",
      "com.myntra.android", "com.meesho.supply", "com.ril.ajio", "in.swiggy.android", "com.application.zomato",
      "com.grofers.customerapp", "com.zeptoconsumerapp", "com.bigbasket.mobileapp")
    all("travel", "cris.org.in.prs.ima", "com.makemytrip", "com.goibibo", "com.ubercab", "com.olacabs.customer",
      "com.rapido.passenger", "in.redbus.android", "com.booking", "com.google.android.apps.maps", "in.goindigo.android")
    all("office", "com.microsoft.teams", "com.Slack", "us.zoom.videomeetings", "com.google.android.gm",
      "com.microsoft.office.outlook", "com.google.android.apps.meetings", "com.google.android.calendar",
      "com.whatsapp.w4b", "com.linkedin.android")
    all("social", "com.instagram.android", "com.facebook.katana", "com.twitter.android", "com.snapchat.android",
      "com.google.android.youtube", "com.reddit.frontpage", "com.pinterest", "in.mohalla.sharechat")
    all("personal", "com.whatsapp", "org.telegram.messenger", "org.thoughtcrime.securesms",
      "com.google.android.apps.messaging", "com.android.mms", "com.android.messaging", "com.facebook.orca",
      "com.google.android.dialer", "com.android.dialer", "com.android.server.telecom")
  }

  private val otpWords = Regex("(?i)\\b(otp|one[- ]time (password|passcode|code|pin)|verification code|security code|login code)\\b")
  private val code = Regex("(?<![\\d.,])(\\d{3}[- ]\\d{3}|\\d{4,8})(?!\\d|[.,]\\d)")
  private val secret = Regex("(?i)\\b(password|passcode|pin|cvv)(\\s*(?:is|:|=)\\s*)\\S+")
  private val card = Regex("(?<!\\d)(?:\\d[ -]?){11,15}(\\d{4})(?!\\d)")
  private val account = Regex("(?<!\\d)\\d{5,14}(\\d{4})(?!\\d)")
  private val money = Regex("(?i)(₹|\\brs\\.?\\s?\\d|\\binr\\b|[$€£]\\s?\\d)")
  private val debit = Regex("(?i)\\b(debited|spent|withdrawn|deducted)\\b")
  private val credit = Regex("(?i)\\b(credited|received|deposited|refunded)\\b")
  private val bill = Regex("(?i)\\b(bill (is )?(due|generated)|payment (is )?due|due date|overdue|emi (is )?due|amount due)\\b")
  private val payment = Regex("(?i)\\b(paid|payment (of|successful|failed)|upi|transaction)\\b")
  private val delivery = Regex("(?i)\\b(out for delivery|your (order|package|parcel|shipment)\\b.{0,60}\\b(shipped|delivered|arriving|dispatched))\\b")
  private val missed = Regex("(?i)\\bmissed (voice |video )?call")

  fun classify(packageName: String, title: String, text: String, androidCategory: String?): Result {
    val words = "$title\n$text"
    val isOtp = otpWords.containsMatchIn(words) && code.containsMatchIn(words)
    val hasMoney = money.containsMatchIn(words)
    val kind = when {
      isOtp -> "otp"
      androidCategory == "missed_call" || missed.containsMatchIn(words) -> "missed_call"
      bill.containsMatchIn(words) -> "bill"
      hasMoney && debit.containsMatchIn(words) -> "debit"
      hasMoney && credit.containsMatchIn(words) -> "credit"
      hasMoney && payment.containsMatchIn(words) -> "payment"
      delivery.containsMatchIn(words) -> "delivery"
      else -> ""
    }
    val fromApp = apps[packageName]
    val category = when {
      // A bank's text message arrives through the messaging app; the words decide.
      (kind == "debit" || kind == "credit") && fromApp != "payments" -> "banking"
      (kind == "bill" || kind == "payment") && (fromApp == null || fromApp == "personal") -> "payments"
      fromApp != null -> fromApp
      kind == "delivery" -> "shopping"
      kind == "missed_call" || androidCategory == "msg" || androidCategory == "call" -> "personal"
      androidCategory == "email" || androidCategory == "event" -> "office"
      androidCategory == "social" -> "social"
      else -> "other"
    }
    val financial = category == "banking" || category == "payments"
    fun safe(s: String): String {
      var out = secret.replace(s) { "${it.groupValues[1]}${it.groupValues[2]}••••" }
      if (isOtp) out = code.replace(out, "••••")
      out = card.replace(out) { "••${it.groupValues[1]}" }
      if (financial) out = account.replace(out) { "••${it.groupValues[1]}" }
      return out
    }
    return Result(category, kind, safe(title), safe(text))
  }

  /** Kinds worth marking important without being asked. */
  fun isImportant(kind: String) = kind == "debit" || kind == "credit" || kind == "bill" || kind == "missed_call"
}
