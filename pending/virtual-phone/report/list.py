# The whole list of tests in plain words. A row: (name, what was tried, how it is known).
# How: 'ok@HH:MM' = seen by me at that time (UTC); 'no' = cannot be tried on a virtual phone; otherwise the beginning of a line in the logs, 'log*/line' for certain logs only.
def pages(*l): return [(n,d,f'page {k}$' if not k.startswith('ok@') else k) for n,d,k in l]
def picks(where,*l): return [(n,where,k) for n,k in l]
AREAS=[
('Checks on the computer','laptop','#8E8E93',[
 ('697 automatic tests of the app’s code','All 697 pass','ok@14:50'),
 ('Type check of the whole code','No mistake','ok@13:40'),
 ('Code rules','No mistake, no warning','ok@13:41'),
 ('The Android part can be built','Built without a mistake','ok@13:47'),
 ('An air update can be made out of it','Made without a mistake','ok@13:50')]),
('First start and permissions','rocket','#F07A13',[
 ('First start on a fresh phone','The cards that help with the first steps come one after the other','ok@13:05'),
 ('Phone Themes becomes the home app','Android asks once; after that the home button opens it','ok@13:06'),
 ('Service for swipes and lock screen','The card opens the right page of Android; status bar and swipes work at once','ok@13:09'),
 ('Permission for the location','Asked by the Weather widget','ok@13:11'),
 ('Permission for the calendar','Asked by the Calendar widget','ok@13:12'),
 ('Permission for notifications and music','Asked by the Music widget','ok@13:13'),
 ('Battery without limits','The step in Phone check opens Android’s question','start/battery'),
 ('Lock screen switched on out of Phone check','The step opens the right page','start/lock screen'),
 ('Bank mode: switches the service off','For bank apps that will not open','Bank mode switches the service off'),('Bank mode off again: everything comes back','','and Android’s page brings it back')]),
('Every page of Settings opens, from top to foot','settings','#8E8E93',pages(
 ('Settings, first page','','Settings'),('Wallpaper','','ok@13:16'),('Themes','','ok@13:17'),('Movement and touch','','Movement and touch'),('Home screen','','Home screen'),
 ('Bottom icons','White signs could not be seen on the white page. Mended, to be looked at again','bottom'),('First icon: choosing the app','','ok@13:21'),
 ('App drawer','','Home screen>App drawer'),('Hidden apps','','ok@13:24'),('Recent apps','','ok@13:25'),('Work screen','','Home screen>Work screen'),('Widgets','','Widgets'),
 ('iPhone status bar','','iPhone status bar'),('Black pill','','iPhone status bar>Black pill'),('Apps in the pill','','iPhone status bar>Black pill>Apps'),
 ('Lock screen','','Lock screen'),('Lock screen: Notifications','','Lock screen>Notifications'),('Emergency card','','Lock screen>Emergency card'),
 ('Notification Center','','Notification Center'),('Hide message words','','Notification Center>Hide message words'),('Blocked apps','','Notification Center>Blocked apps'),
 ('Notification history','','Notification Center>Notification history'),('Reminders','','Notification Center>Reminders'),
 ('Control Center','','Control Center'),('Control Center: Buttons','','Control Center>Buttons'),('Phone calls','','Phone calls'),('Charging','','Charging'),
 ('Phone check','','Phone check'),('Save and restore','','Save and restore'),('About and updates','','About and updates'))),
('Every choice and switch in Settings','options','#0A84FF',
 picks('First page',('Light or dark','Light or dark'))+
 picks('Movement and touch',('Movement','Movement '),('Apps open','Apps open'),('Vibration','Vibration'),('Highest screen speed','switch Highest screen speed'))+
 picks('Home screen',('Icon shape','Icon shape'),('Icon size','Icon size'),('Icon colour','Icon colour'),('Font','Font'),('Search bar','switch Search bar'),('Double tap to lock','switch Double tap to lock'))+
 picks('App drawer',('Layout','Layout'),('Apps in a row','Apps in a row'),('Rows on one screen','Rows on one screen'),('Suggested apps','switch Suggested apps'),('App drawer','switch App drawer'))+
 picks('Work screen',('Work screen','switch Work screen'))+picks('Widgets',('Widget style','Widget style'),('Darkness','slide Darkness'))+
 picks('iPhone status bar',('Background','ok@13:34|Like the screen, Always black'),('Battery percentage','ok@13:35|Inside, Outside, Off'),('Battery size','ok@13:36|All sizes'),('Notification icons','Notification icons'),('Size','Size '),('Height','Height'),('Internet speed','switch Internet speed'),('Second SIM','switch Second SIM'))+
 picks('Black pill',('Show the pill','Show the pill'),('Length','Length'),('Light edge','Light edge'),('A tap opens','A tap opens'),('Music','switch Music '),('Phone calls','switch Phone calls'),('Timers and recordings','switch Timers and recordings'),('Downloads','switch Downloads'),('Directions','switch Directions'),('Food, cabs and scores','switch Food, cabs and scores'))+
 picks('Lock screen',('Darker at night','switch Darker at night'),('Night clock','switch Night clock'))+
 picks('Lock screen: Notifications',('Before unlocking','Before unlocking'),('Show them','Show them'),('Darker cards','switch Darker cards'),('Large album cover','switch Large album cover'),('Music player','switch Music player'))+
 picks('Notification Center',('Notification Center','switch Notification Center'),('In every app','switch In every app'),('Large clock','switch Large clock'),('Group by app','switch Group by app'))+
 picks('Control Center',('Blur behind it','Blur behind it'),('Frosted glass','slide Frosted glass'),('See-through','slide See-through'),('Volume keys','switch Volume keys'),('Control Center','switch Control Center'))+
 picks('Phone calls',('Built-in phone app','switch Built-in phone app'),('Ask before calling','switch Ask before calling'))+
 picks('Charging',('Charging animation','switch Charging animation'),('Remind me at 80%','switch Remind me at 80%'))),
('Home screen, dock and search','home','#1B9ED6',[
 ('Bottom icon 1: Phone','Opens at a tap','dock: Dialer'),('Bottom icon 2: Messages','Opens at a tap','dock: Messages'),('Bottom icon 3: Browser','Opens at a tap','dock: Browser'),('Bottom icon 4: Camera','Opens at a tap','dock: Camera'),
 ('Search finds an app','“cam” finds Camera','search finds an app'),('The first result opens','At a tap','the top hit opens'),('Search works out a sum','12*7 gives 84','a sum is worked out'),('Back leaves the search','','Back leaves the search'),
 ('Menu of an app has every row','Touch and hold','the menu has every row'),('Add to home screen','The icon is there','its icon stands on the home screen'),('Remove from home screen','The icon is gone','and goes again'),
 ('Rest this app','It is greyed out and says so','the app rests'),('Stop resting','','and is awake again'),('A group of your own','Made out of the app’s menu','a group of one’s own'),('App info','Opens Android’s page','App info opens'),
 ('Double tap to lock: switched on','','switched on'),('One tap alone does nothing','','one tap alone does nothing'),('Two taps lock the phone','','two taps: the phone is locked'),('Switched off, two taps do nothing','','switched off: two taps do nothing')]),
('Widgets','apps','#30B352',[(k,'Added out of the list',f'added {k}') for k in ('Clock','Photos','Notes','Weight tracker','App','World clock','Favourites','Recent calls','Countdown','Steps','Weather','Calendar','Music','Battery','Suggested apps')]+[
 ('Menu of a widget','Every row is there','the menu of a widget'),('Made larger and smaller','By its corner','corner pulled'),('Moved to another place','Under the finger','moved to another place'),('Taken away','','taken away, with Undo'),('Undo brings it back','','Undo puts it back'),
 ('Home screens change places','','a home screen changes its place'),('Cancel puts everything back','','Cancel puts all of it back'),
 ('Photos widget: three photos chosen','Out of a gallery app','three photos in the widget'),('Photos widget: swipe to the next photo','','swiped to the next one'),('Photos widget: take one photo out','','one taken out'),('Photos widget: the photo is on the home screen','','the widget shows a photo'),
 ('Apps with their own widgets are listed','','the apps with widgets are listed'),('Their widgets are shown with pictures','','the widgets of one app, with their pictures'),('A widget of another app on the home screen','','the widget of another app stands'),
 ('Home button: back to the first home screen','From the last one','Home leads to the first home screen: from'),('Home button while widgets are moved','Ends it and goes to the first home screen','Home leads to the first home screen: while'),('Home button right after Done','','Home leads to the first home screen: right'),
 ('Small weather widget: “Try again” is whole','','mend*/weather: ')]),
('App drawer, groups and hidden apps','albums','#5E5CE6',[
 ('All apps in one list, A to Z','','all apps in one list'),('An app opens out of the list','','an app opens out of the list'),('A group opens','','a group opens'),('A group gets a new name','','renamed'),
 ('An app is hidden','','Clock is hidden'),('Hidden folder is locked','The app itself is not shown','a locked box'),('It asks for the phone’s lock','','asks for the phone’s lock'),('It stays shut without the PIN','','not opened without it'),('It opens with the PIN','','opens with the PIN'),
 ('A hidden app opens out of it','','the hidden app opens'),('Search does not find a hidden app','','the search does not find it'),('Hidden folder can be switched off','','the switch Hidden folder is off'),('Off: no folder in the drawer','','off: no box at the end'),('App shown again','','back in the drawer')]),
('Wallpapers and your own photos','image','#AF52DE',[
 ('Every wallpaper can be chosen','Each one once','every wallpaper can be chosen'),('Home and lock screen each their own','','home and lock screen each their own'),
 ('Own photo: asks which gallery','Test gallery and Files','asks which gallery'),('Move and zoom fills the whole screen','','one*/the photo fills the whole screen'),('The finger moves the photo','','one*/a finger moves it'),('The button makes it larger','','the button makes it larger'),('Blur','','one*/blur'),('The photo is on the home screen','','the photo hangs'),
 ('Gallery closed without a choice','Nothing changes','closed without a choice'),('A broken photo','Nothing changes, no crash','a broken photo'),('Back out of move and zoom','Nothing changes','Back out of move and zoom'),('A photo for the home screen only','','a photo for the home screen alone'),
 ('Several wallpapers: three photos at once','','three photos at once'),('Several: add a wallpaper to them','','a wallpaper joins them'),('Several: take it out again','','and leaves again'),('Several: how often they change','','paces'),('Back to one wallpaper','','back to one'),
 ('Festival looks','','switch Festival looks'),('Also the phone’s wallpaper','','switch Also the phone'),
 ('All five themes','Original, Aurora, Sunset, Forest, Midnight','every theme'),('Save my things into a file','','saved into a file'),('Restore from the file','','restored from it')]),
('Black pill','ellipse','#48484A',[r for k,n in (('timer','Timer'),('play','Music'),('call','Phone call'),('load','Download'),('record','Recording'),('way','Directions'),('food','Food order')) for r in (
 (f'{n}: pill stays small by itself','Your wish of today',f'{k}: the pill stays small by itself'),(f'{n}: a tap opens the large one','',f'{k}: a tap opens the card'))]+[
 ('Screen recorder: pill stays small','','recorder: the pill stays small'),('Screen recorder: Pause','Really pauses the recording','recorder: Pause really'),('Screen recorder: Resume','','recorder: Resume really'),('Screen recorder: Stop','Stops and saves the film','recorder: Stop really'),('Screen recorder: pill is empty after it','','recorder: gone from the pill'),
 ('Large one in a call: the phone’s own bar stays away','Watched for 18 seconds','mend*/call: nothing of Android'),('Large one under a banner: the phone’s own bar stays away','Watched for 18 seconds','mend*/timer and a banner: nothing')]),
('Words of the status bar','battery-half','#8E8E93',[
 ('On the home screen','Time, network and battery can be read','mend*/bar: words on the home screen'),('On the light page “Widgets”','Black there and white after it, three times','mend*/bar: words are black'),('In Settings','','mend*/bar: words can be read on')]),
('Control Center','toggle','#0C8A8A',[
 ('Swipe down on the right opens it','','a swipe down on the right opens it')]+[(f'Button {n}','On and off again, stays open',f'button {k}') for n,k in (('Do not disturb','Do not disturb'),('Auto rotate','Auto rotate'),('Dark mode','Dark mode'),('Bluetooth','Bluetooth'),('Wi-Fi','Wi-Fi'),('Mobile data','Mobile data'),('Flight mode','Aeroplane mode'))]+[
 ('Volume keys of the phone','The theme’s glass bar comes','the volume keys show'),('Brightness','Changes under the finger','the finger on Brightness'),('Volume','Changes under the finger','and on Media volume')]+[(f'Button {n}',w,f'button {n}') for n,w in (('Calculator','This phone has none; the app says so'),('Camera','Opens at a tap'),('Torch','This phone has none; the app says so'))]+[(f'Button {n}','Opens at a tap',f'open*/button {n}') for n in ('Scan QR','Cast')]+[
 ('Screen record','Starts at a tap','button Screen record$'),('Screen record is lit while it records','','button Screen record is lit'),('A second tap ends the recording','','button Screen record ends it'),('Add a button and use it','','an added button is there'),('Editor: “−” takes out the right button','','mend*/“−” takes out the right button'),('Editor: “+” puts a button on','','“+” puts a button on'),('A missing app: the app says which one','','mend*/a missing app')]),
('Notification Center','notifications','#FF453A',[
 ('Swipe down on the left opens it','With what came in','a swipe down on the left opens it'),('A group shows all of them','','the group shows all of them'),('Swipe to the right clears one','','a swipe to the right clears one'),('Clear all','','Clear all clears them'),
 ('Hide message words','The words of the chosen app are hidden','its words are not shown'),('Block an app','Its notifications stay away','a blocked app stays away'),('Let it in again','','let in again'),
 ('Notification history keeps what came','','what came stands in the history'),('Codes are hidden in the history','','the code is hidden'),('Search in the history','','the search in it'),('History: keep for','','Keep for'),
 ('Rule: saved','','a rule is saved'),('Rule: deleted','','and deleted again'),('Reminder: saved','','a reminder is saved'),('Reminder: ticked as done','','ticked as done'),('Reminder: deleted','','and deleted')]),
('Lock screen','lock-closed','#5E5CE6',[
 ('Lock screen switched on','','the lock screen is switched on'),('Waking the phone shows it','','waking shows the theme’s lock screen'),('Notifications stand on it','','what came stands on it'),('Swipe up opens the phone','','a swipe up opens the phone'),
 ('Over an open app, with a PIN','','the theme’s lock screen over an app'),('A wrong PIN does not open','','a wrong PIN does not open it'),('The right PIN goes back to the app','','the right PIN goes back to the app'),
 ('Off for 0.2 seconds, then on','Android’s own lock screen must not show','off for 0.2 s'),('Off for 0.9 seconds, then on','The same','off for 0.9 s'),('Off for 2.5 seconds, then on','The same','off for 2.5 s'),('Off for 7 seconds, then on','The same','off for 7 s'),
 ('Music on the lock screen','','what plays stands on it'),('Music: Pause','','Pause works there'),('Music: Next','','Next works there'),('Emergency card','','the lock screen has it'),
 ('Editor: clock','Every style, colour, place and date','the clock: every style'),('Editor: wallpaper','','its wallpaper'),('Editor: widgets','','its widgets'),('Editor: the two buttons','','its two buttons'),('Editor: Cancel puts everything back','','two*/Cancel puts all of it back'),('A second lock screen','','a new one is offered'),
 ('Own photo on the lock screen','Out of a gallery app','the lock editor asks which gallery'),('Move and zoom there too','','two*/the photo fills the whole screen there too'),('The photo is behind the clock','','the lock screen with the photo')]),
('Phone and calls','call','#30B352',[
 (f'Phone app: {t}','',f'tab {t}') for t in ('Favourites','Recents','Contacts','Keypad')]+[
 ('A new contact','Saved and listed','a new contact is saved'),('A call comes in and is answered','The call screen stays open','accepted: the call screen'),('Keypad during a call','','its keypad'),('Back to the call out of the pill','','its card leads back to the call'),('End','','End ends it'),
 ('Decline','','Decline ends the ringing'),('A call over the lock screen','','over the lock screen'),('Answered while locked','','answered while locked'),('After it the lock screen is there again','','after it the theme'),
 ('Missed call','One notification only','a missed call stands there'),('Calling a number','','a call goes out'),('The calls stand in Recents','','the calls stand in Recents'),
 ('Alarm rings: its card opens by itself','','a ringing alarm opens its card'),('Alarm in the Notification Center','','and stands in the Notification Center')]),
('Recent apps and movements','swap-horizontal','#FF3D77',[
 ('Recent apps from the home screen','Swipe up and hold: only the theme’s list','rec*/swipe up and hold opens the list'),('A second time, at once','','rec*/a second one, straight after'),
 ('Recent apps out of an app','The theme’s list, not the phone’s own','rec*/over another app'),('A card opens its app','','rec*/a card opens its app'),
 ('Card swiped up: the app is closed','','rec*/thrown up: closed'),('Card pulled down: the app is locked','','rec*/pulled down: locked'),('A locked app is not closed by mistake','','rec*/a locked one is not closed'),
 ('Close all','','rec*/Close all: home again'),('Close all leaves the locked apps','','rec*/Close all leaves the locked one'),
 ('Menu of a card: hide its content','','rec*/Hide content'),('Menu of a card: App info','','rec*/App info opens'),('Menu of a card: Manage','','rec*/Manage opens the page'),('Two apps at once (Split View)','','rec*/Split View'),
 ('Back leaves the list','','rec*/Back: home again'),('Home leaves the list','','rec*/Home: home again'),('A tap beside the cards leaves it','','rec*/beside: home again'),
 ('Search opens and closes','Everything is as before after it','rec*/Search closes'),('Menu of an app opens and closes','The same','rec*/app menu closes'),('Settings opens and closes','No blue or empty screen on the way home','rec*/Settings closes'),('A group opens and closes','The same','rec*/group closes'),
 ('An app opens out of its icon','','rec*/phone app opens'),('An app opens out of the App Library','','rec*/an app opens out of'),
 ('Notification Center: comes in one piece','Bar and page move together','rec*/notes: the bar is one'),('Control Center: comes in one piece','Bar and page move together','rec*/controls: the bar is one')]),
('Dark look, large letters, restart','moon','#48484A',[
 ('Every page of Settings in dark','','every page of Settings is dark'),('Home, drawer and centres in dark','','the other screens in the dark'),('Android’s largest letters','Nothing cut off','large letters'),
 ('Restart: the service is still on','','the access is still on'),('Restart: status bar comes by itself','','the status bar is there again'),('Restart: settings and widgets as before','','all settings and widgets as before'),('Restart: lock screen works','','the lock screen too')]),
('Random use and crashes','shuffle','#E8A200',[
 ('Random taps and swipes on phone 1','','one*/random'),('Random taps and swipes on phone 2','','two*/random'),('No crash in all tests','','crashfree')]),
]
CANNOT=[
 ('OPPO’s own recent apps','Whether they ever show before the theme’s'),
 ('OPPO’s own lock screen','Whether it ever shows for a moment'),
 ('OPPO’s screen recorder','Its Pause and Stop out of the pill'),
 ('Your own gallery apps','How many photos they give at once'),
 ('Name of your Wi-Fi and battery of a Bluetooth device','The virtual phone has no real ones'),
 ('Real weather','Its service can’t be reached from here'),
 ('How smooth it feels','The virtual phone is much slower than yours')]
