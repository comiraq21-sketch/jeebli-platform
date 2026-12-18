package com.jeebli.rider_app

import android.content.Intent
import android.net.Uri
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "com.jeebli.rider_app/native")
            .setMethodCallHandler { call, result ->
                if (call.method == "openMaps") {
                    val lat = call.argument<Double>("lat")
                    val lng = call.argument<Double>("lng")
                    val label = call.argument<String>("label") ?: "وجهة التوصيل"
                    if (lat != null && lng != null) {
                        val uri = Uri.parse("geo:$lat,$lng?q=$lat,$lng(${Uri.encode(label)})")
                        val intent = Intent(Intent.ACTION_VIEW, uri)
                        val resolved = packageManager.queryIntentActivities(intent, 0)
                        if (resolved.isNotEmpty()) {
                            val chooser = Intent.createChooser(intent, "فتح في تطبيق ملاحة")
                            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            try {
                                startActivity(chooser)
                                result.success(true)
                            } catch (e: Exception) {
                                result.success(false)
                            }
                        } else {
                            result.success(false)
                        }
                    } else {
                        result.success(false)
                    }
                } else {
                    result.notImplemented()
                }
            }
    }
}
