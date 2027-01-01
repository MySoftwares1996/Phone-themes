package expo.modules.launcherkit

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RenderEffect
import android.graphics.RenderNode
import android.graphics.RuntimeShader
import android.graphics.Shader
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.view.animation.PathInterpolator
import androidx.annotation.RequiresApi
import com.facebook.react.uimanager.util.ReactFindViewUtil
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView
import java.lang.ref.WeakReference
import java.util.concurrent.Executors
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.sin

/**
 * The glass itself, for each point of the view. The numbers were measured on Apple's own pictures of the iPhone's clock (see
 * pending/preview/liquid-clock): the body is flat and glows in the picture's own colour, one line of light runs along every edge,
 * and only a narrow band beside it bends what lies behind. `pic` is that, blurred already. Lengths are in dp of the view.
 */
internal const val GLASS = """
uniform shader pic; uniform shader was; uniform shader now;
uniform float dens; uniform float margin; uniform float2 size; uniform float3 wasMap; uniform float3 nowMap; uniform float turn;
uniform float milk; uniform float deep; uniform float plain; uniform float curve; uniform float shade; uniform float2 light; uniform float3 touch;
uniform float n; uniform float each; uniform float2 span; uniform float3 cols[6]; uniform float ends[6];
const float3 LUM = float3(.3,.59,.11);
float3 wall(float2 q){ float2 p = clamp((q+margin)*dens, float2(1.), (size+2.*margin)*dens-1.); float4 c = pic.eval(p); return c.rgb/max(c.a, .02); }
float3 rough(float2 q, float r){ return (wall(q+float2(r,0.))+wall(q+float2(-.5*r,.87*r))+wall(q+float2(-.5*r,-.87*r)))/3.; }
float2 field(float2 q){
  float2 a = was.eval((q+float2((wasMap.x-size.x)*.5,0.))*wasMap.z).rg, b = now.eval((q+float2((nowMap.x-size.x)*.5,0.))*nowMap.z).rg;
  return (mix(a, b, turn)-.5)*64.;
}
float3 glow(float3 x, float3 near){ float l = dot(x, LUM); float3 a = .74 + .25*x + 1.1*(x-l); return clamp(mix(a, a*mix(float3(1.), near, .34)+.16, 1.-smoothstep(.05,.45,l)), 0., 1.); }
float3 hueOf(float3 c){ return c/max(.06, max(c.r, max(c.g, c.b))); }
float3 paintAt(float2 q){
  float3 c = cols[0]; float t = clamp((q.y-span.x)/max(1., span.y), 0., 1.)*(n-1.);
  for (int i=1;i<6;i++){ if (float(i) < n) c = each > .5 ? (q.x > ends[i-1] ? cols[i] : c) : mix(c, cols[i], clamp(t-float(i-1), 0., 1.)); }
  return c;
}
half4 main(float2 p){
  float2 q0 = p/dens-margin;
  if (curve >= 0.) {
    if (q0.x < -1. || q0.y < -1. || q0.x > size.x+1. || q0.y > size.y+1.) return half4(0.);
    float2 h = size*.5, o = q0-h, a = abs(o)-h+curve, s = float2(o.x < 0. ? -1. : 1., o.y < 0. ? -1. : 1.);
    float2 dir = s*(max(a.x,a.y) > 0. ? normalize(max(a, float2(0.))+1e-4) : (a.x > a.y ? float2(1.,0.) : float2(0.,1.)));
    float d = curve-length(max(a, float2(0.)))-min(max(a.x,a.y), 0.), cover = smoothstep(-.4,.4,d);
    if (cover <= 0.) return half4(0.);
    float bent = min(16., min(h.x,h.y)), in1 = clamp(1.-d/bent, 0., 1.), lens = in1*in1*in1;
    float3 c = wall(q0-dir*lens*bent*1.6); float l = dot(c, LUM); c = mix(float3(l), c, 1.25); c = c*.74*(1.-shade) + .035 + milk*.10*(1.-shade);
    float run = pow(abs(dot(dir, light)), 1.6), hair = exp(-(d-.75)*(d-.75)/.3844); c += (.10+.42*run)*hair*mix(float3(1.), hueOf(rough(q0, 12.)), .4); c += lens*.05;
    return half4(half3(clamp(c, 0., 1.)*cover), half(cover));
  }
  // Under a finger the glass gives like gel: it swells a little there, and lights up from below.
  float2 off = q0-touch.xy; float press = touch.z*exp(-dot(off,off)/2600.); float2 q = q0-off*.16*press;
  float2 f = field(q); float d = f.x;
  if (d < -10.) return half4(0.);
  float cover = smoothstep(-.42, .42, d);
  float bright = dot(wall(q), LUM);
  // Next to no shadow: only on a light picture, where the light alone would not hold the edge.
  float dark = plain > .5 ? .16*bright*smoothstep(-6., 2., d) : (.05+.20*smoothstep(.45,.9,bright))*smoothstep(-9., 3., field(q+float2(0.,-2.)).x);
  if (cover <= 0.) return half4(0., 0., 0., half(dark));
  float3 near = hueOf(rough(q+float2(0.,30.), 32.)+rough(q+float2(0.,8.), -34.)+rough(q, 20.));
  float3 c;
  if (plain > .5) c = clamp(mix(glow(wall(q), near), float3(1.), .30)+.04, 0., 1.);
  else {
    float e = .8; float2 gr = float2(field(q+float2(e,0.)).y-field(q-float2(e,0.)).y, field(q+float2(0.,e)).y-field(q-float2(0.,e)).y); float2 dir = -gr/max(.02, length(gr));
    float3 paint = n > 0. ? paintAt(q) : float3(1.);
    // The plate is flat; only a narrow band along the edge bends, and pulls in what lies beyond it.
    float band = max(1., min(7., deep*.88)), in1 = clamp(1.-d/band, 0., 1.), lens = in1*in1, half1 = min(1., milk*2.), over1 = max(0., milk*2.-1.);
    float2 at = q+dir*lens*(9.+9.*(1.-half1));
    float3 x = float3(wall(at+dir*lens*1.6).r, wall(at).g, wall(at-dir*lens*1.6).b); float l = dot(x, LUM);
    float3 tint = mix(float3(1.), near, .55); tint /= mix(1., dot(tint, LUM), .62); tint = mix(tint, float3(1.), smoothstep(.12, .42, l));
    c = tint*mix(.10, .40, half1) + x*mix(.98, .62, half1) + mix(.18, .34, half1)*(x-l);
    c = mix(c, mix(float3(1.), near, .16), over1*.90);
    if (n > 0.) c = mix(c*mix(float3(1.), paint, .6)+paint*.12, paint*(.80+.25*l), .42+.5*milk);
    // One clean line of light on every edge, full where the edge faces the lamp or turns from it.
    float run = pow(abs(dot(dir, light)), 1.3), line = exp(-(d-1.05)*(d-1.05)/.64), halo = exp(-max(0., d-1.)/2.4)*step(0., d);
    float3 shine = n > 0. ? min(float3(1.), paint*.65+.45) : glow(x, near); shine = min(float3(1.), shine+.22*run);
    c = mix(c, shine, clamp(line*(.30+.80*run), 0., 1.)); c = mix(c, shine, halo*.20*(.3+run));
    c = clamp(c+press*mix(float3(1.), near, .3)*.30, 0., 1.);
  }
  return half4(half3(c*cover), half(cover+(1.-cover)*dark));
}
"""

