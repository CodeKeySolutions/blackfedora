# VPS installation and automatic GitHub updates

This guide installs BlackFedora on Ubuntu 24.04 LTS with Node.js 24, Nginx, HTTPS,
systemd, SQLite backups, and automatic updates from the `main` branch on GitHub.
Run the commands on the VPS using an account with `sudo` access. Replace
`OWNER/REPOSITORY` and `game.example.com` with your repository and domain.

The VPS checks GitHub approximately every five minutes. It builds and tests a new
release while the existing server stays online, stops the app briefly to back up
SQLite and switch releases, and checks the running server. Failed builds leave the
current release running. Failed startup checks switch back to the previous code.
There is a short interruption during a successful deployment.

## 1. Publish the project and configure DNS

Commit and push the complete application, including `package-lock.json`, `deploy/`,
`scripts/`, `shared/`, `server/`, and `client/` with its prebuilt PNG artwork.
Keep `.env`, database files, and `node_modules/` out of GitHub. This installation
expects a single repository, without Git submodules or Git LFS assets.

Create a DNS **A** record for `game.example.com` pointing to the VPS IPv4 address.
Only add an AAAA record if IPv6 is correctly configured on the VPS.
DNS must resolve to this server before requesting an HTTPS certificate.

## 2. Install system packages and Node

```bash
sudo apt update
sudo apt install -y ca-certificates curl git nginx sqlite3 ufw certbot python3-certbot-nginx build-essential
curl -fsSL https://deb.nodesource.com/setup_24.x -o /tmp/nodesource-setup.sh
sudo bash /tmp/nodesource-setup.sh
sudo apt install -y nodejs
node --version
npm --version
command -v node
```

The supplied service expects Node at `/usr/bin/node`. The NodeSource package
installs there; if you use another installation, adjust `ExecStart` in the service.
Use a system installation rather than an interactive shell's nvm installation.
The project loads TypeScript through `tsx` and builds browser modules with
`esbuild`, so it also works with Node builds that omit native TypeScript support.

