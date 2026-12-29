package net.marinaraengine.app;

import java.lang.ref.WeakReference;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The Release channel section's requests (packages/client/src/hooks/use-app-channel.ts), which the app's own server
 * answers itself instead of passing them to the core (InterfaceServer). They reach it only from the interface, with the
 * server's secret and Host like every request there; a request that changes something must also come from the
 * interface's own origin.
 *
 * <pre>
 *   GET  /api/app-channel             the state (ChannelBundles.state); ?fresh=1 asks GitHub again
 *   POST /api/app-channel/switch?id=  picks a channel: { answer: "restart" | "downloading" } or { refused: code }
 *   POST /api/app-channel/cancel      stops the download on its way
 *   POST /api/app-channel/restart     starts the core again on what waits, after a backup when one is needed
 * </pre>
 */
final class ChannelApi {

    static final String PATH = "/api/app-channel";

    /** The activity that restarts the core, while there is one. */
    private static volatile WeakReference<MainActivity> activity = new WeakReference<>(null);

    /** An answer: its status and JSON. */
    static final class Answer {

        final int status;
        final byte[] body;

        Answer(int status, JSONObject json) {
            this.status = status;
            this.body = json.toString().getBytes(StandardCharsets.UTF_8);
        }
    }

    private ChannelApi() {}

    static void attach(MainActivity owner) {
        activity = new WeakReference<>(owner);
        ChannelBundles.init(owner);
    }

    static void detach(MainActivity owner) {
        if (activity.get() == owner) activity = new WeakReference<>(null);
    }

    /** Whether a request's target is one of these. */
    static boolean handles(String target) {
        String path = pathOf(target);
        return path.equals(PATH) || path.startsWith(PATH + "/");
    }

    /**
     * Answers a request. Runs on the connection's thread, and may wait for GitHub.
     *
     * @param origin the interface's origin, which a request that changes something must name as its Origin
     */
    static Answer answer(String method, String target, List<String[]> headers, String origin) {
        try {
            String path = pathOf(target);
            String query = target.length() > path.length() ? target.substring(path.length() + 1) : "";
            if (path.equals(PATH)) {
                if (!method.equals("GET")) return error(405, "method");
                return new Answer(200, ChannelBundles.state(param(query, "fresh") != null));
            }
            if (!method.equals("POST")) return error(405, "method");
            if (!origin.equals(header(headers, "origin"))) return error(403, "origin");
            switch (path.substring(PATH.length() + 1)) {
                case "switch":
                    String id = param(query, "id");
                    if (id == null) return error(400, "id");
                    try {
                        return new Answer(200, new JSONObject().put("answer", ChannelBundles.switchTo(id)));
                    } catch (ChannelBundles.Refused refused) {
                        JSONObject answer = new JSONObject().put("refused", refused.code);
                        if (refused.getMessage() != null) answer.put("detail", refused.getMessage());
                        return new Answer(200, answer);
                    }
                case "cancel":
                    ChannelBundles.cancel();
                    return new Answer(200, new JSONObject());
                case "restart":
                    MainActivity owner = activity.get();
                    if (owner == null) return error(503, "no_activity");
                    owner.runOnUiThread(owner::restartForChannel);
                    return new Answer(200, new JSONObject().put("answer", "restarting"));
                default:
                    return error(404, "not_found");
            }
        } catch (JSONException | RuntimeException e) {
            try {
                return new Answer(500, new JSONObject().put("error", String.valueOf(e.getMessage())));
            } catch (JSONException never) {
                throw new IllegalStateException(never);
            }
        }
    }

    private static Answer error(int status, String code) throws JSONException {
        return new Answer(status, new JSONObject().put("error", code));
    }

    private static String pathOf(String target) {
        int query = target.indexOf('?');
        return query < 0 ? target : target.substring(0, query);
    }

    /** A query parameter of plain letters, digits and dashes, or null. */
    private static String param(String query, String name) {
        for (String pair : query.split("&")) {
            int equals = pair.indexOf('=');
            String key = equals < 0 ? pair : pair.substring(0, equals);
            if (!key.equals(name)) continue;
            String value = equals < 0 ? "" : pair.substring(equals + 1);
            return value.matches("[a-z0-9-]{0,32}") ? value : null;
        }
        return null;
    }

    private static String header(List<String[]> headers, String name) {
        for (String[] header : headers) if (header[0].toLowerCase(Locale.ROOT).equals(name)) return header[1];
        return null;
    }
}
