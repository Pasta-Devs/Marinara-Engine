import BackgroundTasks
import EngineCore
import UIKit

/// Lets the Engine on this phone finish what it has in hand (LocalEngine.sinceWork) once the app is off the screen: a
/// reply, a chapter, an import. iOS stops an app a few seconds after the person leaves it, unless the app asks for more
/// time, and the app gives that time back as soon as the work is done and written. With nothing in hand the core only
/// writes its last changes, and iOS stops the app as it always did.
///
/// The time comes from two places:
///
/// - A background task of UIKit's, on every iOS: about half a minute in all.
/// - A continued processing task of BackgroundTasks', from iOS 26: for as long as the work takes, while iOS has the
///   resources for it. iOS shows it as a Live Activity with its progress and a way to stop it, and when resources run
///   short it first ends the tasks whose progress stands still. An app may ask for one only while it is in front and for
///   something the person started, so this class asks as the person leaves, with work in hand, and gives it up when they
///   come back: asked for with each reply, it would show over the app on a phone without a Dynamic Island. iOS refuses
///   it where Background App Refresh is off, and in a simulator, and then there is the half minute.
///
/// Neither is a background mode, and the app declares none.
///
/// The core's page and the interface's run for as long as the app does (CorePage.runOn).
@MainActor
final class BackgroundWork {
    /// BGTaskSchedulerPermittedIdentifiers in Info.plist, which mobile/scripts/check-ios-release.sh compares.
    private static let identifier = "net.marinaraengine.app.reply"
    /// A chapter is several replies in a row: the work is done when this many seconds have passed without any.
    private static let pause = 5.0
    /// With this many seconds of the half minute left the core writes its changes every second, so that whatever iOS cuts
    /// off is the reply alone.
    private static let margin = 10.0