/** Where the light comes from, as an angle: it goes along with the tilt of the phone. One sensor for all the glass on the page. */
internal object Lamp : SensorEventListener {
  const val REST = -2.25f
  var angle = REST
    private set
  private val lit = LinkedHashSet<() -> Unit>()
  private var manager: SensorManager? = null

  fun follow(context: Context, told: () -> Unit) {
    lit.add(told)
    if (manager != null) return
    runCatching {
      val sensors = context.applicationContext.getSystemService(Context.SENSOR_SERVICE) as SensorManager
      val sensor = sensors.getDefaultSensor(Sensor.TYPE_GRAVITY) ?: sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: return
      if (sensors.registerListener(this, sensor, SensorManager.SENSOR_DELAY_UI, Handler(Looper.getMainLooper()))) manager = sensors
    }
  }

  fun leave(told: () -> Unit) {
    lit.remove(told)
    if (lit.isNotEmpty()) return
    manager?.unregisterListener(this)
    manager = null
  }

  override fun onSensorChanged(event: SensorEvent) {
    val (x, y) = event.values
    val side = -asin((x / SensorManager.GRAVITY_EARTH).coerceIn(-1f, 1f)) * 180 / PI.toFloat()
    val up = asin((y / SensorManager.GRAVITY_EARTH).coerceIn(-1f, 1f)) * 180 / PI.toFloat()
    val to = REST + side.coerceIn(-45f, 45f) / 45 * 1.5f + (up - 45).coerceIn(-30f, 30f) / 30 * 0.6f
    val next = angle + (to - angle) * 0.35f
    // A hand is never quite still: what cannot be seen is not drawn.
    if (abs(next - angle) < 0.012f) return
    angle = next
    lit.toList().forEach { it() }
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
}

/** What the glass looks like at one moment. */
internal class GlassLook(
  val was: GlassField?, val now: GlassField?, val turn: Float, val milk: Float, val plain: Boolean, val round: Float, val shade: Float,
  val angle: Float, val touch: FloatArray, val colours: IntArray, val ends: FloatArray, val top: Float, val tall: Float,
)

/** The shader with all it needs. `pic` is left to who draws it. */
@RequiresApi(Build.VERSION_CODES.TIRAMISU)
internal class GlassShader {
  val shader = RuntimeShader(GLASS)
  private var was: GlassField? = null
  private var now: GlassField? = null
  private val nothing by lazy { android.graphics.Bitmap.createBitmap(1, 1, android.graphics.Bitmap.Config.ARGB_8888) }

