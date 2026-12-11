package app.arche.tracker;

import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.webkit.*;
import android.view.*;
import android.widget.Toast;
import java.io.*;
import java.util.*;

public class Main extends Activity {
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private String pendingFile;
    private static final String HOST = "appassets.androidplatform.net";
    private static final String ORIGIN = "https://" + HOST;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setOnApplyWindowInsetsListener((v,insets) -> {
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(), insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        setContentView(web);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        web.addJavascriptInterface(new Device(), "ArcheDevice");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest req) {
                return !ORIGIN.equals(req.getUrl().getScheme() + "://" + req.getUrl().getAuthority());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest req) {
                Uri uri = req.getUrl();
                String path = uri.getPath();
                if (HOST.equals(uri.getAuthority()) && "https".equals(uri.getScheme()) && path != null && !path.contains("..")) {
                    String mime = path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" : path.endsWith(".png") ? "image/png" : path.endsWith(".html") ? "text/html" : "application/json";
                    try { return new WebResourceResponse(mime, "UTF-8", getAssets().open(path.substring(1))); }
                    catch (IOException ignored) {}
                }
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Missing", Collections.emptyMap(), null);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = cb;
                startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), 1);
                return true;
            }
        });
        web.loadUrl(ORIGIN + "/index.html");
    }
    public class Device {
        @JavascriptInterface public void exportFile(String name, String content, String type) {
            runOnUiThread(() -> {
                pendingFile = content;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                startActivityForResult(i.setType(type.split(";")[0]).putExtra(Intent.EXTRA_TITLE,name),2);
            });
        }
        @JavascriptInterface public boolean notificationsAllowed() {
            return getSystemService(NotificationManager.class).areNotificationsEnabled();
        }
        @JavascriptInterface public void askNotifications() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},3);
                else notifyPermission();
            });
        }
        @JavascriptInterface public void schedule(String cadence, int weekday, String time, String logged) {
            getSharedPreferences("alerts",0).edit().putString("cadence",cadence).putInt("weekday",weekday).putString("time",time).putString("logged",logged).apply();
            Reminder.schedule(Main.this);
        }
    }
    private void notifyPermission() {
        web.evaluateJavascript("window.dispatchEvent(new Event('arche-permission'))",null);
    }
    @Override public void onRequestPermissionsResult(int code,String[] perms,int[] results) {
        super.onRequestPermissionsResult(code,perms,results);
        if(code==3) notifyPermission();
    }
    @Override protected void onActivityResult(int code,int result,Intent data) {
        super.onActivityResult(code,result,data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if(code==1 && chooser!=null) { chooser.onReceiveValue(uri==null ? null : new Uri[]{uri}); chooser=null; }
        if(code==2 && uri!=null && pendingFile!=null) {
            try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")) { out.write(pendingFile.getBytes("UTF-8")); }
            catch(IOException e) { Toast.makeText(this,"Could not save file",Toast.LENGTH_LONG).show(); }
        }
        if(code==2) pendingFile=null;
    }
    @Override public void onBackPressed() {
        web.evaluateJavascript("document.querySelector('dialog[open]') ? (document.querySelector('dialog[open]').close(),true) : false", result -> {
            if (!"true".equals(result)) { if(web.canGoBack()) web.goBack(); else finish(); }
        });
    }
}
