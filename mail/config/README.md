# docker-mailserver config directory

This directory is bind-mounted to `/tmp/docker-mailserver/` inside the
`syxplain-mail` container (see the `mail` service in
`docker-compose.prod.yml`). It is the docker-mailserver configuration
directory.

Runtime-generated content, lives on the server, do not commit:

- `opendkim/keys/syxplain.ai1science.net/mail.private` and `mail.txt`
  (DKIM key pair, generated on the server, see the operator's mail guide)
- `opendkim/KeyTable`, `SigningTable`, `TrustedUsers` entries written by
  `setup config dkim`

The mail server is a send-only relay for Keycloak. It has no mailboxes and
no published ports; only containers on `syxplain-network` can reach it.
