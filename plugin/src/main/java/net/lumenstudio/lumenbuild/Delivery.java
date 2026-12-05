package net.lumenstudio.lumenbuild;

import java.util.List;

/** One purchase waiting to be delivered, as returned by the LumenBuild API. */
final class Delivery {
    final String id;
    final String player;
    final List<String> commands;

    Delivery(String id, String player, List<String> commands) {
        this.id = id;
        this.player = player;
        this.commands = commands;
    }
}
