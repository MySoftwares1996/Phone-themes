# Each of the four sideways swipes over the centres, each from rest, with the centre's name read from the picture. turns.py name
from t_ota2 import *
name=sys.argv[1]; b=Sheet(name,8)
home(); 
for side in ('notes','controls'):
    im=pull(side); b.add(im,side+': '+which(im)); at=which(im); print('pulled',side,at,flush=True)
    for a,z,way in ((60,320,'right'),(320,60,'left'),(320,60,'left'),(60,320,'right'),(60,320,'right')):
        want={'right':'notes','left':'controls'}[way]; move(z,520,450,a,520); up(); time.sleep(.8); im=still(30,2.8); w=which(im); b.add(im,f'{way}: {w}'); ok(w==want,f'{at} swiped {way} gives {w}'); at=w
    sh('input keyevent KEYCODE_BACK'); front('MainActivity'); still(20,2.5)
b.save()
