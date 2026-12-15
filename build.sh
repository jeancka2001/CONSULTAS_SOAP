export DOCKER_IMAGE_VERSION="dev_$(cat /dev/urandom | tr -dc 'a-zA-Z0-9' | fold -w 8 | head -n 1)"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -f "$SCRIPT_DIR/.env.docker" ]; then
  set -a
  source "$SCRIPT_DIR/.env.docker"
  set +a
fi

if [ -z "$DOCKER_USER" ] || [ -z "$DOCKER_PASS" ]; then
  echo "Error: define DOCKER_USER y DOCKER_PASS en un archivo .env.docker (junto a build.sh) o como variables de entorno."
  exit 1
fi

echo "$DOCKER_PASS" | docker login -u "$DOCKER_USER" --password-stdin docker.io

# Imagen base SIN gastar el cupo de Docker Hub (la cuenta compartida djmarret1992 tiene 200 descargas por hora y
# se agota: 429 Too Many Requests). Mismo esquema que portal_clientes y chat_comnet: si ya esta local no hace nada;
# si no, la baja del mirror publico de Google (mismas imagenes oficiales) y si falla, de Docker Hub.
asegurar_base() {
  local img="$1"
  if docker image inspect "$img" >/dev/null 2>&1; then return 0; fi
  if docker pull "mirror.gcr.io/library/$img" && docker tag "mirror.gcr.io/library/$img" "$img"; then return 0; fi
  docker pull "$img"
}
asegurar_base node:alpine

# Builder clasico: usa la base que ya esta en cache sin volver a consultar Docker Hub en cada build
# (BuildKit resuelve el tag en Docker Hub siempre y eso cuenta como descarga). Este Dockerfile no usa BuildKit.
export DOCKER_BUILDKIT=0
docker build -t djmarret1992/soap_consulta:${DOCKER_IMAGE_VERSION} -f Dockerfile . || { echo ">>> ERROR en docker build: no se genero ni se subio la imagen."; exit 1; }
docker tag djmarret1992/soap_consulta:${DOCKER_IMAGE_VERSION} djmarret1992/soap_consulta:latest
docker push djmarret1992/soap_consulta:${DOCKER_IMAGE_VERSION} || { echo ">>> ERROR: no se pudo subir djmarret1992/soap_consulta:${DOCKER_IMAGE_VERSION} a Docker Hub (429 = cupo agotado). La imagen quedo LOCAL: reintenta con: docker push djmarret1992/soap_consulta:${DOCKER_IMAGE_VERSION}"; exit 1; }
docker push djmarret1992/soap_consulta:latest || { echo ">>> ERROR: no se pudo subir djmarret1992/soap_consulta:latest a Docker Hub (429 = cupo agotado). La imagen quedo LOCAL: reintenta con: docker push djmarret1992/soap_consulta:latest"; exit 1; }
echo "tag: ${DOCKER_IMAGE_VERSION}  (subida OK, ya se puede usar en el server)"