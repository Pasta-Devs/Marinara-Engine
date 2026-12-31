import WebKit

/// The Engine on this phone, as the view that shows its interface needs it (EngineViewController in the app): LocalEngine
/// is the one there is. An older iOS than the core runs on knows this name too, and has none.
@MainActor
public protocol InterfaceHost: AnyObject {
    /// The interface's origin: what the view compares addresses with, and loads.
    var origin: String { get }
    /// Where the interface's saved files go.
    var saves: InterfaceSaves? { get set }
    /// YouTube's player, which the app shows over the interface.
    var youTube: YouTubePlayer { get }
    /// Puts the interface's scheme and script into a web view's configuration, before the web view is made.
    func attach(to configuration: WKWebViewConfiguration)
    /// The web view is gone: what it was saving or reading stops, and another one may be attached.
    func detach()
    /// Calls back once the web view may load the interface: from then on its frames cannot reach the core.
    func whenGuarded(_ load: @escaping () -> Void)
    /// Whether a navigation may happen, for an address of the interface's scheme; nil for any other address, which the
    /// view decides. A download is started here and its navigation cancelled. `byApp` is whether the view asked for a
    /// load that has not begun.
    func decide(_ action: WKNavigationAction, byApp: Bool) -> WKNavigationActionPolicy?
}
