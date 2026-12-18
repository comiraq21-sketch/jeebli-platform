package com.jeebli.customer_app

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.view.View
import android.webkit.WebView
import android.webkit.WebViewClient
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import io.flutter.plugin.common.StandardMessageCodec
import io.flutter.plugin.platform.PlatformView
import io.flutter.plugin.platform.PlatformViewFactory

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)

        // 1. Native Android Share Channel
        MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            "com.jeebli.customer_app/share"
        ).setMethodCallHandler { call, result ->
            if (call.method == "shareText") {
                val text = call.argument<String>("text") ?: ""
                val title = call.argument<String>("title") ?: "مشاركة الدعوة"
                val pkg = call.argument<String>("package")
                val intent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_TEXT, text)
                }
                if (!pkg.isNullOrEmpty()) {
                    val targeted = Intent(intent).apply { setPackage(pkg) }
                    if (targeted.resolveActivity(packageManager) != null) {
                        startActivity(targeted)
                        result.success(true)
                        return@setMethodCallHandler
                    }
                }
                val chooser = Intent.createChooser(intent, title)
                startActivity(chooser)
                result.success(true)
            } else {
                result.notImplemented()
            }
        }

        // 2. Native Embedded In-App Browser WebView PlatformView
        flutterEngine.platformViewsController.registry.registerViewFactory(
            "com.jeebli.customer_app/inapp_webview",
            InAppWebViewFactory()
        )
    }
}

class InAppWebViewFactory : PlatformViewFactory(StandardMessageCodec.INSTANCE) {
    override fun create(context: Context, viewId: Int, args: Any?): PlatformView {
        val params = args as? Map<*, *>
        val url = params?.get("url") as? String ?: ""
        return InAppWebViewPlatformView(context, url)
    }
}

@SuppressLint("SetJavaScriptEnabled")
class InAppWebViewPlatformView(context: Context, url: String) : PlatformView {
    private val webView: WebView = WebView(context).apply {
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.loadWithOverviewMode = true
        settings.useWideViewPort = true
        webViewClient = WebViewClient()
        if (url.isNotBlank()) {
            loadUrl(url)
        }
    }

    override fun getView(): View = webView

    override fun dispose() {
        webView.destroy()
    }
}
