import Foundation
import StoreKit
import UIKit
import Capacitor

@objc(ShiciStoreKitPlugin)
public class ShiciStoreKitPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ShiciStoreKitPlugin"
    public let jsName = "ShiciStoreKit"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getProducts", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restorePurchases", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "manageSubscriptions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "redeemOfferCode", returnType: CAPPluginReturnPromise)
    ]

    private let isoFormatter: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()

    @objc func getProducts(_ call: CAPPluginCall) {
        let ids = call.getArray("productIds", String.self) ?? []
        guard !ids.isEmpty else {
            call.resolve(["products": []])
            return
        }
        Task {
            do {
                let products = try await Product.products(for: Set(ids))
                let list: [[String: Any]] = products.map { product in
                    [
                        "id": product.id,
                        "displayName": product.displayName,
                        "displayPrice": product.displayPrice
                    ]
                }
                call.resolve(["products": list])
            } catch {
                call.reject("无法获取订阅商品信息：\(error.localizedDescription)")
            }
        }
    }

    @objc func purchase(_ call: CAPPluginCall) {
        guard let productId = call.getString("productId"), !productId.isEmpty else {
            call.reject("缺少订阅商品编号")
            return
        }
        let accountTokenString = call.getString("appAccountToken") ?? ""
        Task {
            do {
                let products = try await Product.products(for: [productId])
                guard let product = products.first else {
                    call.reject("未在 App Store 找到对应订阅商品，请稍后再试。")
                    return
                }
                var options: Set<Product.PurchaseOption> = []
                if let uuid = UUID(uuidString: accountTokenString) {
                    options.insert(.appAccountToken(uuid))
                }
                let result = try await product.purchase(options: options)
                switch result {
                case .success(let verification):
                    switch verification {
                    case .verified(let tx):
                        let payload = self.serialize(transaction: tx, jws: verification.jwsRepresentation)
                        await tx.finish()
                        var res = payload
                        res["status"] = "purchased"
                        call.resolve(res)
                    case .unverified(_, let error):
                        call.reject("Apple 交易签名校验失败：\(error.localizedDescription)")
                    }
                case .userCancelled:
                    call.resolve(["status": "cancelled"])
                case .pending:
                    call.resolve(["status": "pending"])
                @unknown default:
                    call.resolve(["status": "cancelled"])
                }
            } catch {
                call.reject("发起订阅失败：\(error.localizedDescription)")
            }
        }
    }

    @objc func restorePurchases(_ call: CAPPluginCall) {
        Task {
            do {
                try await AppStore.sync()
                var restored: [[String: Any]] = []
                for await entitlement in Transaction.currentEntitlements {
                    if case .verified(let tx) = entitlement {
                        if let exp = tx.expirationDate, exp <= Date() { continue }
                        restored.append(self.serialize(transaction: tx, jws: entitlement.jwsRepresentation))
                    }
                }
                call.resolve(["transactions": restored])
            } catch {
                call.reject("恢复购买失败：\(error.localizedDescription)")
            }
        }
    }

    @objc func manageSubscriptions(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let scene = UIApplication.shared.connectedScenes
                .compactMap({ $0 as? UIWindowScene })
                .first else {
                call.reject("无法打开订阅管理界面")
                return
            }
            do {
                try await AppStore.showManageSubscriptions(in: scene)
                call.resolve()
            } catch {
                call.reject("无法打开订阅管理：\(error.localizedDescription)")
            }
        }
    }

    @objc func redeemOfferCode(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let scene = UIApplication.shared.connectedScenes
                .compactMap({ $0 as? UIWindowScene })
                .first else {
                call.reject("无法打开优惠码兑换界面")
                return
            }
            do {
                try await AppStore.presentOfferCodeRedeemSheet(in: scene)
                call.resolve()
            } catch {
                call.reject("无法打开优惠码兑换：\(error.localizedDescription)")
            }
        }
    }

    private func serialize(transaction tx: StoreKit.Transaction, jws: String) -> [String: Any] {
        var dict: [String: Any] = [
            "productId": tx.productID,
            "transactionId": String(tx.id),
            "originalTransactionId": String(tx.originalID),
            "jwsRepresentation": jws
        ]
        if let exp = tx.expirationDate {
            dict["expiresDate"] = isoFormatter.string(from: exp)
        }
        return dict
    }
}
