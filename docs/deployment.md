# GitHub -> Tailscale -> server -> Watchtower

Repository: https://github.com/varakornpz/MyQR

Pushes to `main` run `.github/workflows/deploy.yml`. GitHub installs pinned Bun,
generates route/Prisma types, checks TypeScript and unit tests, then builds app/worker
and DB initialization images for amd64/arm64. Images go to GHCR. No build happens on LXC.
Actions are pinned to immutable official commit SHAs.

CI joins Tailscale as ephemeral `tag:ci`, transfers only `compose.yml`, `.env.example`
and `deploy/` over SSH, pulls the immutable SHA image, starts DB/storage, and runs the
migration plus bucket-policy initialization. Only if all gates succeed is `latest`
published. Existing Watchtower can then pull app/worker updates. CI also reconciles
app/worker with Compose to apply changed ports/env and to bootstrap an empty server.
Only app/worker have auto-update labels; DB and storage upgrades are deliberate.
Keep schema releases additive/backward compatible because old containers run during
migration and rolling replacement. Destructive schema changes need a staged release.

## First server setup

1. Install Docker Engine + Compose, Tailscale and your existing reverse proxy routing.
2. Create a deployment directory, e.g. `/opt/my-qr`, owned by the deployment SSH user.
3. Copy `.env.example` to `.env` there and fill real DB/visitor/S3/R2/Access values.
   Set HTTPS admin/public/media origins. Keep `R2_ENDPOINT` empty. Do not commit `.env`.
4. Set `WEB_BIND_ADDRESS` to the LXC interface reachable by the proxy (`0.0.0.0` by
   default), `WEB_PORT` as desired. Set `MEDIA_BIND_ADDRESS`/`MEDIA_PORT` for the direct
   media proxy. Database is never published. Internal app port stays 3000.
5. Create the dedicated private R2 Standard bucket. Its admin setup credentials must
   support CORS/lifecycle policy writes for `upload-init`. These policies are managed
   for this bucket only. The source/target storage credentials stay on the server.
6. If GHCR packages are private, `docker login ghcr.io` as the deployment user using
   a `read:packages` token. Configure the existing Watchtower with its own read access
   to the same registry (the Docker login is not automatically inherited by Watchtower).
   `.env` includes optional `WATCHTOWER_REPO_USER/PASS` for the provided instance.
7. Existing Watchtower must monitor containers labeled
   `com.centurylinklabs.watchtower.enable=true`. Do not run a duplicate instance.
   If none exists, opt in with `docker compose --env-file .env --profile watchtower up -d watchtower`.
   Watchtower controls Docker through its socket and should remain private.
8. Set the GitHub `production` environment variables/secrets below, then push main
   or trigger the workflow. No server `.env` is transferred by the workflow.

## GitHub environment: production

Variables:

| Name | Value |
| --- | --- |
| `TS_OAUTH_CLIENT_ID` | Tailscale OAuth client ID authorized for `tag:ci`. |
| `DEPLOY_HOST` | Server Tailscale IPv4 or MagicDNS hostname. |
| `DEPLOY_USER` | SSH user with Docker permission and deployment directory access. |
| `DEPLOY_PATH` | Absolute directory, e.g. `/opt/my-qr` (letters/digits/slashes/dot/underscore/hyphen). |

Secrets:

| Name | Value |
| --- | --- |
| `TS_OAUTH_SECRET` | OAuth secret allowed to create tagged ephemeral CI nodes. |
| `DEPLOY_SSH_KEY` | Deployment private SSH key authorized on that server. |
| `DEPLOY_KNOWN_HOSTS` | Verified SSH host-key entry for `DEPLOY_HOST`; obtain out of band. |

`GITHUB_TOKEN` is supplied automatically with packages write permission. Tailscale
policy must grant `tag:ci` access to that server's SSH port; this workflow uses regular
OpenSSH over Tailscale, not Tailscale SSH. Strict host-key checking remains enabled.
The server's private registry login is set up once outside GitHub; CI never copies
Cloudflare, DB or storage secrets to it.

[Official Tailscale action docs](https://tailscale.com/docs/integrations/github/github-action).
[Watchtower registry authentication](https://containrrr.dev/watchtower/private-registries/).

## Failures and rollback

A failure in migration/storage setup leaves the watched latest tag unchanged; inspect
the failed job and server service logs. CI never deletes volumes or force-pushes Git.
If activation fails after latest publication, the failure is reported; it is not an
automatic transactional rollback. Redeploy a known compatible immutable SHA with
Watchtower paused for app/worker, and verify database compatibility before rollback.
Do not publish a different latest image manually without its migration gate.

Logs/inspection:

```sh
docker compose --env-file .env ps
docker compose --env-file .env logs --tail=100 worker app
```

Live end-to-end deployment is not tested until the actual Tailscale/SSH/GHCR/Cloudflare
configuration is provided. Current checks cover workflow syntax, Compose ports and
isolation, production build, private-network migration and worker startup, plus local
hybrid file transfers and retry/failure behavior.
