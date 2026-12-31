"""Bounded rotating publisher checks. Candidate output only. Requires timezonefinder."""
import datetime as dt, html, json, re, sys
from urllib.robotparser import RobotFileParser
from urllib.request import Request, urlopen
import chilis_catalog as chili

F='https://fogodechao.com'
DAY=['Monday','Tuesday','Wednesday','Thursday']
def minutes(value):
    return int(value[:2])*60+int(value[-2:])

def fogo(page,path,today):
    blocks=re.findall(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>',page,re.S)
    o,=[x for block in blocks for x in chili.walk(json.loads(block)) if x.get('@type')=='Restaurant']
    a=o['address']
    if a['addressCountry']!='US' or o['@id'].split('#')[0]!=F+path: raise ValueError('Location mismatch')
    visible=' '.join(html.unescape(re.sub('<[^>]+>',' ',re.sub(r'<(script|style)\b[^>]*>.*?</\1>', '', page, flags=re.S|re.I))).split())
    if not re.search(r'All Day Happy Hour Mon-Thurs at Bar Fogo, featuring \$6 Beers, \$8 South American Wines',visible,re.I) or 'Happy Hour ALL DAY - MONDAY - THURSDAY' not in visible:
        raise ValueError('Offer or schedule unsupported')
    periods=[]
    for d in DAY:
        spec,=[s for s in o['openingHoursSpecification'] if d in s['dayOfWeek']]
        parts=re.findall(r'(\d+:\d+ [AP]M)\s*[–-]\s*(\d+:\d+ [AP]M)',spec['description'])
        if not parts: raise ValueError('Missing service times')
        for start,end in parts:
            t=[minutes(dt.datetime.strptime(v,'%I:%M %p').strftime('%H:%M')) for v in (start,end)]
            if not minutes(spec['opens'])<=t[0]<t[1]<=minutes(spec['closes']): raise ValueError('Hours conflict')
            if periods and periods[-1]['end']==t[0] and periods[-1]['days']==[DAY.index(d)+1]:
                periods[-1]['end']=t[1]
            else: periods.append(dict(days=[DAY.index(d)+1],start=t[0],end=t[1]))
    combined={}
    for p in periods: combined.setdefault((p['start'],p['end']),[]).extend(p['days'])
    city=a['addressLocality']
    return dict(id='fogo-'+path.split('/')[2],name='Fogo de Chão · '+city,
        address=f"{a['streetAddress']}, {city}, {a['addressRegion']} {a['postalCode']}",
        latitude=float(o['geo']['latitude']),longitude=float(o['geo']['longitude']),
        source_url=F+path,venue_url=F+path,phone=o.get('telephone'),source_scope='location_published',
        offer='Bar Fogo during service. $6 beers and $8 South American wines.',min_price=6,
        schedule=[dict(days=v,start=k[0],end=k[1]) for k,v in combined.items()],active=True,
        checked_on=today.isoformat(),expires_on=(today+dt.timedelta(days=7)).isoformat())

def parse(page,path,today,tz):
    if path.startswith('/location/'): row=fogo(page,path,today)
    else:
        if not re.search(r'https://(?:www|blue)\.chilis\.com'+re.escape(path)+r'"',page): raise ValueError('Location mismatch')
        row=chili.parse(page,path,'',today)
        row['name']='Chili’s · '+row['address'].rsplit(',',2)[1].strip()
    lat,lng=row['latitude'],row['longitude']
    if not (24<=lat<=50 and -125<=lng<=-66 and re.search(r', [A-Z]{2} \d{5}(-\d{4})?$',row['address'])): raise ValueError('Review address')
    row['timezone']=tz.timezone_at(lat=lat,lng=lng)
    if not str(row['timezone']).startswith('America/'): raise ValueError('Review timezone')
    return row

# Install timezonefinder==9.3.0. Run python national.py --limit 100 > candidates.json
# Optional --due takes a JSON list of exact source URLs, soonest expiry first.
# Never renew a record on a skipped or unsuccessful check.
import argparse, time
from urllib.request import build_opener, HTTPRedirectHandler
from urllib.error import HTTPError
from pathlib import Path

SITES={
    chili.BASE:('/sitemap.xml',r'/locations/us/[a-z-]+/[a-z0-9-]+/[a-z0-9-]+'),
    F:('/restaurants-sitemap.xml',r'/location/[a-z0-9-]+/'),
}

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):
        return None

class Publisher:
    def __init__(self,base):
        self.base=base
        self.last=0
        self.delay=1
        self.opener=build_opener(NoRedirect)
        self.rules=None
        rules=self.fetch('/robots.txt')
        self.rules=RobotFileParser()
        self.rules.parse(rules.splitlines())
        self.delay=max(1,self.rules.crawl_delay(chili.AGENT) or 0)
        rate=self.rules.request_rate(chili.AGENT)
        if rate: self.delay=max(self.delay, rate.seconds/rate.requests)

    def fetch(self,path):
        url=self.base+path
        if self.rules and not self.rules.can_fetch(chili.AGENT,url):
            raise ValueError('Robots disallows request')
        time.sleep(max(0,self.last+self.delay-time.monotonic()))
        self.last=time.monotonic()
        with self.opener.open(Request(url,headers={'User-Agent':chili.AGENT}),timeout=12) as response:
            data=response.read(3_000_001)
            if len(data)>3_000_000: raise ValueError('Oversized response')
            return data.decode('utf-8')

    def locations(self):
        index,pattern=SITES[self.base]
        return set(re.findall('<loc>('+re.escape(self.base)+pattern+')</loc>',self.fetch(index)))

def rotate(urls,due,day,limit):
    if not 1<=limit<=150: raise ValueError('Invalid limit')
    urls=sorted(set(urls))
    if not urls: return []
    offset=(day*limit)%len(urls)
    ordered=[u for u in due if u in urls]+urls[offset:]+urls[:offset]
    return list(dict.fromkeys(ordered))[:limit]

def main():
    from timezonefinder import TimezoneFinder
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--limit',type=int,default=100,choices=range(1,151),metavar='1-150')
    p.add_argument('--due',type=Path)
    args=p.parse_args()
    due=json.loads(args.due.read_text()) if args.due else []
    if not isinstance(due,list) or not all(isinstance(u,str) for u in due): p.error('Expected a URL list')
    tz=TimezoneFinder()
    today=dt.datetime.now(dt.timezone.utc).date()
    sources={}
    for base in SITES:
        try:
            publisher=Publisher(base)
            sources.update(dict.fromkeys(publisher.locations(),publisher))
        except Exception as e: print('Directory unavailable',base,e,file=sys.stderr)
    rows=[]
    blocked=set()
    for url in rotate(sources,due,today.toordinal(),args.limit):
        site=sources[url]
        if site in blocked: continue
        path=url[len(site.base):]
        try:
            rows.append(parse(site.fetch(path),path,today,tz))
        except HTTPError as e:
            if e.code in (403,429,503): blocked.add(site)
            print('HTTP',url,e.code,file=sys.stderr)
        except Exception as e: print('Skipped',url,e,file=sys.stderr)
    print(json.dumps(rows,ensure_ascii=False))
    if not rows: sys.exit(1)

if __name__=='__main__': main()
