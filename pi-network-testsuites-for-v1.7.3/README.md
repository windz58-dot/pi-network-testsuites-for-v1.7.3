# Pi Network Integration Test Suite (for v1.7.3)

These tests validate the **Pi-specific integration contract** of the platform core:
- Identity header enforcement (`x-pi-user-id` by default)
- VIP Season Pass gating behavior (demo behavior: userId `DEMO` is treated as VIP)
- Pong session arbitration endpoints
- VIP status and mint-intent envelope endpoints

## How to run

1) Start the backend (and Redis) first:

```bash
docker compose up --build
```

2) In a separate terminal, run backend tests:

```bash
cd apps/backend
BASE_URL=http://localhost:3000 node --test test/pi-network.test.js
```

### Configuration

- `BASE_URL` (optional): base URL of running backend (default `http://localhost:3000`)
- The repo's default `config/governance.yaml` sets:
  - `security.identityHeader: x-pi-user-id`
  - `vipSeasonPass.gating.requirePassForVip: true`
  - therefore **non-VIP users must be denied** for VIP-gated routes

## Expected semantics

- Requests without the Pi identity header MUST return `401` with `{ error: "MISSING_IDENTITY" }`
- `GET /vip/status` must return a JSON object containing at minimum `tier` and `hasPass`
- For a non-VIP identity (e.g., `x-pi-user-id: alice`), `POST /pong/session/start` should return `403`
- For the demo VIP identity (`x-pi-user-id: DEMO`), `POST /pong/session/start` should succeed and return a `sessionId`
- Completing the same session twice must be idempotent (second call should not create a second reward)

If your buyer wires a real verifier, replace the demo `DEMO` identity with an identity that holds the Season Pass NFT.