See the [NodeSource installation documentation](https://github.com/nodesource/distributions)
for supported distributions and repository details.

## 3. Create the application account and directories

```bash
sudo useradd --system --user-group --create-home --home-dir /var/lib/blackfedora --shell /usr/sbin/nologin blackfedora
sudo chmod 750 /var/lib/blackfedora
sudo install -d -o root -g root -m 755 /opt/blackfedora /opt/blackfedora/releases
sudo install -d -o blackfedora -g blackfedora -m 750 /var/lib/blackfedora/backups
```

The directory layout will be:

```text
/opt/blackfedora/repo/          GitHub checkout used to fetch commits
/opt/blackfedora/releases/      separate application releases
/opt/blackfedora/current        symlink to the active release
/var/lib/blackfedora/.env       production settings shared by releases
/var/lib/blackfedora/blackfedora.sqlite
/var/lib/blackfedora/backups/    database snapshots taken before updates
```

## 4. Give the VPS access to GitHub

For a **public repository**, clone with HTTPS:

```bash
sudo git clone https://github.com/OWNER/REPOSITORY.git /opt/blackfedora/repo
sudo chown -R blackfedora:blackfedora /opt/blackfedora/repo
```

For a **private repository**, first generate a deploy key:

```bash
sudo -u blackfedora mkdir -m 700 /var/lib/blackfedora/.ssh
sudo -u blackfedora ssh-keygen -t ed25519 -N '' -C blackfedora-vps -f /var/lib/blackfedora/.ssh/id_ed25519
sudo cat /var/lib/blackfedora/.ssh/id_ed25519.pub
```

In GitHub, open **Repository → Settings → Deploy keys → Add deploy key**. Paste
the public key and leave **Allow write access** unchecked. Deploy keys are scoped
to one repository; see [GitHub's deploy key documentation](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys).

Establish SSH host trust interactively. Compare the displayed fingerprint with
[GitHub's published SSH fingerprints](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints)
before accepting it:

```bash
sudo -u blackfedora ssh -T git@github.com
```

GitHub's successful authentication message says shell access is unavailable and
exits with status 1; that is expected. Then clone:

```bash
sudo install -d -o blackfedora -g blackfedora -m 750 /opt/blackfedora/repo
sudo -u blackfedora git clone git@github.com:OWNER/REPOSITORY.git /opt/blackfedora/repo
```

The updater always fetches as `blackfedora`, so that account must have repository
access even if the initial clone was made with another account.

## 5. Configure production settings

```bash
sudo -u blackfedora cp /opt/blackfedora/repo/.env.example /var/lib/blackfedora/.env
sudo chmod 600 /var/lib/blackfedora/.env
sudo nano /var/lib/blackfedora/.env
```

Set these values, replacing any existing entries for the same settings:

```dotenv
NODE_ENV=production
HOST=127.0.0.1
PORT=8788
STORE=sqlite
DB_FILE=/var/lib/blackfedora/blackfedora.sqlite
TRUST_PROXY=1
PUBLIC_URL=https://game.example.com
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
STORE_CURRENCY=usd
```

Leave `CLIENT_DIR` unset so it follows each release's `client/` folder. These
instructions and the health checks use port **8788**, even though `.env.example`
uses 8787. Keep the environment, Nginx, and updater port consistent if changing it.

Stripe purchases stay disabled until a key is set. Production rejects `sk_test_`
and `rk_test_` keys. When enabling purchases, use a live secret/restricted key and
the live webhook signing secret; register
`https://game.example.com/api/stripe/webhook` using the events listed in the README.

The service enforces `NODE_ENV=production`. Session cookies therefore require
HTTPS. Test account creation through the HTTPS domain after completing step 8.

### Moving an existing VPS database

Skip this subsection for a new installation. Stop the **old** app using its
existing process manager before copying data; do not run two servers against the
same game database. Check the old `.env` for the actual `DB_FILE` path.

For example, if the old database is at the following path:

```bash
sudo sqlite3 /home/jdaubinetgaming/web/server/data/blackledger.sqlite ".backup '/var/lib/blackfedora/blackfedora.sqlite'"
sudo chown blackfedora:blackfedora /var/lib/blackfedora/blackfedora.sqlite
sudo chmod 600 /var/lib/blackfedora/blackfedora.sqlite
```

Use SQLite's backup command so committed data in the WAL is included. Your file
may instead be named `BlackFedora.sqlite`; use the configured path. Transfer any
required API keys and other settings to the new `.env` as well.

## 6. Install the service and deploy the first release

```bash
sudo install -o root -g root -m 755 /opt/blackfedora/repo/deploy/update.sh /usr/local/sbin/blackfedora-update
sudo install -o root -g root -m 644 /opt/blackfedora/repo/deploy/blackfedora.service /etc/systemd/system/blackfedora.service
sudo install -o root -g root -m 644 /opt/blackfedora/repo/deploy/blackfedora-update.service /etc/systemd/system/blackfedora-update.service
sudo install -o root -g root -m 644 /opt/blackfedora/repo/deploy/blackfedora-update.timer /etc/systemd/system/blackfedora-update.timer
sudo systemctl daemon-reload
sudo /usr/local/sbin/blackfedora-update
sudo systemctl enable blackfedora.service
sudo systemctl status blackfedora.service
curl -fsS http://127.0.0.1:8788/api/health
```

The health endpoint should return `{"ok":true}`. The updater installs dependencies,
runs typecheck and tests, builds `client/shared/`, validates production settings,
and starts the service. No separate `npm start` process is needed. Dependencies
and application scripts run as the application user, not root.

If your deploy branch is not `main`, edit `branch=main` in the installed
`/usr/local/sbin/blackfedora-update` before running it.

## 7. Open the web ports

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status verbose
```

If SSH uses a custom port, allow that actual port before enabling UFW. Also allow
the same inbound ports in your VPS provider's firewall. Node listens only on
`127.0.0.1:8788`; Nginx handles public traffic on 80 and 443.

## 8. Configure Nginx and HTTPS

```bash
sudo install -m 644 /opt/blackfedora/repo/deploy/nginx.conf /etc/nginx/sites-available/blackfedora
sudo nano /etc/nginx/sites-available/blackfedora
```

Replace `game.example.com` with your domain, then enable the configuration:

```bash
sudo ln -s /etc/nginx/sites-available/blackfedora /etc/nginx/sites-enabled/blackfedora
sudo nginx -t
sudo systemctl enable --now nginx
sudo systemctl reload nginx
sudo certbot --nginx -d game.example.com --redirect
sudo certbot renew --dry-run
sudo systemctl list-timers --all | grep certbot
```

Resolve any conflicting existing Nginx configuration before proceeding. On a VPS
with Apache or another web server using port 80, configure that server or stop it
before starting Nginx. Certbot configures the HTTPS virtual host and HTTP redirect.
Check that the installed package has enabled its renewal timer.

The supplied configuration proxies **all** routes, including `/shared/`, `/api/`,
artwork, and live events, to Node. It preserves the original Host header for the
application's same-origin checks and disables proxy buffering for live updates.
It overwrites forwarded client IPs, assuming Nginx receives internet traffic
directly. If adding Cloudflare or another proxy, configure trusted real IP handling
in Nginx before relying on client address tracking.

Visit `https://game.example.com`, create an account, sign out, and sign in again.
Use the domain rather than the VPS's plain HTTP IP address.

References: [Nginx proxy directives](https://nginx.org/en/docs/http/ngx_http_proxy_module.html)
and [Certbot's Nginx instructions](https://certbot.eff.org/instructions).

## 9. Enable automatic updates from GitHub

```bash
sudo systemctl enable --now blackfedora-update.timer
sudo systemctl list-timers blackfedora-update.timer
```

Push a commit to `main`. Within approximately five minutes, the VPS fetches that
commit and deploys it if all checks pass. It uses a polling
[systemd timer](https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html);
you do not need a webhook endpoint, GitHub Actions secrets, or an inbound deploy port.
Only unchanged commit revisions are skipped. Failed revisions are retried at the
next check. A lock prevents two deploy jobs from running simultaneously.

Deploy immediately or view the update log:

```bash
sudo systemctl start blackfedora-update.service
sudo journalctl -u blackfedora-update.service -n 100 --no-pager
```

Disable automatic updates:

```bash
sudo systemctl disable --now blackfedora-update.timer
```

If a deployment is already running, disabling the timer lets that deployment
finish. Do not interrupt it while it is switching releases.

Treat the deploy branch as production: anyone who can change it can deploy code
that runs with the application's access to secrets and data. Use pull requests
and branch protection as appropriate for your repository.

## Maintenance, rollback, and troubleshooting

Useful commands:

```bash
sudo journalctl -u blackfedora.service -n 100 --no-pager
sudo journalctl -u blackfedora.service -f
sudo systemctl restart blackfedora.service
sudo ss -tulpn
readlink -f /opt/blackfedora/current
sudo ls -lt /opt/blackfedora/releases
sudo ls -lt /var/lib/blackfedora/backups
```

Changes to `.env` need a service restart. Each release links to the same file,
and releases all use the absolute database path. Fetching new code never replaces
production settings or the database.

Deployments retain releases and pre-update database backups. Schedule separate
daily/off-VPS backups even when no code changes occur, and prune old releases and
snapshots as disk space requires. Keep the current release and at least one
known-good previous release. Automatic cleanup is intentionally not included.

### Roll back a deployed commit

Disable the timer first and wait for any updater to finish. To avoid manually
switching symlinks, revert the faulty commit in GitHub, then run the updater to
deploy the resulting branch revision. A revert creates a new commit, which will
be built and tested normally. The existing database is retained.

The updater automatically switches back to the previous code if its local health
or shared-module check fails during deployment. It does **not** automatically
restore the database: restoring a snapshot could erase newer player activity.
Future incompatible schema migrations require a separate migration and restore
plan. The local health check does not verify domain DNS, HTTPS, or Stripe payments.

### Common problems

| Symptom | Check |
| --- | --- |
| `/shared/index.js` returns 404 | Confirm the build passed and Nginx proxies all routes to Node. Do not point Nginx at an old checkout. |
| `ERR_NO_TYPESCRIPT` | Deploy the updated scripts and lockfile. The client build must use `esbuild`, and server startup must import `tsx`. |
| Account creation finishes, then “The city did not answer” | Use HTTPS; production session cookies are Secure. Inspect `/api/me` and `/api/world` in browser DevTools and the server log. |
| `forbidden_origin` | Preserve the browser's Host header. Access the UI and API through the same HTTPS domain. |
| Plain curl requests get `browser_required` | This is the application's browser filter. Use `/api/health` for monitoring; it is exempt. |
| Stripe key rejected | Use a live secret/restricted key with `NODE_ENV=production`, or leave it blank to disable purchases. |
| Permission denied fetching GitHub | Verify the application's deploy key and `known_hosts`, using `sudo -u blackfedora ssh -T git@github.com`. |
| Repeated attempts to deploy the same commit | Inspect the updater journal for failed builds, tests, configuration validation, or health checks. |
| `npm ci` reports a missing lockfile | Run `npm install` in your development checkout, then commit and push both `package.json` and `package-lock.json` to the deployment branch. Uncommitted files in the VPS checkout are not included in release archives. |
| Nginx returns 502 | Check `blackfedora.service`, its journal, and the configured port (8788 in this guide). |

The updater and systemd/Nginx files are installed as root-owned system files.
Repository updates do not silently replace them. If you change `deploy/`, review
and reinstall those files explicitly, then run `sudo systemctl daemon-reload`
and `sudo nginx -t` as appropriate.
