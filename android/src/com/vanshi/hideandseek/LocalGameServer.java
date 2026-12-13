package com.vanshi.hideandseek;

import android.content.res.AssetManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * Pure-Java embedded HTTP + SSE Real-Time Multiplayer Server inside the Android APK.
 * Serves assets/public/** and runs live Hide and Seek by Vanshi rooms locally & over Wi-Fi/Hotspot.
 */
public class LocalGameServer {
    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final String[] BOT_NAMES = {
            "Zoya", "Kabir", "Ira", "Rohan", "Tara", "Neel", "Sana", "Arjun", "Pia", "Yash", "Anaya"
    };

    private final AssetManager assets;
    private final Random rng = new Random();
    private final Map<String, Room> rooms = new ConcurrentHashMap<>();
    private final Map<String, CopyOnWriteArrayList<Sub>> subscribers = new ConcurrentHashMap<>();
    private final ExecutorService pool = Executors.newCachedThreadPool();
    private final ScheduledExecutorService ticker = Executors.newSingleThreadScheduledExecutor();

    private ServerSocket serverSocket;
    private volatile boolean running = false;
    private int port = 47891;

    public LocalGameServer(AssetManager assets) {
        this.assets = assets;
    }

    public int getPort() {
        return port;
    }

    public int start() {
        try {
            serverSocket = new ServerSocket();
            serverSocket.setReuseAddress(true);
            try {
                serverSocket.bind(new InetSocketAddress("0.0.0.0", 47891));
                port = 47891;
            } catch (IOException busy) {
                serverSocket.bind(new InetSocketAddress("0.0.0.0", 0));
                port = serverSocket.getLocalPort();
            }
            running = true;

            ticker.scheduleAtFixedRate(this::tickAllRooms, 1, 1, TimeUnit.SECONDS);

            pool.execute(() -> {
                while (running) {
                    try {
                        Socket sock = serverSocket.accept();
                        pool.execute(() -> handleClient(sock));
                    } catch (IOException ignored) {
                        if (!running) break;
                    }
                }
            });
        } catch (Exception ignored) {
        }
        return port;
    }

    public void stop() {
        running = false;
        try {
            if (serverSocket != null) serverSocket.close();
        } catch (Exception ignored) {
        }
        ticker.shutdownNow();
        pool.shutdownNow();
    }

    private void handleClient(Socket sock) {
        try {
            sock.setSoTimeout(30_000);
            BufferedInputStream in = new BufferedInputStream(sock.getInputStream());
            OutputStream out = sock.getOutputStream();

            String reqLine = readLine(in);
            if (reqLine == null || reqLine.isEmpty()) {
                sock.close();
                return;
            }
            String[] parts = reqLine.split(" ");
            if (parts.length < 2) {
                sock.close();
                return;
            }
            String method = parts[0].toUpperCase();
            String fullTarget = parts[1];

            int contentLength = 0;
            String hdr;
            while ((hdr = readLine(in)) != null && !hdr.isEmpty()) {
                int idx = hdr.indexOf(':');
                if (idx > 0) {
                    String k = hdr.substring(0, idx).trim().toLowerCase();
                    String v = hdr.substring(idx + 1).trim();
                    if (k.equals("content-length")) {
                        try {
                            contentLength = Integer.parseInt(v);
                        } catch (NumberFormatException ignored) {
                        }
                    }
                }
            }

            String path = fullTarget;
            Map<String, String> qs = new HashMap<>();
            int qIdx = fullTarget.indexOf('?');
            if (qIdx >= 0) {
                path = fullTarget.substring(0, qIdx);
                String rawQ = fullTarget.substring(qIdx + 1);
                for (String pair : rawQ.split("&")) {
                    int eq = pair.indexOf('=');
                    if (eq > 0) {
                        qs.put(
                                URLDecoder.decode(pair.substring(0, eq), "UTF-8"),
                                URLDecoder.decode(pair.substring(eq + 1), "UTF-8")
                        );
                    }
                }
            }

            byte[] bodyBytes = new byte[0];
            if (contentLength > 0 && contentLength <= 8 * 1024 * 1024) {
                bodyBytes = readExactly(in, contentLength);
            }

            if (method.equals("GET") && path.equals("/api/health")) {
                JSONObject ok = new JSONObject();
                ok.put("ok", true);
                ok.put("app", "Hide and Seek by Vanshi (Android)");
                ok.put("version", "4.1.0");
                ok.put("versionCode", 7);
                ok.put("rooms", rooms.size());
                sendJson(out, 200, ok);
                sock.close();
                return;
            }

            if (method.equals("GET") && path.equals("/api/version")) {
                JSONObject ver = new JSONObject();
                ver.put("ok", true);
                ver.put("app", "Hide and Seek by Vanshi (Android)");
                ver.put("versionCode", 7);
                ver.put("versionName", "4.1.0");
                ver.put("apkUrl", "/HideAndSeekByVanshi.apk");
                sendJson(out, 200, ver);
                sock.close();
                return;
            }

            if (path.startsWith("/api/rooms")) {
                handleApi(sock, out, method, path, qs, bodyBytes);
                return;
            }

            serveAsset(out, path);
            sock.close();
        } catch (Exception e) {
            try {
                sock.close();
            } catch (Exception ignored) {
            }
        }
    }

    private void handleApi(Socket sock, OutputStream out, String method, String path, Map<String, String> qs, byte[] bodyBytes) throws Exception {
        try {
            if (method.equals("POST") && path.equals("/api/rooms")) {
                JSONObject req = parseJson(bodyBytes);
                Room r = createRoom(req);
                sendJson(out, 201, buildSnapshot(r, r.hostId));
                sock.close();
                return;
            }

            String trimmed = path.startsWith("/") ? path.substring(1) : path;
            String[] segs = trimmed.split("/");
            if (segs.length >= 3 && segs[0].equals("api") && segs[1].equals("rooms")) {
                String code = segs[2].toUpperCase();
                Room r = rooms.get(code);
                if (r == null) {
                    sendJson(out, 404, errJson("Lobby not found"));
                    sock.close();
                    return;
                }

                if (method.equals("GET") && segs.length == 4 && segs[3].equals("stream")) {
                    String uid = qs.getOrDefault("playerId", "");
                    handleSse(sock, out, r, uid);
                    return;
                }

                if (method.equals("GET") && segs.length == 3) {
                    String uid = qs.getOrDefault("playerId", "");
                    sendJson(out, 200, buildSnapshot(r, uid));
                    sock.close();
                    return;
                }

                if (method.equals("POST") && segs.length == 4) {
                    String action = segs[3];
                    JSONObject body = parseJson(bodyBytes);
                    String uid = body.optString("playerId", "");
                    JSONObject res = dispatchAction(r, action, uid, body);
                    sendJson(out, 200, res);
                    sock.close();
                    return;
                }
            }

            sendJson(out, 404, errJson("Not found"));
            sock.close();
        } catch (IllegalArgumentException bad) {
            sendJson(out, 400, errJson(bad.getMessage()));
            sock.close();
        } catch (Exception ex) {
            sendJson(out, 500, errJson("Server error: " + ex.getMessage()));
            sock.close();
        }
    }

    private void handleSse(Socket sock, OutputStream out, Room r, String uid) throws Exception {
        sock.setSoTimeout(0);
        String headers = "HTTP/1.1 200 OK\r\n"
                + "Content-Type: text/event-stream; charset=utf-8\r\n"
                + "Cache-Control: no-cache, no-transform\r\n"
                + "Transfer-Encoding: chunked\r\n"
                + "Connection: close\r\n\r\n";
        out.write(headers.getBytes(StandardCharsets.UTF_8));
        out.flush();

        Sub sub = new Sub(uid);
        subscribers.computeIfAbsent(r.code, k -> new CopyOnWriteArrayList<>()).add(sub);
        try {
            String init = "data: " + buildSnapshot(r, uid).toString() + "\n\n";
            writeChunk(out, init.getBytes(StandardCharsets.UTF_8));
            while (running && !sock.isClosed()) {
                String msg = sub.queue.poll(15, TimeUnit.SECONDS);
                if (msg != null) {
                    writeChunk(out, msg.getBytes(StandardCharsets.UTF_8));
                } else {
                    writeChunk(out, ": keepalive\n\n".getBytes(StandardCharsets.UTF_8));
                }
            }
        } catch (Exception ignored) {
        } finally {
            CopyOnWriteArrayList<Sub> list = subscribers.get(r.code);
            if (list != null) list.remove(sub);
            try {
                sock.close();
            } catch (Exception ignored) {
            }
        }
    }

