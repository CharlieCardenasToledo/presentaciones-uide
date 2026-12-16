#!/bin/bash
# PE-S8: muestra cada cambio del HPA con la hora, para ver cuándo sube y cuándo baja. Se detiene con Ctrl+C.
kubectl get hpa pagos --watch | while read -r linea; do echo "$(date +%H:%M:%S)  $linea"; done
