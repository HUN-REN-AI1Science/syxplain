# Syxplain outgoing email (Keycloak SMTP)

Keycloak sends verification emails on registration and password-reset
emails on the "Forgot password" flow. This document describes the mail
server that delivers them, and the DNS setup that makes delivery land in
the inbox instead of spam.

## How it works

- The `mail` service in `docker-compose.prod.yml` runs
  `ghcr.io/docker-mailserver/docker-mailserver` (Postfix + OpenDKIM).
- It publishes **no ports on the host**. Only containers on
  `syxplain-network` can reach port 25, so it can never become an
  open relay on the internet. Its IP (193.225.250.174) sends outbound.
- The Keycloak realm reads its SMTP settings from
  `keycloak/realm-export.json` (`smtpServer` block): host `mail`, port
  25, sender `no-reply@syxplain.ai1science.net`. The realm import keeps
  these settings across Keycloak restarts.
- Mail leaves the VM directly on port 25 (tested open at install time).
- Configuration lives on the server under `/opt/syxplain/mail/config/`
  (mounted to `/tmp/docker-mailserver/`), including DKIM keys. The
  deploy scp-copies `mail/` from this repo but never removes files there.

## One-time server setup

Run these from `/opt/syxplain` on the production VM after the deploy
that introduced the `mail` service:

```bash
# 1. Generate DKIM keys (writes opendkim/keys/syxplain.ai1science.net/mail.private and mail.txt,
#    and registers them in KeyTable/SigningTable)
docker compose -f docker-compose.prod.yml exec mail \
  setup config dkim domain syxplain.ai1science.net selector mail
docker compose -f docker-compose.prod.yml restart mail

# 2. Show the DNS record to paste into the zone
cat mail/config/opendkim/keys/syxplain.ai1science.net/mail.txt

# 3. Push the same smtpServer settings into the running realm
#    (the realm-export.json import covers future restarts; this makes the
#    current container take them without a restart)
docker exec syxplain-keycloak /opt/keycloak/bin/kcadm.sh config credentials \
  --server http://localhost:8080/keycloak --realm master \
  --user "$KEYCLOAK_ADMIN_USERNAME" --password "$KEYCLOAK_ADMIN_PASSWORD"
docker exec syxplain-keycloak /opt/keycloak/bin/kcadm.sh update realms/syxplain \
  -s smtpServer.host=mail -s smtpServer.port=25 \
  -s 'smtpServer.from=no-reply@syxplain.ai1science.net' \
  -s 'smtpServer.fromDisplayName=Syxplain AI' \
  -s 'smtpServer.fromAddress=no-reply@syxplain.ai1science.net' \
  -s 'smtpServer.replyTo=no-reply@syxplain.ai1science.net' \
  -s 'smtpServer.replyToDisplayName=Syxplain AI'
```

`KEYCLOAK_ADMIN_USERNAME` / `KEYCLOAK_ADMIN_PASSWORD` come from
`/opt/syxplain/.env`.

## DNS setup (the part outside this server)

The sending domain is `syxplain.ai1science.net`, the sending IP is
`193.225.250.174`, the HELO hostname is `mail.syxplain.ai1science.net`.
Add these records to the DNS zone for `ai1science.net` (HUN-REN
AI1Science's zone; ask the zone administrator if you cannot edit it):

| Type | Name | Value | Purpose |
|---|---|---|---|
| A | `mail.syxplain.ai1science.net` | `193.225.250.174` | HELO must resolve to the connecting IP |
| TXT | `syxplain.ai1science.net` | `v=spf1 ip4:193.225.250.174 -all` | SPF: authorises this IP to send |
| TXT | `mail._domainkey.syxplain.ai1science.net` | contents of `mail.txt` from step 2 above | DKIM signature verification |
| TXT | `_dmarc.syxplain.ai1science.net` | `v=DMARC1; p=none; pct=100;` | DMARC policy; start at `p=none`, tighten to `p=quarantine` then `p=reject` after mail flows cleanly for a while; add `rua=mailto:...` to receive aggregate reports |

MX record: not needed. The server only sends; nothing receives mail on
this domain (inbound mail to `no-reply@` would bounce, which is fine).

### Reverse DNS (PTR)

Receiving servers compare the connecting IP's PTR with its HELO. The
current PTR of `193.225.250.174` is the generic
`cloud-193-225-250-174.sztaki.science-cloud.hu`, which hurts deliverability.

The VM runs on HUN-REN Science Cloud (OpenStack). Set the PTR of the
floating IP to `mail.syxplain.ai1science.net`:

- Science Cloud dashboard: Networking, Floating IPs, select the IP,
  set the reverse DNS / DNS name field.
- Or with the CLI when available: `openstack floating ip set --ptr-record
  'mail.syxplain.ai1science.net.' <floating-ip>`
- If the dashboard does not expose the field, ask HUN-REN support
  (ticket) to set the PTR for the IP.

Note the A record `mail.syxplain.ai1science.net` must point at the IP
for the PTR to pass the forward-confirmed reverse DNS check.

## Verifying

```bash
# Records visible?
dig +short A   mail.syxplain.ai1science.net        # expect 193.225.250.174
dig +short TXT syxplain.ai1science.net             # expect the SPF line
dig +short TXT mail._domainkey.syxplain.ai1science.net   # expect the DKIM p=...
dig +short TXT _dmarc.syxplain.ai1science.net      # expect v=DMARC1...
dig +short -x  193.225.250.174                     # expect mail.syxplain.ai1science.net

# End-to-end send from a container on the project network
# (same path Keycloak uses; run in /opt/syxplain):
docker run --rm --network syxplain_syxplain-network \
  --entrypoint swaks ghcr.io/docker-mailserver/docker-mailserver \
  --to you@example.com --from no-reply@syxplain.ai1science.net \
  --server mail --port 25 --helo mail.syxplain.ai1science.net

# Watch the mail log while triggering emails:
docker compose -f docker-compose.prod.yml logs -f mail
```

Then exercise the real flows: the sign-up page sends a verification
email (`verifyEmail` is true in the realm, so new accounts must click it
before first login), and the login page's "Forgot password" sends a
reset link.

Best single deliverability check once all DNS records are live: send an
email to the address shown at https://www.mail-tester.com/ and aim for
10/10 (it scores SPF, DKIM, DMARC, PTR and blacklists in one go).

## Operations notes

- Blacklists: data-center IP ranges sometimes land on blocklists. Check
  `193.225.250.174` at https://mxtoolbox.com/blacklists.aspx if mail
  starts failing.
- If port 25 is ever blocked or the IP gets listed badly, switch to an
  authenticated smarthost instead of direct delivery (SES, Mailgun,
  SMTP2GO or an institutional relay). In the compose `mail` service set
  `RELAYHOST=[smtp.provider.com]:587`, `RELAYHOST_USERNAME` and
  `RELAYHOST_PASSWORD` (or `setup relay add-auth`), then
  `docker compose restart mail`. No other change is needed.
- Keycloak's admin console shows the settings under Realm settings,
  "Email" tab (host `mail`, port 25, from `no-reply@syxplain.ai1science.net`).
  `docker compose logs mail` shows every message Keycloak submits and
  the SMTP conversation with the receiving server.
- DKIM key rotation: rerun `setup config dkim ... -f` (force), publish
  the new `mail.txt` under the same selector, restart the container.
- The mail container has no published ports and no login; nothing to
  harden further from outside. Updates arrive with the `:latest` image
  tag on the next `docker compose pull` during a deploy.
