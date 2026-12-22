#!/bin/bash
# PE-S9: Kafka real en el Kubernetes Playground de Killercoda.
# Un solo broker de Apache Kafka (modo KRaft) corre como un pod; los comandos de Kafka se ejecutan dentro de él.
#
# Uso:
#   ./kafka.sh preparar                          levanta el broker y crea el tópico de ejemplo "compras"
#   ./kafka.sh topico NOMBRE PARTICIONES         crea un tópico
#   ./kafka.sh producir TOPICO ARCHIVO           envía los eventos del archivo, una línea por evento: clave:valor
#   ./kafka.sh ver TOPICO                        particiones, líder y cuántos eventos hay en cada partición
#   ./kafka.sh leer TOPICO                       lee todo el tópico desde el inicio, con partición, offset y clave
#   ./kafka.sh grupo TOPICO GRUPO N              arranca N consumidores del mismo grupo y muestra qué partición lee cada uno
#   ./kafka.sh atraso GRUPO                      offset actual, final y atraso (LAG) de un grupo por partición
#   ./kafka.sh reprocesar TOPICO GRUPO           un grupo nuevo relee el log desde el inicio (la idea de Kappa)
#   ./kafka.sh borrar                            elimina el broker
set -e
IMG="apache/kafka:3.9.1"
BS="--bootstrap-server localhost:9092"
K() { kubectl exec -i kafka -- "/opt/kafka/bin/$@"; }

case "$1" in
preparar)
  if ! kubectl get pod kafka >/dev/null 2>&1; then
    kubectl run kafka --image="$IMG" --port=9092 --env="KAFKA_HEAP_OPTS=-Xmx384m -Xms384m" >/dev/null
  fi
  echo "Descargando la imagen y arrancando el broker (1 o 2 minutos)..."
  kubectl wait --for=condition=Ready pod/kafka --timeout=240s >/dev/null
  for i in $(seq 1 40); do
    if K kafka-topics.sh $BS --list >/dev/null 2>&1; then break; fi
    sleep 3
  done
  K kafka-topics.sh $BS --create --if-not-exists --topic compras --partitions 3 --replication-factor 1
  curl -fsSL "https://charliecardenastoledo.github.io/presentaciones-uide/ipti-semana-09/lab/compras.txt" -o compras.txt 2>/dev/null || true
  echo
  echo "Broker listo. Versión: $(K kafka-topics.sh --version 2>/dev/null | head -1)"
  echo "Siguiente paso: ./kafka.sh producir compras compras.txt"
  ;;
topico)
  T=${2:?Falta el nombre del tópico}; P=${3:-3}
  K kafka-topics.sh $BS --create --if-not-exists --topic "$T" --partitions "$P" --replication-factor 1
  K kafka-topics.sh $BS --describe --topic "$T"
  ;;
producir)
  T=${2:?Falta el tópico}; F=${3:?Falta el archivo de eventos}
  grep -v '^\s*$' "$F" | K kafka-console-producer.sh $BS --topic "$T" \
     --property parse.key=true --property key.separator=: >/dev/null
  echo "Enviados $(grep -cv '^\s*$' "$F") eventos a $T"
  "$0" ver "$T"
  ;;
ver)
  T=${2:?Falta el tópico}
  K kafka-topics.sh $BS --describe --topic "$T" | sed 1d | awk '{print $3, $4, $5, $6}'
  echo "Eventos por partición (tópico:partición:offset final):"
  K kafka-get-offsets.sh $BS --topic "$T"
  ;;
leer)
  T=${2:?Falta el tópico}
  K kafka-console-consumer.sh $BS --topic "$T" --from-beginning --timeout-ms 6000 \
     --property print.partition=true --property print.offset=true --property print.key=true 2>/dev/null || true
  ;;
grupo)
  T=${2:?Falta el tópico}; G=${3:?Falta el grupo}; N=${4:-2}
  for i in $(seq 1 "$N"); do
    kubectl exec kafka -- /opt/kafka/bin/kafka-console-consumer.sh $BS --topic "$T" --group "$G" --from-beginning \
      --timeout-ms 25000 --property print.partition=true --property print.key=true \
      > "consumidor-$i.txt" 2>/dev/null &
  done
  echo "Arrancaron $N consumidores del grupo $G. Esperando que Kafka les reparta las particiones..."
  sleep 15
  K kafka-consumer-groups.sh $BS --describe --group "$G" 2>/dev/null | awk 'NF {print $3, $4, $5, $6, $7}'
  wait
  for i in $(seq 1 "$N"); do echo "consumidor-$i leyó $(wc -l < consumidor-$i.txt) eventos (ver consumidor-$i.txt)"; done
  ;;
atraso)
  G=${2:?Falta el grupo}
  K kafka-consumer-groups.sh $BS --describe --group "$G" 2>/dev/null | awk 'NF {print $2, $3, $4, $5, $6}'
  ;;
reprocesar)
  T=${2:?Falta el tópico}; G=${3:?Falta el grupo nuevo}
  K kafka-console-consumer.sh $BS --topic "$T" --group "$G" --from-beginning --timeout-ms 6000 \
     --property print.partition=true --property print.offset=true --property print.key=true 2>/dev/null || true
  echo "El grupo $G releyó el tópico desde el offset 0. El grupo anterior no se movió:"
  K kafka-consumer-groups.sh $BS --describe --all-groups 2>/dev/null | awk 'NF {print $1, $2, $3, $4, $5, $6}'
  ;;
borrar)
  kubectl delete pod kafka --now
  ;;
*)
  sed -n '2,15p' "$0"
  ;;
esac
