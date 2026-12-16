"""Genera index.html a partir de decks.json. Uso: python -I build_index.py

La portada es el tablero del semestre: asignaturas en filas y semanas 1 a 18 en columnas. Cada presentación
es una casilla del color de su asignatura. La semana en curso se calcula en el navegador desde SEMANA_1.
"""
import html
import json
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
cursos = json.loads((RAIZ / "decks.json").read_text(encoding="utf-8"))
total = sum(len(c["semanas"]) for c in cursos)
SEMANAS = 18
SEMANA_1 = "2026-10-26"  # lunes de la semana 1 del periodo 2026-2
PARCIALES = {5: "Evaluación del primer parcial"}

# Día y hora de clase (distributivo 2026-2). Las asignaturas sin horario no aparecen en "Esta semana".
HORARIO = {
    "CC05A_IFT200": (1, "Lunes y jueves, paralelo B; martes y jueves, paralelo A"),
    "LTI_05A_INS": (1, "Lunes, 15:00 a 17:00"),
    "LTI_05U_IHC": (2, "Martes, 15:00 a 18:00"),
    "LTI_05U_ESD": (3, "Miércoles, 13:00 a 16:00"),
    "PP_08_IPTI": (3, "Miércoles, 16:00 a 18:00"),
}

e = html.escape


def fila(c):
    por_n = {s["n"]: s for s in c["semanas"]}
    celdas = []
    for n in range(1, SEMANAS + 1):
        s = por_n.get(n)
        if s:
            celdas.append(f'<a class="c si" href="{s["slug"]}/" data-sem="{n}" title="Semana {n}: {e(s["tema"])}">{n}</a>')
        else:
            celdas.append(f'<span class="c" data-sem="{n}" aria-hidden="true"></span>')
    return f'''        <div class="fila" style="--c:{c['color']};--t:{c['texto']}">
          <a class="asig" href="#{c['codigo']}">{e(c['nombre'])}</a>
          {''.join(celdas)}
        </div>'''


def cab(n):
    if n in PARCIALES:
        return f'<span class="h" data-sem="{n}" title="{PARCIALES[n]}">{n}<small>parcial</small></span>'
    return f'<span class="h" data-sem="{n}">{n}</span>'


cabecera = "".join(cab(n) for n in range(1, SEMANAS + 1))

indices = []
for c in cursos:
    items = "\n".join(
        f'          <li><a href="{s["slug"]}/"><span class="n">Semana {s["n"]}</span><span class="t">{e(s["tema"])}</span></a></li>'
        for s in sorted(c["semanas"], key=lambda x: x["n"])
    )
    hor = HORARIO.get(c["codigo"])
    meta = e(c["codigo"]) + (", " + e(hor[1][0].lower() + hor[1][1:]) if hor else "")
    indices.append(f'''      <section class="curso" id="{c['codigo']}" style="--c:{c['color']}">
        <h3>{e(c['nombre'])}</h3>
        <p class="meta">{meta}</p>
        <ol>
{items}
        </ol>
      </section>''')

datos = json.dumps([
    {"nombre": c["nombre"], "color": c["color"], "dia": HORARIO[c["codigo"]][0], "horario": HORARIO[c["codigo"]][1],
     "semanas": {s["n"]: {"slug": s["slug"], "tema": s["tema"]} for s in c["semanas"]}}
    for c in cursos if c["codigo"] in HORARIO
], ensure_ascii=False)

