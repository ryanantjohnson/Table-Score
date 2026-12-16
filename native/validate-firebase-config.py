"""Validate Firebase client configuration before a native build. Never print values."""
import json
import os
import plistlib
import sys

PROJECT = "project-f29e7251-ab82-49c8-9b8"
SENDER = "908453499376"
BUNDLE = "com.ryanantjohnson.tablerec"

def validate(platform, raw):
    if not raw.strip():
        raise ValueError("Missing Firebase build configuration")
    if platform == "android":
        data = json.loads(raw)
        info = data["project_info"]
        if info["project_id"] != PROJECT or str(info["project_number"]) != SENDER:
            raise ValueError("Android Firebase project mismatch")
        matches = [c for c in data["client"] if c["client_info"].get("android_client_info", {}).get("package_name") == BUNDLE]
        if len(matches) != 1:
            raise ValueError("Android application mismatch")
        client = matches[0]
        if not client["client_info"]["mobilesdk_app_id"].startswith("1:" + SENDER + ":android:") or not any(k.get("current_key") for k in client.get("api_key", [])):
            raise ValueError("Incomplete Android configuration")
    elif platform == "ios":
        data = plistlib.loads(raw.encode("utf-8"))
        if data.get("PROJECT_ID") != PROJECT or str(data.get("GCM_SENDER_ID")) != SENDER or data.get("BUNDLE_ID") != BUNDLE:
            raise ValueError("iOS Firebase project or application mismatch")
        if not data.get("GOOGLE_APP_ID", "").startswith("1:" + SENDER + ":ios:") or not data.get("API_KEY"):
            raise ValueError("Incomplete iOS configuration")
    else:
        raise ValueError("Unsupported platform")

if __name__ == "__main__":
    try:
        platform = sys.argv[1]
        validate(platform, os.environ.get("TR_FIREBASE_CONFIG", ""))
    except Exception:
        sys.exit("Firebase configuration missing, invalid, or mismatched. Check the repository secret.")
    print("Firebase client configuration verified for " + platform + ".")
