"""Cuts the clips of the archive: one uninterrupted stretch each, no edit inside, optional closer framing. python -I cut.py <folder of originals> <out dir>
Originals: films of The White House (works of the US federal government, not copyright protected: whitehouse.gov/copyright), copies at archive.org/details/youtube-<id>."""
import glob, subprocess, sys
B = 'crop=iw*.78:ih*.78:iw*.11:0,'      # leaves out the banner of the broadcaster at the lower edge
# name, original, start, end, crop
C = [('ar_n1', 'MvheR2KJYyY', 807.9, 827.1, ''), ('ar_n2', 'MvheR2KJYyY', 937.4, 947.3, ''), ('ar_n3', 'MvheR2KJYyY', 966.9, 988.9, ''), ('ar_n4', 'TPGIFsbjtCA', 224.1, 244.4, 'crop=304:228:18:8,'),
     ('ar_t1', 'C7eSJ011Muc', 20.4, 35.2, B), ('ar_t2', 'C7eSJ011Muc', 69.3, 78.0, B), ('ar_t3', 'C7eSJ011Muc', 122.8, 132.1, B), ('ar_t4', 'C7eSJ011Muc', 216.9, 234.3, B),
     ('ar_t5', 'MvheR2KJYyY', 261.9, 271.4, ''), ('ar_t6', 'MvheR2KJYyY', 510.7, 519.15, '')]
if __name__ == '__main__':
    for n, f, a, b, crop in C:
        if sys.argv[3:] and n not in sys.argv[3:]: continue
        d = b - a; h = 720 if f.startswith('C7') else 480
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{a}', '-t', f'{d:.2f}', '-i', glob.glob(f'{sys.argv[1]}/{f}.*')[0], '-vf', f'{crop}scale=-2:{h}:flags=lanczos', '-af', f'loudnorm=I=-18:TP=-2,afade=t=in:d=0.08,afade=t=out:st={d - .15:.2f}:d=0.15',
            '-c:v', 'libvpx-vp9', '-crf', '34', '-b:v', '0', '-row-mt', '1', '-cpu-used', '5', '-c:a', 'libopus', '-b:a', '64k', '-ar', '48000', '-ac', '1', f'{sys.argv[2]}/{n}.webm'], check=True)
        print(n, round(d, 1), flush=True)
