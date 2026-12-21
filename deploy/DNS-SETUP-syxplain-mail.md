# Syxplain mail DNS setup

Please add these 4 records to the `ai1science.net` zone and set the PTR of the
floating IP. Values are final, just copy them. Ping Patrik when done, he will
send the deliverability test.

## Zone `ai1science.net`

```
mail.syxplain.ai1science.net.            A     193.225.250.174
syxplain.ai1science.net.                 TXT   "v=spf1 ip4:193.225.250.174 -all"
mail.syxplain.ai1science.net.            TXT   "v=spf1 ip4:193.225.250.174 -all"
mail._domainkey.syxplain.ai1science.net. TXT   "v=DKIM1; h=sha256; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA0VzPFA7p8Dy3K0TJZj9EzoMkGqJj4mb1kXShHkc/+6MNFyIbjX16EsxxHQA8qC52xK/hElIBc0Vg8vuPzSgV69LJUDPfS6bHd+rG475oeAjRlL5K3m0Vul56mGjIx4vQja1yyME6wGwyTpv7iaYgtDPhZXIwgRJSTIx1lNjFiMg383S979K06RdqcHBrqrUovH1sT6NJOIi1ZIaa4HqaOrjgdgaJphKnz5488XS3lu3uP3PpWi7vNUkKmHuhQF/hC7P5hPfZFKlQOS6q2HHtr6SFIXrbokwvK3zf3OJTjjhjgSmlDPviiIc5yZ8ISdAJgvmgSLOj0TSafHNTjQPGKwIDAQAB"
_dmarc.syxplain.ai1science.net.          TXT   "v=DMARC1; p=none; pct=100;"
```

## HUN-REN Science Cloud (not in the zone)

```
193.225.250.174  PTR  mail.syxplain.ai1science.net.
```

Floating IPs, select the IP, reverse-DNS field (or ticket to Science Cloud
support).
