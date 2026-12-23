// Reads upcoming events from macOS Calendar, which syncs your Google account.
// Usage: PomCalendar <account email> <output json file> [hours ahead, default 3]. Writes the file and exits.
import EventKit
import Foundation

let args = CommandLine.arguments
guard args.count >= 3 else { exit(2) }
let account = args[1].lowercased()
let out = URL(fileURLWithPath: args[2])
let hours = args.count > 3 ? (Double(args[3]) ?? 3) : 3

func finish(_ obj: [String: Any]) -> Never {
    if let data = try? JSONSerialization.data(withJSONObject: obj) { try? data.write(to: out, options: .atomic) }
    exit(0)
}

let store = EKEventStore()
let linkPattern = try! NSRegularExpression(
    pattern: #"https://(meet\.google\.com|[\w.-]*zoom\.us|teams\.microsoft\.com|teams\.live\.com)/[^\s<>"')]+"#)

func read() -> Never {
    store.refreshSourcesIfNecessary() // asks macOS to fetch new events from Google; they show up on the next check
    let all = store.calendars(for: .event).filter { $0.type != .subscription && $0.type != .birthday }
    let mine = all.filter { $0.title.lowercased() == account || $0.source.title.lowercased() == account }
    let watched = mine.isEmpty ? all : mine
    let now = Date()
    let range = store.predicateForEvents(withStart: now.addingTimeInterval(-3600), end: now.addingTimeInterval(hours * 3600),
                                         calendars: watched)
    let iso = ISO8601DateFormatter()
    let events: [[String: Any]] = store.events(matching: range).map { e in
        let text = [e.url?.absoluteString, e.location, e.notes].compactMap { $0 }.joined(separator: " ")
        let match = linkPattern.firstMatch(in: text, range: NSRange(text.startIndex..., in: text))
        let link = match.flatMap { Range($0.range, in: text) }.map { String(text[$0]) }
        let declined = e.attendees?.contains { $0.isCurrentUser && $0.participantStatus == .declined } ?? false
        var o: [String: Any] = [
            "id": e.calendarItemExternalIdentifier ?? e.eventIdentifier ?? "",
            "title": e.title ?? "", "start": iso.string(from: e.startDate),
            "allDay": e.isAllDay, "cancelled": e.status == .canceled, "declined": declined,
        ]
        if let link { o["link"] = link }
        return o
    }
    finish(["matched": !mine.isEmpty, "events": events,
            "calendars": watched.map { "\($0.source.title) / \($0.title)" }])
}

let answer: (Bool, Error?) -> Void = { granted, _ in granted ? read() : finish(["error": "noaccess"]) }
if #available(macOS 14.0, *) { store.requestFullAccessToEvents(completion: answer) }
else { store.requestAccess(to: .event, completion: answer) }
dispatchMain()
