cd /tmp/claude-0/s/259554362446/scratchpad/audit
python3 -I tools/search.py tools/q2.txt > log/q2.log 2>&1
python3 -I tools/fetch.py tools/l1.txt > log/l1.log 2>&1
