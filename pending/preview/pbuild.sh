export SC=/tmp/claude-0/s/258886717258/scratchpad; cd $SC/web
SMALL= ; for v in new cur; do D=$SC/nx; [ $v = cur ] && D=/home/user/Phone-themes; APP_DIR=$D SMALL=1 node buildp.mjs all.tsx $SC/soft/$v.js & done; wait
for v in new cur; do node -e '
const fs=require("fs"),f=process.argv[1];let s=fs.readFileSync(f,"utf8");const m=s.match(/([\w$]+)\.measureInWindow=([\w$]+)=>[\w$.]+\.measureInWindow\([\w$]+,[\w$]+\)/);if(!m)throw "measure";s=s.replace(m[0],`${m[1]}.measureInWindow=${m[2]}=>{const r=${m[1]}.getBoundingClientRect();${m[2]}(r.left,r.top,r.width,r.height)}`);fs.writeFileSync(f,s)' $SC/soft/$v.js; done
ls -la $SC/soft; ls $SC/soft/a | wc -l; du -sh $SC/soft/a
