# GitHub -> HTTP registry over Tailscale -> Watchtower

Repository: https://github.com/varakornpz/MyQR

The server needs exactly two project files: **`docker-compose.yaml` and `.env`**.
All application code, migrations, startup scripts and worker code are inside images.
No SSH, SCP, GHCR or file delivery from GitHub is involved.

## Image publishing

A push to `main` runs `.github/workflows/deploy.yml` on a GitHub-hosted Ubuntu runner:

1. Validate registry/Tailscale settings, install pinned Bun, generate types and run checks.
2. Join Tailscale as `tag:ci` and configure this ephemeral runner's Docker daemon to
   allow the specific HTTP registry `${REGISTRY_IP}:5000`.
3. Build the app/worker image and PostgreSQL initialization image on GitHub.
4. Push `${REGISTRY_IP}:5000/my-qr:${GITHUB_SHA}`, `my-qr:latest` and `my-qr-db:17`.
5. The server's Watchtower later pulls `my-qr:latest` for the labeled app and worker.

Images use the native architecture of GitHub's `ubuntu-latest` runner (linux/amd64).
If the target is ARM, change the workflow to an ARM runner or an appropriate cross-build.
The registry is an existing HTTP Docker registry on your tailnet; this Compose file
neither creates nor exposes one. Tailscale must be reachable by both runner and server.

GitHub `production` environment settings (repository secrets also work):

| Kind | Name | Purpose |
| --- | --- | --- |
| Secret | `REGISTRY_IP` | Registry host/IP only, without scheme or `:5000`. |
| Variable | `TS_OAUTH_CLIENT_ID` | OAuth client ID authorized for `tag:ci`. |
| Secret | `TS_OAUTH_SECRET` | Matching OAuth secret. |
| Optional secret | `REGISTRY_USERNAME` | Only if the registry requires authentication. |
| Optional secret | `REGISTRY_PASSWORD` | Matching registry password. |

Tailscale ACLs must allow `tag:ci` -> registry TCP 5000 and server -> registry TCP 5000.
No SSH key, deployment host/path or GitHub Packages token is needed. Cloudflare/DB/media
credentials stay only in the server's `.env`. The registry is reachable only through
the trusted tailnet or private routes, not through a public HTTP listener.

## First manual server setup

1. Install Docker Engine + Compose and connect the host to Tailscale.
2. Add your exact registry to the server Docker daemon configuration, merging with
   existing settings rather than replacing them. For example:

   ```json
   { "insecure-registries": ["100.64.0.10:5000"] }
   ```

   On Linux this is `/etc/docker/daemon.json`. Restart Docker after configuring it,
   allowing for any impact to other containers. Use your actual registry Tailscale IP.
3. Place the repository's `docker-compose.yaml` in your chosen server directory.
   Copy `.env.example` to `.env` in that same directory. These are the only project
   files required on the server; no source checkout, Dockerfile, Bun installation or
   deployment scripts are needed there.
4. Set `APP_IMAGE=YOUR_REGISTRY_IP:5000/my-qr` and
   `DB_IMAGE=YOUR_REGISTRY_IP:5000/my-qr-db`, `IMAGE_TAG=latest`, `DB_IMAGE_TAG=17`.
   Fill DB passwords, visitor secret, HTTPS origins, SeaweedFS and real R2/Access config.
   Keep `R2_ENDPOINT` empty. Create the dedicated private R2 Standard bucket first.
5. Set `WEB_BIND_ADDRESS`/`WEB_PORT` for your proxy -> LXC web connection and
   `MEDIA_BIND_ADDRESS`/`MEDIA_PORT` for the direct HTTPS media route. The default web
   bind is `0.0.0.0:3000`. Only allow the intended proxy/private network to reach these
   ports. PostgreSQL and management interfaces are not published.
6. If the registry is authenticated, run `docker login YOUR_REGISTRY_IP:5000` once on
   the server. Watchtower also needs credentials; set `WATCHTOWER_REPO_USER/PASS` in
   `.env` for the provided instance (host login is not automatically inherited).
7. Publish the first images via GitHub, then manually run on the server:

   ```sh
   docker compose --env-file .env --profile watchtower pull
   docker compose --env-file .env --profile watchtower up -d
   docker compose --env-file .env logs --tail=100 app worker
   ```

   This starts DB, SeaweedFS, app, worker and Watchtower. If you already have a
   Watchtower instance, omit `--profile watchtower` and use that instance instead.
   Do not start duplicate Watchtowers for the same containers.

For dedicated bucket policy management, app startup runs SeaweedFS/R2 CORS/lifecycle
setup. Its R2 token needs those bucket-policy permissions. If policies are applied
manually in the Cloudflare dashboard, set `STORAGE_SETUP_ON_START=false` and also set
SeaweedFS policies once using the optional image-contained tools:

```sh
docker compose --env-file .env run --rm storage-init
docker compose --env-file .env run --rm upload-init
```

`upload-init` needs credentials allowed to modify the bucket policies; omit it if the
R2 policies were already applied manually. These commands create no project files
on the server. Policy examples and prefixes are described in README.

## Later updates and migrations

After the first manual startup, push main -> GitHub builds/pushes -> Watchtower updates
app and worker. Both run an image-contained startup wrapper that waits for DB and
applies the pinned Prisma 7 migrations **before** serving requests or processing jobs.
A PostgreSQL session advisory lock serializes these startup tasks; Prisma's own
migration lock remains enabled. Failure exits the new service instead of running
against an incompatible schema. On app startup, bucket configuration also runs unless
disabled above. A stopped worker's unfinished jobs recover through expiring leases.

Only app/worker carry Watchtower update labels. DB/storage upgrades remain manual.
The provided Watchtower polls every `WATCHTOWER_POLL_INTERVAL` seconds. Both the
server Docker daemon and Watchtower must be able to reach the HTTP registry over
Tailscale. Watchtower uses the configured Docker daemon to pull; it must not expose
its Docker socket or API publicly.

Watchtower updates images, not the two server files. If Compose ports/services/env
change, manually replace `docker-compose.yaml`, edit `.env` and run the startup
command again. New code images alone do not apply host-port or env changes.

Migration failure is visible in container logs; it does not roll back the registry's
latest tag. Keep all automatically deployed schema changes additive/backward
compatible because the old app/worker can overlap with the new version. Breaking
schema changes need a staged deployment. To roll back, pause app/worker auto-updates,
select a known compatible SHA tag in `.env`, and recreate services. Do not remove data
volumes to roll back code.

References: [Tailscale GitHub action](https://tailscale.com/docs/integrations/github/github-action),
[Docker HTTP registry configuration](https://docs.docker.com/registry/insecure/),
[Watchtower private registries](https://containrrr.dev/watchtower/private-registries/).

Local checks cover workflow syntax, Compose configuration, image build and container
startup/migration behavior. A live push/pull through your private registry is untested
until actual registry/Tailscale settings are configured.
