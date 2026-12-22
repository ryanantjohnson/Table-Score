"""Generated-project only: preserve MainActivity and deep links; move only launcher filter."""
from pathlib import Path
import shutil
import re
import xml.etree.ElementTree as ET
BASE=Path('android/app/src/main')
manifest=BASE/'AndroidManifest.xml'
ns='http://schemas.android.com/apk/res/android'
def attr(key): return '{'+ns+'}'+key
for _,(prefix,uri) in ET.iterparse(manifest,events=['start-ns']):
    ET.register_namespace(prefix,uri)
tree=ET.parse(manifest)
app=tree.getroot().find('application')
if app is None: raise RuntimeError('Application missing')
package='com.ryanantjohnson.tablerec'
targets=[a for a in app.findall('activity') if a.get(attr('name')) in ('.MainActivity',package+'.MainActivity','MainActivity')]
if len(targets)!=1: raise RuntimeError('Expected MainActivity')
target=targets[0]
def launcher(f):
    return any(a.get(attr('name'))=='android.intent.action.MAIN' for a in f.findall('action')) and any(c.get(attr('name'))=='android.intent.category.LAUNCHER' for c in f.findall('category'))
keys=['Classic','Sage','Espresso','Midnight']
names=[package+'.Launcher'+k for k in keys]
aliases=[a for a in app.findall('activity-alias') if a.get(attr('name')) in names]
filters=[f for f in target.findall('intent-filter') if launcher(f)]
if not aliases:
    if len(filters)!=1: raise RuntimeError('Expected exactly one main launcher filter')
    if len(filters[0].findall('action'))!=1 or len(filters[0].findall('category'))!=1 or filters[0].find('data') is not None: raise RuntimeError('Unexpected mixed launcher filter; preserve manually')
    if not app.get(attr('icon')): raise RuntimeError('Missing default application icon')
    target.remove(filters[0])
    for i,key in enumerate(keys):
        alias=ET.SubElement(app,'activity-alias',{attr('name'):names[i],attr('targetActivity'):target.get(attr('name')),attr('enabled'):'true' if i==0 else 'false',attr('exported'):'true',attr('icon'):app.get(attr('icon')) if i==0 else '@mipmap/tr_pro_'+key.lower()})
        if app.get(attr('label')): alias.set(attr('label'),app.get(attr('label')))
        f=ET.SubElement(alias,'intent-filter')
        ET.SubElement(f,'action',{attr('name'):'android.intent.action.MAIN'})
        ET.SubElement(f,'category',{attr('name'):'android.intent.category.LAUNCHER'})
elif len(aliases)!=4 or filters:
    raise RuntimeError('Partial launcher alias configuration')
java=BASE/'java'/Path(package.replace('.','/'))
main=java/'MainActivity.java'
s=main.read_text()
reg='registerPlugin(TableRecAppIconPlugin.class);'
if reg not in s:
    existing=re.search(r'void\s+onCreate\s*\([^)]*\)\s*\{',s)
    if existing:
        # Capacitor requires registration before BridgeActivity.onCreate.
        s=s[:existing.end()]+'\n        '+reg+s[existing.end():]
    else:
        pattern=r'(class\s+MainActivity\s+extends\s+BridgeActivity\s*\{)'
        s,count=re.subn(pattern,lambda m:m[0]+'\n    @Override public void onCreate(android.os.Bundle savedInstanceState) {\n        '+reg+'\n        super.onCreate(savedInstanceState);\n    }',s,count=1)
        if count!=1: raise RuntimeError('Unexpected MainActivity class')
ET.indent(tree,space='    ')
tree.write(manifest,encoding='utf-8',xml_declaration=True)
main.write_text(s)
shutil.copyfile('pro-icons/TableRecAppIconPlugin.java',java/'TableRecAppIconPlugin.java')
