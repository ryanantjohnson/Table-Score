import Capacitor
import UserNotifications

// Founder device diagnostic only. No remote registration, tokens, or network traffic.
@objc(TableRecNotificationTestPlugin)
public class TableRecNotificationTestPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TableRecNotificationTestPlugin"
    public let jsName = "TableRecNotificationTest"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "schedule", returnType: CAPPluginReturnPromise)
    ]
    private let requestID = "tablerec-local-alert-test"
    private let delay: TimeInterval = 15

    private func authorization(_ status: UNAuthorizationStatus) -> String {
        switch status {
        case .notDetermined: return "notDetermined"
        case .denied: return "denied"
        case .authorized: return "authorized"
        case .provisional: return "provisional"
        case .ephemeral: return "ephemeral"
        @unknown default: return "unknown"
        }
    }

    @objc func status(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            call.resolve([
                "authorization": self.authorization(settings.authorizationStatus),
                "banners": settings.alertSetting == .enabled,
                "lockScreen": settings.lockScreenSetting == .enabled,
                "notificationCenter": settings.notificationCenterSetting == .enabled,
                "scheduledDelivery": settings.scheduledDeliverySetting == .enabled
            ])
        }
    }

    @objc func schedule(_ call: CAPPluginCall) {
        let center = UNUserNotificationCenter.current()
        center.getNotificationSettings { settings in
            switch settings.authorizationStatus {
            case .notDetermined:
                center.requestAuthorization(options: [.alert, .sound]) { granted, error in
                    if let error = error {
                        call.reject(error.localizedDescription)
                    } else if granted {
                        self.addTest(center, call)
                    } else {
                        call.resolve(["status": "denied"])
                    }
                }
            case .authorized, .provisional, .ephemeral:
                self.addTest(center, call)
            case .denied:
                call.resolve(["status": "denied"])
            @unknown default:
                call.reject("Unknown notification permission")
            }
        }
    }

    private func addTest(_ center: UNUserNotificationCenter, _ call: CAPPluginCall) {
        let content = UNMutableNotificationContent()
        content.title = "TableRec"
        content.body = "This is your iPhone notification test."
        content.sound = .default
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: delay, repeats: false)
        let request = UNNotificationRequest(identifier: requestID, content: content, trigger: trigger)
        // The stable ID replaces a prior pending test; nothing repeats or sends automatically.
        center.add(request) { error in
            if let error = error {
                call.reject(error.localizedDescription)
            } else {
                center.getPendingNotificationRequests { requests in
                    let pending = requests.contains { $0.identifier == self.requestID }
                    call.resolve(["status": pending ? "scheduled" : "notScheduled", "seconds": self.delay])
                }
            }
        }
    }
}
