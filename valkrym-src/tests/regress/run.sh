#!/bin/bash
# usage: run.sh <name>   — regression scenario r<name>.js (prelude + rcommon + body) against the built index.html
D=/tmp/claude-0/s/548365307053/scratchpad/integ/regress
n=$1; shift
sed "s#/tmp/claude-0/s/548365307053/scratchpad/integ/shots/#$D/shots/#" /tmp/claude-0/s/548365307053/scratchpad/integ/prelude.js > $D/out/prelude.js
cat $D/out/prelude.js $D/rcommon.js $D/r$n.js > $D/out/r$n.full.js
node /home/user/valkrym-src/tools/smoke.cjs --seconds 1 --eval $D/out/r$n.full.js "$@" > $D/out/r$n.log 2>&1
echo "exit=$?" >> $D/out/r$n.log
node -e '
const t=require("fs").readFileSync(process.argv[1],"utf8");
const i=t.indexOf("[report]");
const pre=t.slice(0,i<0?t.length:i).split("\n").filter(l=>/console\.|pageerror|scenario error|smoke\]/.test(l)).slice(0,25).join("\n");
console.log(pre);
if(i>=0){ try{ const j=JSON.parse(t.slice(i+8, t.indexOf("\n[smoke] errors"))); const s=j.scenario; console.log("r"+process.argv[2]+": "+(s.pass?"PASS ":"FAIL ")+(s.total-s.failed.length)+"/"+s.total+" loopErrors="+s.loopErrors.length+" menuOpen="+s.menuOpen+" paused="+s.paused); console.log(JSON.stringify({failed:s.failed, info:s.info},null,1).slice(0, +(process.env.MAXOUT||7000))); }catch(e){ console.log("parse fail", e.message, t.slice(i, i+3000)); } }
console.log(t.split("\n").filter(l=>/^\[smoke\] errors|^exit=/.test(l)).join(" "));
' $D/out/r$n.log $n
