#!/bin/bash
# PE-S8: fija N réplicas del servicio de pagos, corre la prueba de carga con k6 y anota pagos por segundo y p95.
# Uso: ./medir.sh N      (por ejemplo ./medir.sh 1, ./medir.sh 2, ./medir.sh 4)
N=${1:?Indica el número de réplicas, por ejemplo: ./medir.sh 2}
kubectl delete hpa pagos >/dev/null 2>&1 || true
kubectl scale deployment pagos --replicas="$N" >/dev/null
echo "Esperando $N réplica(s) listas..."
if ! kubectl rollout status deployment pagos --timeout=60s >/dev/null; then
  echo "Algunas réplicas no arrancaron. Mira por qué:"
  kubectl get pods -l app=pagos
  kubectl get events --field-selector reason=FailedScheduling | tail -3
  exit 1
fi
kubectl get pods -l app=pagos -o wide
sleep 5
echo "Prueba de carga con $N réplica(s), 40 segundos..."
kubectl delete pod k6 >/dev/null 2>&1 || true
SALIDA=$(kubectl run k6 --rm -i --restart=Never --image=grafana/k6 --command -- k6 run --quiet - < carga.js 2>&1)
echo "$SALIDA" | grep -E "http_reqs|http_req_duration|http_req_failed|checks"
RPS=$(echo "$SALIDA" | grep -E "^\s*http_reqs" | grep -oE "[0-9.]+/s" | head -1 | tr -d '/s')
P95=$(echo "$SALIDA" | grep -E "^\s*http_req_duration" | grep -oE "p\(95\)=[0-9.]+[a-zµ]+" | head -1 | cut -d= -f2)
echo "$N,$RPS,$P95" >> resultados.csv
echo
echo "Anotado en resultados.csv -> réplicas=$N  pagos_por_segundo=$RPS  p95=$P95"
echo "Todo lo medido hasta ahora:"
echo "replicas,pagos_por_segundo,p95"; cat resultados.csv
