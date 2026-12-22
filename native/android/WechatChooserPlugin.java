package com.srhovo.madan;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** One fixed destination. No account discovery, arbitrary URI or order payload. */
@CapacitorPlugin(name = "WechatChooser")
public final class WechatChooserPlugin extends Plugin {
    @PluginMethod
    public void choose(PluginCall call) {
        getBridge().executeOnMainThread(() -> {
            try {
                Context context = getContext();
                Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse("weixin://"));
                open.setPackage("com.tencent.mm");
                if (open.resolveActivity(context.getPackageManager()) == null) {
                    call.reject("WeChat unavailable", "NO_WECHAT");
                    return;
                }
                context.startActivity(Intent.createChooser(open, "选择微信"));
                // Android accepted the request. This says nothing about the user's eventual selection.
                call.resolve();
            } catch (RuntimeException error) {
                call.reject("Cannot launch WeChat chooser", "CHOOSER_FAILED", error);
            }
        });
    }
}