  private fun map(name: String, field: GlassField?) {
    val made = BitmapShader(field?.map ?: nothing, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP).apply { filterMode = BitmapShader.FILTER_MODE_LINEAR }
    shader.setInputBuffer(name, made)
    shader.setFloatUniform("${name}Map", field?.wide ?: 1f, field?.high ?: 1f, field?.dots?.toFloat() ?: 1f)
  }

  fun set(look: GlassLook, dens: Float, margin: Float, wide: Float, high: Float) {
    val from = look.was ?: look.now
    if (was !== from || from == null) map("was", from)
    if (now !== look.now || look.now == null) map("now", look.now)
    was = from
    now = look.now
    val cols = FloatArray(18)
    look.colours.take(6).forEachIndexed { i, c ->
      cols[i * 3] = Color.red(c) / 255f
      cols[i * 3 + 1] = Color.green(c) / 255f
      cols[i * 3 + 2] = Color.blue(c) / 255f
    }
    with(shader) {
      setFloatUniform("dens", dens)
      setFloatUniform("margin", margin)
      setFloatUniform("size", wide, high)
      setFloatUniform("turn", look.turn)
      setFloatUniform("milk", look.milk)
      setFloatUniform("deep", look.now?.deep ?: 0f)
      setFloatUniform("plain", if (look.plain) 1f else 0f)
      setFloatUniform("curve", look.round)
      setFloatUniform("shade", look.shade)
      setFloatUniform("light", cos(look.angle), sin(look.angle))
      setFloatUniform("touch", look.touch[0], look.touch[1], look.touch[2])
      setFloatUniform("n", look.colours.size.coerceAtMost(6).toFloat())
      setFloatUniform("each", if (look.ends.isNotEmpty()) 1f else 0f)
      setFloatUniform("span", look.top, look.tall)
      setFloatUniform("cols", cols)
      setFloatUniform("ends", FloatArray(6) { look.ends.getOrElse(it) { 1e6f } })
    }
  }
}

/** What lies behind, drawn once more in a layer of its own, blurred and seen through the shader. */
@RequiresApi(Build.VERSION_CODES.TIRAMISU)
internal class GlassPane(private val dens: Float) {
  private val node = RenderNode("liquid glass")
  private val glass = GlassShader()
  private var blur = -1f
  private var soft: RenderEffect? = null

