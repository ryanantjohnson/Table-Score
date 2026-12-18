import Foundation

@main struct RatingReminderPolicyTest {
    static func main() {
        let now = Date(timeIntervalSince1970: 2_000_000_000)
        precondition(TableRecReminderPolicy.delay(arrival: now, now: now) == 1800)
        precondition(TableRecReminderPolicy.delay(arrival: now.addingTimeInterval(-1200), now: now) == 600)
        precondition(TableRecReminderPolicy.delay(arrival: now.addingTimeInterval(-1800), now: now) == 1)
        precondition(TableRecReminderPolicy.delay(arrival: now.addingTimeInterval(60), now: now) == nil)
        precondition(TableRecReminderPolicy.delay(arrival: now.addingTimeInterval(-50000), now: now) == nil)
        precondition(TableRecReminderPolicy.hasAccurateVisit(35))
        precondition(!TableRecReminderPolicy.hasAccurateVisit(100))
        precondition(!TableRecReminderPolicy.hasAccurateVisit(-1))
        precondition(TableRecReminderPolicy.matchIndex(distances: [100, 14, 60]) == 1)
        precondition(TableRecReminderPolicy.matchIndex(distances: [10, 20]) == nil)
        precondition(TableRecReminderPolicy.matchIndex(distances: [45]) == nil)
        precondition(TableRecReminderPolicy.matchIndex(distances: []) == nil)
        precondition(TableRecReminderPolicy.canRemind(dailyCount: 0, lastVenueAt: nil, now: now))
        precondition(!TableRecReminderPolicy.canRemind(dailyCount: 2, lastVenueAt: nil, now: now))
        precondition(!TableRecReminderPolicy.canRemind(dailyCount: 1, lastVenueAt: now.addingTimeInterval(-600), now: now))
        precondition(TableRecReminderPolicy.canRemind(dailyCount: 1, lastVenueAt: now.addingTimeInterval(-86401), now: now))
        print("PASS: 30-minute dwell, stale and inaccurate visits, ambiguous matches, daily and per-venue limits")
    }
}
