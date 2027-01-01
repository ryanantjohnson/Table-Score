import Capacitor
import UIKit
import CoreLocation
import MapKit
import UserNotifications
import CryptoKit

// Explicitly opted-in local visit reminders. No continuous position updates,
// Google Places requests, TableRec backend requests, or stored visit history.
// Apple Maps receives a nearby POI query only for sufficiently accurate visits.
final class TableRecRatingReminderService: NSObject, CLLocationManagerDelegate {
    static let shared = TableRecRatingReminderService()
    private let manager = CLLocationManager()
    private let center = UNUserNotificationCenter.current()
    private let defaults = UserDefaults.standard
    private let prefix = "tablerec.ratingReminder."
    private let regionID = "tablerec.ratingReminder.region"
    private var owner: String? { defaults.string(forKey: prefix + "owner") }
    private var enabled: Bool { defaults.bool(forKey: prefix + "enabled") }
    private var monitoring = false
    private var lastCheck = "awaitingVisit"
    private var generation = 0
    private var consentEpoch = 0
    private var visitEpoch = 0
    private var search: MKLocalSearch?
    private var candidate: Candidate?
    private var lastAttemptArrival: Date?
    private struct Candidate {
        let arrival: Date
        let key: String
        let name: String
        let coordinate: CLLocationCoordinate2D
    }

