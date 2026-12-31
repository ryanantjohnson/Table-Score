import datetime, unittest,json
from national import DAY, F, fogo, rotate
DATE=datetime.date(2026,12,31)
def page():
    obj={'@type':'Restaurant','@id':F+'/location/test/#restaurant',
         'address':dict(addressCountry='US',addressRegion='TX',addressLocality='Test',
                        streetAddress='1 Test',postalCode='76504'),
         'geo':dict(latitude=31,longitude=-97),
         'openingHoursSpecification':[dict(dayOfWeek=[d],opens='11:00',closes='22:00',
             description='11:00 AM - 2:00 PM and 5:00 PM - 10:00 PM') for d in DAY]}
    return ('<script type="application/ld+json">'+json.dumps(obj)+'</script>'
            'All Day Happy Hour Mon-Thurs at Bar Fogo, featuring $6 Beers, $8 South American Wines '
            'Happy Hour ALL DAY - MONDAY - THURSDAY')
class TestNational(unittest.TestCase):
    def test_split(self):
        row=fogo(page(),'/location/test/',DATE)
        self.assertEqual(row['schedule'],[dict(days=[1,2,3,4],start=660,end=840),dict(days=[1,2,3,4],start=1020,end=1320)])
        self.assertEqual(row['expires_on'],'2027-01-07')
    def test_rejections(self):
        for p in [page().replace('$6','$7'),page().replace('/test/','/other/'),page().replace('22:00','21:00'),page().replace('US','BR')]:
            with self.assertRaises(ValueError): fogo(p,'/location/test/',DATE)
    def test_rotation(self):
        self.assertEqual(rotate('abcd',[],1,2),['c','d'])
        self.assertEqual(rotate('abcd',['b','invalid','b'],1,2),['b','c'])
        with self.assertRaises(ValueError): rotate('abc',[],1,151)
