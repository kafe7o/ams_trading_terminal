# Тест на „Кораби на живо“: истински браузър (Playwright), фалшиви кораби вместо Open Waters, без интернет.
# Пуска се с: python3 tests/ships_test.py  (нужни: pip install playwright && playwright install chromium)
import asyncio, json, re, time, math, sys, zlib, struct
def _png(w,h,rgb):
    raw=b''.join(b'\x00'+bytes(rgb)*w for _ in range(h)); c=lambda t,d:struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
    return b'\x89PNG\r\n\x1a\n'+c(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+c(b'IDAT',zlib.compress(raw))+c(b'IEND',b'')
TILE=_png(256,256,(200,205,210))
from urllib.parse import urlparse, parse_qs
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IV={'1m':60,'5m':300,'15m':900,'1h':3600,'4h':14400,'1d':86400,'1w':604800,'1M':2592000,'30m':1800,'2h':7200,'3d':259200,'12h':43200,'6h':21600,'8h':28800}
def kl(q):
    iv=IV.get(q.get('interval',['4h'])[0],14400)*1000; n=int(q.get('limit',['500'])[0])
    end=int(q.get('endTime',[str(int(time.time()*1000))])[0]); end=end-end%iv
    out=[];p=60000
    for i in range(n):
        t=end-(n-1-i)*iv; o=p; p=p*(1+0.01*math.sin(i/7)+0.003*math.cos(i/3)); h=max(o,p)*1.004; l=min(o,p)*0.996
        out.append([t,f"{o:.1f}",f"{h:.1f}",f"{l:.1f}",f"{p:.1f}","100",t+iv-1,"1","1","1","1","0"])
    return out
async def steps(pg,js,json):
    await pg.evaluate("localStorage.removeItem('ams_ships'); location.hash='#world'")
    await pg.wait_for_timeout(3500)
    await pg.evaluate("document.getElementById('shmap').scrollIntoView({block:'center'})")
    await pg.wait_for_timeout(1500)
    res={}
    r=await pg.evaluate("(()=>{const b=document.getElementById('shmap').getBoundingClientRect();return [b.left,b.top,b.width,b.height]})()")
    p=await pg.evaluate("""(()=>{const c=document.querySelector('#shmap canvas'),g=c.getContext('2d'),d=g.getImageData(0,0,c.width,c.height).data,dpr=devicePixelRatio;for(let y=60;y<c.height-60;y+=2)for(let x=c.width*0.4|0;x<c.width-80;x+=2){const i=(y*c.width+x)*4;if(d[i]>200&&d[i+1]>100&&d[i+1]<170&&d[i+2]<80)return [x/dpr,y/dpr]}return null})()""")
    await pg.mouse.move(r[0]+p[0],r[1]+p[1]); await pg.wait_for_timeout(200)
    res['hover']=await pg.evaluate("document.querySelector('.shtip').innerText.replace(/\\n/g,' | ')")
    await pg.mouse.click(r[0]+p[0],r[1]+p[1]); await pg.wait_for_timeout(1500)
    res['sel']=await pg.evaluate("amsShips.sel")
    res['card']=await pg.evaluate("document.getElementById('shcard').innerText.replace(/\\n/g,' | ').slice(0,900)")
    await pg.screenshot(path='/tmp/h/p1.png')
    await pg.click('[data-sp="3"]'); await pg.wait_for_timeout(800)
    await pg.click('[data-sc="go"]'); await pg.wait_for_timeout(900)
    res['afterGo']=await pg.evaluate("amsShips.view")
    await pg.click('[data-sc="only"]'); await pg.wait_for_timeout(400)
    await pg.click('[data-sc="follow"]'); await pg.wait_for_timeout(400)
    res['flags']=await pg.evaluate("amsShips.sel")
    await pg.screenshot(path='/tmp/h/p2.png')
    # drag stops follow
    await pg.mouse.move(r[0]+r[2]*0.7,r[1]+r[3]*0.5); await pg.mouse.down(); await pg.mouse.move(r[0]+r[2]*0.7-100,r[1]+r[3]*0.5,steps=6); await pg.mouse.up()
    res['dragStopsFollow']=await pg.evaluate("amsShips.sel.follow")
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
    res['escClosed']=await pg.evaluate("[amsShips.sel, document.getElementById('shcard').hidden]")
    await pg.fill('#shq','SPET'); await pg.wait_for_timeout(900)
    res['search']=await pg.evaluate("document.getElementById('shres').innerText.replace(/\\n/g,' | ')")
    await pg.keyboard.press('Enter'); await pg.wait_for_timeout(1500)
    res['searchSel']=await pg.evaluate("[amsShips.sel, amsShips.view]")
    await pg.evaluate("location.reload()"); await pg.wait_for_timeout(4000)
    res['reloadKeepsSel']=await pg.evaluate("amsShips.sel")
    ok=lambda c,m:print(('PASS ' if c else 'FAIL ')+m) or c
    R=[ok('клик за профила' in res['hover'],'подсказка при посочване'), ok(res['sel'] and res['sel']['track']==60,'клик отваря профила и трасето'),
       ok('Товароносимост' in res['card'] and 'Пристига' in res['card'],'профилът има DWT и ETA'), ok(res['flags']['follow'] and res['flags']['only'],'Следи и Само този'),
       ok(res['dragStopsFollow'] is False,'влачене спира следенето'), ok(res['escClosed'][0] is None and res['escClosed'][1],'Esc затваря профила'),
       ok('SPETSES' in res['search'],'търсене по име'), ok(res['searchSel'][0]['id']==563087400,'Enter избира от търсенето'), ok(res['reloadKeepsSel'] and res['reloadKeepsSel']['id']==563087400,'помни избрания кораб')]
    print('ОБЩО:', sum(R), '/', len(R)); sys.exit(0 if all(R) else 1)

async def main():
    async with async_playwright() as pw:
        b=await pw.chromium.launch()
        pg=await b.new_page(viewport={'width':1440,'height':900},device_scale_factor=1)
        async def route(r):
            u=r.request.url; pu=urlparse(u)
            if pu.netloc=='local.test':
                path=pu.path.lstrip('/') or 'index.html'
                try:
                    data=open(f'{ROOT}/{path}','rb').read()
                    ct='text/html' if path.endswith('.html') else 'application/javascript' if path.endswith('.js') else 'application/json' if path.endswith('.json') else 'image/png'
                    return await r.fulfill(body=data,content_type=ct+'; charset=utf-8')
                except Exception: return await r.fulfill(status=404,body='')
            if 'cartocdn' in pu.netloc or 'openstreetmap' in pu.netloc:
                import zlib
                t=f"{pu.path}".split('/'); 
                return await r.fulfill(body=TILE,content_type='image/png')
            if pu.netloc=='ais.openwaters.io' and pu.path.startswith('/v1/vessels/'):
                parts=pu.path.split('/'); mid=int(parts[3]); H={'access-control-allow-origin':'*'}
                if len(parts)>4 and parts[4]=='track':
                    n=60; now=time.time(); co=[[3.0+i*0.02,51.6+i*0.008] for i in range(n)]
                    tm=[time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime(now-(n-i)*1200)) for i in range(n)]
                    return await r.fulfill(body=json.dumps({'type':'Feature','geometry':{'type':'LineString','coordinates':co},'properties':{'times':tm,'sog':[12.0]*40+[0.1]*20,'breaks':[30]}}),content_type='application/json',headers=H)
                return await r.fulfill(body=json.dumps({'type':'Feature','geometry':{'type':'Point','coordinates':[4.2,52.08]},'properties':{'mmsi':mid,'name':'SPETSES LADY','type':80,'flag':'SG','imo':9831074,'callsign':'9V6160','destination':'BEANR','eta':'12-04 14:00','draught':14.2,'length':237,'beam':44,'near':'Middelkerke, Belgium','first_seen':'2026-08-24T23:13:58Z','seen':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'sog':5.9,'cog':88,'nav_status':0,'source':'aishub','particulars':{'deadweight':111653,'gross_tonnage':60230,'year_built':2019,'registry':'Singapore'}}}),content_type='application/json',headers=H)
            if pu.netloc=='ais.openwaters.io' and pu.path.startswith('/v1/vessels') and 'q' in parse_qs(pu.query):
                return await r.fulfill(body=json.dumps({'features':[{'type':'Feature','geometry':{'type':'Point','coordinates':[3.5,51.9]},'properties':{'mmsi':563087400,'name':'SPETSES LADY','type':80,'flag':'SG','seen':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())}}]}),content_type='application/json',headers={'access-control-allow-origin':'*'})
            if pu.netloc=='ais.openwaters.io' and pu.path.startswith('/v1/vessels'):
                q=parse_qs(pu.query); b=[float(v) for v in q['bbox'][0].split(',')]
                import random; random.seed(1); feats=[]
                for i in range(60):
                    la=b[0]+(b[2]-b[0])*random.random(); lo=b[1]+(b[3]-b[1])*random.random(); sog=random.choice([0,0,0.2,11.5,13])
                    feats.append({'type':'Feature','geometry':{'type':'Point','coordinates':[lo,la]},'properties':{'mmsi':200000000+i,'name':f'TANKER {i}','type':80+i%5,'flag':'MT','destination':'ROTTERDAM','draught':12.4,'length':250,'sog':sog,'cog':random.random()*360,'heading':int(random.random()*360),'nav_status':1 if sog==0 else 0,'seen':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'source':'aishub'}})
                return await r.fulfill(body=json.dumps({'type':'FeatureCollection','features':feats}),content_type='application/json',headers={'access-control-allow-origin':'*'})
            if '/klines' in pu.path: return await r.fulfill(body=json.dumps(kl(parse_qs(pu.query))),content_type='application/json')
            return await r.abort()
        await pg.add_init_script("try{if(!sessionStorage.x){localStorage.setItem('ams_ov',JSON.stringify({ams:true}));sessionStorage.x=1}}catch(e){}")
        await pg.route('**/*',route)
        async def wsh(ws):
            sub={'b':None}
            def onmsg(m):
                d=json.loads(m); sub['b']=d['bbox'][0]
            ws.on_message(onmsg)
            ws.send(json.dumps({'type':'welcome','role':'anonymous'}))
            async def feed():
                import random
                k=0
                while True:
                    await asyncio.sleep(0.1)
                    b=sub['b']
                    if not b: continue
                    k+=1; i=k%150
                    la=b[0]+(b[2]-b[0])*((i*37)%100)/100; lo=b[1]+(b[3]-b[1])*((i*61)%100)/100+k*0.0001
                    ev={'type':'event','time':time.strftime('%Y-%m-%dT%H:%M:%S',time.gmtime())+'.000Z','source':'digitraffic','mmsi':300000000+i,'msg_type':'PositionReport','lat':la,'lon':lo,'message':{'Sog':12 if i%3 else 0,'Cog':(i*40)%360,'TrueHeading':(i*40)%360,'NavigationalStatus':0}}
                    try: ws.send(json.dumps(ev))
                    except Exception: return
                    if i%10==0: ws.send(json.dumps({'type':'event','time':ev['time'],'source':'aishub','mmsi':300000000+i,'msg_type':'ShipStaticData','lat':la,'lon':lo,'message':{'Name':f'CARGO {i}','Type':70 if i%20 else 84,'Destination':'NLRTM','MaximumStaticDraught':9.1,'Dimension':{'A':100,'B':20,'C':10,'D':10}}}))
            asyncio.ensure_future(feed())
        await pg.route_web_socket('wss://ais.openwaters.io/**', wsh)
        pg.on('pageerror',lambda e:print('PAGEERR',str(e)[:200]))
        await pg.goto('http://local.test/index.html'); await pg.wait_for_timeout(4000)
        js="(()=>JSON.stringify({tr:[...document.querySelectorAll('#chart tr')].map(t=>{const r=t.getBoundingClientRect();return Math.round(r.top)+':'+Math.round(r.height)})}))()"
        await steps(pg,js,json)
        await pg.screenshot(path='/tmp/h/a.png')
        await b.close()
asyncio.run(main())
