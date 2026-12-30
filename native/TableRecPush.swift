import UIKit
import Capacitor
import UserNotifications

// Called on the main thread by the AppDelegate and bridge.
final class TableRecPushService: NSObject, NotificationHandlerProtocol, UNUserNotificationCenterDelegate {
    static let shared = TableRecPushService()
    private var pending: CAPPluginCall?
    private var requestID: UUID?
    private let key = "tr.push.installation"
    private let tapKey = "tr.push.pendingNotification"
    // Save only the notification ID. JavaScript must read the actual notification
    // using the current session's RLS before it can navigate.
    func installLaunchDelegate(force: Bool = false) {
        let center = UNUserNotificationCenter.current()
        if force || center.delegate == nil { center.delegate = self }
    }
    func willPresent(notification: UNNotification) -> UNNotificationPresentationOptions {
        return [.banner, .list, .sound]
    }
    func didReceive(response: UNNotificationResponse) {
        guard response.actionIdentifier == UNNotificationDefaultActionIdentifier,
              let raw = response.notification.request.content.userInfo["notification_id"] as? String,
              let id = UUID(uuidString: raw) else { return }
        let value = id.uuidString.lowercased()
        // Persist synchronously: a cold-launch tap can arrive before the web view exists.
        UserDefaults.standard.set(value, forKey: tapKey)
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        didReceive(response: response)
        completionHandler()
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        let id = notification.request.identifier
        let tableRecLocal = id.hasPrefix("tablerec.ratingReminder.notice.") || id == "tablerec-local-alert-test"
        completionHandler(notification.request.trigger is UNPushNotificationTrigger || tableRecLocal ? willPresent(notification: notification) : [])
    }
    func pendingTap(_ call: CAPPluginCall) {
        if let id = UserDefaults.standard.string(forKey: tapKey) { call.resolve(["notification_id": id]) }
        else { call.resolve([:]) }
    }
    func ackTap(_ call: CAPPluginCall) {
        if let id = call.getString("notification_id"), UserDefaults.standard.string(forKey: tapKey) == id {
            UserDefaults.standard.removeObject(forKey: tapKey)
        }
        call.resolve([:])
    }
    var entitled: Bool { Bundle.main.object(forInfoDictionaryKey: "TableRecPushEntitled") as? Bool == true }

    var installation: String {
        if let value = UserDefaults.standard.string(forKey: key), UUID(uuidString: value) != nil { return value }
        let value = UUID().uuidString.lowercased()
        UserDefaults.standard.set(value, forKey: key)
        return value
    }

    private func permission(_ s: UNAuthorizationStatus) -> String {
        switch s {
        case .authorized: return "authorized"
        case .provisional: return "provisional"
        case .ephemeral: return "ephemeral"
        case .denied: return "denied"
        case .notDetermined: return "notDetermined"
        @unknown default: return "unknown"
        }
    }
    func status(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            DispatchQueue.main.async {
                call.resolve(["entitled": self.entitled, "installation_id": self.installation,
                              "authorization": self.permission(settings.authorizationStatus),
                              "alert": settings.alertSetting == .enabled,
                              "lockScreen": settings.lockScreenSetting == .enabled])
            }
        }
    }
    func register(_ call: CAPPluginCall) {
        guard entitled else { call.reject("This build is not signed for push notifications."); return }
        guard pending == nil else { call.reject("Registration is already running."); return }
        pending = call
        let id = UUID()
        requestID = id
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            DispatchQueue.main.async {
                guard self.requestID == id else { return }
                if settings.authorizationStatus == .notDetermined && call.getBool("prompt") == true {
                    UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { allowed, error in
                        DispatchQueue.main.async {
                            guard self.requestID == id else { return }
                            if allowed && error == nil { self.startRegistration(id) }
                            else { self.finish(status: "denied") }
                        }
                    }
                } else if [.authorized, .provisional, .ephemeral].contains(settings.authorizationStatus) {
                    self.startRegistration(id)
                } else {
                    self.finish(status: self.permission(settings.authorizationStatus))
                }
            }
        }
    }
    private func startRegistration(_ id: UUID) {
        UIApplication.shared.registerForRemoteNotifications()
        DispatchQueue.main.asyncAfter(deadline: .now() + 20) {
            if self.requestID == id { self.finish(status: "registrationTimeout") }
        }
    }
    func registered(_ token: Data) {
        finish(status: "registered", token: token.map { String(format: "%02x", $0) }.joined())
    }
    func failed() { finish(status: "registrationFailed") }
    private func finish(status: String, token: String? = nil) {
        guard let call = pending else { return }
        pending = nil
        requestID = nil
        var result: [String: Any] = ["status": status, "installation_id": installation]
        if let token = token { result["token"] = token }
        call.resolve(result)
    }
}

@objc(TableRecPushPlugin)
public class TableRecPushPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TableRecPushPlugin"
    public let jsName = "TableRecPush"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "register", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pendingTap", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ackTap", returnType: CAPPluginReturnPromise)
    ]
    @objc func pendingTap(_ call: CAPPluginCall) {
        DispatchQueue.main.async { TableRecPushService.shared.pendingTap(call) }
    }
    @objc func ackTap(_ call: CAPPluginCall) {
        DispatchQueue.main.async { TableRecPushService.shared.ackTap(call) }
    }
    @objc func status(_ call: CAPPluginCall) {
        DispatchQueue.main.async { TableRecPushService.shared.status(call) }
    }
    @objc func register(_ call: CAPPluginCall) {
        DispatchQueue.main.async { TableRecPushService.shared.register(call) }
    }
}
