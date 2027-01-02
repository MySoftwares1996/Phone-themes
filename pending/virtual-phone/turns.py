# Sideways swipes over the two centres, each from rest, with the centre's name (and the page of the controls) read from the picture. turns.py name
from t_ota2 import *
from t_fix import page
name=sys.argv[1]; b=Sheet(name,8)
home()
def at_(im): w=which(im); return w+(f' {page(im)}' if w=='controls' else '')
# From the notes to the first page of the controls, on to its second, and the same way back.
NEXT={('notes','right'):'notes',('notes','left'):'controls 1',('controls 1','left'):'controls 2',('controls 2','right'):'controls 1',('controls 1','right'):'notes'}
for side in ('notes','controls'):
    im=pull(side); at=at_(im); b.add(im,side+': '+at); ok(at.startswith(side),f'turns: pulled down, the {side} come ({at})')
    for a,z,way in ((60,320,'right'),(320,60,'left'),(320,60,'left'),(60,320,'right'),(60,320,'right')):
        want=NEXT.get((at,way),'?'); old=im; move(z,520,450,a,520); up(); time.sleep(.8); im=still(40,2.8,before=old if want!=at else None,start=20); w=at_(im); b.add(im,f'{way}: {w}'); ok(w==want,f'turns: {at} swiped {way} gives {w}'+('' if w==want else f', meant {want}')); at=w
    sh('input keyevent KEYCODE_BACK'); front('MainActivity'); still(20,2.5)
b.save()
