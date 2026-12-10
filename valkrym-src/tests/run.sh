#!/bin/bash
# usage: run.sh <scenario-name> [extra smoke args]
D=/tmp/claude-0/s/548365307053/scratchpad/integ
n=$1; shift
cat $D/prelude.js $D/s$n.js > $D/out/s$n.full.js
node /home/user/valkrym-src/tools/smoke.cjs --seconds 1 --eval $D/out/s$n.full.js "$@" > $D/out/s$n.log 2>&1
echo "exit=$?" >> $D/out/s$n.log
node -e '
const t=require("fs").readFileSync(process.argv[1],"utf8");
const i=t.indexOf("[report]");
const pre=t.slice(0,i<0?t.length:i).split("\n").filter(l=>/console\.|pageerror|scenario error|smoke\]/.test(l)).slice(0,25).join("\n");
console.log(pre);
if(i>=0){ try{ const j=JSON.parse(t.slice(i+8, t.indexOf("\n[smoke] errors"))); const s=j.scenario; console.log(JSON.stringify(s,null,1).slice(0, +(process.env.MAXOUT||6000))); }catch(e){ console.log("parse fail", e.message, t.slice(i, i+3000)); } }
console.log(t.split("\n").filter(l=>/^\[smoke\] errors|^exit=/.test(l)).join(" "));
' $D/out/s$n.log
