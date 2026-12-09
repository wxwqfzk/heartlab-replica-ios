import UIKit
import WebKit

final class HeartLabViewController: UIViewController, WKNavigationDelegate {

    private var webView: WKWebView!

    override func loadView() {
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = self
        webView.scrollView.bounces = false
        webView.backgroundColor = UIColor(red: 0.95, green: 0.96, blue: 0.98, alpha: 1.0)
        view = webView
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        loadContent()
    }

    private func loadContent() {
        let fileManager = FileManager.default
        var candidates: [URL] = []
        if let resource = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "web") {
            candidates.append(resource)
        }
        if let included = Bundle.main.resourceURL?.appendingPathComponent("web/index.html"), fileManager.fileExists(atPath: included.path) {
            candidates.append(included)
        }
        guard let url = candidates.first else {
            let label = UILabel(frame: view.bounds)
            label.text = "应用资源缺失"
            label.textAlignment = .center
            label.textColor = .darkGray
            view.addSubview(label)
            return
        }
        webView.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        print("Web load failed: \(error.localizedDescription)")
    }
}
