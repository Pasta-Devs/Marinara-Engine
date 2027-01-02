package net.marinaraengine.app;

import android.content.res.Configuration;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

/**
 * The bar above the web view while it signs in on another site (HostPlugin): the host name of the page on screen, and
 * Cancel. It is a view of the app's own beside the web view, which starts below it, so no page can draw on it or move
 * it. UI thread.
 */
final class SignInBar {

    private static final int EDGES = WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout();

    private final AppCompatActivity activity;
    private final WebView webView;
    private final Runnable cancel;
    private View bar;
    private String host;

    SignInBar(AppCompatActivity activity, WebView webView, Runnable cancel) {
        this.activity = activity;
        this.webView = webView;
        this.cancel = cancel;
    }

    boolean showing() {
        return bar != null;
    }

    /** Whether the bar's background is light, for the icons of the status bar over it. */
    boolean light() {
        return (activity.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) != Configuration.UI_MODE_NIGHT_YES;
    }

    /** Shows the bar with a host name, or gives the bar that shows another one. */
    void show(String name) {
        if (bar == null) add();
        if (name == null || name.equals(host)) return;
        host = name;
        TextView text = bar.findViewById(R.id.sign_in_bar_host);
        text.setText(name);
        text.setContentDescription(activity.getString(R.string.sign_in_bar_host, name));
    }

    private void add() {
        ViewGroup screen = (ViewGroup) webView.getParent();
        bar = View.inflate(activity, R.layout.sign_in_bar, null);
        Button button = bar.findViewById(R.id.sign_in_bar_cancel);
        button.setOnClickListener(pressed -> cancel.run());
        color();
        // Below the clock and beside a camera cutout. SystemBars hands the views these insets only for a page that draws
        // under the bars, and pads the window itself for any other.
        ViewCompat.setOnApplyWindowInsetsListener(bar, (view, insets) -> {
            Insets edges = insets.getInsets(EDGES);
            view.setPadding(edges.left, edges.top, edges.right, 0);
            return insets;
        });
        // The page starts below the bar, so its own top is clear of the clock already.
        ViewCompat.setOnApplyWindowInsetsListener(webView, (view, insets) -> {
            Insets edges = insets.getInsets(EDGES);
            Insets below = Insets.of(edges.left, 0, edges.right, edges.bottom);
            return ViewCompat.onApplyWindowInsets(view, new WindowInsetsCompat.Builder(insets).setInsets(EDGES, below).build());
        });
        bar.addOnLayoutChangeListener((view, left, top, right, bottom, wasLeft, wasTop, wasRight, wasBottom) -> {
            if (bottom - top != wasBottom - wasTop) view.post(() -> startPageAt(view == bar ? bottom - top : 0));
        });
        screen.addView(bar, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        ViewCompat.requestApplyInsets(bar);
    }

    void hide() {
        if (bar == null) return;
        ((ViewGroup) bar.getParent()).removeView(bar);
        bar = null;
        host = null;
        ViewCompat.setOnApplyWindowInsetsListener(webView, null);
        startPageAt(0);
        ViewCompat.requestApplyInsets(webView);
    }

    /** The colors of the phone's scheme, now that the bar shows or the scheme changed. */
    void color() {
        if (bar == null) return;
        bar.setBackgroundColor(ContextCompat.getColor(activity, R.color.sign_in_bar));
        ((TextView) bar.findViewById(R.id.sign_in_bar_host)).setTextColor(ContextCompat.getColor(activity, R.color.sign_in_bar_text));
        ((Button) bar.findViewById(R.id.sign_in_bar_cancel)).setTextColor(ContextCompat.getColor(activity, R.color.sign_in_bar_cancel));
    }

    private void startPageAt(int top) {
        ViewGroup.MarginLayoutParams place = (ViewGroup.MarginLayoutParams) webView.getLayoutParams();
        if (place.topMargin == top) return;
        place.topMargin = top;
        webView.setLayoutParams(place);
    }
}