  /** `behind` as it lies under the view (`way`: from its own points to the view's). */
  fun record(behind: View, way: Matrix, wide: Int, high: Int, margin: Float) {
    val m = margin * dens
    node.setPosition(0, 0, (wide + 2 * m).toInt(), (high + 2 * m).toInt())
    val canvas = node.beginRecording()
    try {
      canvas.translate(m, m)
      canvas.concat(way)
      behind.draw(canvas)
    } finally {
      node.endRecording()
    }
  }

  fun light(look: GlassLook, wide: Int, high: Int, margin: Float, blurs: Float) {
    glass.set(look, dens, margin, wide / dens, high / dens)
    if (blurs != blur) {
      blur = blurs
      soft = if (blurs * dens < 0.5f) null else RenderEffect.createBlurEffect(blurs * dens, blurs * dens, Shader.TileMode.CLAMP)
    }
    val seen = RenderEffect.createRuntimeShaderEffect(glass.shader, "pic")
    node.setRenderEffect(soft?.let { RenderEffect.createChainEffect(seen, it) } ?: seen)
  }

  fun draw(canvas: Canvas, margin: Float) {
    if (!node.hasDisplayList()) return
    canvas.save()
    canvas.translate(-margin * dens, -margin * dens)
    canvas.drawRenderNode(node)
    canvas.restore()
  }
}

/**
 * Liquid Glass: figures, words, or a plate with round corners, made of glass that bends and takes the colours of what lies behind
 * it on the page (`behind`, a view's nativeID). It draws that view once more, so it moves along with a wallpaper that drifts.
 * Where the phone cannot (before Android 13, or in a picture of the page), plain light figures.
 */
@SuppressLint("ViewConstructor")
class LiquidGlassView(context: Context, appContext: AppContext) : ExpoView(context, appContext), ViewTreeObserver.OnPreDrawListener {
  var behind = ""
    set(value) { if (field != value) { field = value; under = null; stale() } }
  var parts: List<String> = emptyList()
    set(value) { if (field != value) { field = value; shapes = null } }
  /** What the figures say: when it changes one flows into the other; when only their size does, they are there at once. */
  var words = ""
  var pen = 0f
  var clarity = 0.5f
    set(value) { if (field != value) { field = value; stale() } }
  var colours: IntArray = IntArray(0)
    set(value) { field = value; stale() }
  var ends: FloatArray = FloatArray(0)
    set(value) { field = value; stale() }
  var plain = false
  /** A plate's corners; below 0 it is figures. */
  var round = -1f
    set(value) { if (field != value) { field = value; stale() } }
  var shade = 0f
    set(value) { if (field != value) { field = value; stale() } }
  /** From where to where several colours flow. */
  var top = 0f
  var tall = 0f
  /** No tilt, no flowing: with "Remove animations" and on Battery saver. */
  var still = false
    set(value) { if (field != value) { field = value; follow() } }

  private val dens = resources.displayMetrics.density
  private var pane: GlassPane? = null
  private var broken = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
  private var under: WeakReference<View>? = null
  private var shapes: List<GlassPart>? = null
  private var was: GlassField? = null
  private var now: GlassField? = null
  private var said = ""
  private var turn = 1f
  private var flows: ValueAnimator? = null
  private var sweeps: ValueAnimator? = null
  private var swept = 0f
  private var gives: ValueAnimator? = null
  private val touch = floatArrayOf(0f, 0f, 0f)
  private var asked = 0
  private var askedAt = 0L
  private var seen = false
  private var recorded = false
  private var placed = false
  private var lit = false
  private val way = Matrix()
  private val wayNow = FloatArray(9)
  private val wayWas = FloatArray(9)
  private var childrenWas = 0
  private val spot = Rect()
  private val told: () -> Unit = { stale() }

  init {
    setWillNotDraw(false)
    clipChildren = false
  }

  private val margin get() = if (round >= 0 || plain) 20f else 48f
  /** Clear is nearly sharp; from the middle on it is as soft as it gets. */
  private val blurs get() = if (round >= 0) 9f else if (plain) 14f else 1.3f + (9.5f - 1.3f) * (clarity * 2).coerceAtMost(1f)

  private fun stale() {
    lit = false
    invalidate()
  }

  // ---- The shape ----