# Rows whose state I set by hand: name -> (state, words). States: ok mended again todo.
HAND={
 'Bottom icons':('mended','White signs could not be seen; mended and seen again on the new version'),
 'Apps in the pill':('again','My test looked for the wrong name; to be tried again'),
 'Darker cards':('again','Switched on; the tap to switch off was not taken once. To be tried several times'),
 'Button Scan QR':('again','To be tried again with one phone alone: two at once are too slow for it'),
 'Button Cast':('again','To be tried again with one phone alone: two at once are too slow for it'),
 'Button Dark mode':('again','To be tried again with one phone alone: two at once are too slow for it'),
 'Screen record':('again','To be tried again with one phone alone: two at once are too slow for it'),
 'Editor: “−” takes out the right button':('again','A finger hits the right one. For blind people the place was told wrongly; mended, to be tried again'),
}
FOUND=[
 ('Bottom icons in Settings','White signs on a white page could not be seen. They have a grey round ground now.','mended and seen again'),
 ('Widgets','A widget stayed a little too large after its corner was pulled.','mended and tried again: it lands at its right size'),
 ('Sliders in the Control Center','After a finger left a slider sideways, notifications could not be swiped away until the page was closed.','mended, to be looked at again'),
 ('Page “Widgets”','Time, network and battery were white on white. After the first repair it still came back now and then on a busy phone; mended a second time.','mended, to be looked at again'),
 ('Black pill, large card during a call','The phone’s own status bar looked out above it.','mended and tried again: nothing to be seen for 18 seconds'),
 ('Small weather widget','Its button “Try again” was cut off while widgets are moved.','mended and seen again'),
 ('Small world clock on a very full home screen','City names were cut: “New…”, “Lon…”. It now shows as many cities as have room for their names.','mended, to be looked at again'),
 ('Music widget on a full home screen','The play button was cut off at the bottom. It stands beside the words there now.','mended, to be looked at again'),
 ('Widgets of other apps','While Android asks its question, the button “Add widget” was white and empty.','mended'),
 ('Editor of the Control Center','For blind people, who hear the names read out, “−” was told at the place of the button beside it.','mended and tried again: it takes out the right one'),
]
