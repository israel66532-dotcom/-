#!/bin/bash
# make.sh previz|final <built game folder> <work folder> [outfile]   (the game must be built first: node build.mjs, or dev/build-to.sh <folder>)
# Everything is resumable: started again it goes on with the first missing picture. SLOT="slot.sh" runs every browser through a queue;
# BUDGET=seconds splits the drawing into turns, so that others get the queue in between. ONLY="dome1,inter" draws just these shots.
set -e; cd "$(dirname "$0")"; MODE=$1 DIST=$2 DIR=$3; mkdir -p "$DIR/cut"
if [ "$MODE" = final ]; then W=${W:-1920} Q=${Q:-ultra} X=""; OUT=${4:-../../assets/film/opening.webm}; else W=${W:-640} Q=${Q:-low} X=--draft; OUT=${4:-$DIR/previz.webm}; fi
[ -s "$DIR/cut/goliath.mp3" ] || { echo "put goliath.mp3 into $DIR/cut (address: public/CREDITS.txt, Opening film)"; exit 1; }
[ -s "$DIR/cut/music.f32" ] || nice -n 15 $SLOT node music.cjs "$DIR/cut"
[ -s "$DIR/cut/cards/$W" ] || { nice -n 15 $SLOT node cards.cjs "$DIR/cut/cards" $W; echo ok > "$DIR/cut/cards/$W"; }
while :; do set +e; nice -n 15 $SLOT node render.cjs --shot "${ONLY:-all}" --dist "$DIST" --out "$DIR" --w $W --q $Q --budget ${BUDGET:-1500}; r=$?; set -e; [ $r = 0 ] && break; [ $r = 3 ] || { FAILS=$((FAILS + 1)); [ $FAILS -gt 6 ] && exit 1; }; sleep 3; done
nice -n 15 python3 cut.py "$DIR" "$OUT" --width $W $X