  /** After every change from JavaScript, and with a new size. */
  fun ready() {
    if (round >= 0 || broken || width == 0 || height == 0 || parts.isEmpty()) return stale()
    val list = parts
    val wide = width / dens
    val high = height / dens
    val job = ++asked
    val time = android.os.SystemClock.uptimeMillis()
    // Being drawn out by a finger: a coarse one each time, and a fine one as it rests.
    val dragged = now != null && words == said && time - askedAt < 250
    askedAt = time
    GlassField.ready(list, wide, high, FINE)?.let { return take(it) }
    if (dragged) {
      make(list, wide, high, 1, job)
      postDelayed({ if (job == asked) make(list, wide, high, FINE, job) }, 220)
    } else {
      // A coarse one is there in a quarter of the time, and the fine one takes its place: the clock stood flat until then, or
      // on the minute before.
      make(list, wide, high, 1, job)
      make(list, wide, high, FINE, job)
    }
  }

  private fun make(list: List<String>, wide: Float, high: Float, dots: Int, job: Int) {
    val thick = pen
    maker.execute {
      if (job != asked) return@execute
      val made = runCatching { GlassField.make(list, wide, high, dots, thick) }.onFailure { Log.w("PhoneThemes", "glass: no shape (${it.javaClass.simpleName})") }.getOrNull() ?: return@execute
      main.post { if (job == asked) take(made) }
    }
  }

  private fun take(field: GlassField) {
    if (field === now) return
    if (words == said && flows?.isRunning == true) {
      // The fine one, while the figures still flow into the coarse one.
      now = field
      return stale()
    }
    val flow = now != null && words != said && !still && seen
    said = words
    flows?.cancel()
    was = if (flow) now else null
    now = field
    turn = if (flow) 0f else 1f
    if (flow) {
      flows = ValueAnimator.ofFloat(0f, 1f).apply {
        duration = 700
        interpolator = PathInterpolator(0.65f, 0f, 0.35f, 1f)
        addUpdateListener {
          turn = it.animatedValue as Float
          if (turn >= 1f) was = null
          stale()
        }
        start()
      }
    }
    stale()
  }

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    super.onSizeChanged(w, h, oldw, oldh)
    recorded = false
    ready()
  }

  // ---- The light ----

  private fun follow() {
    if (seen && !still && !broken && !plain) Lamp.follow(context, told) else Lamp.leave(told)
  }

  override fun onVisibilityAggregated(isVisible: Boolean) {
    super.onVisibilityAggregated(isVisible)
    if (isVisible == seen) return
    seen = isVisible
    follow()
    sweeps?.cancel()
    swept = 0f
    if (!isVisible) {
      flows?.end()
      gives?.cancel()
      touch[2] = 0f
      return
    }
    if (still || plain || broken) return
    // As the phone wakes the light runs once along the edges.
    sweeps = ValueAnimator.ofFloat(-1.9f, 0f).apply {
      duration = 1300
      interpolator = PathInterpolator(0.2f, 0f, 0.1f, 1f)
      addUpdateListener {
        swept = it.animatedValue as Float
        stale()
      }
      start()
    }
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    under = null
    recorded = false
    placed = false
    viewTreeObserver.addOnPreDrawListener(this)
    ready()
  }

  override fun onDetachedFromWindow() {
    viewTreeObserver.removeOnPreDrawListener(this)
    seen = false
    Lamp.leave(told)
    flows?.end()
    sweeps?.cancel()
    gives?.cancel()
    pane = null
    super.onDetachedFromWindow()
  }

  // ---- Under a finger ----

