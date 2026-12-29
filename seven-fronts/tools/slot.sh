#!/bin/bash
# usage: slot.sh <command...>   runs the command in one of 3 shared browser slots, waits for a free one
D=/tmp/claude-0/s/259554362446/scratchpad/.slots; mkdir -p $D
while :; do for i in 1 2 3; do exec 9>$D/$i; if flock -n 9; then "$@" 9>&-; exit $?; fi; exec 9>&-; done; sleep 1; done
