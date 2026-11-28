# ZonelyCore GTA VI Command Bridge

Send authenticated status and announcement requests from Zonely to a compatible standalone Lua server. The bridge delivers commands through the server console and waits for an acknowledgment from the included resource.

## Requirements

- Node.js 22 or newer
- A standalone Lua server with console input and the `RegisterCommand`, `GetNumPlayers`, and `TriggerClientEvent` APIs
- An HTTPS reverse proxy if the website and bridge run on separate hosts

The bridge reports the standalone server's player count and delivers announcements to its connected clients. In-game GTA VI delivery requires a compatible game client and runtime.

## Install

1. Copy `resources/zonely_bridge` into the server's `resources` directory. Add `ensure zonely_bridge` to the server configuration. Install the matching client resource where the client loads its scripts.
2. Set `ZONELY_BRIDGE_TOKEN` to a unique 32–128 character URL-safe secret. Use the same value on the website or CLI sending the requests.
3. From this repository, run `npm start -- /path/to/server`. Pass optional server arguments after the executable. The default working directory is the executable's directory. Set `ZONELY_SERVER_DIRECTORY` to use a different one.
4. If requests originate from another host, configure a trusted HTTPS reverse proxy to forward the bridge route to `127.0.0.1:27841`. Set `ZONELY_BRIDGE_URL` in the sending environment to the proxy URL, including the trailing slash. Use `ZONELY_BRIDGE_PORT` on the host if you need a different port.

Requests are sent to `/v1/actions` on the bridge. For a proxy base URL such as `https://panel.example.com/game-bridge/`, strip `/game-bridge/` when forwarding the request to the bridge.

## Send a command

```text
npm run send -- status
npm run send -- announce "City Hall opens in five minutes."
```

To call the HTTP API directly, use `POST /v1/actions` with `Authorization: Bearer <token>` and `Content-Type: application/json`.

```json
{
  "requestId": "announce-0001",
  "action": "announce",
  "payload": { "message": "City Hall opens in five minutes." }
}
```

| Action | Input | Result |
| --- | --- | --- |
| `status` | Empty `payload` | Number of connected players |
| `announce` | `payload.message`, up to 200 characters | Server acknowledgment with the message and player count |

The server acknowledgment confirms that the command ran. It does not count client acknowledgments.

If you retry a request within 10 minutes, use the same `requestId`. The bridge reuses the previous outcome and rejects a different announcement with the same ID. To retry from the CLI, set `ZONELY_BRIDGE_REQUEST_ID`. If the server acknowledgment times out, check the server before issuing a new ID.