    private override init() {
        super.init()
        manager.delegate = self
        NotificationCenter.default.addObserver(self, selector: #selector(appBecameActive), name: UIApplication.didBecomeActiveNotification, object: nil)
    }
    @objc private func appBecameActive() { refreshMonitoring() }
    private var authorizedLocation: Bool {
        manager.authorizationStatus == .authorizedAlways && manager.accuracyAuthorization == .fullAccuracy
    }
    private func notificationAllowed(_ status: UNAuthorizationStatus) -> Bool {
        status == .authorized || status == .provisional || status == .ephemeral
    }
    private func authorizationName(_ status: CLAuthorizationStatus) -> String {
        switch status {
        case .authorizedAlways: return "always"
        case .authorizedWhenInUse: return "whenInUse"
        case .notDetermined: return "notDetermined"
        case .denied, .restricted: return "denied"
        @unknown default: return "unknown"
        }
    }
    func restore(completion: (() -> Void)? = nil) {
        if enabled { defaults.set(cooldowns(), forKey: prefix + "cooldowns") }
        refreshMonitoring(completion: completion)
    }
    func syncAccount(_ account: String?) {
        // Never carry opt-in or reminder history to a different or signed-out account.
        if owner != account || account == nil { disable() }
        refreshMonitoring()
    }
    func disable() {
        consentEpoch += 1
        defaults.removeObject(forKey: prefix + "enabled")
        defaults.removeObject(forKey: prefix + "owner")
        defaults.removeObject(forKey: prefix + "cooldowns")
        stopMonitoring()
        lastCheck = "awaitingVisit"
        // Device-wide daily budgets intentionally survive account switches.
        center.getDeliveredNotifications { notifications in
            let ids = notifications.map { $0.request.identifier }.filter { $0.hasPrefix(self.prefix + "notice.") }
            self.center.removeDeliveredNotifications(withIdentifiers: ids)
        }
    }
    func enable(account: String, completion: @escaping ([String: Any]) -> Void) {
        if owner != account { disable() }
        defaults.set(account, forKey: prefix + "owner")
        defaults.set(true, forKey: prefix + "enabled")
        let expected = consentEpoch
        center.getNotificationSettings { settings in
            DispatchQueue.main.async {
                guard self.consentEpoch == expected, self.enabled, self.owner == account else {
                    self.status(completion); return
                }
                if settings.authorizationStatus == .notDetermined {
                    self.center.requestAuthorization(options: [.alert, .sound]) { granted, _ in
                        DispatchQueue.main.async {
                            if granted && self.enabled && self.owner == account && self.consentEpoch == expected {
                                self.requestLocationPermission()
                            }
                            self.refreshMonitoring { self.status(completion) }
                        }
                    }
                } else {
                    if self.notificationAllowed(settings.authorizationStatus) { self.requestLocationPermission() }
                    self.refreshMonitoring { self.status(completion) }
                }
            }
        }
    }
    private func requestLocationPermission() {
        guard enabled, owner != nil else { return }
        switch manager.authorizationStatus {
        case .notDetermined: manager.requestWhenInUseAuthorization()
        case .authorizedWhenInUse: manager.requestAlwaysAuthorization()
        default: break
        }
    }
    func status(_ completion: @escaping ([String: Any]) -> Void) {
        center.getNotificationSettings { settings in
            DispatchQueue.main.async {
                completion([
                    "enabled": self.enabled,
                    "monitoring": self.monitoring,
                    "lastCheck": self.lastCheck,
                    "location": self.authorizationName(self.manager.authorizationStatus),
                    "precise": self.manager.accuracyAuthorization == .fullAccuracy,
                    "notifications": self.notificationAllowed(settings.authorizationStatus),
                    "notificationDenied": settings.authorizationStatus == .denied,
                    "supported": CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self)
                ])
            }
        }
    }
    private func refreshMonitoring(completion: (() -> Void)? = nil) {
        guard enabled, owner != nil, authorizedLocation, CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self) else {
            stopMonitoring(); completion?(); return
        }
        let expected = generation
        center.getNotificationSettings { settings in
            DispatchQueue.main.async {
                defer { completion?() }
                guard self.generation == expected, self.enabled, self.owner != nil, self.authorizedLocation else { return }
                if self.notificationAllowed(settings.authorizationStatus) {
                    if !self.monitoring { self.manager.startMonitoringVisits(); self.monitoring = true }
                } else { self.stopMonitoring() }
            }
        }
    }
    private func stopMonitoring() {
        generation += 1
        manager.stopMonitoringVisits()
        monitoring = false
        lastCheck = "awaitingVisit"
        cancelVisit()
        lastAttemptArrival = nil
    }
    private func cancelVisit() {
        search?.cancel()
        search = nil
        candidate = nil
        for region in manager.monitoredRegions where region.identifier == regionID { manager.stopMonitoring(for: region) }
        if let id = defaults.string(forKey: prefix + "pending") {
            center.removePendingNotificationRequests(withIdentifiers: [id])
        }
        defaults.removeObject(forKey: prefix + "pending")
        defaults.removeObject(forKey: prefix + "arrival")
    }
    private func localDay() -> String {
        String(Int(Calendar.current.startOfDay(for: Date()).timeIntervalSince1970))
    }
    private func count(_ kind: String) -> Int {
        let key = prefix + kind
        if defaults.string(forKey: key + ".day") != localDay() {
            defaults.set(localDay(), forKey: key + ".day")
            defaults.set(0, forKey: key + ".count")
        }
        return defaults.integer(forKey: key + ".count")
    }
    private func increment(_ kind: String) {
        let current = count(kind)
        defaults.set(current + 1, forKey: prefix + kind + ".count")
    }
    private func venueKey(_ item: MKMapItem) -> String {
        let point = item.placemark.coordinate
        let name = (item.name ?? "").lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
        let seed = name + "|" + String(Int((point.latitude * 10000).rounded())) + "|" + String(Int((point.longitude * 10000).rounded()))
        // Only a short-lived hashed key is retained for cooldown, not a name, address or route.
        return SHA256.hash(data: Data(seed.utf8)).map { String(format: "%02x", $0) }.joined()
    }
    private func cooldowns() -> [String: Double] {
        let saved = defaults.dictionary(forKey: prefix + "cooldowns") as? [String: Double] ?? [:]
        return saved.filter { Date().timeIntervalSince1970 - $0.value < TableRecReminderPolicy.cooldownSeconds }
    }
    private func canRemind(_ key: String) -> Bool {
        let latest = cooldowns()[key].map { Date(timeIntervalSince1970: $0) }
        return TableRecReminderPolicy.canRemind(dailyCount: count("reminders"), lastVenueAt: latest, now: Date())
    }
    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        refreshMonitoring()
    }
    func locationManager(_ manager: CLLocationManager, didVisit visit: CLVisit) {
        guard enabled, owner != nil, authorizedLocation, CLLocationCoordinate2DIsValid(visit.coordinate) else { return }
        visitEpoch += 1
        let eventEpoch = visitEpoch
        let position = CLLocation(latitude: visit.coordinate.latitude, longitude: visit.coordinate.longitude)
        let departed = visit.departureDate < Date.distantFuture
        if departed {
            // Departure or region exit invalidates any still-pending notification.
            if search != nil, let attempted = lastAttemptArrival, abs(visit.arrivalDate.timeIntervalSince(attempted)) < 600 { lastCheck = "departed"; cancelVisit(); return }
            let currentRegion = manager.monitoredRegions.first { $0.identifier == regionID } as? CLCircularRegion
            let center = candidate?.coordinate ?? currentRegion?.center
            let arrival = candidate?.arrival ?? (defaults.object(forKey: prefix + "arrival") as? Date)
            if let point = center, let started = arrival, visit.departureDate >= started,
               position.distance(from: CLLocation(latitude: point.latitude, longitude: point.longitude)) <= 120 {
                lastCheck = "departed"; cancelVisit(); return
            }
            // iOS can report the completed visit without ever reporting the arrival.
            // Use only a recent 10+ minute visit that has not already been handled.
            let now = Date()
            guard visit.arrivalDate > Date.distantPast,
                  visit.departureDate.timeIntervalSince(visit.arrivalDate) >= TableRecReminderPolicy.dwellSeconds,
                  now.timeIntervalSince(visit.departureDate) >= 0,
                  now.timeIntervalSince(visit.departureDate) <= 1200,
                  candidate == nil, search == nil, currentRegion == nil,
                  lastAttemptArrival.map({ abs(visit.arrivalDate.timeIntervalSince($0)) >= 600 }) ?? true
            else { return }
        }
        // Settings can change while the app is backgrounded. Recheck before a lookup.
        let expected = generation
        center.getNotificationSettings { settings in
            DispatchQueue.main.async {
                guard self.enabled, self.owner != nil, self.authorizedLocation, self.generation == expected, self.visitEpoch == eventEpoch,
                      self.notificationAllowed(settings.authorizationStatus) else { return }
                self.handleArrival(visit, position: position, departed: departed)
            }
        }
    }
    private func handleArrival(_ visit: CLVisit, position: CLLocation, departed: Bool) {
        guard lastAttemptArrival != visit.arrivalDate else { return }
        lastCheck = "visitReceived"
        guard TableRecReminderPolicy.hasAccurateVisit(visit.horizontalAccuracy),
              CLLocationCoordinate2DIsValid(visit.coordinate) else { lastCheck = "inaccurate"; return }
        guard departed || TableRecReminderPolicy.delay(arrival: visit.arrivalDate, now: Date()) != nil else { lastCheck = "stale"; return }
        guard count("reminders") < TableRecReminderPolicy.maxRemindersPerDay else { lastCheck = "reminderLimit"; return }
        guard count("lookups") < TableRecReminderPolicy.maxLookupsPerDay else { lastCheck = "lookupLimit"; return }
        let existing = manager.monitoredRegions.first { $0.identifier == regionID } as? CLCircularRegion
        if let existing = existing, existing.contains(visit.coordinate) { return }
        cancelVisit()
        lastAttemptArrival = visit.arrivalDate
        increment("lookups")
        let expected = generation
        let req = MKLocalPointsOfInterestRequest(center: visit.coordinate, radius: 120)
        req.pointOfInterestFilter = MKPointOfInterestFilter(including: [.restaurant, .cafe, .bakery, .brewery, .winery])
        let lookup = MKLocalSearch(request: req)
        search = lookup
        lookup.start { response, _ in
            DispatchQueue.main.async {
                guard self.search === lookup else { return }
                self.search = nil
                guard self.enabled, self.owner != nil, self.authorizedLocation, self.generation == expected else { return }
                guard let response = response else { self.lastCheck = "lookupFailed"; return }
                let allowed: Set<MKPointOfInterestCategory> = [.restaurant, .cafe, .bakery, .brewery, .winery]
                let places = response.mapItems.filter { item in
                    guard let category = item.pointOfInterestCategory else { return false }
                    return allowed.contains(category) && CLLocationCoordinate2DIsValid(item.placemark.coordinate)
                }
                let distances = places.map { item in
                    position.distance(from: CLLocation(latitude: item.placemark.coordinate.latitude, longitude: item.placemark.coordinate.longitude))
                }
                guard let index = TableRecReminderPolicy.matchIndex(distances: distances) else { self.lastCheck = "ambiguous"; return }
                let place = places[index], key = self.venueKey(place)
                guard let rawName = place.name?.trimmingCharacters(in: .whitespacesAndNewlines), !rawName.isEmpty else { self.lastCheck = "ambiguous"; return }
                guard self.canRemind(key) else { self.lastCheck = "cooldown"; return }
                let name = String(rawName.prefix(100))
                let point = place.placemark.coordinate
                let matched = Candidate(arrival: visit.arrivalDate, key: key, name: name, coordinate: point)
                if departed { self.scheduleReminder(matched, delay: 1); return }
                self.lastCheck = "regionPending"
                self.candidate = matched
                let region = CLCircularRegion(center: point, radius: TableRecReminderPolicy.regionRadius, identifier: self.regionID)
                region.notifyOnEntry = false
                region.notifyOnExit = true
                self.manager.startMonitoring(for: region)
            }
        }
    }
    func locationManager(_ manager: CLLocationManager, didStartMonitoringFor region: CLRegion) {
        guard region.identifier == regionID, candidate != nil else { return }
        manager.requestState(for: region)
    }
    func locationManager(_ manager: CLLocationManager, didDetermineState state: CLRegionState, for region: CLRegion) {
        guard region.identifier == regionID, let visit = candidate else { return }
        guard state == .inside, enabled, authorizedLocation, owner != nil, canRemind(visit.key),
              let delay = TableRecReminderPolicy.delay(arrival: visit.arrival, now: Date()) else { lastCheck = "outside"; cancelVisit(); return }
        candidate = nil
        scheduleReminder(visit, delay: delay)
    }
    private func scheduleReminder(_ visit: Candidate, delay: TimeInterval) {
        guard enabled, authorizedLocation, owner != nil, canRemind(visit.key) else { return }
        let expected = generation
        let id = prefix + "notice." + UUID().uuidString
        defaults.set(id, forKey: prefix + "pending")
        defaults.set(visit.arrival, forKey: prefix + "arrival")
        center.getNotificationSettings { settings in
            DispatchQueue.main.async {
                guard self.enabled, self.authorizedLocation, self.generation == expected,
                      self.defaults.string(forKey: self.prefix + "pending") == id,
                      self.notificationAllowed(settings.authorizationStatus) else {
                    if self.defaults.string(forKey: self.prefix + "pending") == id { self.cancelVisit() }
                    return
                }
                let content = UNMutableNotificationContent()
                content.title = "How was your visit?"
                content.body = "Were you at \(visit.name)? Open TableRec to rate your experience."
                content.sound = .default
                let trigger = UNTimeIntervalNotificationTrigger(timeInterval: delay, repeats: false)
                self.center.add(UNNotificationRequest(identifier: id, content: content, trigger: trigger)) { error in
                    DispatchQueue.main.async {
                        if !self.enabled || self.generation != expected || self.defaults.string(forKey: self.prefix + "pending") != id {
                            self.center.removePendingNotificationRequests(withIdentifiers: [id]); return
                        }
                        if error != nil { self.lastCheck = "notificationFailed"; self.cancelVisit(); return }
                        self.lastCheck = "scheduled"
                        // Reserve the cooldown on schedule. Cancelled visits conservatively count
                        // toward limits, so repeat visits cannot spam reminders.
                        var saved = self.cooldowns()
                        saved[visit.key] = Date().timeIntervalSince1970
                        self.defaults.set(saved, forKey: self.prefix + "cooldowns")
                        self.increment("reminders")
                    }
                }
            }
        }
    }
    func locationManager(_ manager: CLLocationManager, didExitRegion region: CLRegion) {
        if region.identifier == regionID { lastCheck = "departed"; cancelVisit() }
    }
    func locationManager(_ manager: CLLocationManager, monitoringDidFailFor region: CLRegion?, withError error: Error) {
        if region?.identifier == regionID { lastCheck = "regionFailed"; cancelVisit() }
    }
}

@objc(TableRecRatingRemindersPlugin)
public class TableRecRatingRemindersPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TableRecRatingRemindersPlugin"
    public let jsName = "TableRecRatingReminders"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setEnabled", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "syncAccount", returnType: CAPPluginReturnPromise)
    ]
    @objc func status(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let service = TableRecRatingReminderService.shared
            service.restore { service.status { call.resolve($0) } }
        }
    }
    @objc func setEnabled(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let service = TableRecRatingReminderService.shared
            if call.getBool("enabled") == true {
                guard let account = call.getString("account"), UUID(uuidString: account) != nil else {
                    call.reject("A signed-in account is required."); return
                }
                service.enable(account: account) { call.resolve($0) }
            } else {
                service.disable()
                service.status { call.resolve($0) }
            }
        }
    }
    @objc func syncAccount(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            TableRecRatingReminderService.shared.syncAccount(call.getString("account"))
            call.resolve()
        }
    }
}
