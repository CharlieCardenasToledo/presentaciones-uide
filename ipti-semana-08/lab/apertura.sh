#!/bin/bash
# PE-S8: simula la apertura de la venta (unos 6 minutos) contra el servicio de pagos.
# Antes crea el HPA; mientras corre, en otra pestaña: kubectl get hpa pagos --watch
kubectl delete pod k6-apertura >/dev/null 2>&1 || true
echo "Apertura de la venta: 1 min tranquilo, salto a 25 usuarios, 4 min de compras y cierre."
kubectl run k6-apertura --rm -i --restart=Never --image=grafana/k6 --command -- k6 run - < apertura.js 2>&1 \
  | grep -vE "^\s*(running|default)"
