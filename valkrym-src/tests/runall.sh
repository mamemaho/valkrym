#!/bin/bash
# re-runs every scenario against the current build; one summary line per scenario in out/all.txt
D=/tmp/claude-0/s/548365307053/scratchpad/integ
cd $D
ALL=${ALL:-out/all.txt}; : > $ALL
one() {
  n=$1
  MAXOUT=1 ./run.sh $n > out/$n.txt 2>&1
  node -e '
    const t=require("fs").readFileSync(process.argv[1],"utf8"); const i=t.indexOf("[report]"); let line="s"+process.argv[2]+": ";
    try { const j=JSON.parse(t.slice(i+8, t.indexOf("\n[smoke] errors"))); const s=j.scenario; line+= (s.pass?"PASS ":"FAIL ")+(s.total-s.failed.length)+"/"+s.total+" loopErrors="+s.loopErrors.length+" menuOpen="+s.menuOpen+" paused="+s.paused+(s.failed.length?" failed="+JSON.stringify(s.failed).slice(0,600):"")+(s.info&&s.info.shots?" shots="+JSON.stringify(s.info.shots):""); } catch(e) { line+="NO REPORT "+(t.match(/\[scenario error\].*/)||[""])[0].slice(0,300); }
    line+=" | "+(t.match(/\[smoke\] errors=\d+ warnings=\d+/)||["?"])[0]+" "+(t.match(/exit=\d+/)||["?"])[0];
    console.log(line);' out/s$n.log $n >> $ALL
}
for n in "$@"; do
  if [ "$n" = "smoke" ]; then node /home/user/valkrym-src/tools/smoke.cjs --seconds 3 > out/smoke.log 2>&1; echo "smoke exit=$? $(grep -E "^.smoke. errors" out/smoke.log)" >> $ALL; continue; fi
  if [ "$n" = "7" ]; then cp s7.body.js s7.js; cat s7common.js s7.body.js > s7.js; one 7; cp s7.body.js s7.js
  elif [ "$n" = "reload" ]; then node reload.cjs > out/reload.log 2>&1; echo "reload exit=$? $(tail -c 400 out/reload.log | tr '\n' ' ')" >> $ALL
  else one $n; fi
done
echo "ALLDONE" >> $ALL
