# spec.sh out.png file... : stacked labelled spectrograms (full length)
S=/tmp/claude-0/s/259554362446/scratchpad/sound; out=$1; shift; mkdir -p $S/spec; i=0; args=(); fl=""
for f in "$@"; do d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f"); n=$(basename "$f" | cut -c1-24 | tr -d ":'")
args+=(-i "$f"); fl+="[$i:a]aresample=24000,aformat=channel_layouts=mono,showspectrumpic=s=900x110:legend=0:scale=log:fscale=lin:drange=80[s$i];[$i:a]aformat=channel_layouts=mono,showwavespic=s=900x50:colors=white[w$i];[s$i][w$i]vstack,drawtext=text='$n ${d%.*}.$(echo $d|cut -d. -f2|cut -c1)s':x=4:y=2:fontsize=16:fontcolor=yellow:box=1:boxcolor=black[v$i];"; i=$((i+1)); done
l=""; for((j=0;j<i;j++)); do l+="[v$j]"; done; [ $i = 1 ] && fl+="[v0]copy[o]" || fl+="${l}vstack=inputs=$i[o]"
ffmpeg -v error -y "${args[@]}" -filter_complex "$fl" -map '[o]' -frames:v 1 "$S/spec/$out"