pagina = f'''<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Presentaciones de clase, UIDE Loja</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=swap" rel="stylesheet" />
    <style>
      :root {{ --tinta: #241c20; --suave: #6b6166; --linea: #e6dfe2; --vino: #910048; --papel: #ffffff; --vacio: #f3eff1; }}
      * {{ box-sizing: border-box; }}
      body {{ margin: 0; background: var(--papel); color: var(--tinta); font-family: Archivo, "Segoe UI", system-ui, sans-serif; font-size: 17px; line-height: 1.5; }}
      a {{ color: inherit; }}
      :focus-visible {{ outline: 3px solid var(--vino); outline-offset: 2px; }}
      .marco {{ max-width: 1240px; margin: 0 auto; padding: 0 32px; }}

      header {{ display: flex; align-items: center; justify-content: space-between; gap: 24px; padding-top: 28px; }}
      header img {{ height: 44px; width: auto; display: block; }}
      header p {{ margin: 0; color: var(--suave); font-size: 15px; text-align: right; }}
      h1 {{ font-stretch: 125%; font-weight: 800; font-size: clamp(34px, 5.4vw, 64px); line-height: 1; letter-spacing: -0.02em; margin: 56px 0 12px; }}
      .bajada {{ margin: 0 0 32px; color: var(--suave); max-width: 62ch; }}

      /* Tablero del semestre */
      .tablero-envoltura {{ overflow-x: auto; padding: 24px 0 6px; }}
      .esquina {{ position: sticky; left: 0; z-index: 1; background: var(--papel); align-self: stretch; }}
      .tablero {{ min-width: 880px; display: grid; grid-template-columns: minmax(200px, 250px) repeat({SEMANAS}, minmax(34px, 1fr)); gap: 6px; align-items: center; }}
      .fila {{ display: contents; }}
      .h {{ font-stretch: 75%; font-weight: 600; font-size: 14px; color: var(--suave); text-align: center; align-self: end; padding-bottom: 2px; position: relative; }}
      .h small {{ display: block; font-size: 11px; font-weight: 500; line-height: 1.1; }}
      .asig {{ font-stretch: 82%; font-weight: 600; font-size: 15px; line-height: 1.2; text-decoration: none; padding-right: 12px; position: sticky; left: 0; z-index: 1; background: var(--papel); align-self: stretch; display: flex; align-items: center; }}
      .asig:hover {{ text-decoration: underline; }}
      .c {{ height: 40px; border-radius: 4px; background: var(--vacio); display: grid; place-items: center; font-stretch: 75%; font-weight: 700; font-size: 15px; text-decoration: none; }}
      .c.si {{ background: var(--c); color: var(--t); }}
      .c.si:hover {{ box-shadow: inset 0 0 0 3px var(--papel); }}
      .h.hoy {{ color: var(--vino); font-weight: 800; }}
      .h.hoy::before {{ content: "esta semana"; position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%); white-space: nowrap; font-size: 12.5px; font-weight: 700; margin-bottom: 4px; }}
      .c.hoy {{ outline: 2px solid var(--vino); outline-offset: 2px; }}

      /* Esta semana */
      .semana {{ margin-top: 64px; display: none; }}
      .semana.activa {{ display: block; }}
      h2 {{ font-stretch: 110%; font-weight: 750; font-size: 28px; line-height: 1.15; margin: 0 0 6px; }}
      .semana .bajada {{ margin-bottom: 18px; }}
      .agenda {{ list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px 32px; }}
      .agenda li {{ padding: 14px 0 16px; border-top: 3px solid var(--c); }}
      .agenda .cuando {{ font-size: 14px; color: var(--suave); display: block; }}
      .agenda .que {{ font-weight: 650; display: block; margin: 2px 0 6px; }}
      .agenda a, .agenda .falta {{ font-size: 15.5px; }}
      .agenda .falta {{ color: var(--suave); }}

      /* Índice por asignatura */
      .indice {{ margin-top: 72px; }}
      .cursos {{ columns: 2 420px; column-gap: 56px; margin-top: 24px; }}
      .curso {{ break-inside: avoid; margin: 0 0 40px; }}
      .curso h3 {{ font-weight: 750; font-size: 21px; line-height: 1.2; margin: 0; padding-top: 12px; border-top: 3px solid var(--c); }}
      .curso .meta {{ margin: 4px 0 10px; color: var(--suave); font-size: 14px; }}
      .curso ol {{ list-style: none; margin: 0; padding: 0; }}
      .curso li a {{ display: grid; grid-template-columns: 92px 1fr; gap: 12px; padding: 7px 0; text-decoration: none; border-bottom: 1px solid var(--linea); }}
      .curso li a:hover .t {{ text-decoration: underline; }}
      .curso .n {{ font-stretch: 80%; font-weight: 600; color: var(--c); font-size: 15px; padding-top: 1px; }}
      .curso .t {{ font-size: 15.5px; }}

      footer {{ padding: 20px 0 56px; color: var(--suave); font-size: 14.5px; }}
      kbd {{ font-family: inherit; font-weight: 700; color: var(--tinta); }}

      @media (max-width: 720px) {{
        .marco {{ padding: 0 20px; }}
        header p {{ display: none; }}
        h1 {{ margin-top: 36px; }}
        .semana {{ margin-top: 40px; }}
        .curso li a {{ grid-template-columns: 78px 1fr; }}
        .tablero {{ min-width: 0; width: max-content; grid-template-columns: 116px repeat({SEMANAS}, 38px); }}
        .asig {{ font-size: 13px; padding-right: 8px; }}
      }}
    </style>
  </head>
  <body>
    <div class="marco">
      <header>
        <img src="assets/logo-uide.png" alt="Universidad Internacional del Ecuador" />
        <p>Charlie Cárdenas Toledo<br />Campus Loja, periodo 2026-2</p>
      </header>

      <h1>Presentaciones de clase</h1>
      <p class="bajada">{total} presentaciones de {len(cursos)} asignaturas, ordenadas por semana del periodo. Cada casilla abre la presentación de esa semana.</p>

      <div class="tablero-envoltura">
        <div class="tablero" role="navigation" aria-label="Presentaciones por asignatura y semana">
          <span class="esquina"></span>{cabecera}
{chr(10).join(fila(c) for c in cursos)}
        </div>
      </div>

      <section class="semana" id="semana" aria-live="polite">
        <h2 id="semana-titulo">Esta semana</h2>
        <p class="bajada" id="semana-fechas"></p>
        <ul class="agenda" id="agenda"></ul>
      </section>

      <section class="indice">
        <h2>Todos los temas</h2>
        <div class="cursos">
{chr(10).join(indices)}
        </div>
      </section>

      <footer>Dentro de una presentación: <kbd>flecha derecha</kbd> o <kbd>espacio</kbd> para avanzar, <kbd>flecha izquierda</kbd> para volver y <kbd>P</kbd> para ver las notas de quien presenta.</footer>
    </div>

    <script>
      const CURSOS = {datos};
      const INICIO = new Date("{SEMANA_1}T00:00:00");
      const sem = Math.floor((new Date() - INICIO) / (7 * 864e5)) + 1;
      if (sem >= 1 && sem <= {SEMANAS}) {{
        document.querySelectorAll('[data-sem="' + sem + '"]').forEach(el => el.classList.add("hoy"));
        const lunes = new Date(INICIO.getTime() + (sem - 1) * 7 * 864e5);
        const domingo = new Date(lunes.getTime() + 6 * 864e5);
        const f = d => d.toLocaleDateString("es-EC", {{ day: "numeric", month: "long" }});
        document.getElementById("semana-titulo").textContent = "Esta semana, la " + sem;
        document.getElementById("semana-fechas").textContent = "Del lunes " + f(lunes) + " al domingo " + f(domingo) + ", en el orden de las clases.";
        const ul = document.getElementById("agenda");
        CURSOS.slice().sort((a, b) => a.dia - b.dia).forEach(c => {{
          const s = c.semanas[sem];
          const li = document.createElement("li");
          li.style.setProperty("--c", c.color);
          li.innerHTML = '<span class="cuando"></span><span class="que"></span>' + (s ? "<a></a>" : '<span class="falta">Todavía no tiene presentación.</span>');
          li.querySelector(".cuando").textContent = c.horario;
          li.querySelector(".que").textContent = c.nombre;
          if (s) {{ const a = li.querySelector("a"); a.href = s.slug + "/"; a.textContent = s.tema; }}
          ul.appendChild(li);
        }});
        document.getElementById("semana").classList.add("activa");
        const env = document.querySelector(".tablero-envoltura"), col = document.querySelector('.h[data-sem="' + sem + '"]');
        const asig = document.querySelector(".asig");
        if (env.scrollWidth > env.clientWidth) env.scrollLeft = col.offsetLeft - asig.offsetWidth - 3 * col.offsetWidth;
      }}
    </script>
  </body>
</html>
'''
(RAIZ / "index.html").write_text(pagina, encoding="utf-8")
print("index.html generado:", len(cursos), "asignaturas,", total, "presentaciones")
