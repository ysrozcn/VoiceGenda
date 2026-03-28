import ExpoModulesCore
import StoreKit
import SwiftUI
import UIKit

@available(iOS 17.0, *)
private struct SubscriptionStoreHostView: View {
  let productIDs: [String]
  let privacyURL: URL?
  let termsURL: URL?

  private var isPad: Bool {
    UIDevice.current.userInterfaceIdiom == .pad
  }

  var body: some View {
    let store = SubscriptionStoreView(productIDs: productIDs)
      .modifier(SubscriptionPolicyModifier(privacyURL: privacyURL, termsURL: termsURL))

    if isPad {
      // iPad: kenarlarda boşluk + arka plan; dar telefon sütununu geniş ekranda daha dengeli gösterir.
      ZStack {
        Color(uiColor: .secondarySystemGroupedBackground)
          .ignoresSafeArea()
        store
          .frame(maxWidth: 720)
          .frame(maxWidth: .infinity, maxHeight: .infinity)
          .padding(.horizontal, 28)
          .padding(.vertical, 20)
      }
    } else {
      store
    }
  }
}

/// App Store Guideline 3.1.2 — policy buttons; see `subscriptionStorePolicyDestination` on SubscriptionStoreView.
@available(iOS 17.0, *)
private struct SubscriptionPolicyModifier: ViewModifier {
  let privacyURL: URL?
  let termsURL: URL?

  func body(content: Content) -> some View {
    if let p = privacyURL, let t = termsURL {
      content
        .subscriptionStorePolicyDestination(url: p, for: .privacyPolicy)
        .subscriptionStorePolicyDestination(url: t, for: .termsOfService)
    } else if let p = privacyURL {
      content.subscriptionStorePolicyDestination(url: p, for: .privacyPolicy)
    } else if let t = termsURL {
      content.subscriptionStorePolicyDestination(url: t, for: .termsOfService)
    } else {
      content
    }
  }
}

/// Retains itself until the sheet is dismissed so `UIAdaptivePresentationControllerDelegate` stays alive.
@available(iOS 17.0, *)
private func presentSubscriptionStoreOnIOS17(
  productIds: [String],
  privacyUrl: String?,
  termsUrl: String?,
  promise: Promise
) {
  let presenter = SubscriptionStorePresenter(promise: promise)
  presenter.present(productIDs: productIds, privacyURLString: privacyUrl, termsURLString: termsUrl)
}

@available(iOS 17.0, *)
private final class SubscriptionStorePresenter: NSObject, UIAdaptivePresentationControllerDelegate {
  private var selfRetain: SubscriptionStorePresenter?
  private let promise: Promise

  init(promise: Promise) {
    self.promise = promise
    super.init()
  }

  func present(productIDs: [String], privacyURLString: String?, termsURLString: String?) {
    selfRetain = self

    let privacyURL = privacyURLString.flatMap { URL(string: $0) }
    let termsURL = termsURLString.flatMap { URL(string: $0) }

    let rootView = SubscriptionStoreHostView(
      productIDs: productIDs,
      privacyURL: privacyURL,
      termsURL: termsURL
    )

    let host = UIHostingController(rootView: rootView)
    let idiom = UIDevice.current.userInterfaceIdiom

    if idiom == .pad {
      // iPad: ortalanmış form sheet — tam genişlik yerine okunabilir panel (HIG’e yakın).
      host.modalPresentationStyle = .formSheet
      let screen = UIScreen.main.bounds
      let w = min(screen.width * 0.72, 780)
      let h = min(screen.height * 0.88, 920)
      host.preferredContentSize = CGSize(width: w, height: h)
      host.sheetPresentationController?.prefersGrabberVisible = false
    } else {
      host.modalPresentationStyle = .pageSheet
      host.sheetPresentationController?.prefersGrabberVisible = true
    }
    host.presentationController?.delegate = self

    guard let presenter = UIViewController.expoTopMost() else {
      promise.reject("E_NO_WINDOW", "Could not find a view controller to present the subscription store.")
      selfRetain = nil
      return
    }

    presenter.present(host, animated: true)
  }

  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
    promise.resolve(nil)
    selfRetain = nil
  }
}

private extension UIViewController {
  static func expoTopMost(from base: UIViewController? = nil) -> UIViewController? {
    let root: UIViewController?
    if let base {
      root = base
    } else if let scene = UIApplication.shared.connectedScenes.first as? UIWindowScene,
              let window = scene.windows.first(where: { $0.isKeyWindow }) {
      root = window.rootViewController
    } else {
      root = nil
    }

    guard let root else { return nil }

    if let presented = root.presentedViewController {
      return expoTopMost(from: presented)
    }
    if let nav = root as? UINavigationController, let visible = nav.visibleViewController {
      return expoTopMost(from: visible)
    }
    if let tab = root as? UITabBarController, let selected = tab.selectedViewController {
      return expoTopMost(from: selected)
    }
    return root
  }
}

public final class ExpoStorekitSubscriptionViewModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ExpoStorekitSubscriptionView")

    Constants {
      if #available(iOS 17.0, *) {
        return ["isSubscriptionStoreAvailable": true] as [String: Any?]
      }
      return ["isSubscriptionStoreAvailable": false] as [String: Any?]
    }

    AsyncFunction("presentSubscriptionStoreAsync") { (productIds: [String], privacyUrl: String?, termsUrl: String?, promise: Promise) in
      let ids = productIds.filter { !$0.isEmpty }
      guard !ids.isEmpty else {
        promise.reject("E_NO_PRODUCTS", "No subscription product identifiers were provided.")
        return
      }

      DispatchQueue.main.async {
        guard #available(iOS 17.0, *) else {
          promise.reject("E_IOS_VERSION", "SubscriptionStoreView requires iOS 17 or later.")
          return
        }
        presentSubscriptionStoreOnIOS17(productIds: ids, privacyUrl: privacyUrl, termsUrl: termsUrl, promise: promise)
      }
    }
  }
}