  @SuppressLint("ClickableViewAccessibility")
  override fun onTouchEvent(event: MotionEvent): Boolean {
    if (round >= 0 || plain || broken) return super.onTouchEvent(event)
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> give(event, 1f)
      MotionEvent.ACTION_MOVE -> {
        touch[0] = event.x / dens
        touch[1] = event.y / dens
        stale()
      }
      MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> give(event, 0f)
    }
    // JavaScript hears of every touch by itself, before it comes here. Without this the rest of the touch would not come.
    return true
  }

  private fun give(event: MotionEvent, to: Float) {
    if (to > 0) {
      touch[0] = event.x / dens
      touch[1] = event.y / dens
    }
    gives?.cancel()
    gives = ValueAnimator.ofFloat(touch[2], to).apply {
      duration = if (to > 0) 200 else 460
      interpolator = PathInterpolator(0.2f, 0.7f, 0.2f, 1f)
      addUpdateListener {
        touch[2] = it.animatedValue as Float
        stale()
      }
      start()
    }
  }

  // ---- Drawing ----

  private fun below(): View? {
    under?.get()?.let { if (it.isAttachedToWindow && it.rootView === rootView) return it }
    if (behind.isEmpty()) return null
    val found = runCatching { ReactFindViewUtil.findView(rootView, behind) }.getOrNull() ?: return null
    under = WeakReference(found)
    recorded = false
    placed = false
    invalidate()
    return found
  }

  /** Before each picture of the page: whether this lies elsewhere over what is behind it than in the one before. */
  override fun onPreDraw(): Boolean {
    if (broken || !seen || width == 0) return true
    val target = below() ?: return true
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || !getGlobalVisibleRect(spot)) return true
    way.reset()
    transformMatrixToGlobal(way)
    val back = Matrix()
    if (!way.invert(back)) return true
    way.reset()
    target.transformMatrixToGlobal(way)
    way.postConcat(back)
    way.getValues(wayNow)
    var children = 0
    if (target is ViewGroup) for (i in 0 until target.childCount) children = children * 31 + System.identityHashCode(target.getChildAt(i))
    // (Not by `recorded`: while the figures are still flat nothing is, and each picture asked for the next one without end.)
    if (placed && children == childrenWas && wayNow.indices.all { abs(wayNow[it] - wayWas[it]) < if (it == 2 || it == 5) 0.2f else 0.0005f }) return true
    wayNow.copyInto(wayWas)
    childrenWas = children
    placed = true
    recorded = false
    invalidate()
    return true
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    if (broken || !canvas.isHardwareAccelerated || Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || !placed || (round < 0 && now == null)) return simple(canvas)
    val target = below() ?: return simple(canvas)
    try {
      val glass = pane ?: GlassPane(dens).also { pane = it; recorded = false; lit = false }
      if (!recorded) {
        way.setValues(wayWas)
        glass.record(target, way, width, height, margin)
        recorded = true
      }
      if (!lit) {
        glass.light(GlassLook(was, now, turn, clarity, plain, round, shade, (if (still) Lamp.REST else Lamp.angle) + swept, touch, colours, ends, top, tall), width, height, margin, blurs)
        lit = true
      }
      glass.draw(canvas, margin)
    } catch (e: Throwable) {
      Log.w("PhoneThemes", "glass: plain figures (${e.javaClass.simpleName}: ${e.message?.take(200)})")
      broken = true
      simple(canvas)
    }
  }

  private fun simple(canvas: Canvas) {
    canvas.save()
    canvas.scale(dens, dens)
    if (round >= 0) {
      val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(if (shade > 0) 115 else 34, if (shade > 0) 12 else 255, if (shade > 0) 12 else 255, if (shade > 0) 20 else 255) }
      canvas.drawRoundRect(0f, 0f, width / dens, height / dens, round, round, paint)
    } else {
      val list = shapes ?: parts.mapNotNull { GlassField.part(it) }.also { shapes = it }
      val colour = colours.firstOrNull() ?: Color.WHITE
      val whole = Path()
      for (part in list) {
        val paint = GlassField.paint(part, Color.WHITE)
        // All pieces as one, or their overlaps would be seen.
        if (part.pen > 0) Path().also { paint.getFillPath(part.path, it); whole.op(it, Path.Op.UNION) } else whole.op(part.path, Path.Op.UNION)
      }
      canvas.drawPath(whole, android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(if (plain) 245 else 170, Color.red(colour), Color.green(colour), Color.blue(colour)) })
    }
    canvas.restore()
  }

  companion object {
    private const val FINE = 2
    private val maker = Executors.newSingleThreadExecutor { Thread(it, "liquid glass").apply { isDaemon = true; priority = Thread.NORM_PRIORITY } }
    private val main = Handler(Looper.getMainLooper())
  }
}
