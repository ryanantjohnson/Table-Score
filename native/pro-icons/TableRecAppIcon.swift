import Capacitor
import UIKit

@objc(TableRecAppIconPlugin)
public class TableRecAppIconPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TableRecAppIconPlugin"
    public let jsName = "TableRecAppIcon"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getIcon", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setIcon", returnType: CAPPluginReturnPromise)
    ]
    private let names = ["sage": "AppIconSage", "espresso": "AppIconEspresso", "midnight": "AppIconMidnight"]
    private func icon(_ app: UIApplication) -> String? {
        guard let name = app.alternateIconName else { return "classic" }
        return names.first(where: { $0.value == name })?.key
    }
    @objc func getIcon(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let app = UIApplication.shared
            guard app.supportsAlternateIcons, let current = self.icon(app) else {
                call.resolve(["supported": false]); return
            }
            call.resolve(["supported": true, "icon": current])
        }
    }
    @objc func setIcon(_ call: CAPPluginCall) {
        guard let selected = call.getString("icon"), selected == "classic" || names[selected] != nil else {
            call.reject("Unknown TableRec icon"); return
        }
        DispatchQueue.main.async {
            let app = UIApplication.shared
            guard app.supportsAlternateIcons else { call.reject("Alternate icons unavailable"); return }
            if self.icon(app) == selected { call.resolve(["icon": selected]); return }
            // Triggered only from the explicit icon button. UIKit handles the system alert.
            app.setAlternateIconName(selected == "classic" ? nil : self.names[selected]) { error in
                DispatchQueue.main.async {
                    guard error == nil, self.icon(app) == selected else {
                        call.reject("Icon change was not confirmed"); return
                    }
                    call.resolve(["icon": selected])
                }
            }
        }
    }
}
