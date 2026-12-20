# Watch Party

Navegador compartido para dos personas (tipo Hyperbeam), como PWA. Todo corre en un solo servidor:

| Dirección | Qué es |
|---|---|
| `https://TU-IP.sslip.io` | La app y el chat |
| `https://b.TU-IP.sslip.io` | El navegador compartido ([neko](https://github.com/m1k1o/neko)) |

- `app/`, `components/`, `lib/`: app Next.js (exportación estática)
- `server/`: control de acceso y chat (WebSocket)
- `infra/`: Docker Compose + Caddy (HTTPS automático) + script para Oracle

## Desarrollo local
Requiere Docker Desktop.
```bash
npm install
cp .env.example .env.local
# navegador de prueba
docker run -d --name watchparty-neko -p 8080:8080 -p 59000:59000/udp -p 59000:59000/tcp --shm-size=2g \
  -e NEKO_SERVER_BIND=0.0.0.0:8080 -e "NEKO_SERVER_CORS=http://localhost:8080" \
  -e NEKO_MEMBER_PROVIDER=multiuser -e NEKO_MEMBER_MULTIUSER_USER_PASSWORD=prueba \
  -e NEKO_MEMBER_MULTIUSER_ADMIN_PASSWORD=admin123 -e NEKO_SESSION_IMPLICIT_HOSTING=true \
  -e NEKO_WEBRTC_UDPMUX=59000 -e NEKO_WEBRTC_TCPMUX=59000 -e NEKO_WEBRTC_ICELITE=true \
  -e NEKO_WEBRTC_NAT1TO1=127.0.0.1 ghcr.io/m1k1o/neko/chromium:latest
# servidor de acceso/chat
OWNER_CODE=yo GUEST_CODE=pareja NEKO_URL=http://localhost:8080 NEKO_USER_SECRET=prueba NEKO_ADMIN_SECRET=admin123 node server/index.js
# app
npm run dev
```

## Publicar en Oracle Cloud (gratis)

### 1. Subir el código a GitHub
Crea un repositorio **privado** vacío en github.com y, desde esta carpeta:
```bash
git init
git add .
git commit -m "Watch Party"
git branch -M main
git remote add origin https://github.com/nathalia-dssb/web-streaming.git
git push -u origin main
```

### 2. Crear la VM en Oracle Cloud
1. Crea una cuenta en <https://www.oracle.com/cloud/free/>. Pide tarjeta solo para verificar, pero no cobra si usas recursos *Always Free*. Elige una región cercana (no se puede cambiar después).
2. **Compute → Instances → Create instance**:
   - **Image**: Canonical **Ubuntu 24.04**
   - **Shape**: *Ampere* → **VM.Standard.A1.Flex**, con 4 OCPU y 24 GB (o 2 OCPU y 12 GB)
   - **SSH keys**: "Generate a key pair" → **descarga la llave privada**
   - Deja "Assign a public IPv4 address" activado → **Create**
3. Anota la **Public IP** de la instancia.

Si dice *Out of capacity*, prueba otro *Availability domain* o inténtalo más tarde. Pasar la cuenta a *Pay As You Go* (sigue siendo gratis dentro de los límites) da prioridad y evita que Oracle recupere VMs inactivas.

### 3. Abrir los puertos en Oracle
Instancia → **Subnet** → **Security List** → **Add Ingress Rules**. Source CIDR `0.0.0.0/0`:

| Protocolo | Puerto |
|---|---|
| TCP | 80 |
| TCP | 443 |
| UDP | 443 |
| TCP | 59000 |
| UDP | 59000 |

### 4. Instalar en la VM
Desde tu PC (PowerShell):
```powershell
ssh -i RUTA\A\LA\LLAVE.key ubuntu@TU-IP
```
Ya en la VM:
```bash
git clone https://github.com/nathalia-dssb/web-streaming.git
cd web-streaming
bash infra/setup-oracle.sh
nano infra/.env
```
GitHub pide usuario y un *token* en vez de contraseña: créalo en *Settings → Developer settings → Personal access tokens*.

En `infra/.env` escribe tus contraseñas (guarda con `Ctrl+O`, `Enter`, `Ctrl+X`):
- `OWNER_CODE`: la tuya, para abrir la sesión
- `GUEST_CODE`: la de tu pareja
- `NEKO_USER_SECRET` y `NEKO_ADMIN_SECRET`: dos claves largas cualquiera, internas

Luego cierra sesión (`exit`), vuelve a entrar con `ssh` y:
```bash
cd web-streaming/infra
docker compose up -d --build
```
La primera vez tarda varios minutos (compila la app y descarga el navegador).

### 5. Usarla
- Abre `https://TU-IP-CON-GUIONES.sslip.io` (por ejemplo `https://140-238-1-2.sslip.io`).
- Entra con tu nombre y tu `OWNER_CODE`. Con el botón de compartir le envías a tu pareja un enlace que ya trae su código.
- Instálala en el teléfono:
  - **Android (Chrome)**: menú ⋮ → *Instalar app*
  - **iPhone (Safari)**: Compartir → *Agregar a inicio*

### Actualizar
```bash
cd ~/web-streaming && git pull && cd infra && docker compose up -d --build
```

### Si algo falla
```bash
cd ~/web-streaming/infra
docker compose ps
docker compose logs -f web    # HTTPS / certificados
docker compose logs -f neko   # navegador
docker compose logs -f chat   # acceso y chat
```
- **No carga o falla el certificado**: los puertos 80/443 no están abiertos (paso 3), o `DOMAIN` está mal en `.env`.
- **Entras pero el navegador se ve negro**: falta abrir el puerto UDP/TCP 59000, o `PUBLIC_IP` no es la IP pública de la VM.
- **"Código incorrecto"**: revisa `OWNER_CODE` y `GUEST_CODE`. Después de editar `.env`, ejecuta `docker compose up -d`.
