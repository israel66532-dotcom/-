import json,re,sys,time,urllib.parse,urllib.request,urllib.error
t=lambda s:re.sub(r'\s+',' ',re.sub('<[^>]+>','',s or ''))
for q in sys.argv[1:]:
  a={'action':'query','format':'json','generator':'search','gsrsearch':q,'gsrnamespace':6,'gsrlimit':20,'prop':'imageinfo','iiprop':'url|size|extmetadata','iiextmetadatafilter':'LicenseShortName|Artist|ImageDescription'}
  for n in range(4):
    try:
      d=json.load(urllib.request.urlopen(urllib.request.Request('https://commons.wikimedia.org/w/api.php?'+urllib.parse.urlencode(a),headers={'User-Agent':'asset-client/1.0'}),timeout=40));break
    except urllib.error.HTTPError as e:
      d={};time.sleep(min(60,int(e.headers.get('retry-after') or 20)+2))
  print('###',q)
  for p in d.get('query',{}).get('pages',{}).values():
    i=p['imageinfo'][0];m=i['extmetadata'];g=lambda k:t(m.get(k,{}).get('value',''))
    print(p['title'][5:100],'|',i['size']//1000,'K',round(i.get('duration') or 0,1),'s |',g('LicenseShortName'),'|',g('Artist')[:50],'|',g('ImageDescription')[:110])
  time.sleep(5)
