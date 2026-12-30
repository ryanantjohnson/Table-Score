"""First-party location directory intake. Read-only; emits JSON for reviewed DB upserts.
No Google data, no inferred coordinates or schedules. Limit traffic and honor robots.
"""
import argparse, concurrent.futures, datetime, html, json, re, sys, threading, time
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser
from urllib.request import Request, urlopen

BASE = "https://www.chilis.com"
AGENT = "TableRecSpecials/1.0 (+https://tablerec.co; support@tablerec.co)"
LOCK = threading.Lock()
LAST = 0.0
ROBOTS = None

def read(path):
    global LAST
    url = urljoin(BASE, path)
    if urlparse(url).netloc != "www.chilis.com" or not url.startswith(BASE+"/"):
        raise ValueError("Unexpected origin")
    if ROBOTS is not None and not ROBOTS.can_fetch(AGENT, url):
        raise ValueError("Robots disallows request")
    with LOCK:
        time.sleep(max(0, .75-(time.monotonic()-LAST)))
        LAST=time.monotonic()
    with urlopen(Request(url, headers={"User-Agent":AGENT}),timeout=18) as response:
        if urlparse(response.url).netloc != "www.chilis.com":
            raise ValueError("Unexpected redirect")
        return response.read(3_000_001).decode("utf-8")

def children(page, parent):
    links = re.findall(r'''href=["']([^"']+)["']''', page, re.I)
    return sorted(set(urlparse(urljoin(BASE,x)).path for x in links
                      if urlparse(urljoin(BASE,x)).netloc=="www.chilis.com"
                      and re.fullmatch(re.escape(parent)+r"/[a-z0-9-]+",urlparse(urljoin(BASE,x)).path)))

def walk(obj):
    if isinstance(obj,dict):
        if "address" in obj and "geo" in obj: yield obj
        for value in obj.values(): yield from walk(value)
    elif isinstance(obj,list):
        for value in obj: yield from walk(value)

def parse(page,path,timezone,today):
    blocks=re.findall(r'<script[^>]*type=["\']application/ld\+json["\'][^>]*>(.*?)</script>',page,re.S|re.I)
    candidates=[]
    for block in blocks:
        try: candidates.extend(walk(json.loads(block)))
        except (ValueError,TypeError): pass
    candidates=[o for o in candidates if isinstance(o.get("address"),dict) and isinstance(o.get("geo"),dict)
                and o["geo"].get("@type")=="GeoCoordinates"]
    if len(candidates)!=1: raise ValueError("Missing or ambiguous publisher coordinates")
    obj=candidates[0]; a=obj["address"]; g=obj["geo"]
    values=[a.get(k) for k in ("streetAddress","addressLocality","addressRegion","postalCode")]
    if not all(isinstance(v,str) and v.strip() for v in values): raise ValueError("Incomplete location")
    lat,lon=float(g["latitude"]),float(g["longitude"])
    if not (18<=lat<=72 and -180<=lon<=-60): raise ValueError("Not US coordinates")
    clean=" ".join(html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'<(script|style)\b[^>]*>.*?</\1>', '', page, flags=re.S|re.I))).split())
    match=re.search(r'Happy Hour\s+MONDAY\s*-\s*FRIDAY\s+3PM\s*-\s*6PM\s+\$3\s+Bud Light',clean,re.I)
    if not match: raise ValueError("No exact supported schedule and price")
    # Only the explicitly matched deal is retained; don't assume any other offer.
    source=BASE+path
    return dict(id="chilis-"+path.removeprefix("/locations/us/").replace("/","-"),name="Chili’s · "+path.split("/")[-1].replace("-"," ").title(),
                address=f"{values[0]}, {values[1]}, {values[2]} {values[3]}", latitude=lat, longitude=lon,
                timezone=timezone, phone=obj.get("telephone"), source_url=source, venue_url=source,
                offer="Bud Light $3; see the restaurant’s published menu for additional specials and restrictions.",
                min_price=3,schedule=[dict(days=[1,2,3,4,5],start=900,end=1080)],active=True,
                source_scope="location_published",checked_on=today.isoformat(), expires_on=(today+datetime.timedelta(days=7)).isoformat())

def main():
    global ROBOTS
    p=argparse.ArgumentParser()
    p.add_argument("--city",action="append",required=True,help="state/city=IANA timezone")
    p.add_argument("--limit",type=int,default=60)
    p.add_argument("--out",required=True)
    args=p.parse_args()
    if not 1<=args.limit<=150: p.error("batch limit must be 1–150")
    robots_text=read("/robots.txt"); ROBOTS=RobotFileParser(); ROBOTS.parse(robots_text.splitlines())
    today=datetime.datetime.now(datetime.timezone.utc).date()
    targets={}
    for spec in args.city:
        city,tz=spec.split("=",1)
        if not re.fullmatch(r"[a-z-]+/[a-z-]+",city): p.error("Invalid city")
        parent="/locations/us/"+city
        try:
            for path in children(read(parent),parent): targets[path]=tz
        except Exception as e: print("DIRECTORY SKIP",city,str(e),file=sys.stderr,flush=True)
    print("Discovered",len(targets),"publisher location pages",file=sys.stderr,flush=True)
    def check(pair):
        path,tz=pair
        try:
            row=parse(read(path),path,tz,today)
            print("PASS",row["address"],file=sys.stderr,flush=True)
            return row
        except Exception as e: print("SKIP",path,str(e),file=sys.stderr,flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        rows=[r for r in pool.map(check,list(targets.items())[:args.limit]) if r]
    with open(args.out,"w") as f: json.dump(rows,f,ensure_ascii=False,indent=2)
    print("Accepted",len(rows),"of",min(args.limit,len(targets)),file=sys.stderr,flush=True)
if __name__=="__main__": main()
