import datetime,json,unittest
from chilis_catalog import parse,children
PATH="/locations/us/texas/test/test-venue"
DATE=datetime.date(2026,12,30)
DATA={"@type":"Restaurant","address":{"streetAddress":"123 Test St","addressLocality":"Test","addressRegion":"TX","postalCode":"12345"},"geo":{"@type":"GeoCoordinates","latitude":30.1,"longitude":-97.1}}
def fixture(data=DATA,offer="Happy Hour MONDAY - FRIDAY 3PM - 6PM $3 Bud Light"):
    return '<script type="application/ld+json">'+json.dumps(data)+'</script><p>'+offer+'</p>'
class IntakeTest(unittest.TestCase):
    def test_explicit_offer(self):
        r=parse(fixture(),PATH,"America/Chicago",DATE)
        self.assertEqual(r["schedule"],[{"days":[1,2,3,4,5],"start":900,"end":1080}])
        self.assertEqual(r["expires_on"],"2027-01-06")
        self.assertEqual(r["latitude"],30.1)
        self.assertEqual(r["source_url"],"https://www.chilis.com"+PATH)
    def test_missing_deal_fails(self):
        with self.assertRaises(ValueError): parse(fixture(offer="Happy Hour coming soon"),PATH,"America/Chicago",DATE)
    def test_missing_geo_fails(self):
        with self.assertRaises(ValueError): parse(fixture(data={"address":DATA["address"]}),PATH,"America/Chicago",DATE)
    def test_ambiguous_geo_fails(self):
        with self.assertRaises(ValueError): parse(fixture(data=[DATA,DATA]),PATH,"America/Chicago",DATE)
    def test_directory_scope(self):
        parent="/locations/us/texas/test"
        self.assertEqual(children('<a href="'+PATH+'">one</a><a href="https://other.example'+PATH+'">two</a><a href="/locations/us/texas/other/venue">three</a>',parent),[PATH])
if __name__=="__main__":unittest.main()
