import Foundation

// No platform services here: inputs can be checked deterministically on a Mac CI runner.
enum TableRecReminderPolicy {
    static let dwellSeconds: TimeInterval = 30 * 60
    static let maximumVisitAge: TimeInterval = 12 * 60 * 60
    static let cooldownSeconds: TimeInterval = 24 * 60 * 60
    static let maxRemindersPerDay = 2
    static let maxLookupsPerDay = 4
    static let regionRadius: Double = 70
    static func delay(arrival: Date, now: Date) -> TimeInterval? {
        let elapsed = now.timeIntervalSince(arrival)
        guard elapsed >= 0, elapsed <= maximumVisitAge else { return nil }
        return max(1, dwellSeconds - elapsed)
    }
    static func hasAccurateVisit(_ meters: Double) -> Bool {
        meters.isFinite && meters >= 0 && meters <= 45
    }
    // Skip ambiguous matches (food courts, tightly packed storefronts).
    static func matchIndex(distances: [Double]) -> Int? {
        let sorted = distances.enumerated().filter { $0.element.isFinite && $0.element >= 0 }.sorted { $0.element < $1.element }
        guard let nearest = sorted.first, nearest.element <= 40 else { return nil }
        if sorted.count > 1 && sorted[1].element - nearest.element < 25 { return nil }
        return nearest.offset
    }
    static func canRemind(dailyCount: Int, lastVenueAt: Date?, now: Date) -> Bool {
        guard dailyCount < maxRemindersPerDay else { return false }
        return lastVenueAt.map { now.timeIntervalSince($0) >= cooldownSeconds } ?? true
    }
}
