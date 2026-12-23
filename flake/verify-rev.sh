cd /home/user/dojo-deckbuilder; S=/tmp/claude-0/s/502804000061/scratchpad
git stash -q -u && npm run build > $S/rb1.log 2>&1; rm -rf $S/rev-base && cp -r dist $S/rev-base; git stash pop -q; git status --short | wc -l
npm run build > $S/rb2.log 2>&1; tail -1 $S/rb2.log; rm -rf $S/rev-head && cp -r dist $S/rev-head
timeout 590 npm test > $S/test-rev.log 2>&1; grep -E "^# (pass|fail)" $S/test-rev.log; grep "^not ok" $S/test-rev.log | grep -v TODO
npm run health 2>&1 | tail -1
rm -rf shots/gb shots/ga shots/ga-diff shots/rb shots/ra shots/ra-diff
for side in rb:rev-base ra:rev-head; do o=${side%%:*}; d=${side#*:}; npm run shots -- --routes play --save both --full-page --dist $S/$d --launch $S/duel-launch.json --out shots/$o > $S/s-$o.log 2>&1; done
npm run shots:compare -- shots/rb shots/ra 2>&1 | tail -6
for p in phone desktop; do timeout 590 node scripts/measure/battle-perf.mjs --ab $S/rev-base,$S/rev-head --profile $p --out $S/ab-rev-$p.json 2>&1 | grep interleaved; done
(node $S/serve.mjs $S/rev-head > $S/serve-r.url 2>&1 &); sleep 3; URL=$(cat $S/serve-r.url)
timeout 590 node scripts/check/mat-stand.mjs --base $URL 2>&1 | tail -1
timeout 1500 node scripts/check/idle-hand.mjs --base $URL 2>&1 | tail -1
pkill -f serve.mjs
cd $S/probe; timeout 300 node play-probe.mjs $S/rev-head 1440x900 hand light y; timeout 300 node play-probe.mjs $S/rev-head 390x844 auto dark y
echo ALLDONE
