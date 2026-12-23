// Looks at the Claude desktop app's buttons through the macOS Accessibility API.
// Prints a line when the state changes: working | needs | idle
import Cocoa
import ApplicationServices

setbuf(stdout, nil)
let prompt = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary
if !AXIsProcessTrustedWithOptions(prompt) { print("noaccess"); exit(1) }

func attr(_ e: AXUIElement, _ name: String) -> AnyObject? {
    var v: CFTypeRef?
    return AXUIElementCopyAttributeValue(e, name as CFString, &v) == .success ? v : nil
}

func scan(_ e: AXUIElement, _ depth: Int, _ budget: inout Int, _ working: inout Bool, _ needs: inout Bool) {
    if depth > 60 || budget <= 0 { return }
    budget -= 1
    if (attr(e, kAXRoleAttribute) as? String) == (kAXButtonRole as String) {
        let names = [kAXDescriptionAttribute, kAXTitleAttribute].compactMap { attr(e, $0) as? String }
        for n in names.map({ $0.lowercased() }) {
            if n == "stop response" { working = true }
            if n.hasPrefix("allow once") || n.hasPrefix("allow for this") || n.hasPrefix("always allow") { needs = true }
        }
    }
    for child in (attr(e, kAXChildrenAttribute) as? [AXUIElement]) ?? [] {
        scan(child, depth + 1, &budget, &working, &needs)
    }
}

var last = "idle"
var pid: pid_t = 0
Timer.scheduledTimer(withTimeInterval: 1.5, repeats: true) { _ in
    if getppid() == 1 { exit(0) } // the Pom was closed
    if let claude = NSRunningApplication.runningApplications(withBundleIdentifier: "com.anthropic.claudefordesktop").first {
        let ax = AXUIElementCreateApplication(claude.processIdentifier)
        if pid != claude.processIdentifier {
            pid = claude.processIdentifier
            // Electron apps only expose their web content after this is set
            AXUIElementSetAttributeValue(ax, "AXManualAccessibility" as CFString, kCFBooleanTrue)
        }
        var working = false, needs = false, budget = 6000
        if let windows = attr(ax, kAXWindowsAttribute) as? [AXUIElement], !windows.isEmpty {
            for w in windows { scan(w, 0, &budget, &working, &needs) }
            let now = needs ? "needs" : (working ? "working" : "idle")
            if now != last { print(now); last = now }
        }
    }
}
RunLoop.main.run()
