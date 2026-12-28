package com.aakar.mobile;

import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Base64;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.OutputStream;

/**
 * Save a file where the user chooses (Android "Save to" picker: Downloads, Documents, Drive, SD card ...).
 * JS: Capacitor.Plugins.AakarSave.saveAs({ name, mime, data: base64 }) → { saved, name, uri }
 * Copied into the Android project by mobile/prepare.js; src/ui/akp-android-save.js calls it.
 */
@CapacitorPlugin(name = "AakarSave")
public class AakarSavePlugin extends Plugin {

    @PluginMethod
    public void saveAs(PluginCall call) {
        String name = call.getString("name", "download");
        String mime = call.getString("mime", "application/octet-stream");
        if (call.getString("data") == null) { call.reject("Nothing to save"); return; }
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType(mime);
        i.putExtra(Intent.EXTRA_TITLE, name);
        startActivityForResult(call, i, "picked");
    }

    /** Close Aakar completely: the app ends and leaves the recent-apps list. */
    @PluginMethod
    public void exitApp(PluginCall call) {
        call.resolve();
        getActivity().runOnUiThread(() -> getActivity().finishAndRemoveTask());
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent d = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || d == null || d.getData() == null) {
            JSObject o = new JSObject(); o.put("saved", false); o.put("cancelled", true); call.resolve(o); return;
        }
        Uri uri = d.getData();
        try {
            byte[] bytes = Base64.decode(call.getString("data"), Base64.DEFAULT);
            OutputStream os;
            try { os = getContext().getContentResolver().openOutputStream(uri, "wt"); }   // truncate an existing file
            catch (Exception e) { os = null; }
            if (os == null) os = getContext().getContentResolver().openOutputStream(uri, "w");  // some providers (Drive) only accept "w"
            if (os == null) throw new Exception("cannot open the file for writing");
            try { os.write(bytes); os.flush(); } finally { os.close(); }
            JSObject o = new JSObject();
            o.put("saved", true);
            o.put("name", displayName(uri, call.getString("name", "download")));
            o.put("uri", uri.toString());
            o.put("bytes", bytes.length);
            call.resolve(o);
        } catch (Exception e) {
            call.reject("Could not write the file: " + e.getMessage());
        }
    }

    private String displayName(Uri uri, String fallback) {
        try (Cursor c = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) { String n = c.getString(0); if (n != null) return n; }
        } catch (Exception ignored) { }
        return fallback;
    }
}
