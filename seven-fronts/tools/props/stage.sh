#!/bin/bash
# asset build -> staging tree of the model harness (models2/): parts.bin, layer pictures, generated data module
set -e
B=/tmp/claude-0/s/259554362446/scratchpad/bext; M=/tmp/claude-0/s/259554362446/scratchpad/models2
cd $B && node tools/build.mjs "$@" | tail -${TAIL:-12}
mkdir -p $M/assets/buildings
rm -f $M/assets/buildings/*.webp $M/assets/buildings/*.bin
cp $B/dist/parts.bin $B/dist/*.webp $M/assets/buildings/
cp $B/dist/models-bext-data.js $M/src/models-bext-data.js
cp $B/dist/index.json $M/assets/index.json
du -sh $M/assets/buildings | cut -f1
