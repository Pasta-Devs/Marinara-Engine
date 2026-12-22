import UIKit

/// The app's sign-in dialog for an HTTP Basic challenge from the saved Engine's origin. "Remember on this phone" is off
/// until the user turns it on. The app never logs what is typed.
final class SignInViewController: UIViewController, UITextFieldDelegate {
    struct Entry {
        var user: String
        var password: String
        var remember: Bool
    }

    private let host: String
    private var done: ((Entry?) -> Void)?
    private let user = UITextField()
    private let password = UITextField()
    private let remember = UISwitch()

    init(host: String, done: @escaping (Entry?) -> Void) {
        self.host = host
        self.done = done
        super.init(nibName: nil, bundle: nil)
        modalPresentationStyle = .formSheet
        isModalInPresentation = true
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        sheetPresentationController?.detents = [.medium(), .large()]

        let title = UILabel()
        title.text = Strings.signInTitle
        title.font = .preferredFont(forTextStyle: .title2)
        title.adjustsFontForContentSizeCategory = true
        title.accessibilityTraits = .header

        let message = UILabel()
        message.text = Strings.signInMessage(host)
        message.font = .preferredFont(forTextStyle: .body)
        message.adjustsFontForContentSizeCategory = true
        message.numberOfLines = 0

        for (field, placeholder, id) in [
            (user, Strings.signInUser, "sign_in_user"), (password, Strings.signInPassword, "sign_in_password"),
        ] {
            field.placeholder = placeholder
            field.accessibilityLabel = placeholder
            field.accessibilityIdentifier = id
            field.borderStyle = .roundedRect
            field.font = .preferredFont(forTextStyle: .body)
            field.adjustsFontForContentSizeCategory = true
            field.autocapitalizationType = .none
            field.autocorrectionType = .no
            field.spellCheckingType = .no
            field.delegate = self
        }
        user.textContentType = .username
        user.returnKeyType = .next
        password.textContentType = .password
        password.isSecureTextEntry = true
        password.returnKeyType = .go

        let rememberLabel = UILabel()
        rememberLabel.text = Strings.signInRemember
        rememberLabel.font = .preferredFont(forTextStyle: .body)
        rememberLabel.adjustsFontForContentSizeCategory = true
        rememberLabel.numberOfLines = 0
        remember.isOn = false
        remember.accessibilityLabel = Strings.signInRemember
        remember.accessibilityIdentifier = "sign_in_remember"
        let rememberRow = UIStackView(arrangedSubviews: [rememberLabel, remember])
        rememberRow.spacing = 12
        rememberRow.alignment = .center

        let cancel = UIButton(type: .system, primaryAction: UIAction(title: Strings.cancel) { [weak self] _ in
            self?.finish(nil)
        })
        cancel.accessibilityIdentifier = "sign_in_cancel"
        let signIn = UIButton(type: .system, primaryAction: UIAction(title: Strings.signInButton) { [weak self] _ in
            self?.submit()
        })
        signIn.accessibilityIdentifier = "sign_in_button"
        signIn.titleLabel?.font = .preferredFont(forTextStyle: .headline)
        let buttons = UIStackView(arrangedSubviews: [UIView(), cancel, signIn])
        buttons.spacing = 24

        let stack = UIStackView(arrangedSubviews: [title, message, user, password, rememberRow, buttons])
        stack.axis = .vertical
        stack.spacing = 16
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        let margins = view.layoutMarginsGuide
        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 24),
            stack.leadingAnchor.constraint(equalTo: margins.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: margins.trailingAnchor),
            stack.bottomAnchor.constraint(lessThanOrEqualTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -16),
        ])
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        user.becomeFirstResponder()
    }

    func textFieldShouldReturn(_ textField: UITextField) -> Bool {
        if textField === user { password.becomeFirstResponder() } else { submit() }
        return false
    }

    private func submit() {
        finish(Entry(user: user.text ?? "", password: password.text ?? "", remember: remember.isOn))
    }

    private func finish(_ entry: Entry?) {
        guard let done else { return }
        self.done = nil
        view.endEditing(true)
        dismiss(animated: true)
        done(entry)
    }
}
