# The battery's number inside at low charges, then as it was: numb.py charges…
from t_fix import *
val=lambda: re.search(r'percent&quot;:&quot;(\w+)',sh("cat /data/data/com.phonethemes.launcher/shared_prefs/launcher_kit.xml")).group(1)
s=Sheet('numb',4); goto(618); im=tap(180,217,True); s.add(im,'the choices')
for y in (663,607,650,620):
    im=tap(180,y,True); print('tapped',y,val(),flush=True)
    if val()=='in': break
    if val()!='off': break
s.add(im,val()); s.save()
