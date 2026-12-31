"""Cuts the clips of the archive: one uninterrupted stretch each, no edit inside, optional closer framing. python -I cut.py <folder of originals> <out dir>
Originals: films of The White House (works of the US federal government, not copyright protected: whitehouse.gov/copyright), copies at archive.org/details/youtube-<id>."""
import glob, subprocess, sys
B = 'crop=iw*.78:ih*.78:iw*.11:0,'      # leaves out the banner of the broadcaster at the lower edge
# name, original, start, end, crop
C = [('ar_n1', 'MvheR2KJYyY', 807.9, 827.1, ''), ('ar_n2', 'MvheR2KJYyY', 937.4, 947.3, ''), ('ar_n3', 'MvheR2KJYyY', 966.9, 988.9, ''), ('ar_n4', 'TPGIFsbjtCA', 224.1, 244.4, 'crop=304:228:18:8,'),
     ('ar_t1', 'C7eSJ011Muc', 20.4, 35.2, B), ('ar_t2', 'C7eSJ011Muc', 69.3, 78.0, B), ('ar_t3', 'C7eSJ011Muc', 122.8, 132.1, B), ('ar_t4', 'C7eSJ011Muc', 216.9, 234.3, B),
     ('ar_t5', 'MvheR2KJYyY', 261.9, 271.4, ''), ('ar_t6', 'MvheR2KJYyY', 510.7, 519.15, '')]
# later clips: name, page of the original, start, end, crop. Picture 480 lines high, sound and fades as below. US State Department (via DVIDS, marked public domain) and White House
MORE = [('ar_n5', 'dvidshub.net/video/900209', 165.9, 174.1, ''), ('ar_n6', 'dvidshub.net/video/900209', 195.8, 211.1, ''), ('ar_n8', 'dvidshub.net/video/976928', 114.8, 121.1, ''),
        ('ar_n7', 'whitehouse.gov: press conference 2025-02-04', 920.9, 937.1, 'crop=320:240:0:40'), ('ar_n9', 'same', 1099.9, 1113.1, 'crop=320:240:20:40'), ('ar_t10', 'same', 605.3, 616.7, 'crop=320:240:460:10'), ('ar_t11', 'same', 538.5, 546.6, ''),
        ('ar_t7', 'archive.org: statement 2026-02-28', 0, 8.6, ''), ('ar_t9', 'whitehouse.gov/videos/operation-epic-fury-update-president-donald-j-trump', 0, 16.1, ''), ('ar_t8', 'archive.org/details/youtube-jlH8ETUaTTE', 1388.6, 1403.6, ''), ('ar_t12', 'whitehouse.gov/videos/president-trump-delivers-remarks-to-the-knesset', 0, 12.0, '')]
if __name__ == '__main__':
    for n, f, a, b, crop in C:
        if sys.argv[3:] and n not in sys.argv[3:]: continue
        d = b - a; h = 720 if f.startswith('C7') else 480
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{a}', '-t', f'{d:.2f}', '-i', glob.glob(f'{sys.argv[1]}/{f}.*')[0], '-vf', f'{crop}scale=-2:{h}:flags=lanczos', '-af', f'loudnorm=I=-18:TP=-2,afade=t=in:d=0.08,afade=t=out:st={d - .15:.2f}:d=0.15',
            '-c:v', 'libvpx-vp9', '-crf', '34', '-b:v', '0', '-row-mt', '1', '-cpu-used', '5', '-c:a', 'libopus', '-b:a', '64k', '-ar', '48000', '-ac', '1', f'{sys.argv[2]}/{n}.webm'], check=True)
        print(n, round(d, 1), flush=True)
