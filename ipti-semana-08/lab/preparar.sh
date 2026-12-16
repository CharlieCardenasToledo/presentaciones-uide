#!/bin/bash
# PE-S8: prepara el clúster de Killercoda. Instala metrics-server (lo necesita el HPA) y despliega el servicio de pagos.
set -e
BASE="https://charliecardenastoledo.github.io/presentaciones-uide/ipti-semana-08/lab"
cd ~
for f in pagos.yaml medir.sh apertura.sh ver_hpa.sh carga.js apertura.js; do [ -f "$f" ] || curl -fsSL "$BASE/$f" -o "$f"; done
chmod +x medir.sh apertura.sh ver_hpa.sh

echo "== 1/3 metrics-server =="
if ! kubectl get deployment metrics-server -n kube-system >/dev/null 2>&1; then
  kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml
  kubectl patch deployment metrics-server -n kube-system --type=json \
    -p='[{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--kubelet-insecure-tls"}]'
fi
kubectl rollout status deployment metrics-server -n kube-system --timeout=180s

echo "== 2/3 servicio de pagos =="
kubectl apply -f pagos.yaml
kubectl rollout status deployment pagos --timeout=180s

echo "== 3/3 imagen de k6 (la prueba de carga corre dentro del clúster) =="
if kubectl run k6-calentar --rm -i --restart=Never --image=grafana/k6 --command -- k6 version >/dev/null 2>&1; then
  echo "k6 listo"
else
  echo "k6 se terminará de descargar en la primera medición"
fi

echo
echo "Listo. Nodos del clúster:"
kubectl get nodes
echo "Siguiente paso: ./medir.sh 1"
