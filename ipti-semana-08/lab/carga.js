// PE-S8: carga constante contra el servicio de pagos. 12 usuarios virtuales pagan sin pausa durante 40 s.
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  vus: 12,
  duration: '40s',
  summaryTrendStats: ['avg', 'p(95)', 'max'],
};

export default function () {
  const r = http.get('http://pagos', { timeout: '15s' });
  check(r, { 'pago aceptado': (x) => x.status === 200 });
}
