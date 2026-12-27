package com.lakshyastudy.app;

import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        enableHighRefreshRate();
        optimizeWebViewPerformance();
    }

    @Override
    public void onResume() {
        super.onResume();
        enableHighRefreshRate();
    }

    /**
     * Requests the device's highest supported display refresh rate (90Hz / 120Hz / 144Hz adaptive)
     * matching the current physical screen resolution so animations and scrolling stay silky smooth.
     */
    private void enableHighRefreshRate() {
        Window window = getWindow();
        if (window == null) return;

        window.addFlags(WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            Display display = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                display = getDisplay();
            } else {
                display = window.getWindowManager().getDefaultDisplay();
            }

            if (display != null) {
                Display.Mode currentMode = display.getMode();
                Display.Mode[] supportedModes = display.getSupportedModes();
                Display.Mode bestMode = currentMode;

                for (Display.Mode mode : supportedModes) {
                    boolean sameResolution =
                        mode.getPhysicalWidth() == currentMode.getPhysicalWidth() &&
                        mode.getPhysicalHeight() == currentMode.getPhysicalHeight();
                    if (sameResolution && mode.getRefreshRate() > bestMode.getRefreshRate()) {
                        bestMode = mode;
                    }
                }

                WindowManager.LayoutParams params = window.getAttributes();
                params.preferredDisplayModeId = bestMode.getModeId();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    params.preferredRefreshRate = bestMode.getRefreshRate();
                }
                window.setAttributes(params);
            }
        }
    }

    private void optimizeWebViewPerformance() {
        if (this.bridge == null || this.bridge.getWebView() == null) return;
        WebView webView = this.bridge.getWebView();
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);

        WebSettings settings = webView.getSettings();
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setMediaPlaybackRequiresUserGesture(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            settings.setOffscreenPreRaster(true);
        }
    }
}
