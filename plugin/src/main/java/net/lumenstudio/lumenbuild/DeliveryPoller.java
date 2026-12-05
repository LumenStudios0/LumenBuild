package net.lumenstudio.lumenbuild;

import org.bukkit.Bukkit;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;

/**
 * Runs on an async thread. Fetches pending purchases, runs their commands on the main thread,
 * and reports each result back to LumenBuild.
 *
 * A delivery is never run twice by this plugin. If reporting a result fails because the network
 * dropped, the result is kept and re-sent on the next poll instead of running the commands again.
 */
final class DeliveryPoller implements Runnable {
    private static final Pattern PLAYER_NAME = Pattern.compile("^[A-Za-z0-9_]{3,16}$");

    /** A finished delivery whose result has not reached LumenBuild yet. */
    private static final class Outcome {
        final boolean ok;
        final String error;

        Outcome(boolean ok, String error) {
            this.ok = ok;
            this.error = error;
        }
    }

    private final LumenBuildPlugin plugin;
    private final LumenApi api;
    private final long commandTimeoutSeconds;
    private final AtomicBoolean busy = new AtomicBoolean(false);
    private final Set<String> inFlight = new HashSet<>();
    private final Map<String, Outcome> unreported = new HashMap<>();

    DeliveryPoller(LumenBuildPlugin plugin, LumenApi api, long commandTimeoutSeconds) {
        this.plugin = plugin;
        this.api = api;
        this.commandTimeoutSeconds = commandTimeoutSeconds;
    }

    @Override
    public void run() {
        if (!busy.compareAndSet(false, true)) {
            return; // the previous poll is still running
        }
        try {
            flushUnreported();
            List<Delivery> pending = api.fetchPending();
            plugin.recordPoll(null);
            for (Delivery delivery : pending) {
                if (unreported.containsKey(delivery.id) || !inFlight.add(delivery.id)) {
                    continue;
                }
                try {
                    Outcome outcome = deliver(delivery);
                    unreported.put(delivery.id, outcome);
                    flushUnreported();
                } finally {
                    inFlight.remove(delivery.id);
                }
            }
        } catch (IOException e) {
            plugin.recordPoll("Could not reach LumenBuild: " + e.getMessage());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (RuntimeException e) {
            plugin.getLogger().severe("Unexpected error while polling: " + e);
        } finally {
            busy.set(false);
        }
    }

    /** Runs every command of one delivery, in order, on the main thread. Stops at the first failure. */
    private Outcome deliver(Delivery delivery) {
        if (!PLAYER_NAME.matcher(delivery.player).matches()) {
            return new Outcome(false, "Invalid Minecraft name: " + delivery.player);
        }
        for (String raw : delivery.commands) {
            String command = raw.startsWith("/") ? raw.substring(1) : raw;
            CompletableFuture<Boolean> found = new CompletableFuture<>();
            Bukkit.getScheduler().runTask(plugin, () -> {
                try {
                    found.complete(Bukkit.dispatchCommand(Bukkit.getConsoleSender(), command));
                } catch (Throwable t) {
                    found.completeExceptionally(t);
                }
            });
            try {
                if (!found.get(commandTimeoutSeconds, TimeUnit.SECONDS)) {
                    // Bukkit returns false when no command with this name exists. Retrying cannot fix that.
                    return new Outcome(false, "Command not found: " + command.split(" ")[0]);
                }
            } catch (TimeoutException e) {
                // The command may still finish later on the main thread, so it must not be retried.
                return new Outcome(false, "Timed out running: " + command);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return new Outcome(false, "Interrupted while running: " + command);
            } catch (ExecutionException e) {
                Throwable cause = e.getCause() == null ? e : e.getCause();
                return new Outcome(false, "Command failed (" + command + "): " + cause.getMessage());
            }
        }
        plugin.getLogger().info("Delivered store purchase to " + delivery.player + ".");
        return new Outcome(true, null);
    }

    /** Sends every result that has not reached LumenBuild yet. Keeps the ones that still fail. */
    private void flushUnreported() throws InterruptedException {
        List<String> sent = new ArrayList<>();
        for (Map.Entry<String, Outcome> entry : unreported.entrySet()) {
            Outcome outcome = entry.getValue();
            try {
                api.reportResult(entry.getKey(), outcome.ok, outcome.error, false);
                sent.add(entry.getKey());
            } catch (IOException e) {
                plugin.recordPoll("Could not report a delivery result: " + e.getMessage());
            }
        }
        for (String id : sent) {
            unreported.remove(id);
        }
    }
}
