#!/usr/bin/env bash
set -euo pipefail

PORT="${WEBRTC_PORT:-59000}"

echo "→ Instalando Docker…"
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER"
fi

echo "→ Abriendo puertos en el firewall interno de la VM (80, 443, $PORT)…"
for rule in "tcp 80" "tcp 443" "udp 443" "tcp $PORT" "udp $PORT"; do
  set -- $rule
  sudo iptables -C INPUT -p "$1" --dport "$2" -j ACCEPT 2>/dev/null \
    || sudo iptables -I INPUT 6 -p "$1" --dport "$2" -j ACCEPT
done
sudo apt-get install -y netfilter-persistent >/dev/null
sudo netfilter-persistent save

echo "→ Swap de 4 GB (por si acaso)…"
if ! swapon --show | grep -q /swapfile; then
  sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile
  sudo mkswap /swapfile >/dev/null && sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

if [ ! -f infra/.env ]; then
  IP="$(curl -fsS https://api.ipify.org)"
  cp infra/.env.example infra/.env
  sed -i "s/^PUBLIC_IP=.*/PUBLIC_IP=$IP/; s/^DOMAIN=.*/DOMAIN=${IP//./-}.sslip.io/" infra/.env
  echo "→ Creado infra/.env con IP $IP. Escribe tus contraseñas (OWNER_CODE, GUEST_CODE, NEKO_*) antes de seguir."
fi

cat <<EOF

Listo. Falta:
  1. En la consola de Oracle: VCN → Security List → agrega reglas de entrada
     TCP 80, TCP 443, UDP 443, TCP $PORT, UDP $PORT desde 0.0.0.0/0.
  2. Edita infra/.env y escribe tus contraseñas.
  3. Cierra sesión y vuelve a entrar (para usar docker sin sudo) y ejecuta:
       cd infra && docker compose up -d --build
EOF