    private weak var main: MainViewController?
    private var task = UIBackgroundTaskIdentifier.invalid
    /// The continued processing task while it runs, and whether iOS was asked for one.
    private var continued: BGTask?
    private var startedAt = Date.distantPast
    private var isAsked = false
    /// The one that asked last. The app names itself to iOS once, because a second time ends it.
    private static weak var asker: BackgroundWork?
    private static let isRegistered = BGTaskScheduler.shared.register(forTaskWithIdentifier: identifier, using: .main) { task in
        MainActor.assumeIsolated {
            guard #available(iOS 26, *), let asker, let task = task as? BGContinuedProcessingTask else {
                return task.setTaskCompleted(success: false)
            }
            asker.start(task)
        }
    }
    /// Looks once a second whether the work is done, from when the app gets time until it gives it back.
    private var clock: Timer?
    private var isWriting = false
    /// The app gives its time back as soon as the write on its way has ended, whatever is still in hand.
    private var isEnding = false
    /// Whether iOS is told that the work was done: the storage refused nothing, and the time did not end first.
    private var isWell = true
    /// How often the person has left.
    private var leaves = 0

    init(main: MainViewController) {
        self.main = main
    }

    /// The app is still in front, but no longer the one the person uses: they leave it, or open Control Center.
    @available(iOS 17.4, *)
    func willLeave() {
        guard #available(iOS 26, *), main?.phone?.sinceWork == 0, !isAsked else { return }
        guard Self.isRegistered else { return Trace.note("Info.plist does not permit \(Self.identifier)") }
        Self.asker = self
        let request = BGContinuedProcessingTaskRequest(
            identifier: Self.identifier, title: Strings.workTitle, subtitle: Strings.workSubtitle)
        do {
            try BGTaskScheduler.shared.submit(request)
            isAsked = true
        } catch {
            Trace.note("iOS gives the work in hand no more than its half minute: \(error)")
        }
    }

    /// The app is off the screen.
    @available(iOS 17.4, *)
    func left() {
        guard main?.phone != nil else { return }
        leaves += 1
        isEnding = false
        isWell = true
        if task == .invalid {
            task = UIApplication.shared.beginBackgroundTask(withName: "reply") { [self] in halfMinuteOver() }
        }
        write()
        startClock()
    }

    /// The person is back.
    @available(iOS 17.4, *)
    func cameBack() {
        guard isAsked || clock != nil else { return }
        isEnding = true
        if !isWriting { rest() }
    }

    /// Writes every pending save, and rests when nothing is in hand then.
    @available(iOS 17.4, *)
    private func write() {
        guard !isWriting else { return }
        guard let phone = main?.phone else {
            isWell = false
            return rest()
        }
        isWriting = true
        let leave = leaves
        phone.flush { [weak self] error in
            if let error { Trace.note("The core could not write its last changes: \(error)") }
            guard let self else { return }
            isWriting = false
            if error != nil { isWell = false }
            // They came back and left again meanwhile, and what changed in between may not be in this one.
            guard leave == leaves else { return write() }
            if isEnding || (clock != nil && phone.sinceWork > Self.pause) { rest() }
        }
    }

    private func startClock() {
        guard clock == nil else { return }
        clock = .scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated {
                guard let self, #available(iOS 17.4, *) else { return }
                self.tick()
            }
        }
    }

    @available(iOS 17.4, *)
    private func tick() {
        if #available(iOS 26, *), let progress = (continued as? BGContinuedProcessingTask)?.progress {
            // Nobody knows how long a reply will be, so this is an estimate: half after a minute, three quarters after
            // three, and never the whole.
            let seconds = Date().timeIntervalSince(startedAt)
            progress.completedUnitCount = Int64(Double(progress.totalUnitCount) * seconds / (seconds + 60))
        }
        let isShort = continued == nil && UIApplication.shared.backgroundTimeRemaining < Self.margin
        if isShort || main?.phone.map({ $0.sinceWork > Self.pause }) != false { write() }
    }

    /// The app gives its time back, and iOS stops it if it is off the screen.
    @available(iOS 17.4, *)
    private func rest() {
        isEnding = false
        clock?.invalidate()
        clock = nil
        if isAsked { BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: Self.identifier) }
        isAsked = false
        if #available(iOS 26, *), isWell, let progress = (continued as? BGContinuedProcessingTask)?.progress {
            progress.completedUnitCount = progress.totalUnitCount
        }
        continued?.setTaskCompleted(success: isWell)
        continued = nil
        endHalfMinute()
    }

    // MARK: The half minute

    private func halfMinuteOver() {
        guard #available(iOS 17.4, *), continued == nil else { return endHalfMinute() }
        Trace.note("iOS stops the app with work in hand")
        isWell = false
        rest()
    }

    private func endHalfMinute() {
        guard task != .invalid else { return }
        UIApplication.shared.endBackgroundTask(task)
        task = .invalid
    }

    // MARK: The continued processing task

    @available(iOS 26, *)
    private func start(_ task: BGContinuedProcessingTask) {
        // It may come after the person did, or after the work's end.
        guard isAsked else { return task.setTaskCompleted(success: true) }
        // One asked for before a short return may come only now, ahead of the one asked for since.
        continued?.setTaskCompleted(success: true)
        continued = task
        startedAt = Date()
        task.progress.totalUnitCount = 1_000_000_000
        task.expirationHandler = { [weak self] in
            DispatchQueue.main.async { self?.stop(task) }
        }
        startClock()
    }

    /// The person stopped it, or iOS did, which it does not say. The app has a moment to write in, and a write that takes
    /// longer goes on in what is left of the half minute.
    @available(iOS 26, *)
    private func stop(_ task: BGContinuedProcessingTask) {
        guard continued === task else { return }
        Trace.note("iOS ended the time for the work in hand")
        isWell = false
        isEnding = true
        write()
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [self] in
            guard continued === task else { return }
            guard isWriting, self.task != .invalid else { return rest() }
            continued = nil
            task.setTaskCompleted(success: false)
        }
    }
}
