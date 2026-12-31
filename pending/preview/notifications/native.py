import sys,os,shutil
P=sys.argv[1]; S=os.environ['S']; K=P+'/modules/launcher-kit/android/src/main/java/expo/modules/launcherkit/'
shutil.copy(S+'/wish/DrawnButtons.kt',K+'DrawnButtons.kt')
def sub(f,pairs):
    s=open(f).read()
    for a,b in pairs:
        assert s.count(a)==1,(f,s.count(a),a[:90]); s=s.replace(a,b)
    open(f,'w').write(s)
sub(K+'NotificationCenterService.kt',[
("""            // The sending app's own buttons; "reply" marks one that takes typed text.
            "actions" to (sbn.notification.actions?.mapIndexedNotNull { i, a ->
              val label = a.title?.toString()
              if (label.isNullOrBlank()) null
              else mapOf("index" to i, "title" to label, "reply" to (a.remoteInputs?.any { it.allowFreeFormInput } == true))
            } ?: emptyList<Map<String, Any>>()),
""","""            "actions" to buttons(service, sbn),
"""),
("""    /** An alarm sounds, and nothing on the phone says whose it is. */""","""    /** The sending app's own buttons, those it only draws too; "reply" marks one that takes typed text. */
    private fun buttons(service: NotificationCenterService, sbn: StatusBarNotification): List<Map<String, Any>> {
      val told = sbn.notification.actions.orEmpty().mapIndexedNotNull { i, a ->
        val label = a.title?.toString()
        if (label.isNullOrBlank()) null
        else mapOf("index" to i, "title" to label, "reply" to (a.remoteInputs?.any { it.allowFreeFormInput } == true))
      }
      val names = told.map { it["title"].toString().lowercase() }.toSet()
      return told + DrawnButtons.of(service, sbn, ::again).mapIndexedNotNull { i, title ->
        if (title.lowercase() in names) null else mapOf("index" to DrawnButtons.FROM + i, "title" to title, "reply" to false)
      }
    }

    /** An alarm sounds, and nothing on the phone says whose it is. */"""),
("""      val action = sbn.notification.actions?.getOrNull(index) ?: return false""","""      if (index >= DrawnButtons.FROM) return DrawnButtons.press(context, sbn, index)
      val action = sbn.notification.actions?.getOrNull(index) ?: return false"""),
("""    if (sbn != null) Running.current?.removed(sbn)
""","""    if (sbn != null) Running.current?.removed(sbn)
    if (sbn != null) DrawnButtons.gone(sbn.key)
"""),
])
sub(K+'StatusStripView.kt',[
("""    // Where the speed goes: beside the time as long as every app's icon fits there too, else beside the signal.
    val room = (cx - soon - 4.2f) / k - margin - clock
    val icons = when (look.apps) { "capsule" -> min(apps.size, MOST); "stacked" -> min(apps.size, STACKED); else -> 0 }
    var moves = false
    fun need(n: Int) = if (look.apps == "count" && many > 0) 5.5f + countWide() else if (n == 0) 0f else 5.5f + if (look.apps == "stacked") BEHIND + 8.6f * (n - 1) else capsuleWide(n, 0)
    val left = !hasSpeed || (upright && island.besideSoon) || need(icons) == 0f ||
      5.5f + SPEED + need(if (icons > 0 && side.goal == 1f) icons + 1 else icons) <= room + 0.2f ||
      (roomRight - 4 * count) / (signs + SPEED) < 0.8f
""","""    // Where the speed goes: beside the signal; beside the time only while that side is full. Once there it waits for a little
    // more than just enough, or it would go to and fro.
    var moves = false
    val left = !hasSpeed || (upright && island.besideSoon) || (roomRight - 4 * count) / (signs + SPEED) < if (side.goal == 1f) 0.86f else 0.9f
"""),
])
sub(P+'/src/components/help/statusBar.tsx',[('subtitle="KB/s beside the time"','subtitle="KB/s beside the signal"')])
