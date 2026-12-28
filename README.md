# Sidewinder Coast

A browser-based 3D drifting and racing game with car customization, stunt jumps and online multiplayer. Plain HTML and JavaScript using Three.js, with nothing to build.

## Updates

- `main` is the live site. Vercel deploys it automatically.
- Changes go on a branch first, which gets its own preview link, and are merged into `main` once checked.

## Multiplayer

Drive > Play with friends. Up to 6 players per room. Browsers connect directly to the host through PeerJS, so players in a room can see each other's IP address with developer tools. If the host leaves, the room closes.

To use your own matchmaking server, set `window.SIDEWINDER_NET = { peer: { host, port, path, secure } }` in `index.html` before `net.js`.

## Libraries

Three.js and PeerJS, both MIT licensed. See `vendor/`.
