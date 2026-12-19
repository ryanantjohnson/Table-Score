"""Configure the generated Android app only. Never log Firebase client credentials."""
import os, re, shutil, sys
import xml.etree.ElementTree as ET
from pathlib import Path
from importlib.machinery import SourceFileLoader
root=Path(__file__).resolve().parent
validate=SourceFileLoader("firebase_check",str(root/"validate-firebase-config.py")).load_module().validate
raw=os.environ.get("TR_FIREBASE_CONFIG","")
try: validate("android",raw)
except Exception: sys.exit("Android Firebase client configuration missing or mismatched.")
app=root/"android/app"
config=app/"google-services.json"
config.write_text(raw);config.chmod(0o600)
gradle=app/"build.gradle"
s=gradle.read_text()
if "com.google.firebase:firebase-messaging" not in s:
    s+='\ndependencies {\n    implementation platform("com.google.firebase:firebase-bom:35.3.0")\n    implementation "com.google.firebase:firebase-messaging"\n}\n'
if "com.google.gms.google-services" not in s:
    s+='\napply plugin: "com.google.gms.google-services"\n'
    project=root/"android/build.gradle"
    g=project.read_text()
    if "com.google.gms:google-services" not in g:
        g=re.sub(r"dependencies\s*\{",lambda m:m.group(0)+'\n        classpath "com.google.gms:google-services:4.4.4"',g,count=1)
        if "com.google.gms:google-services" not in g: sys.exit("Google services classpath missing")
        project.write_text(g)
gradle.write_text(s)
path=app/"src/main/AndroidManifest.xml"
ns="http://schemas.android.com/apk/res/android"
ET.register_namespace("android",ns)
a=lambda k:"{"+ns+"}"+k
tree=ET.parse(path); manifest=tree.getroot(); application=manifest.find("application")
assert application is not None
permissions={p.get(a("name")) for p in manifest.findall("uses-permission")}
assert "android.permission.ACCESS_BACKGROUND_LOCATION" not in permissions
assert "android.permission.SCHEDULE_EXACT_ALARM" not in permissions
if "android.permission.POST_NOTIFICATIONS" not in permissions:
    ET.SubElement(manifest,"uses-permission",{a("name"):"android.permission.POST_NOTIFICATIONS"})
for key in ["firebase_messaging_auto_init_enabled","firebase_analytics_collection_enabled"]:
    if not any(x.get(a("name"))==key for x in application.findall("meta-data")):
        ET.SubElement(application,"meta-data",{a("name"):key,a("value"):"false"})
for kind,cls in [("service",".TableRecMessagingService"),("receiver",".ReminderReceiver")]:
    if not any(x.get(a("name"))==cls for x in application.findall(kind)):
        component=ET.SubElement(application,kind,{a("name"):cls,a("exported"):"false"})
        if kind=="service":
            filt=ET.SubElement(component,"intent-filter")
            ET.SubElement(filt,"action",{a("name"):"com.google.firebase.MESSAGING_EVENT"})
ET.indent(tree,space="    ");tree.write(path,encoding="utf-8",xml_declaration=True)
dest=app/"src/main/java/com/ryanantjohnson/tablerec"
assert dest.is_dir()
for source in (root/"android-push").glob("*.java"):
    shutil.copyfile(source,dest/source.name)
print("Android push and inexact local reminders configured; no background location permission.")
