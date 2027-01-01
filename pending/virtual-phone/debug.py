d='modules/launcher-kit/android/src/main/java/expo/modules/launcherkit/'
p=d+'LiquidGlass.kt'; s=open(p).read()
def r(a,b):
    global s
    assert s.count(a)>=1,a; s=s.replace(a,b,1)
r('  private fun stale() {','  private var toldWhy = ""\n  private fun why(t: String) { if (round < 0 && !plain && t != toldWhy) { toldWhy = t; Log.i("PhoneThemes", "GLASS ${System.identityHashCode(this) % 1000} \'$words\' $t") } }\n  private fun stale() {')
r('    val list = parts\n    val wide = width / dens','    why("ready ${width}x$height job ${asked + 1} cached ${GlassField.ready(parts, width / dens, height / dens, FINE) != null}")\n    val list = parts\n    val wide = width / dens')
r('      main.post { if (job == asked) take(made) }','      main.post { why("made job $job dots $dots asked $asked"); if (job == asked) take(made) }')
r('  override fun onDraw(canvas: Canvas) {\n    super.onDraw(canvas)','  override fun onDraw(canvas: Canvas) {\n    super.onDraw(canvas)\n    why("draw broken $broken hard ${canvas.isHardwareAccelerated} placed $placed now ${now != null} under ${below() != null} seen $seen")')
open(p,'w').write(s)
p=d+'StatusStrip.kt'; s=open(p).read()
r('    pageOf(own, false, 2) { look ->','    pageOf(own, false, 2) { look ->\n      Log.i(TAG, "BAR asks $asks over ${popups(own.window.decorView).size} look ${look?.let { "#%06X".format(it.colour and 0xFFFFFF) }} light ${look?.light} again $again")')
open(p,'w').write(s)
