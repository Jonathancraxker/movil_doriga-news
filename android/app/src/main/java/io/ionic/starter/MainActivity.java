package io.ionic.starter;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        handleWidgetIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleWidgetIntent(intent);
    }

    private void handleWidgetIntent(Intent intent) {
        if (intent != null && intent.hasExtra("noticia_id")) {
            String noticiaId = intent.getStringExtra("noticia_id");
            if (noticiaId != null && !noticiaId.isEmpty() && !"-1".equals(noticiaId)) {
                // 1. Guardar en CapacitorStorage para que @capacitor/preferences lo lea al arrancar React
                SharedPreferences prefs = getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
                prefs.edit().putString("widget_noticia_id", noticiaId).apply();

                // 2. Si el WebView ya está activo, disparar navegación inmediata
                if (this.bridge != null && this.bridge.getWebView() != null) {
                    this.bridge.getWebView().post(() -> {
                        String js = "window.dispatchEvent(new CustomEvent('widgetOpenNoticia', { detail: '" + noticiaId + "' }));";
                        this.bridge.getWebView().evaluateJavascript(js, null);
                    });
                }
            }
        }
    }
}