import UIKit

/// The bar above the web view while it signs in on another site (EngineViewController): the host name of the page on
/// screen, Cancel, and from the second page on a way back, since an iPhone has no Back of its own. It is a view of the
/// app's beside the web view, which starts below it, so no page can draw on it or move it.
final class SignInBar: UIView {
    private static let color = UIColor { $0.userInterfaceStyle == .dark
        ? UIColor(red: 0x21 / 255, green: 0x1F / 255, blue: 0x24 / 255, alpha: 1)
        : UIColor(red: 0xF6 / 255, green: 0xF3 / 255, blue: 0xF0 / 255, alpha: 1)
    }
    private static let actionColor = UIColor { $0.userInterfaceStyle == .dark
        ? UIColor(red: 0xF4 / 255, green: 0xA3 / 255, blue: 0x5D / 255, alpha: 1)
        : UIColor(red: 0x8A / 255, green: 0x3F / 255, blue: 0x08 / 255, alpha: 1)
    }

    private let name = UILabel()
    private let backButton = UIButton(type: .system)

    init(cancel: @escaping () -> Void, back: @escaping () -> Void) {
        super.init(frame: .zero)
        backgroundColor = Self.color
        accessibilityIdentifier = "sign_in_bar"
        maximumContentSizeCategory = .accessibilityLarge
        translatesAutoresizingMaskIntoConstraints = false

        name.font = .preferredFont(forTextStyle: .body)
        name.adjustsFontForContentSizeCategory = true
        name.textColor = .label
        // The end of a long name says whose site it is, so the start gives way.
        name.lineBreakMode = .byTruncatingHead
        name.accessibilityIdentifier = "sign_in_bar_host"
        name.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)

        backButton.setImage(UIImage(systemName: "chevron.backward"), for: .normal)
        backButton.tintColor = Self.actionColor
        backButton.accessibilityLabel = Strings.back
        backButton.accessibilityIdentifier = "sign_in_bar_back"
        backButton.isHidden = true
        backButton.addAction(UIAction { _ in back() }, for: .touchUpInside)

        let cancelButton = UIButton(type: .system, primaryAction: UIAction(title: Strings.cancel) { _ in cancel() })
        cancelButton.tintColor = Self.actionColor
        cancelButton.titleLabel?.font = .preferredFont(forTextStyle: .body)
        cancelButton.titleLabel?.adjustsFontForContentSizeCategory = true
        cancelButton.accessibilityIdentifier = "sign_in_bar_cancel"
        cancelButton.setContentCompressionResistancePriority(.required, for: .horizontal)
        // The name takes the width that is left.
        for button in [backButton, cancelButton] { button.setContentHuggingPriority(.required, for: .horizontal) }

        let row = UIStackView(arrangedSubviews: [backButton, name, cancelButton])
        row.alignment = .center
        row.spacing = 12
        row.translatesAutoresizingMaskIntoConstraints = false
        addSubview(row)
        NSLayoutConstraint.activate([
            row.topAnchor.constraint(equalTo: safeAreaLayoutGuide.topAnchor),
            row.bottomAnchor.constraint(equalTo: bottomAnchor),
            row.leadingAnchor.constraint(equalTo: safeAreaLayoutGuide.leadingAnchor, constant: 16),
            row.trailingAnchor.constraint(equalTo: safeAreaLayoutGuide.trailingAnchor, constant: -16),
            row.heightAnchor.constraint(greaterThanOrEqualToConstant: 44),
            backButton.widthAnchor.constraint(greaterThanOrEqualToConstant: 44),
            backButton.heightAnchor.constraint(greaterThanOrEqualToConstant: 44),
            cancelButton.widthAnchor.constraint(greaterThanOrEqualToConstant: 44),
            cancelButton.heightAnchor.constraint(greaterThanOrEqualToConstant: 44),
        ])
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    /// Names the page's host, and shows the way back when there is an earlier page of the sign-in.
    func show(_ host: String, canGoBack: Bool) {
        backButton.isHidden = !canGoBack
        guard host != name.text else { return }
        name.text = host
        name.accessibilityLabel = Strings.signInBar(host)
        UIAccessibility.post(notification: .announcement, argument: name.accessibilityLabel)
    }
}
