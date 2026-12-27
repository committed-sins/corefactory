# CoreFactory auf dem Server betreiben

Zieladresse ist **https://corefactory.highgroup.at**, die Kurzadresse https://cf.highgroup.at leitet dorthin weiter. Gerechnet wird im Browser. Der Container (`tools/server.mjs`, Node ohne Pakete) liefert die Dateien aus und bewahrt die gemeinsame Welt auf.

```text
/opt/highgroup-at/
├── caddy/              Reverse-Proxy für alle Spiele, eine Datei pro Spiel in conf/sites/
├── highground/
└── corefactory/        docker-compose.yml, update.sh, .env
```

Aufbau und Reverse-Proxy sind dieselben wie bei [Highground](https://github.com/highgroup-at/highground/blob/main/deploy/README.md). Verbunden sind Spiel und Proxy nur über das Docker-Netz `highgroup`, der Container veröffentlicht keinen Host-Port.

## Gemeinsame Welt

Eine Welt liegt auf dem Server. Spielen, ersetzen und neu starten kann sie, wer das Passwort kennt. Alle anderen haben wie bisher ihre eigene Welt im Browser. Das Passwort steht in `/opt/highgroup-at/corefactory/.env` (Besitzer `root:corefactory`, Rechte `0640`):

```dotenv
COREFACTORY_WORLD_KEY='<mindestens 8 Zeichen>'
```

Ohne Passwort ist die gemeinsame Welt ausgeschaltet. Nach einer Änderung den Container neu anlegen: `cd /opt/highgroup-at/corefactory && docker compose up -d --wait`.

Die Welt liegt im Docker-Volume `corefactory_data` als `world.json`, ältere Stände unter `copies/` (die letzten 150, beim Spielen höchstens alle zehn Minuten einer, vor jedem Ersetzen und Neustart immer). Das Volume nicht löschen. Sichern:

```bash
docker run --rm -v corefactory_data:/data:ro -v "$PWD":/out alpine tar czf /out/corefactory-welt.tgz -C /data .
```

## Release und Updates

Ein veröffentlichter GitHub-Release mit Tag `vX.Y.Z` baut `ghcr.io/highgroup-at/corefactory:vX.Y.Z`, stabile Releases aktualisieren auch `:latest`. Das Paket muss nach dem ersten Release einmal auf öffentlich gestellt werden, damit der Server es ohne Anmeldung laden kann. Ein systemd-Timer prüft ungefähr alle zwei Minuten, wartet beim Wechsel auf den Healthcheck und stellt bei einem Fehler die vorige Version wieder her.

Rollback von Hand: `COREFACTORY_TAG=vX.Y.Z` in `/opt/highgroup-at/corefactory/.env` setzen und `systemctl start corefactory-update.service` ausführen.

## Einrichtung

Als Root aus einem Checkout dieses Repositorys, nach dem ersten Release:

```bash
useradd --system --create-home --shell /usr/sbin/nologin corefactory
usermod -aG docker corefactory        # gleichwertig mit Root, Dateien bleiben daher im Besitz von Root
install -d -o root -g root -m 0755 /opt/highgroup-at
install -d -o root -g corefactory -m 0750 /opt/highgroup-at/corefactory
install -o root -g corefactory -m 0640 deploy/docker-compose.yml /opt/highgroup-at/corefactory/
install -o root -g corefactory -m 0750 deploy/update.sh /opt/highgroup-at/corefactory/
docker network inspect highgroup >/dev/null 2>&1 || docker network create highgroup
install -m 0644 deploy/corefactory-update.service deploy/corefactory-update.timer /etc/systemd/system/
systemctl daemon-reload
systemctl start corefactory-update.service
docker inspect -f '{{.State.Health.Status}}' corefactory     # erwartet: healthy
systemctl enable --now corefactory-update.timer
```

Die DNS-Einträge für `corefactory.highgroup.at` und `cf.highgroup.at` müssen auf den Server zeigen, bevor Caddy Zertifikate holen kann. Danach `deploy/corefactory.caddy` nach `/opt/highgroup-at/caddy/conf/sites/` kopieren und neu laden:

```bash
cd /opt/highgroup-at/caddy
docker compose exec caddy caddy validate --config /etc/caddy/Caddyfile
docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile
```

## Spielstand mitnehmen

Der Spielstand liegt im Browser und gilt pro Adresse. Einen vorhandenen Stand auf der neuen Adresse im Menü unter „Spielstand sichern“ mit „Text laden“ einfügen, siehe [DEVELOPMENT.md](../DEVELOPMENT.md#spielstände-übernehmen).

## Lokal testen

```bash
docker build -t corefactory:test .
docker run --rm -p 127.0.0.1:8091:8080 -e COREFACTORY_WORLD_KEY=nur-lokal corefactory:test
# http://localhost:8091
```
