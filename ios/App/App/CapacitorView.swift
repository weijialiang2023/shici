import SwiftUI
import Capacitor

public final class ShiciBridgeViewController: CAPBridgeViewController {
    override public func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(ShiciStoreKitPlugin())
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> ShiciBridgeViewController {
        ShiciBridgeViewController()
    }

    public func updateUIViewController(_ vc: ShiciBridgeViewController, context: Context) {}
}
