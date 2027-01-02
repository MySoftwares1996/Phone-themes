"""handover.py: the state of all tests out of this session's logs into the project: testing/checks.json, which testing/status.py turns into STATUS.md and CONTINUE.md.
Every open test gets the command that runs it and, in plain words, what was seen last time. Nothing of the logs themselves goes in."""
import json, sys
src=open('make.py').read().split("count=dict(")[0]; exec(src)
REPO='/home/user/Phone-themes/testing/checks.json'
# name of an open test: its command, what was seen last time and what to know
OPEN={
 'Out of the pill again after the swipe':('t_phone.py flight','Last time the call went into the pill, but after the swipe the second tap left the home screen in front. Mended since (the call page has a task of its own, in the APK of 1 Jan, 9:26 pm); not run with it yet. Also look: after "Close" there is what was there before the call'),
 'Slider from Clear to Tinted':('t_new.py edit2','The knob did not move in the test. The test now pulls at the knob itself: a tap does nothing there, by intention. Also look: the words of the status bar stay white over the dark editor (mended in the APK of 1 Jan, 9:26 pm)'),
 'Lock screen switched on out of Phone check':('start.py lockcheck','Never run'),
 'Bank mode: switches the service off':('start.py bank','Never run. Needs the phone for itself: it switches the service off and on'),
 'Bank mode off again: everything comes back':('start.py bank','Never run'),
 'Rows on one screen':('start.py list','Never run'),
 'Darkness':('every.py y','Last time 46 % → 73 % → 66 %: on the slow phone the way back stopped short of 46 %'),
 'Frosted glass':('every.py y','The test found no number beside the slider. It looks for it in another way since'),
 'See-through':('every.py y','As above'),
 'Bottom icon 1: Phone':('lib.py dock','The slow phone took the tap for a touch and hold: the app’s menu came. Changed since'),
 'Bottom icon 2: Messages':('lib.py dock','As above'),
 'Bottom icon 3: Browser':('lib.py dock','As above'),
 'The first result opens':('lib.py search','Nothing had opened when the test looked'),
 'Remove from home screen':('lib.py menu','Never run'),
 'Rest this app':('lib.py menu','Never run'),
 'Stop resting':('lib.py menu','Never run'),
 'A group of your own':('lib.py menu groups','Never run'),
 'Two taps lock the phone':('lib.py twice','Did not lock, not known why: the two taps may have come too far apart on the slow phone. Needs Android’s own lock on: `locksettings set-disabled false`'),
 'Menu of a widget':('w1.py edit','The menu was not open yet when the test looked'),
 'Home screens change places':('w1.py edit','Never run'),
 'Photos widget: three photos chosen':('w1.py photos unhost','"Adding your photos…" was still there when the test looked. It waits 110 s now. Needs the two galleries of `pillbox/`'),
 'Photos widget: swipe to the next photo':('w1.py photos unhost','As above'),
 'All apps in one list, A to Z':('start.py list','Never run'),
 'An app opens out of the list':('start.py list','Never run'),
 'A group opens':('lib.py groups','Never run'),
 'A group gets a new name':('lib.py groups','Never run'),
 'Every wallpaper can be chosen':('wall.py pictures','20 of 20 could be chosen; the test counted a switch below them as a picture. Changed since'),
 'Recorder that hides in the side bar, like OPPO’s: found and stopped':('t_side.py setup start record centre_stop clean','Never run as a whole. `sidebar/` stands in for the recorder of a phone with ColorOS'),
 'The same: Pause and Resume':('t_side.py setup start record centre_stop clean','As above'),
 'The same: stopped by the button in the Control Center':('t_side.py setup start record centre_stop clean','As above'),
 'Button Dark mode':('cc2.py mine','Pressed, but the phone did not change within 43 s. The test waits longer now. One phone alone'),
 'Button Bluetooth':('cc2.py mine','The virtual phone has no such switch: `tiles/` brings one. Not run with it yet. One phone alone'),
 'Button Wi-Fi':('cc2.py mine','On and off worked, but on the first way the page needed 64 s. Mended since (a question that a switch asks stays; a switch that never answers says so). One phone alone'),
 'Button Mobile data':('cc2.py mine','The virtual phone has no such switch: `tiles/` brings one. Not run with it yet. One phone alone'),
 'Volume keys of the phone':('cc2.py volume','The theme’s bar comes, but Android pressed the key again and again by itself and the sound ran down to nothing. Mended since (`VolumeKeys`, in the APK of 1 Jan, 9:26 pm); not run with it yet'),
 'Button Scan QR':('cc2.py scan','Google’s scanner does not answer on this phone. The camera opens then (mended 1 Jan); this phone needs an app that says it is a camera (the script sees to it)'),
 'Screen record':('cc2.py record','"Start recording?" was closed again by the theme. Mended since (`QuickTap`, in the APK of 1 Jan, 9:26 pm); not run with it yet'),
 'Screen record is lit while it records':('cc2.py record','As above'),
 'A second tap ends the recording':('cc2.py record','Never run'),
 'Add a button and use it':('cc2.py edit','Never run'),
 'Two apps at once (Split View)':('t_rec.py setup split','Android opened the second app as a whole. Mended since: the home screen asks for it now (`AppWindows.asked`, in the APK of 1 Jan, 9:26 pm); not run with it yet'),
 'An app opens out of its icon':('t_rec.py opening centres','Never run on the newest version (passed on 30 Dec)'),
 'An app opens out of the App Library':('t_rec.py opening centres','Never run on the newest version'),
 'Notification Center: comes in one piece':('t_rec.py opening centres','Never run on the newest version (passed on 30 Dec)'),
 'Control Center: comes in one piece':('t_rec.py opening centres','Never run on the newest version (passed on 30 Dec)'),
 'An app whose film shrinks all the same is remembered':('t_land.py hint pause forget','Never run. `films/` is the app with the film'),
 'A film that only stops':('t_land.py hint pause forget','Never run'),
 'Random taps and swipes on phone 1':('stress.py 11 15','Never run on the newest version. 15 minutes'),
 'Random taps and swipes on phone 2':('stress.py 22 15','Never run on the newest version. 15 minutes; on the same phone if there is only one'),
 'No crash in all tests':('all of them','Passed when every script above ended with "crashes 0". Last of all'),
 'Auto brightness: dark room, day, sun, night':('t_dec.py swipe light','Never run. The script tells the virtual phone how light it is'),
 'Swipe right clears one notification of the small list':('t_dec.py swipe light','Never run'),
 'Both copies of one app side by side':('t_copy.py lean copy both clean','Never passed: the phone was too slow for two copies. Split View has to work first. `clean` takes the second account away again'),
}
# Points beside the 457: seen while testing, mended, not looked at again.
EXTRA=[
 ('The black pill answers over the recent apps','t_phone.py overlist','A tap on it closed the list. Mended since (`RecentApps.beside`, in the APK of 1 Jan, 9:26 pm)'),
 ('Wallpaper page: the heading "Lock and home screen" and the blur','wall.py mended','The heading lay half under the switch, "Blur on home screen" showed a black page for a moment. Mended since'),
 ('A long list of choices says that it goes on','every.py r','Mended since (`choice.tsx`): the list ends in the middle of an answer and the one in use is in view'),
 ('Switch "Fill the empty space"','every.py r','The test had looked on the wrong page: it is on iPhone status bar > Empty space'),
 ('Widgets on very full home screens: small world clock, Music','small.py','Cut names and a cut button, mended since'),
 ('Largest letters','dark.py large','One more look at the newest version'),
]
# The open tests in the owner's own list: its headings, in its order.
AREA={'M':'Control Center','Q':'Recent apps and movements','G':'Home screen and search','H':'Widgets','I':'App drawer and groups','J':'Wallpapers','D':'First start and Bank mode','K':'Recorder like OPPO’s','S':'Films on their side','V':'From 31 December','U':'Random use'}
AREAS_=['Calls','Control Center','Recent apps and movements','Home screen and search','Widgets','App drawer and groups','Settings','Wallpapers','First start and Bank mode','Recorder like OPPO’s','Films on their side','From 31 December','Random use','Beside the list']
GROUPS=[]; open_=[]
for g,(title,_,_,rows) in enumerate(AREAS):
    key=chr(65+g); checks=[]
    for i,(name,what,how) in enumerate(rows,1):
        st,words,at,_n=state(name,what,how); c={'id':f'{key}{i}','what':name,'how':'','state':{'ok':'pass','mended':'pass','again':'fixed','todo':'wait'}[st]}
        if c['state']=='pass': c['at']=at
        else:
            c['how'],c['note']=OPEN[name]; open_.append(name)
            c['area']=AREA.get(key) or ('Calls' if name.startswith('Out of the pill') else 'Settings')
            c['line']=re.sub(r'^[\w-]+\*?/','',how).rstrip('$') if name!='No crash in all tests' else ''
        checks.append(c)
    GROUPS.append({'key':key,'name':title.replace('’','’'),'checks':checks})
