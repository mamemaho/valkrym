#!/bin/bash
# Complete release pass, one browser at a time: build, smoke + integration suite, regression scenarios, UI regressions, gate, final shots.
D=/tmp/claude-0/s/548365307053/scratchpad/integ
R=$D/regress
S=$R/out/summary.txt
: > $S
node /home/user/valkrym-src/build.mjs >> $S 2>&1
cd $D
ALL=out/all-release-final.txt ./runall.sh smoke 1 2 3 4a 4b 5 6 7 8 9 10 reload > out/runall-release-final.log 2>&1
cat out/all-release-final.txt >> $S
cd $R
for n in 11 12 13 14 15 16; do MAXOUT=1 ./run.sh $n > out/r$n.txt 2>&1; echo "$(grep -E '^r[0-9]+: ' out/r$n.txt) | $(grep -E '^\[smoke\] errors' out/r$n.txt)" >> $S; done
for u in ru1-start ru2-mute rbanner; do node $u.cjs > out/$u.log 2>&1; echo "$u exit=$? $(node -e 'const t=require("fs").readFileSync(process.argv[1],"utf8"); try{const j=JSON.parse(t.slice(t.indexOf("{")));console.log((j.pass?"PASS ":"FAIL ")+(j.total-j.failed.length)+"/"+j.total+" "+JSON.stringify(j.failed).slice(0,400))}catch(e){console.log("NO REPORT "+t.slice(0,300))}' out/$u.log)" >> $S; done
node gate.cjs > out/gate.log 2>&1; echo "gate exit=$? $(node -e 'const t=require("fs").readFileSync(process.argv[1],"utf8"); try{const j=JSON.parse(t.slice(t.indexOf("{")));console.log((j.pass?"PASS ":"FAIL ")+(j.total-j.failed.length)+"/"+j.total+" "+JSON.stringify(j.failed).slice(0,600)+" deaths="+j.run.deaths+" errors="+j.errors.length+" warnings="+j.warnings.length)}catch(e){console.log("NO REPORT "+t.slice(0,300))}' out/gate.log)" >> $S
MAXOUT=2500 ./run.sh final > out/rfinal.txt 2>&1; echo "$(grep -E '^rfinal: ' out/rfinal.txt) | $(grep -E '^\[smoke\] errors' out/rfinal.txt)" >> $S
echo ALLDONE >> $S
