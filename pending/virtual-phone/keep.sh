# keep.sh: copies the test tools into the project (pending/virtual-phone).
V=/home/user/Phone-themes/pending/virtual-phone; mkdir -p $V/report $V/eyes $V/pillbox/src/com/example/pillbox $V/web/shim $V/allw
for f in eyes.py vp.py pages.py every.py w1.py wall.py lib.py cc2.py lockt.py callt.py dark.py hist.py start.py recorder.py barpeek.py mended.py peek.py see.py clock.py st.sh run.sh queue.sh fit.sh forkof.sh kt.sh pt.py stress.py t_rec.py turns.py renew.py blurlog.py js.sh mk.sh on.sh allw.py allwfast.py allwsheet.py byhand.py unhost.py wsheet.py patient.sh start2.sh t_land.py t_grab.py t_copy.py kt2.sh t_side.py t_foot.py wake.py keep.sh goon.sh build.sh open_rows.py t_adv.py t_fix.py t_pill.py t_ota2.py t_new.py begin.sh frozen.sh both.sh lean.sh debug.py frames.sh who.sh weight.js t_dec.py pmx.py startm.py held.py t_phone.py two2.sh mon5.sh sync.sh; do [ -e $S/$f ] && cp $S/$f $V/$f; done
cp $S/eyes/Eyes.java $S/eyes/make.sh $V/eyes/; cp $S/pillbox/make.sh $S/pillbox/*.xml $V/pillbox/; (cd $S/pillbox/src && find . -name '*.java' | while read j; do mkdir -p $V/pillbox/src/$(dirname $j); cp $j $V/pillbox/src/$j; done)
# Small apps of the tests: a film on its side, the finger at the foot taken as ColorOS does it, a side bar with a recorder.
for d in films grab sidebar filler; do mkdir -p $V/$d; cp $S/$d/*.sh $S/$d/*.xml $S/$d/*.java $V/$d/ 2>/dev/null; for s in src stubs; do [ -d $S/$d/$s ] && (cd $S/$d && find $s -name '*.java' | while read j; do mkdir -p $V/$d/$(dirname $j); cp $j $V/$d/$j; done); done; done
for f in list.py make.py page.html cover.py pend.py; do cp $S/report/$f $V/report/; done
cp $S/allw/after.sh $V/allw/; cp $S/allw/index.sheet.tsx $V/allw/index.sheet.tsx.txt
for f in allw.sh allw.cjs allw.html words.cjs land.sh land.cjs package.json; do cp $S/web/$f $V/web/; done; for f in allw.tsx cases.ts buildp.mjs native.ts; do cp $S/web/$f $V/web/$f.txt; done; (cd $S/web/shim && for f in *; do [ -f $f ] && cp $f $V/web/shim/$f.txt; done)
for i in 1 2; do [ -e $S/q-$i.rest.txt ] && cp $S/q-$i.rest.txt $V/queue-$i.txt; done
P=/home/user/Phone-themes/pending/preview/bluetooth-battery; mkdir -p $P; cp $S/web/bt.html $S/web/bt.cjs $S/web/btsheet.cjs $P/
grep -rniE "${PRIVATE:-@gmail}" $V $P | head  # PRIVATE: names that must not get into the public project; du -sh $V $P; find $V $P -size +200k
