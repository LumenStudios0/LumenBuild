package net.lumenstudio.lumenbuild;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

/** Talks to the LumenBuild API. Every method blocks, so call them from an async thread only. */
final class LumenApi {
    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();
    private final String baseUrl;
    private final String token;

    LumenApi(String baseUrl, String token) {
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        this.token = token;
    }

    /** Returns the deliveries waiting for this server. */
    List<Delivery> fetchPending() throws IOException, InterruptedException {
        HttpRequest request = base(URI.create(baseUrl + "/api/plugin/deliveries"))
                .GET()
                .build();
        HttpResponse<String> response = send(request);
        JsonObject body = JsonParser.parseString(response.body()).getAsJsonObject();
        JsonArray items = body.getAsJsonArray("deliveries");
        List<Delivery> deliveries = new ArrayList<>();
        for (JsonElement element : items) {
            JsonObject item = element.getAsJsonObject();
            List<String> commands = new ArrayList<>();
            for (JsonElement command : item.getAsJsonArray("commands")) {
                commands.add(command.getAsString());
            }
            deliveries.add(new Delivery(
                    item.get("id").getAsString(),
                    item.get("player").getAsString(),
                    commands));
        }
        return deliveries;
    }

    /**
     * Reports the outcome of one delivery.
     *
     * @param retry false when some commands already ran, so the server must not run the delivery again
     */
    void reportResult(String deliveryId, boolean ok, String error, boolean retry)
            throws IOException, InterruptedException {
        JsonObject payload = new JsonObject();
        payload.addProperty("ok", ok);
        payload.addProperty("retry", retry);
        if (error != null) {
            payload.addProperty("error", error.length() > 500 ? error.substring(0, 500) : error);
        }
        HttpRequest request = base(URI.create(baseUrl + "/api/plugin/deliveries/" + deliveryId + "/result"))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(payload.toString(), StandardCharsets.UTF_8))
                .build();
        send(request);
    }

    private HttpRequest.Builder base(URI uri) {
        return HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(15))
                .header("Authorization", "Bearer " + token)
                .header("User-Agent", "LumenBuild-Plugin/1.0");
    }

    private HttpResponse<String> send(HttpRequest request) throws IOException, InterruptedException {
        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (response.statusCode() / 100 != 2) {
            throw new IOException("LumenBuild API returned HTTP " + response.statusCode());
        }
        return response;
    }
}