    private void writeChunk(OutputStream out, byte[] data) throws IOException {
        out.write((Integer.toHexString(data.length) + "\r\n").getBytes(StandardCharsets.US_ASCII));
        out.write(data);
        out.write("\r\n".getBytes(StandardCharsets.US_ASCII));
        out.flush();
    }

    private void serveAsset(OutputStream out, String rawPath) throws IOException {
        String rel = rawPath.startsWith("/") ? rawPath.substring(1) : rawPath;
        if (rel.isEmpty() || rel.endsWith("/") || rel.contains("..")) {
            rel = "index.html";
        }
        String assetPath = "public/" + rel;
        byte[] data = readAsset(assetPath);
        if (data == null) {
            rel = "index.html";
            data = readAsset("public/index.html");
        }
        if (data == null) {
            byte[] nf = "Not Found".getBytes(StandardCharsets.UTF_8);
            sendBytes(out, 404, "text/plain; charset=utf-8", nf);
            return;
        }
        sendBytes(out, 200, mimeType(rel), data);
    }

    private byte[] readAsset(String path) {
        try (InputStream is = assets.open(path)) {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) > 0) bos.write(buf, 0, n);
            return bos.toByteArray();
        } catch (IOException e) {
            return null;
        }
    }

    private String mimeType(String path) {
        String p = path.toLowerCase();
        if (p.endsWith(".html")) return "text/html; charset=utf-8";
        if (p.endsWith(".css")) return "text/css; charset=utf-8";
        if (p.endsWith(".js")) return "application/javascript; charset=utf-8";
        if (p.endsWith(".json")) return "application/json; charset=utf-8";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".ico")) return "image/x-icon";
        return "application/octet-stream";
    }

    private void sendJson(OutputStream out, int status, JSONObject obj) throws IOException {
        sendBytes(out, status, "application/json; charset=utf-8", obj.toString().getBytes(StandardCharsets.UTF_8));
    }

    private void sendBytes(OutputStream out, int status, String ctype, byte[] body) throws IOException {
        String reason = status == 200 ? "OK" : status == 201 ? "Created" : status == 400 ? "Bad Request" : status == 404 ? "Not Found" : "Error";
        String hdr = "HTTP/1.1 " + status + " " + reason + "\r\n"
                + "Content-Type: " + ctype + "\r\n"
                + "Content-Length: " + body.length + "\r\n"
                + "Cache-Control: no-cache\r\n"
                + "Connection: close\r\n\r\n";
        out.write(hdr.getBytes(StandardCharsets.UTF_8));
        out.write(body);
        out.flush();
    }

    private JSONObject errJson(String msg) {
        JSONObject o = new JSONObject();
        try {
            o.put("error", msg == null ? "Error" : msg);
        } catch (Exception ignored) {
        }
        return o;
    }

    private JSONObject parseJson(byte[] bytes) {
        if (bytes == null || bytes.length == 0) return new JSONObject();
        try {
            return new JSONObject(new String(bytes, StandardCharsets.UTF_8));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    private String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        int prev = -1;
        int c;
        while ((c = in.read()) != -1) {
            if (c == '\n') break;
            if (prev == '\r') bos.write('\r');
            if (c != '\r') bos.write(c);
            prev = c;
        }
        if (c == -1 && bos.size() == 0) return null;
        return bos.toString("UTF-8");
    }

    private byte[] readExactly(InputStream in, int len) throws IOException {
        byte[] buf = new byte[len];
        int off = 0;
        while (off < len) {
            int r = in.read(buf, off, len - off);
            if (r < 0) break;
            off += r;
        }
        return buf;
    }

    // ==================== Authoritative Game Logic ====================

    private String genCode() {
        for (int tries = 0; tries < 50; tries++) {
            StringBuilder sb = new StringBuilder(6);
            for (int i = 0; i < 6; i++) sb.append(CODE_ALPHABET.charAt(rng.nextInt(CODE_ALPHABET.length())));
            String code = sb.toString();
            if (!rooms.containsKey(code)) return code;
        }
        return UUID.randomUUID().toString().substring(0, 6).toUpperCase();
    }

    private Room createRoom(JSONObject req) {
        String uid = req.optString("playerId", UUID.randomUUID().toString());
        String name = req.optString("name", "Vanshi").trim();
        if (name.isEmpty()) name = "Vanshi";
        Room r = new Room(genCode(), uid);
        JSONObject loc = req.optJSONObject("loc");
        if (loc != null && loc.has("lat") && loc.has("lng")) {
            r.centerLat = loc.optDouble("lat", r.centerLat);
            r.centerLng = loc.optDouble("lng", r.centerLng);
        }
        Player p = new Player(uid, name);
        p.avatar = req.optJSONObject("avatar");
        p.frame = req.optString("frame", "standard");
        p.bustMove = req.optString("bustMove", "drop");
        p.rank = req.optString("rank", "standard");
        p.lat = r.centerLat;
        p.lng = r.centerLng;
        p.hasLoc = true;
        r.players.put(uid, p);
        r.addEvent("system", name + " opened lobby " + r.code + ".", uid, null, null);
        rooms.put(r.code, r);
        return r;
    }

    private JSONObject dispatchAction(Room r, String action, String uid, JSONObject body) throws Exception {
        synchronized (r) {
            switch (action) {
                case "join": {
                    String pid = body.optString("playerId", UUID.randomUUID().toString());
                    String name = body.optString("name", "Player").trim();
                    if (name.isEmpty()) name = "Player";
                    Player existing = r.players.get(pid);
                    if (existing != null) {
                        existing.name = name;
                        if (body.optJSONObject("avatar") != null) existing.avatar = body.optJSONObject("avatar");
                        existing.frame = body.optString("frame", existing.frame);
                        existing.bustMove = body.optString("bustMove", existing.bustMove);
                    } else {
                        if (!r.status.equals("lobby")) throw new IllegalArgumentException("Round already running");
                        if (r.players.size() >= 30) throw new IllegalArgumentException("Lobby is full");
                        Player p = new Player(pid, name);
                        p.avatar = body.optJSONObject("avatar");
                        p.frame = body.optString("frame", "standard");
                        p.bustMove = body.optString("bustMove", "drop");
                        p.rank = body.optString("rank", "standard");
                        double[] pt = offset(r.centerLat, r.centerLng, (rng.nextDouble() - 0.5) * 28, (rng.nextDouble() - 0.5) * 28);
                        p.lat = pt[0];
                        p.lng = pt[1];
                        p.hasLoc = true;
                        r.players.put(pid, p);
                        r.addEvent("system", name + " joined the crew.", pid, null, null);
                    }
                    broadcast(r);
                    return buildSnapshot(r, pid);
                }
                case "bot": {
                    if (!uid.equals(r.hostId) || !r.status.equals("lobby")) throw new IllegalArgumentException("Only host can add bots");
                    String bName = BOT_NAMES[rng.nextInt(BOT_NAMES.length)];
                    for (String candidate : BOT_NAMES) {
                        boolean used = false;
                        for (Player pl : r.players.values()) if (pl.name.equals(candidate)) used = true;
                        if (!used) { bName = candidate; break; }
                    }
                    String bid = "bot-" + UUID.randomUUID().toString().substring(0, 6);
                    Player bot = new Player(bid, bName);
                    bot.bot = true;
                    JSONObject av = new JSONObject();
                    av.put("preset", rng.nextInt(16));
                    bot.avatar = av;
                    double[] pt = offset(r.centerLat, r.centerLng, (rng.nextDouble() - 0.5) * 32, (rng.nextDouble() - 0.5) * 32);
                    bot.lat = pt[0];
                    bot.lng = pt[1];
                    bot.hasLoc = true;
                    bot.heading = rng.nextDouble() * 360.0;
                    r.players.put(bid, bot);
                    broadcast(r);
                    return buildSnapshot(r, uid);
                }
                case "leave": {
                    String targetId = body.optString("targetId", uid);
                    if (!uid.equals(targetId) && !uid.equals(r.hostId)) throw new IllegalArgumentException("Not allowed");
                    Player removed = r.players.remove(targetId);
                    if (removed != null) r.addEvent("system", removed.name + " left the crew.", null, null, null);
                    Player firstHuman = null;
                    for (Player pl : r.players.values()) {
                        if (!pl.bot) { firstHuman = pl; break; }
                    }
                    if (firstHuman == null) {
                        rooms.remove(r.code);
                        JSONObject left = new JSONObject();
                        left.put("left", true);
                        return left;
                    }
                    if (r.hostId.equals(targetId)) r.hostId = firstHuman.id;
                    if (r.status.equals("running")) checkEnd(r);
                    broadcast(r);
                    return buildSnapshot(r, uid);
                }
                case "settings": {
                    if (!uid.equals(r.hostId)) throw new IllegalArgumentException("Host only");
                    JSONObject s = body.optJSONObject("settings");
                    if (s != null) {
                        r.feel = s.optString("feel", r.feel);
                        String vr = s.optString("variant", r.variant);
                        if (vr.equals("infected") || vr.equals("manhunt")) r.variant = vr;
                        r.roundMin = clamp(s.optInt("round_min", r.roundMin), 2, 40);
                        r.radiusM = clamp(s.optInt("radius_m", r.radiusM), 60, 1500);
                        r.headstartS = clamp(s.optInt("headstart_s", r.headstartS), 10, 300);
                        r.blinkIntervalS = clamp(s.optInt("blink_interval_s", r.blinkIntervalS), 8, 60);
                        r.catchMaxM = clamp(s.optInt("catch_max_m", r.catchMaxM), 15, 80);
                        r.seekersCount = clamp(s.optInt("seekers_count", r.seekersCount), 1, 5);
                        if (s.has("powers_on")) r.powersOn = s.optBoolean("powers_on", true);
                    }
                    broadcast(r);
                    return buildSnapshot(r, uid);
                }
                case "zone": {
                    if (!uid.equals(r.hostId) || !r.status.equals("lobby")) throw new IllegalArgumentException("Host only in lobby");
                    r.centerLat = body.optDouble("lat", r.centerLat);
                    r.centerLng = body.optDouble("lng", r.centerLng);
                    r.customZone = true;
                    if (body.has("radius_m")) r.radiusM = clamp(body.optInt("radius_m", r.radiusM), 60, 1500);
                    for (Player pl : r.players.values()) {
                        if (pl.bot) {
                            double[] pt = offset(r.centerLat, r.centerLng, (rng.nextDouble() - 0.5) * 32, (rng.nextDouble() - 0.5) * 32);
                            pl.lat = pt[0]; pl.lng = pt[1]; pl.hasLoc = true;
                        }
                    }
                    r.addEvent("system", "Host pinned the Play Zone (" + r.radiusM + "m ring) on the street map!", uid, null, null);
                    broadcast(r);
                    return buildSnapshot(r, uid);
                }
                case "start": {
                    if (!uid.equals(r.hostId)) throw new IllegalArgumentException("Host only");
                    if (r.players.size() < 2) throw new IllegalArgumentException("Need at least 2 players");
                    startRoom(r, body.optString("rolePreference", "random"));
                    broadcast(r);
                    return buildSnapshot(r, uid);
                }
                case "rematch": {
                    if (!uid.equals(r.hostId)) throw new IllegalArgumentException("Host only");
                    r.status = "lobby";
                    r.startedAt = 0;
                    r.endedAt = 0;
                    r.endReason = null;
                    r.finalAt = 0;
                    r.claims.clear();
                    r.catches.clear();
                    r.selfies.clear();
                    r.winnerIds.clear();
                    r.trails.clear();
                    r.decoys.clear();
                    r.blinkDelayMs = 0;
                    r.smokeEndsAt = 0;
                    r.tauntEndsAt = 0;
                    r.tauntId = null;
                    for (Player pl : r.players.values()) {
                        pl.role = "runner";
                        pl.health = 100;
                        pl.activeAt = 0;
                        pl.sonar = 0;
                        pl.cloak = 0;
                        pl.decoy = 0;
                        pl.cloakEndsAt = 0;
                        pl.disputes = 0;
                        pl.outSince = 0;
                        pl.ghost = false;
                        pl.catches = 0;
                        pl.caught = false;
                    }
                    r.addEvent("system", "Back in the lobby for a rematch!", null, null, null);
                    broadcast(r);
                    return buildSnapshot(r, uid);
                }
                case "loc": {
                    Player p = r.players.get(uid);
                    if (p != null) {
                        p.lat = body.optDouble("lat", p.lat);
                        p.lng = body.optDouble("lng", p.lng);
                        p.hasLoc = true;
                        p.heading = body.optDouble("heading", p.heading);
                        if (r.status.equals("lobby") && uid.equals(r.hostId) && body.optBoolean("recenter", false) && !r.customZone) {
                            r.centerLat = p.lat;
                            r.centerLng = p.lng;
                        }
                        broadcast(r);
                    }
                    JSONObject ok = new JSONObject();
                    ok.put("ok", true);
                    return ok;
                }
                case "taunt": {
                    Player p = r.players.get(uid);
                    if (p != null) {
                        String kind = body.optString("kind", "airhorn");
                        String msg = "📣 blasted an AIRHORN!";
                        if (kind.equals("siren")) msg = "🚨 sounded the POLICE SIREN!";
                        else if (kind.equals("crickets")) msg = "🦗 played AWKWARD CRICKETS…";
                        else if (kind.equals("dhappa")) msg = "👻 yelled DHAPPA!!";
                        else kind = "airhorn";
                        long t = System.currentTimeMillis();
                        r.tauntId = "tnt-" + UUID.randomUUID().toString().substring(0, 8);
                        r.tauntKind = kind;
                        r.tauntBy = uid;
                        r.tauntByName = p.name;
                        r.tauntAt = t;
                        r.tauntEndsAt = t + 4500L;
                        r.addEvent("taunt", p.name + " " + msg, uid, null, null);
                        broadcast(r);
                    }
                    JSONObject ok = new JSONObject();
                    ok.put("ok", true);
                    return ok;
                }
                case "sonar": {
                    Player p = r.players.get(uid);
                    long t = System.currentTimeMillis();
                    if (p == null || !p.role.equals("seeker") || p.sonar < 1 || t < p.activeAt) {
                        throw new IllegalArgumentException("Sonar not ready");
                    }
                    p.sonar -= 1;
                    r.sonarBy = p.id;
                    r.sonarByName = p.name;
                    r.sonarAt = t;
                    r.sonarEndsAt = t + 6000;
                    for (Player other : r.players.values()) {
                        if (other.role.equals("runner") && !other.ghost && other.hasLoc && !(other.cloakEndsAt > t)) {
                            other.lastLat = other.lat;
                            other.lastLng = other.lng;
                            other.hasLast = true;
                        }
                    }
                    r.addEvent("sonar", p.name + " triggered SONAR! Runners' phones are ringing!", uid, null, null);
                    broadcast(r);
                    return buildSnapshot(r, uid);
                }
                case "cloak": {
                    Player p = r.players.get(uid);
                    long t = System.currentTimeMillis();
                    if (p == null || !p.role.equals("runner") || p.ghost || p.cloak < 1) {
                        throw new IllegalArgumentException("Ghost Cloak not ready");
                    }
                    p.cloak -= 1;
                    p.cloakEndsAt = t + 18_000L;
                    r.addEvent("power", "👻 " + p.name + " activated GHOST CLOAK (hidden from blinks for 18s)!", uid, null, null);
                    broadcast(r);
                    return buildSnapshot(r, uid);
                }
                case "decoy": {
                    Player p = r.players.get(uid);
                    long t = System.currentTimeMillis();
                    if (p == null || !p.role.equals("runner") || p.ghost || p.decoy < 1 || !p.hasLoc) {
                        throw new IllegalArgumentException("Decoy not ready");
                    }
                    p.decoy -= 1;
                    Decoy dc = new Decoy();
                    dc.id = r.nextPowerId++;
                    dc.ownerId = p.id;
                    dc.ownerName = p.name;
                    dc.avatar = p.avatar;
                    dc.lat = p.lat;
                    dc.lng = p.lng;
                    dc.endsAt = t + 25_000L;
                    r.decoys.add(dc);
                    r.addEvent("power", "🎭 Someone dropped a Decoy Ping on the radar!", uid, null, null);
                    broadcast(r);
                    return buildSnapshot(r, uid);
                }
                case "pickup": {
                    int pkId = body.optInt("pickupId", -1);
                    Player p = r.players.get(uid);
                    if (p == null || p.ghost) throw new IllegalArgumentException("Cannot collect crate");
                    Iterator<Pickup> it = r.pickups.iterator();
                    Pickup found = null;
                    while (it.hasNext()) {
                        Pickup cur = it.next();
                        if (cur.id == pkId) { found = cur; break; }
                    }
                    if (found == null) throw new IllegalArgumentException("Already collected");
                    boolean seekerCrate = found.kind.equals("missile") || found.kind.equals("sonar");
                    if (seekerCrate && !p.role.equals("seeker")) throw new IllegalArgumentException("Seeker crate only!");
                    if (!seekerCrate && !p.role.equals("runner")) throw new IllegalArgumentException("Runner crate only!");
                    r.pickups.remove(found);
                    applyPickup(r, p, found);
                    broadcast(r);
                    return buildSnapshot(r, uid);
                }
                case "missile": {
                    String tid = body.optString("targetId", "");
                    Player p = r.players.get(uid);
                    Player target = r.players.get(tid);
                    int have = r.carried.getOrDefault(uid, 0);
                    if (p == null || target == null || have < 1) throw new IllegalArgumentException("Cannot fire");
                    r.carried.put(uid, have - 1);
                    target.health = Math.max(15.0, target.health - 35.0);
                    if (target.hasLoc) { target.lastLat = target.lat; target.lastLng = target.lng; target.hasLast = true; }
                    Strike st = new Strike();
                    st.id = r.nextPowerId++;
                    st.fromId = uid;
                    st.fromName = p.name;
                    st.targetId = tid;
                    st.targetName = target.name;
                    st.fromLat = p.lat; st.fromLng = p.lng;
                    st.toLat = target.lat; st.toLng = target.lng;
                    st.at = System.currentTimeMillis();
                    st.endsAt = st.at + 4500;
                    r.strikes.add(st);
                    r.addEvent("power", p.name + " hit " + target.name + " with a Tactical Strike (-35 HP)!", uid, tid, null);
                    broadcast(r);
                    return buildSnapshot(r, uid);
                }
                case "claim": {
                    String rid = body.optString("runnerId", "");
                    Player seeker = r.players.get(uid);
                    Player runner = r.players.get(rid);
                    if (seeker == null || runner == null || !seeker.role.equals("seeker") || !runner.role.equals("runner") || runner.ghost) {
                        throw new IllegalArgumentException("Invalid catch");
                    }
                    long t = System.currentTimeMillis();
                    if (seeker.activeAt > 0 && t < seeker.activeAt) {
                        throw new IllegalArgumentException("Seeker is waiting / stunned");
                    }
                    int catchDistM = 0;
                    boolean hasCatchDist = false;
                    if (seeker.hasLoc && runner.hasLoc) {
                        double dist = distM(seeker.lat, seeker.lng, runner.lat, runner.lng);
                        catchDistM = (int) Math.round(dist);
                        hasCatchDist = true;
                        if (!runner.bot && dist > r.catchMaxM + 15.0) {
                            throw new IllegalArgumentException("Too far to verify catch (" + catchDistM + "m away — get within " + r.catchMaxM + "m)!");
                        }
                    }
                    Claim cl = new Claim();
                    cl.id = "clm-" + UUID.randomUUID().toString().substring(0, 8);
                    cl.caseNo = String.format("VNS-%03d", r.catches.size() + 1);
                    cl.seekerId = uid;
                    cl.seekerName = seeker.name;
                    cl.runnerId = rid;
                    cl.runnerName = runner.name;
                    cl.photo = body.optString("photo", "");
                    cl.bustMove = seeker.bustMove;
                    cl.frame = runner.frame;
                    cl.catchDistM = catchDistM;
                    cl.hasCatchDist = hasCatchDist;
                    cl.createdAt = t;
                    cl.expiresAt = t + 10_000;
                    r.claims.add(cl);
                    String distTxt = hasCatchDist ? (" at " + catchDistM + "m") : "";
                    r.addEvent("claim", seeker.name + " snapped " + runner.name + "'s mugshot" + distTxt + "!", uid, rid, null);
                    if (runner.bot) confirmClaim(r, cl);
                    broadcast(r);
                    return buildSnapshot(r, uid);
                }
                case "resolve-claim": {
                    String cid = body.optString("claimId", "");
                    String dec = body.optString("decision", "accept");
                    for (Claim cl : r.claims) {
                        if (cl.id.equals(cid) && cl.status.equals("pending") && cl.runnerId.equals(uid)) {
                            Player runner = r.players.get(uid);
                            if (dec.equals("dispute") && runner != null && runner.disputes < 1) {
                                cl.status = "disputed";
                                runner.disputes += 1;
                                r.addEvent("dispute", runner.name + " disputed the mugshot!", uid, cl.seekerId, null);
                            } else {
                                confirmClaim(r, cl);
                            }
                            break;
                        }
                    }
                    broadcast(r);
                    return buildSnapshot(r, uid);
                }
                case "chat": {
                    Player p = r.players.get(uid);
                    if (p != null) {
                        String text = body.optString("text", "").trim();
                        String clue = body.optString("cluePhoto", "");
                        JSONObject extra = new JSONObject();
                        extra.put("senderName", p.name);
                        extra.put("senderRole", p.role);
                        if (!clue.isEmpty()) {
                            extra.put("cluePhoto", clue);
                            extra.put("clueId", "clue-" + System.currentTimeMillis());
                        }
                        r.addEvent(!clue.isEmpty() ? "clue" : "chat", text.isEmpty() ? "Sent a 1-time Clue Photo" : text, uid, null, extra);
                        broadcast(r);
                    }
                    JSONObject ok = new JSONObject();
                    ok.put("ok", true);
                    return ok;
                }
                case "selfie": {
                    r.selfies.put(uid, body.optString("photo", ""));
                    broadcast(r);
                    JSONObject ok = new JSONObject();
                    ok.put("ok", true);
                    return ok;
                }
                case "optout": {
                    String cid = body.optString("catchId", "");
                    for (CatchRec cr : r.catches) {
                        if (cr.id.equals(cid) && cr.runnerId.equals(uid)) cr.optedOut = !cr.optedOut;
                    }
                    broadcast(r);
                    JSONObject ok = new JSONObject();
                    ok.put("ok", true);
                    return ok;
                }
                default:
                    throw new IllegalArgumentException("Unknown action");
            }
        }
    }

    private void startRoom(Room r, String pref) {
        long t = System.currentTimeMillis();
        r.status = "running";
        r.startedAt = t;
        r.endedAt = 0;
        r.endReason = null;
        r.finalAt = 0;
        r.seed = UUID.randomUUID().toString();
        r.claims.clear();
        r.catches.clear();
        r.selfies.clear();
        r.winnerIds.clear();
        r.trails.clear();
        r.lastTrailAt = 0;
        r.pickups.clear();
        r.carried.clear();
        r.strikes.clear();
        r.decoys.clear();
        r.lastBlinkIdx = 0;
        r.blinkDelayMs = 0;
        r.smokeEndsAt = 0;
        r.tauntEndsAt = 0;
        r.tauntId = null;
        r.nextSpawnAt = t + r.headstartS * 1000L + 18_000L;

        Player host = r.players.get(r.hostId);
        if (host != null && host.hasLoc && !r.customZone) {
            r.centerLat = host.lat;
            r.centerLng = host.lng;
        }

        List<Player> list = new ArrayList<>(r.players.values());
        Collections.shuffle(list, rng);
        int want = Math.min(Math.max(1, r.seekersCount), list.size() - 1);
        List<Player> seekers = new ArrayList<>();
        if (pref.equals("seeker") && host != null) {
            seekers.add(host);
            for (Player p : list) if (seekers.size() < want && !p.id.equals(host.id)) seekers.add(p);
        } else if (pref.equals("runner") && host != null) {
            for (Player p : list) if (seekers.size() < want && !p.id.equals(host.id)) seekers.add(p);
        } else {
            for (int i = 0; i < want; i++) seekers.add(list.get(i));
        }

        long huntAt = t + r.headstartS * 1000L;
        int runnersCount = 0;
        for (Player p : list) {
            boolean isS = seekers.contains(p);
            p.role = isS ? "seeker" : "runner";
            if (!isS) runnersCount++;
            p.health = 100.0;
            p.activeAt = isS ? huntAt : 0;
            p.sonar = isS ? 1 : 0;
            p.cloak = isS ? 0 : 1;
            p.decoy = isS ? 0 : 1;
            p.cloakEndsAt = 0;
            p.disputes = 0;
            p.outSince = 0;
            p.ghost = false;
            p.catches = 0;
            p.caught = false;
            if (!p.hasLoc) {
                double[] pt = offset(r.centerLat, r.centerLng, (rng.nextDouble() - 0.5) * 30, (rng.nextDouble() - 0.5) * 30);
                p.lat = pt[0]; p.lng = pt[1]; p.hasLoc = true;
            }
            p.lastLat = p.lat; p.lastLng = p.lng; p.hasLast = true;
            List<TrailPt> tp = new ArrayList<>();
            TrailPt pt0 = new TrailPt();
            pt0.lat = p.lat; pt0.lng = p.lng; pt0.t = t; pt0.role = p.role;
            tp.add(pt0);
            r.trails.put(p.id, tp);
        }
        r.initialRunners = runnersCount;
        String modeTag = r.variant.equals("manhunt") ? "Classic Manhunt" : "Infected";
        r.addEvent("start", modeTag + " started! Runners have " + r.headstartS + "s head start!", seekers.get(0).id, null, null);
    }

    private void applyPickup(Room r, Player p, Pickup pk) {
        long t = System.currentTimeMillis();
        if (pk.kind.equals("missile")) {
            r.carried.put(p.id, r.carried.getOrDefault(p.id, 0) + 1);
            r.addEvent("power", "🚀 " + p.name + " picked up a Tactical Missile!", p.id, null, null);
        } else if (pk.kind.equals("sonar")) {
            p.sonar += 1;
            r.sonarBy = p.id;
            r.sonarByName = p.name;
            r.sonarAt = t;
            r.sonarEndsAt = t + 6000;
            for (Player other : r.players.values()) {
                if (other.role.equals("runner") && !other.ghost && other.hasLoc && !(other.cloakEndsAt > t)) {
                    other.lastLat = other.lat;
                    other.lastLng = other.lng;
                    other.hasLast = true;
                }
            }
            r.addEvent("sonar", "📡 " + p.name + " grabbed SUPER SONAR (+1 charge & instant ping)!", p.id, null, null);
        } else if (pk.kind.equals("smoke")) {
            r.smokeEndsAt = t + 8500L;
            r.addEvent("power", "💨 " + p.name + " popped a SMOKE BOMB! Seeker radars jammed for 8s!", p.id, null, null);
        } else if (pk.kind.equals("jammer")) {
            r.blinkDelayMs += 12_000L;
            r.addEvent("power", "⚡ " + p.name + " triggered BLINK JAMMER (+12s before next blink)!", p.id, null, null);
        }
    }

    private void confirmClaim(Room r, Claim cl) {
        if (!cl.status.equals("pending")) return;
        long t = System.currentTimeMillis();
        cl.status = "confirmed";
        Player seeker = r.players.get(cl.seekerId);
        Player runner = r.players.get(cl.runnerId);
        if (runner != null) {
            runner.health = 0;
            runner.caught = true;
            if (r.variant.equals("manhunt")) {
                runner.ghost = true;
            } else {
                runner.role = "seeker";
                runner.activeAt = t + 12_000L;
            }
        }
        if (seeker != null) {
            seeker.sonar += 1;
            seeker.catches += 1;
        }
        CatchRec rec = new CatchRec();
        rec.id = cl.id;
        rec.caseNo = cl.caseNo;
        rec.seekerId = cl.seekerId;
        rec.seekerName = cl.seekerName;
        rec.runnerId = cl.runnerId;
        rec.runnerName = cl.runnerName;
        rec.runnerAvatar = runner != null ? runner.avatar : null;
        rec.frame = cl.frame;
        rec.bustMove = cl.bustMove;
        rec.photo = cl.photo;
        rec.at = t;
        rec.catchDistM = cl.catchDistM;
        rec.hasCatchDist = cl.hasCatchDist;
        if (runner != null && runner.hasLoc) {
            rec.locLat = runner.lat;
            rec.locLng = runner.lng;
            rec.hasLoc = true;
        }
        r.catches.add(rec);
        String suffix = r.variant.equals("manhunt") ? " (Eliminated — Ghost mode!)" : " (Infected — joins Seekers!)";
        r.addEvent("catch", "BUSTED! " + cl.runnerName + " was caught by " + cl.seekerName + "!" + suffix, cl.seekerId, cl.runnerId, null);
        checkEnd(r);
    }

    private void tickAllRooms() {
        long t = System.currentTimeMillis();
        final String[] crateKinds = {"missile", "sonar", "smoke", "jammer"};
        for (Room r : rooms.values()) {
            synchronized (r) {
                if (!r.status.equals("running")) continue;
                boolean changed = false;

                for (Claim cl : r.claims) {
                    if (cl.status.equals("pending") && t >= cl.expiresAt) {
                        confirmClaim(r, cl);
                        changed = true;
                    }
                }
                if (!r.status.equals("running")) { broadcast(r); continue; }

                long huntAt = r.startedAt + r.headstartS * 1000L;
                long endsAt = huntAt + r.roundMin * 60_000L;
                long effHunt = huntAt + r.blinkDelayMs;
                int blinkIdx = t >= effHunt ? (int) ((t - effHunt) / (r.blinkIntervalS * 1000L)) : 0;
                boolean blinkActive = blinkIdx >= 1 && t < (effHunt + blinkIdx * r.blinkIntervalS * 1000L + 5000L);
                if (blinkActive && blinkIdx != r.lastBlinkIdx) {
                    r.lastBlinkIdx = blinkIdx;
                    for (Player p : r.players.values()) {
                        if (p.role.equals("runner") && !p.ghost && p.hasLoc && !(p.cloakEndsAt > t)) {
                            p.lastLat = p.lat; p.lastLng = p.lng; p.hasLast = true;
                        }
                    }
                    r.addEvent("blink", "BLINK #" + blinkIdx + " — Runners flashed on the radar!", null, null, null);
                    changed = true;
                }

                Iterator<Decoy> dit = r.decoys.iterator();
                while (dit.hasNext()) {
                    if (t >= dit.next().endsAt) {
                        dit.remove();
                        changed = true;
                    }
                }

                double curRadius = currentRadius(r, t);
                for (Player p : r.players.values()) {
                    if (!p.bot || p.ghost || !p.hasLoc) continue;
                    if (p.role.equals("seeker") && t < p.activeAt) continue;
                    double distC = distM(p.lat, p.lng, r.centerLat, r.centerLng);
                    if (distC > curRadius * 0.85) {
                        p.heading = Math.toDegrees(Math.atan2(r.centerLat - p.lat, r.centerLng - p.lng));
                    } else {
                        p.heading = (p.heading + (rng.nextDouble() - 0.5) * 60 + 360) % 360;
                    }
                    double spd = p.role.equals("seeker") ? 5.2 : 4.2;
                    double rad = Math.toRadians(p.heading);
                    double[] nxt = offset(p.lat, p.lng, Math.cos(rad) * spd, Math.sin(rad) * spd);
                    p.lat = nxt[0]; p.lng = nxt[1];
                    changed = true;
                }

                if (t >= huntAt) {
                    for (Player p : r.players.values()) {
                        if (!p.role.equals("runner") || p.ghost || !p.hasLoc) continue;
                        if (distM(p.lat, p.lng, r.centerLat, r.centerLng) > curRadius) {
                            if (p.outSince == 0) p.outSince = t;
                            else if (t - p.outSince >= 10_000L) {
                                p.health = Math.max(0, p.health - 2.0);
                                changed = true;
                                if (p.health <= 0) {
                                    p.ghost = true;
                                    r.addEvent("out", p.name + " was eliminated by the shrinking zone!", null, p.id, null);
                                }
                            }
                        } else if (p.outSince != 0) {
                            p.outSince = 0;
                            changed = true;
                        }
                    }
                }

                if (t - r.lastTrailAt >= 3000L) {
                    r.lastTrailAt = t;
                    for (Player p : r.players.values()) {
                        if (!p.ghost && p.hasLoc) {
                            List<TrailPt> pts = r.trails.computeIfAbsent(p.id, k -> new ArrayList<>());
                            TrailPt pt = new TrailPt();
                            pt.lat = p.lat; pt.lng = p.lng; pt.t = t; pt.role = p.role;
                            pts.add(pt);
                            if (pts.size() > 120) pts.remove(0);
                        }
                    }
                }

                if (r.powersOn && t >= huntAt && t < endsAt - 25_000L && t >= r.nextSpawnAt && r.pickups.size() < 4) {
                    double ang = rng.nextDouble() * Math.PI * 2;
                    double d = (0.15 + rng.nextDouble() * 0.60) * curRadius;
                    double[] pt = offset(r.centerLat, r.centerLng, Math.cos(ang) * d, Math.sin(ang) * d);
                    Pickup pk = new Pickup();
                    pk.id = r.nextPowerId++;
                    pk.kind = crateKinds[rng.nextInt(crateKinds.length)];
                    pk.lat = pt[0]; pk.lng = pt[1];
                    r.pickups.add(pk);
                    r.nextSpawnAt = t + 32_000L;
                    changed = true;
                }

                if (!r.pickups.isEmpty() && t >= huntAt) {
                    Iterator<Pickup> pit = r.pickups.iterator();
                    while (pit.hasNext()) {
                        Pickup pk = pit.next();
                        boolean seekerCrate = pk.kind.equals("missile") || pk.kind.equals("sonar");
                        for (Player p : r.players.values()) {
                            if (p.ghost || !p.hasLoc) continue;
                            if (seekerCrate && !p.role.equals("seeker")) continue;
                            if (!seekerCrate && !p.role.equals("runner")) continue;
                            if (distM(p.lat, p.lng, pk.lat, pk.lng) <= 18.0) {
                                pit.remove();
                                applyPickup(r, p, pk);
                                changed = true;
                                break;
                            }
                        }
                    }
                }

                checkEnd(r);
                if (changed || r.status.equals("ended")) broadcast(r);
            }
        }
    }

    private void checkEnd(Room r) {
        if (!r.status.equals("running")) return;
        long t = System.currentTimeMillis();
        long endsAt = r.startedAt + r.headstartS * 1000L + r.roundMin * 60_000L;
        List<Player> runners = new ArrayList<>();
        List<Player> seekers = new ArrayList<>();
        for (Player p : r.players.values()) {
            if (p.ghost) continue;
            if (p.role.equals("runner")) runners.add(p);
            else seekers.add(p);
        }

        String reason = null;
        if (seekers.isEmpty()) reason = "no_seeker";
        else if (runners.isEmpty()) reason = "all_caught";
        else if (t >= endsAt) reason = "time";
        else if (runners.size() == 1 && r.initialRunners >= 2) {
            if (r.finalAt == 0) {
                r.finalAt = t;
                for (Player s : seekers) s.activeAt = t;
                r.addEvent("final", "FINAL SHOWDOWN! 40s to catch " + runners.get(0).name + "!", null, runners.get(0).id, null);
                return;
            }
            if (t < r.finalAt + 40_000L) return;
            reason = "last_runner";
        } else return;

        r.status = "ended";
        r.endedAt = t;
        r.endReason = reason;
        r.winnerIds.clear();
        if (reason.equals("all_caught")) {
            int best = 0;
            for (Player p : r.players.values()) best = Math.max(best, p.catches);
            for (Player p : r.players.values()) if (p.catches == best && best > 0) r.winnerIds.add(p.id);
            if (r.winnerIds.isEmpty() && !seekers.isEmpty()) r.winnerIds.add(seekers.get(0).id);
        } else {
            for (Player rn : runners) r.winnerIds.add(rn.id);
        }
        // Purge live locations at round end for privacy
        for (Player p : r.players.values()) { p.hasLoc = false; p.hasLast = false; }
        r.addEvent("end", reason.equals("all_caught") ? "CASE CLOSED! Every runner caught!" : "Round complete!", null, null, null);
    }

    private double currentRadius(Room r, long t) {
        long huntAt = r.startedAt + r.headstartS * 1000L;
        if (t <= huntAt) return r.radiusM;
        double frac = Math.min(1.0, (double) (t - huntAt) / (r.roundMin * 60_000.0));
        double fin = Math.max(18.0, r.radiusM * 0.1);
        return Math.round(r.radiusM + (fin - r.radiusM) * frac);
    }

    private JSONObject buildSnapshot(Room r, String viewerId) throws Exception {
        synchronized (r) {
            long t = System.currentTimeMillis();
            boolean isRun = r.status.equals("running");
            long huntAt = r.startedAt > 0 ? r.startedAt + r.headstartS * 1000L : 0;
            long endsAt = huntAt > 0 ? huntAt + r.roundMin * 60_000L : 0;
            long effHunt = huntAt + r.blinkDelayMs;
            int blinkIdx = isRun && t >= effHunt ? (int) ((t - effHunt) / (r.blinkIntervalS * 1000L)) : 0;
            long blinkEnds = effHunt + blinkIdx * r.blinkIntervalS * 1000L + 5000L;
            boolean blinkActive = isRun && blinkIdx >= 1 && t < blinkEnds;
            long nextBlink = effHunt + (blinkIdx + 1) * r.blinkIntervalS * 1000L;

            Player viewer = r.players.get(viewerId);
            JSONObject out = new JSONObject();
            out.put("serverTime", t);
            out.put("code", r.code);
            out.put("hostId", r.hostId);
            out.put("status", r.status);

            JSONObject s = new JSONObject();
            s.put("feel", r.feel);
            s.put("variant", r.variant);
            s.put("round_min", r.roundMin);
            s.put("radius_m", r.radiusM);
            s.put("headstart_s", r.headstartS);
            s.put("blink_interval_s", r.blinkIntervalS);
            s.put("catch_max_m", r.catchMaxM);
            s.put("seekers_count", r.seekersCount);
            s.put("powers_on", r.powersOn);
            out.put("settings", s);

            out.put("center", latLngJson(r.centerLat, r.centerLng));
            out.put("customZone", r.customZone);
            if (r.startedAt > 0) out.put("startedAt", r.startedAt);
            if (huntAt > 0) out.put("huntAt", huntAt);
            if (endsAt > 0) out.put("endsAt", endsAt);
            if (r.endedAt > 0) out.put("endedAt", r.endedAt);
            if (r.endReason != null) out.put("endReason", r.endReason);
            if (r.finalAt > 0) {
                out.put("finalAt", r.finalAt);
                out.put("finalEndsAt", r.finalAt + 40_000L);
            }

            if (isRun) {
                JSONObject circ = new JSONObject();
                double rad = currentRadius(r, t);
                circ.put("center", latLngJson(r.centerLat, r.centerLng));
                circ.put("radius", rad);
                circ.put("nextCenter", latLngJson(r.centerLat, r.centerLng));
                circ.put("nextRadius", Math.max(18.0, Math.round(rad * 0.72)));
                circ.put("shrinking", t > huntAt);
                out.put("circle", circ);

                JSONObject blk = new JSONObject();
                blk.put("active", blinkActive);
                blk.put("index", blinkIdx);
                blk.put("endsAt", blinkActive ? blinkEnds : JSONObject.NULL);
                blk.put("nextAt", nextBlink);
                out.put("blink", blk);

                if (viewer != null && viewer.role.equals("seeker") && !viewer.ghost && viewer.hasLoc) {
                    double bestD = Double.MAX_VALUE;
                    for (Player p : r.players.values()) {
                        if (p.role.equals("runner") && !p.ghost && p.hasLoc) {
                            if (p.cloakEndsAt > t && r.finalAt == 0) continue;
                            double d = distM(viewer.lat, viewer.lng, p.lat, p.lng);
                            if (d < bestD) bestD = d;
                        }
                    }
                    if (bestD < Double.MAX_VALUE) {
                        JSONObject prox = new JSONObject();
                        String tier = bestD <= r.catchMaxM ? "catch" : bestD <= 55 ? "hot" : bestD <= 110 ? "warm" : "cold";
                        String label = bestD <= r.catchMaxM ? "🔥 IN CATCH RANGE!" : bestD <= 55 ? "🔥 BURNING HOT!" : bestD <= 110 ? "🟠 GETTING WARM" : "🧊 COLD SIGNAL";
                        prox.put("tier", tier);
                        prox.put("label", label);
                        prox.put("distM", Math.round(bestD));
                        out.put("proximity", prox);
                    }
                }
            }

            JSONArray playersArr = new JSONArray();
            JSONObject meObj = null;
            for (Player p : r.players.values()) {
                boolean cloaked = p.cloakEndsAt > t;
                JSONObject po = new JSONObject();
                po.put("id", p.id);
                po.put("name", p.name);
                po.put("avatar", p.avatar != null ? p.avatar : new JSONObject());
                po.put("frame", p.frame);
                po.put("bustMove", p.bustMove);
                po.put("rank", p.rank);
                po.put("role", p.role);
                po.put("health", Math.round(p.health));
                po.put("activeAt", p.activeAt > 0 ? p.activeAt : JSONObject.NULL);
                po.put("sonar", p.sonar);
                po.put("cloak", p.cloak);
                po.put("decoy", p.decoy);
                po.put("cloakEndsAt", cloaked ? p.cloakEndsAt : JSONObject.NULL);
                po.put("disputesLeft", Math.max(0, 1 - p.disputes));
                po.put("ghost", p.ghost);
                po.put("bot", p.bot);
                po.put("catches", p.catches);
                po.put("caught", p.caught);
                po.put("ready", true);

                boolean isMe = p.id.equals(viewerId);
                boolean stale = false;
                if (!isRun) {
                    if (p.hasLoc) po.put("loc", latLngJson(p.lat, p.lng));
                } else if (isMe || p.role.equals("seeker") || (viewer != null && (viewer.role.equals("runner") || viewer.ghost))) {
                    if (p.hasLoc) po.put("loc", latLngJson(p.lat, p.lng));
                } else {
                    if (r.finalAt > 0) {
                        if (p.hasLoc) po.put("loc", latLngJson(p.lat, p.lng));
                    } else if (cloaked) {
                        // Hidden while Ghost Cloak is active
                    } else if (blinkActive) {
                        if (p.hasLoc) po.put("loc", latLngJson(p.lat, p.lng));
                    } else if (p.hasLast) {
                        po.put("loc", latLngJson(p.lastLat, p.lastLng));
                        stale = true;
                    }
                }
                po.put("stale", stale);
                playersArr.put(po);
                if (isMe) meObj = po;
            }
            out.put("players", playersArr);
            if (meObj != null) out.put("me", meObj);

            JSONArray evs = new JSONArray();
            for (JSONObject ev : r.events) evs.put(ev);
            out.put("events", evs);

            JSONArray pend = new JSONArray();
            for (Claim cl : r.claims) {
                if (cl.status.equals("pending")) {
                    JSONObject co = new JSONObject();
                    co.put("id", cl.id);
                    co.put("caseNo", cl.caseNo);
                    co.put("seekerId", cl.seekerId);
                    co.put("seekerName", cl.seekerName);
                    co.put("runnerId", cl.runnerId);
                    co.put("runnerName", cl.runnerName);
                    co.put("photo", cl.photo);
                    co.put("expiresAt", cl.expiresAt);
                    if (cl.hasCatchDist) co.put("catchDistM", cl.catchDistM);
                    pend.put(co);
                }
            }
            out.put("claims", pend);

            JSONArray cats = new JSONArray();
            for (CatchRec cr : r.catches) {
                JSONObject co = new JSONObject();
                co.put("id", cr.id);
                co.put("caseNo", cr.caseNo);
                co.put("seekerId", cr.seekerId);
                co.put("seekerName", cr.seekerName);
                co.put("runnerId", cr.runnerId);
                co.put("runnerName", cr.runnerName);
                co.put("runnerAvatar", cr.runnerAvatar != null ? cr.runnerAvatar : new JSONObject());
                co.put("frame", cr.frame);
                co.put("bustMove", cr.bustMove);
                co.put("photo", cr.photo);
                co.put("optedOut", cr.optedOut);
                co.put("at", cr.at);
                if (cr.hasCatchDist) co.put("catchDistM", cr.catchDistM);
                if (cr.hasLoc) co.put("loc", latLngJson(cr.locLat, cr.locLng));
                cats.put(co);
            }
            out.put("catches", cats);

            JSONObject selfiesObj = new JSONObject();
            for (Map.Entry<String, String> en : r.selfies.entrySet()) selfiesObj.put(en.getKey(), en.getValue());
            out.put("selfies", selfiesObj);

            JSONArray wins = new JSONArray();
            for (String w : r.winnerIds) wins.put(w);
            out.put("winnerIds", wins);

            if (r.status.equals("ended")) {
                JSONObject trailsObj = new JSONObject();
                for (Map.Entry<String, List<TrailPt>> en : r.trails.entrySet()) {
                    JSONArray arr = new JSONArray();
                    for (TrailPt pt : en.getValue()) {
                        JSONObject to = new JSONObject();
                        to.put("lat", pt.lat);
                        to.put("lng", pt.lng);
                        to.put("t", pt.t);
                        to.put("role", pt.role);
                        arr.put(to);
                    }
                    trailsObj.put(en.getKey(), arr);
                }
                out.put("trails", trailsObj);
            }

            if (r.sonarEndsAt > t) {
                JSONObject sp = new JSONObject();
                sp.put("by", r.sonarBy);
                sp.put("byName", r.sonarByName);
                sp.put("at", r.sonarAt);
                sp.put("endsAt", r.sonarEndsAt);
                out.put("sonarPulse", sp);
            }
            if (r.smokeEndsAt > t) {
                out.put("smokeEndsAt", r.smokeEndsAt);
            }
            if (r.tauntEndsAt > t && r.tauntId != null) {
                JSONObject to = new JSONObject();
                to.put("id", r.tauntId);
                to.put("kind", r.tauntKind);
                to.put("by", r.tauntBy);
                to.put("byName", r.tauntByName);
                to.put("at", r.tauntAt);
                to.put("endsAt", r.tauntEndsAt);
                out.put("taunt", to);
            }

            JSONObject pw = new JSONObject();
            pw.put("on", r.powersOn);
            pw.put("carried", r.carried.getOrDefault(viewerId, 0));
            JSONArray pks = new JSONArray();
            for (Pickup pk : r.pickups) {
                boolean seekerCrate = pk.kind.equals("missile") || pk.kind.equals("sonar");
                boolean show = viewer == null || viewer.ghost
                        || (viewer.role.equals("seeker") && seekerCrate)
                        || (viewer.role.equals("runner") && !seekerCrate);
                if (show) {
                    JSONObject po = new JSONObject();
                    po.put("id", pk.id);
                    po.put("kind", pk.kind);
                    po.put("loc", latLngJson(pk.lat, pk.lng));
                    pks.put(po);
                }
            }
            pw.put("pickups", pks);
            JSONArray sts = new JSONArray();
            for (Strike st : r.strikes) {
                if (t < st.endsAt) {
                    JSONObject so = new JSONObject();
                    so.put("id", st.id);
                    so.put("fromLoc", latLngJson(st.fromLat, st.fromLng));
                    so.put("toLoc", latLngJson(st.toLat, st.toLng));
                    sts.put(so);
                }
            }
            pw.put("strikes", sts);
            JSONArray dcs = new JSONArray();
            for (Decoy dc : r.decoys) {
                if (t < dc.endsAt) {
                    JSONObject dco = new JSONObject();
                    dco.put("id", dc.id);
                    dco.put("ownerId", dc.ownerId);
                    dco.put("ownerName", dc.ownerName);
                    dco.put("avatar", dc.avatar != null ? dc.avatar : new JSONObject());
                    dco.put("loc", latLngJson(dc.lat, dc.lng));
                    dco.put("endsAt", dc.endsAt);
                    dcs.put(dco);
                }
            }
            pw.put("decoys", dcs);
            out.put("powers", pw);

            return out;
        }
    }

    private void broadcast(Room r) {
        CopyOnWriteArrayList<Sub> subs = subscribers.get(r.code);
        if (subs == null || subs.isEmpty()) return;
        for (Sub s : subs) {
            try {
                String msg = "data: " + buildSnapshot(r, s.uid).toString() + "\n\n";
                if (s.queue.size() > 12) s.queue.poll();
                s.queue.offer(msg);
            } catch (Exception ignored) {
            }
        }
    }

    private JSONObject latLngJson(double lat, double lng) throws Exception {
        JSONObject o = new JSONObject();
        o.put("lat", lat);
        o.put("lng", lng);
        return o;
    }

    private static int clamp(int v, int lo, int hi) {
        return Math.max(lo, Math.min(hi, v));
    }

    private static double[] offset(double lat, double lng, double dxM, double dyM) {
        double cosLat = Math.max(0.05, Math.cos(Math.toRadians(lat)));
        return new double[]{lat + dyM / 111320.0, lng + dxM / (111320.0 * cosLat)};
    }

    private static double distM(double lat1, double lng1, double lat2, double lng2) {
        double r = 6371000.0;
        double a1 = Math.toRadians(lat1), a2 = Math.toRadians(lat2);
        double dLat = a2 - a1, dLng = Math.toRadians(lng2 - lng1);
        double s = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(a1) * Math.cos(a2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 2 * r * Math.asin(Math.min(1.0, Math.sqrt(s)));
    }

    private static class Sub {
        final String uid;
        final BlockingQueue<String> queue = new LinkedBlockingQueue<>();
        Sub(String uid) { this.uid = uid; }
    }

    private static class Player {
        final String id;
        String name;
        JSONObject avatar;
        String frame = "frame_vanshi";
        String bustMove = "drop";
        String rank = "standard";
        String role = "runner";
        double health = 100.0;
        long activeAt = 0;
        int sonar = 0;
        int cloak = 0;
        int decoy = 0;
        long cloakEndsAt = 0;
        int disputes = 0;
        long outSince = 0;
        boolean ghost = false;
        boolean bot = false;
        int catches = 0;
        boolean caught = false;
        double lat = 28.6139, lng = 77.2090;
        boolean hasLoc = false;
        double lastLat, lastLng;
        boolean hasLast = false;
        double heading = 0;
        Player(String id, String name) { this.id = id; this.name = name; }
    }

    private static class TrailPt { double lat, lng; long t; String role; }
    private static class Pickup { int id; String kind = "missile"; double lat, lng; }
    private static class Decoy { int id; String ownerId, ownerName; JSONObject avatar; double lat, lng; long endsAt; }
    private static class Strike { int id; String fromId, fromName, targetId, targetName; double fromLat, fromLng, toLat, toLng; long at, endsAt; }
    private static class Claim { String id, caseNo, seekerId, seekerName, runnerId, runnerName, photo, bustMove, frame, status = "pending"; long createdAt, expiresAt; int catchDistM; boolean hasCatchDist = false; }
    private static class CatchRec { String id, caseNo, seekerId, seekerName, runnerId, runnerName, frame, bustMove, photo; JSONObject runnerAvatar; long at; boolean optedOut = false; int catchDistM; boolean hasCatchDist = false; double locLat, locLng; boolean hasLoc = false; }

    private static class Room {
        final String code;
        String hostId;
        String status = "lobby";
        String seed = UUID.randomUUID().toString();
        double centerLat = 28.6139, centerLng = 77.2090;
        boolean customZone = false;
        String feel = "standard";
        String variant = "infected";
        int roundMin = 15, radiusM = 250, headstartS = 45, blinkIntervalS = 15, catchMaxM = 35, seekersCount = 1;
        boolean powersOn = true;
        long startedAt = 0, endedAt = 0, finalAt = 0, nextSpawnAt = 0, lastTrailAt = 0;
        long blinkDelayMs = 0, smokeEndsAt = 0;
        String tauntId, tauntKind, tauntBy, tauntByName;
        long tauntAt = 0, tauntEndsAt = 0;
        String endReason = null;
        int initialRunners = 0, lastBlinkIdx = 0, nextEventId = 1, nextPowerId = 1;
        String sonarBy, sonarByName;
        long sonarAt = 0, sonarEndsAt = 0;
        final Map<String, Player> players = new HashMap<>();
        final List<JSONObject> events = new ArrayList<>();
        final List<Claim> claims = new ArrayList<>();
        final List<CatchRec> catches = new ArrayList<>();
        final Map<String, String> selfies = new HashMap<>();
        final List<String> winnerIds = new ArrayList<>();
        final Map<String, List<TrailPt>> trails = new HashMap<>();
        final List<Pickup> pickups = new ArrayList<>();
        final Map<String, Integer> carried = new HashMap<>();
        final List<Strike> strikes = new ArrayList<>();
        final List<Decoy> decoys = new ArrayList<>();

        Room(String code, String hostId) { this.code = code; this.hostId = hostId; }

        void addEvent(String kind, String msg, String actorId, String targetId, JSONObject extra) {
            try {
                JSONObject ev = new JSONObject();
                ev.put("id", nextEventId++);
                ev.put("kind", kind);
                ev.put("message", msg);
                if (actorId != null) ev.put("actorId", actorId);
                if (targetId != null) ev.put("targetId", targetId);
                ev.put("at", System.currentTimeMillis());
                if (extra != null) {
                    Iterator<String> keys = extra.keys();
                    while (keys.hasNext()) {
                        String k = keys.next();
                        ev.put(k, extra.get(k));
                    }
                }
                events.add(ev);
                if (events.size() > 80) events.remove(0);
            } catch (Exception ignored) {
            }
        }
    }
}
