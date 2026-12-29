q(){ curl -sS -G -A asset-client -m 40 https://commons.wikimedia.org/w/api.php --data-urlencode "gsrsearch=$1" -d action=query -d format=json -d generator=search -d gsrnamespace=6 -d gsrlimit=${2:-20} -d prop=imageinfo -d 'iiprop=url|size|extmetadata|mediatype' -d 'iiextmetadatafilter=LicenseShortName|Artist|Credit|ImageDescription' | python3 -I -c "
import json,sys,re
t=lambda s:re.sub(r'\s+',' ',re.sub('<[^>]+>','',s or ''))
d=json.load(sys.stdin).get('query',{}).get('pages',{})
print('###',sys.argv[1])
for p in d.values():
  i=p['imageinfo'][0];m=i['extmetadata'];g=lambda k:t(m.get(k,{}).get('value',''))
  print(p['title'][5:90],'|',i['size']//1000,'K',round(i.get('duration') or 0,1),'s |',g('LicenseShortName'),'|',g('Artist')[:50],'|',g('ImageDescription')[:110])" "$1"; sleep 4; }
