# LumenBuild plugin

Delivers LumenBuild store purchases to your Paper or Spigot server. When a buyer pays, the
commands you set on that package (for example a permission grant) run on your server as console.

## Build

Requires Java 17 and Maven.

    mvn -B package

The jar is written to `target/LumenBuild-1.0.0.jar`.

## Install

1. Put the jar in your server's `plugins/` folder and start the server once.
2. In the LumenBuild dashboard, open **Store > Server plugin** and click **Create server token**.
3. Open `plugins/LumenBuild/config.yml`, paste the token into `server-token`, then run `/lumenbuild reload`.
4. Run `/lumenbuild status`. It should say the token is set and show a recent poll.

## Commands

- `/lumenbuild status` shows the token state, the last poll and any last error.
- `/lumenbuild reload` reloads `config.yml` and restarts polling.

Permission: `lumenbuild.admin` (ops by default).

## Notes

- Each package's commands are set in the store editor. Use `{player}` for the buyer's Minecraft name.
- The plugin polls every few seconds. Commands run on the main server thread.
- If a command fails or times out, the delivery is marked failed and shows the error in the dashboard. It is not retried automatically, so a command is never run twice.
- A new token replaces the old one. Anything still using the old token stops working.
