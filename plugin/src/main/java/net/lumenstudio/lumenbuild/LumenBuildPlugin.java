package net.lumenstudio.lumenbuild;

import org.bukkit.Bukkit;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.configuration.file.FileConfiguration;
import org.bukkit.plugin.java.JavaPlugin;
import org.bukkit.scheduler.BukkitTask;

import java.util.List;

/** Entry point. Reads the config and starts polling LumenBuild for purchases to deliver. */
public final class LumenBuildPlugin extends JavaPlugin {
    private BukkitTask pollTask;
    private volatile String lastPollError;
    private volatile long lastPollAt;

    @Override
    public void onEnable() {
        saveDefaultConfig();
        startPolling();
    }

    @Override
    public void onDisable() {
        stopPolling();
    }

    private void startPolling() {
        stopPolling();
        FileConfiguration config = getConfig();
        String token = config.getString("server-token", "").trim();
        if (token.isEmpty()) {
            getLogger().warning("No server-token is set in config.yml. Purchases will not be delivered until you add one.");
            return;
        }
        String apiUrl = config.getString("api-url", "https://lumenbuild.net");
        long intervalSeconds = Math.max(2L, config.getLong("poll-interval-seconds", 5L));
        long commandTimeout = Math.max(1L, config.getLong("command-timeout-seconds", 15L));

        LumenApi api = new LumenApi(apiUrl, token);
        DeliveryPoller poller = new DeliveryPoller(this, api, commandTimeout);
        pollTask = Bukkit.getScheduler().runTaskTimerAsynchronously(this, poller, 40L, intervalSeconds * 20L);
        getLogger().info("Polling LumenBuild every " + intervalSeconds + " seconds.");
    }

    private void stopPolling() {
        if (pollTask != null) {
            pollTask.cancel();
            pollTask = null;
        }
    }

    /** Called by the poller after each poll. A null error means the poll worked. */
    void recordPoll(String error) {
        lastPollAt = System.currentTimeMillis();
        lastPollError = error;
        if (error != null) {
            getLogger().warning(error);
        }
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (args.length == 0) {
            sender.sendMessage("Usage: /lumenbuild <status|reload>");
            return true;
        }
        switch (args[0].toLowerCase()) {
            case "reload" -> {
                reloadConfig();
                startPolling();
                sender.sendMessage("LumenBuild config reloaded.");
            }
            case "status" -> {
                boolean hasToken = !getConfig().getString("server-token", "").trim().isEmpty();
                sender.sendMessage("Server token: " + (hasToken ? "set" : "missing"));
                sender.sendMessage("Polling: " + (pollTask != null ? "on" : "off"));
                if (lastPollAt == 0L) {
                    sender.sendMessage("Last poll: none yet");
                } else {
                    sender.sendMessage("Last poll: " + ((System.currentTimeMillis() - lastPollAt) / 1000) + "s ago");
                }
                if (lastPollError != null) {
                    sender.sendMessage("Last error: " + lastPollError);
                }
            }
            default -> sender.sendMessage("Usage: /lumenbuild <status|reload>");
        }
        return true;
    }
}