GROUPS.append({'key':'Z','name':'Beside the list: seen while testing, mended, to be looked at once more','checks':[{'id':f'Z{i}','what':a,'how':b,'state':'fixed','note':c,'area':'Beside the list'} for i,(a,b,c) in enumerate(EXTRA,1)]})
left=[n for n in OPEN if n not in open_]; print('open',len(open_),'described but not open:',left)
HEAD={
 'now':'Nothing is running. On 2 January the owner had all open tests put here, to go on with them from another account',
 'areas':AREAS_,
 'build':'the code of this branch as it stands; the test version of the session before is gone with it: build your own (PLAN.md, "Begin")',
 'next':['Set up the virtual phone and build the test version: testing/PLAN.md, "Begin".',
  'First what was mended on 1 January and no phone has seen yet: calls (`t_phone.py flight`, `t_phone.py overlist`), Split View (`t_rec.py setup split`), Control Center (`cc2.py mine`, `scan`, `record`, `volume`, with nothing running beside them), the clock’s editor (`t_new.py edit2`).',
  'Then the other open tests, in the order of `pending/virtual-phone/queue-1.txt` and `queue-2.txt`.',
  'Random use last (`stress.py`). Then tell the owner the result with the list, and ask before an air update or an APK if something was repaired.'],
 'apk':'newest APK: 1 January, 9:26 pm, https://github.com/MySoftwares1996/Phone-themes/actions/runs/53160908804/artifacts/18410821204 (not known whether the owner has installed it). Newest air update: 2 January, 8:37 am, for that APK only'}
json.dump({**HEAD,'groups':GROUPS},open(sys.argv[1] if len(sys.argv)>1 else S+'/report/checks.json','w'),indent=1,ensure_ascii=False)
