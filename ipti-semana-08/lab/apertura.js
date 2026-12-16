// PE-S8: la apertura de la venta. Pocos usuarios antes de las 18:00 y, de golpe, muchos pagando a la vez.
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  stages: [
    { duration: '1m', target: 2 },    // antes de abrir la venta
    { duration: '10s', target: 25 },  // 18:00: abre la venta
    { duration: '4m', target: 25 },   // la gente sigue comprando
    { duration: '30s', target: 0 },   // se agotan las entradas
  ],
  summaryTrendStats: ['avg', 'p(95)', 'max'],
};

export default function () {
  const r = http.get('http://pagos', { timeout: '15s' });
  check(r, { 'pago aceptado': (x) => x.status === 200 });
}
