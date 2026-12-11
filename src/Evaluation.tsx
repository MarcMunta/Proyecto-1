import { useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Check, ChevronRight, Info } from 'lucide-react';
import { useEvaluacion, type ClaveMetodo, type Evaluacion, type MedidaPlan, type MetodoEvaluado } from './api';
import { contar, euros, fechaHora, km, num, pct, pValor } from './format';
import { textos, useTextos } from './i18n';
import { Code, DataTable, Fact, Failure, Loading, PageTitle, Status, StripHead } from './ui';
import './evaluation.css';
import { LearningSection } from './Insights';

/* Evaluación del modelo: Rutia frente a cinco métodos en escenarios sacados de los pedidos reales.
   Los gráficos se dibujan a mano en SVG al ancho real del panel, así el texto nunca se encoge. */

type V = string | number;

const T = textos({
  es: {
    y: 'y',
    ic: 'IC 95 %',
    verTabla: 'Ver los datos en una tabla',
    corto: {
      directo: 'Un viaje por pedido', vecino: 'Vecino más cercano', barrido: 'Barrido angular',
      lns: 'LNS', cw: 'Clarke-Wright', rutia: 'Rutia',
    },
    n: {
      ruta: 'ruta', rutas: 'rutas', noche: 'noche', noches: 'noches', entrega: 'entrega', entregas: 'entregas',
      comparacion: 'comparación', comparaciones: 'comparaciones', entregaBaja: 'entrega baja', entregasBajan: 'entregas bajan',
    },
    pagina: {
      titulo: 'Evaluación del modelo',
      intro: '¿Planifica Rutia mejor que otras formas de repartir? Se compara con cinco métodos en escenarios sacados de los pedidos reales, con las mismas reglas para todos y pruebas estadísticas que separan una mejora real de la suerte.',
      calculando: 'Calculando la evaluación',
      resuelto: (p: string) => `Resuelto: ${p}`,
      preparando: 'Preparando los escenarios…',
      espera: 'La primera vez tarda en torno a un minuto y medio: se planifican 30 escenarios con seis métodos, el plan real, catorce variantes de los supuestos y una prueba de estrés. Después queda guardada y se abre al momento.',
    },
    veredicto: {
      titulo: 'Veredicto',
      escenarios: (n: V, p: V) => `${n} escenarios de ${p} pedidos`,
      masBarato: (a: V, n: V) => `Da el plan más barato en ${a} de ${n} escenarios`,
      ganaOtros: (otros: string, lento: string) => `En los otros gana ${otros}${lento}.`,
      lento: (veces: string) => `, que tarda ${veces} veces más en calcular`,
      ninguno: 'Ningún otro método lo mejora en ningún escenario.',
      todos: (k: V) => `Es más barato que los ${k} métodos, y no por suerte`,
      algunos: (s: V, k: V) => `Es más barato que ${s} de los ${k} métodos`,
      wilcoxon: (p: string, alfa: string) => `Wilcoxon pareado con corrección de Holm: p ≤ ${p} en las comparaciones (α = ${alfa}).`,
      directo: (p: string) => `Cuesta un ${p} menos que un viaje por pedido`,
      directoDetalle: (ic: string, e: string, pedidos: V) => `IC 95 %: ${ic}. Son ${e} menos en cada escenario de ${pedidos} pedidos.`,
      nadie: 'Nadie abarata su plan real',
      nadieDetalle: (it: string) => `LNS con ${it} iteraciones, partiendo del plan de Rutia, no encuentra ningún cambio que lo mejore.`,
      lnsAbarata: 'LNS consigue abaratar su plan real',
      lnsDetalle: (it: string, m: string) => `Con ${it} iteraciones baja ${m}: el plan no es un óptimo local.`,
      cw: 'La búsqueda local afina poco sobre Clarke-Wright',
      cwDetalle: (p: string, e: string, v: V, n: V) => `${p} de media (${e} por escenario), pero mejora ${v} de ${n}: pequeño y constante.`,
    },
    diseno: {
      titulo: 'Cómo se ha medido',
      semilla: (s: V) => `Semilla ${s}`,
      texto: (pedidos: V, total: V, palets: V | undefined) => `Cada escenario toma ${pedidos} pedidos al azar de los ${total} de la base de datos. Los seis métodos planifican esos mismos pedidos y un único simulador pone precio a cada plan con las mismas reglas: tiempos de conducción y descanso de la UE, repostajes, frescura mínima${palets ? ` y ${palets} palets por camión` : ''}. Así, cada diferencia se debe al método y no al escenario.`,
    },
    escenarios: {
      titulo: 'Sobrecoste en cada escenario',
      sub: '0 % es el plan más barato de los seis en ese escenario',
      texto: 'Cada punto es un escenario: cuanto más a la izquierda, más cerca del mejor plan. La cápsula marca el intervalo de confianza del 95 % de la media y la raya, la media. Pasa el puntero por un punto para seguir ese escenario en todos los métodos.',
      leyUno: 'Un escenario', leyBanda: 'IC 95 % de la media', leyMedia: 'Media',
      aria: (n: V) => `Sobrecoste de cada método frente al mejor plan en ${n} escenarios. Los datos están en la tabla.`,
      eje: 'Sobrecoste frente al plan más barato del escenario',
      media: (s: string) => `media ${s}`,
      fuera: (a: string, b: string) => `fuera de escala: de ${a} a ${b}`,
      tip: (id: V, nombre: string) => `Escenario ${id} · ${nombre}`,
      masBarato: 'el plan más barato',
      sobreMejor: (s: string) => `${s} sobre el mejor`,
      mejor: (m: string, e: string) => `Mejor: ${m}, ${e}`,
      tabla: 'Resultados de cada método en los escenarios',
      cols: {
        metodo: 'Método', puesto: 'Puesto medio', masBaratoEn: 'Más barato en', sobrecoste: 'Sobrecoste medio', coste: 'Coste medio',
        rutas: 'Rutas', km: 'Km', carga: 'Carga media', calculo: 'Cálculo',
      },
      mejorEn: (a: V, n: V) => `${a} de ${n}`,
    },
    ranking: {
      titulo: 'Ranking de Friedman',
      aria: (lista: string, cd: string) => `Puesto medio de cada método: ${lista}. Diferencia crítica ${cd}.`,
      cd: (cd: string) => `Diferencia crítica (CD) = ${cd}`,
      eje: 'Puesto medio · 1 = el más barato',
      nota: (k: V, p: string, cd: string) => `En cada escenario los ${k} métodos se ordenan del 1 (el más barato) al ${k}. Friedman comprueba si los puestos medios difieren más de lo que daría el azar, y p = ${p} lo descarta: no rinden igual. Nemenyi dice qué pares se distinguen: los unidos por una barra están a menos de ${cd} puestos y esta prueba no los separa.`,
      companeros: (lista: string, k: V) => ` Rutia queda unido a ${lista} porque Nemenyi es conservadora al comparar ${k} métodos a la vez; la prueba pareada de Wilcoxon sí los separa.`,
    },
    ahorros: {
      titulo: 'Cuánto ahorra Rutia',
      sub: 'Media e IC 95 % · escala logarítmica',
      tipTitulo: (c: string) => `Rutia frente a ${c}`,
      tipMasBarato: (p: string, ic: string) => `${p} más barato · IC 95 % ${ic}`,
      tipMenos: (e: string) => `${e} menos por escenario`,
      tipRes: (v: V, e: V, d: V) => `Gana ${v}, empata ${e}, pierde ${d}`,
      tipHolm: (p: string) => `p con Holm = ${p}`,
      aria: (lista: string) => `Ahorro medio de Rutia: ${lista}.`,
      ariaItem: (p: string, c: string) => `${p} frente a ${c}`,
      eje: 'Coste que se ahorra con Rutia',
      gana: (v: V, n: V) => `gana ${v} de ${n}`,
      nota: 'Comparación pareada: en cada escenario se resta el coste de Rutia al del otro método con los mismos pedidos. La escala es logarítmica porque el ahorro va de menos del 1 % a más del 50 %.',
    },
    pruebas: {
      titulo: 'Pruebas de significación',
      sub: (alfa: string, n: V) => `H₁: Rutia cuesta menos · α = ${alfa} · ${n} escenarios pareados`,
      tabla: 'Rutia frente a cada método',
      cols: {
        frente: 'Frente a', ahorro: 'Ahorro medio', euros: '€ por escenario', gpp: 'Gana · empata · pierde', holm: 'p con Holm',
        efecto: 'Efecto r', resultado: 'Resultado',
      },
      signif: 'Significativa',
      noSignif: 'No significativa',
      noNormales: (cuenta: string, lista: string, alfa: string) => `En ${cuenta} (${lista}) las diferencias no siguen una normal (Shapiro-Wilk p < ${alfa}), así que en todas se usa Wilcoxon, que no la necesita, en lugar de la t de Student.`,
      normales: 'Las diferencias parecen normales (Shapiro-Wilk), pero se usa Wilcoxon en todas porque no depende de esa suposición.',
      minimo: (n: V): ReactNode => <>Con {n} escenarios, ganar todos da el p más pequeño posible de la prueba exacta: 1 entre 2<sup>{n}</sup>.</>,
      leer: 'Cómo leer las pruebas',
      glosario: {
        friedman: { t: 'Friedman', d: 'Ordena los métodos en cada escenario y compara los puestos medios. Un p muy pequeño significa que no rinden igual.' },
        nemenyi: { t: 'Nemenyi y CD', d: 'Dos métodos se distinguen si sus puestos medios se separan más que la diferencia crítica. Es prudente: con muchos métodos separa poco.' },
        wilcoxon: { t: 'Wilcoxon con signo', d: 'Compara Rutia con otro método escenario a escenario, con los mismos pedidos, sin suponer que las diferencias sigan una normal.' },
        holm: { t: 'Corrección de Holm', d: 'Al hacer cinco pruebas a la vez crece la probabilidad de un falso positivo; Holm ajusta los p para que el riesgo total siga en α.' },
        bootstrap: { t: 'IC 95 % por bootstrap', d: (n: string) => `Se remuestrean los escenarios ${n} veces. El ahorro real está en ese intervalo con un 95 % de confianza.` },
        efecto: { t: 'Efecto r', d: 'Correlación biserial de rangos: 1 si Rutia gana en todos los escenarios, 0 si empatan, −1 si pierde en todos.' },
      },
    },
    plan: {
      titulo: 'El plan real con cada método',
      sub: (pedidos: V, palets: string) => `${pedidos} pedidos · ${palets} palets`,
      tipCarga: (p: string, noches: string) => `Carga media ${p} · ${noches} fuera`,
      tipCalc: (ms: string) => `Calculado en ${ms}`,
      aria: (lista: string) => `Coste del plan real: ${lista}.`,
      capacidad: (cap: V, viajes: V, rutas: V) => `Con ${cap} palets por camión hacen falta al menos ${viajes} viajes y Rutia usa ${rutas}. `,
      menos: (nombre: string, rutas: V, km: string, e: string) => `${nombre} usa ${rutas}, pero recorre ${km} más y cuesta ${e} más: menos camiones no siempre sale más barato.`,
      ninguno: 'Ningún método reparte con menos camiones y menos coste a la vez.',
      tabla: 'Plan real con cada método',
      cols: {
        metodo: 'Método', coste: 'Coste', rutas: 'Rutas', km: 'Km', vacio: 'Km en vacío', carga: 'Carga media', noches: 'Noches fuera',
        frescura: 'Frescura media', calculo: 'Cálculo',
      },
    },
    frescura: {
      titulo: 'Frescura en destino',
      sub: (e: string) => `${e} del plan de Rutia`,
      tipSpan: (a: string, b: string) => `con entre ${a} y ${b} de vida útil`,
      aria: (min: string, med: string, umbral: string) => `Distribución de la frescura en destino: mínima ${min}, mediana ${med}, umbral ${umbral}.`,
      eje: 'Vida útil que le queda al producto al entregarlo',
      umbral: (p: string) => `Mínimo exigido · ${p}`,
      nota: (min: string, med: string) => `La entrega más justa llega con un ${min} de vida útil y la mitad supera el ${med}.`,
      ningunaBaja: ' Ninguna baja del mínimo de dos tercios: la regla del tercio se cumple con margen.',
      bajan: (c: string) => ` ${c} del mínimo.`,
    },
    sensibilidad: {
      titulo: '¿Y si cambian los supuestos?',
      sub: (coste: string, rutas: V) => `Plan real recalculado · base ${coste}, ${rutas} rutas`,
      texto: (v: string, m: string) => `La base de datos no trae flota ni tarifas, así que los costes son supuestos. Aquí se vuelve a planificar todo con cada supuesto un ${v} más bajo y más alto (la capacidad, un ${m}; la frescura mínima, diez puntos) para ver cuánto depende el resultado de ellos.`,
      bajo: 'Valor bajo',
      alto: 'Valor alto',
      tipFrente: (e: string, s: string) => `${e} · ${s} frente al plan base`,
      aria: (lista: string) => `Cambio del coste del plan real con cada supuesto: ${lista}.`,
      ariaItem: (n: string, a: string, b: string) => `${n} ${a} y ${b}`,
      eje: 'Cambio del coste frente al plan base',
      rutasN: (n: V) => ` · ${n} rutas`,
      sinCambio: (n: V, total: V, rutas: V) => `${n} de los ${total} supuestos mueven el coste pero no el plan: siguen saliendo ${rutas} rutas. `,
      cambian: (nombres: string, uno: boolean, detalle: string) => `${nombres} ${uno ? 'sí cambia' : 'sí cambian'} el plan: ${detalle}. `,
      detalle: (vb: string, rb: V, va: string, ra: V) => `${vb} → ${rb} rutas; ${va} → ${ra}`,
      precio: 'El precio del gasóleo pesa más que cualquiera de los tres consumos por separado: se aplica a todos los litros, los del camión cargado, los de la vuelta en vacío y los del equipo de frío.',
      tabla: 'Sensibilidad del plan real a los supuestos',
      cols: {
        supuesto: 'Supuesto', base: 'Base', valorBajo: 'Valor bajo', costeBajo: 'Coste (bajo)', rutasBajo: 'Rutas (bajo)',
        valorAlto: 'Valor alto', costeAlto: 'Coste (alto)', rutasAlto: 'Rutas (alto)',
      },
    },
    estres: {
      partida: { rutia: 'Rutia', vecino: 'desde vecino', directo: 'desde cero' } as Partial<Record<ClaveMetodo, string>>,
      desde: {
        rutia: 'Desde el plan de Rutia', vecino: 'Desde el vecino más cercano', directo: 'Desde cero (un viaje por pedido)',
      } as Partial<Record<ClaveMetodo, string>>,
      desdeOtro: (c: string) => `Desde ${c}`,
      planRutia: 'Plan de Rutia',
      desdeCero: 'Desde cero',
      desdeVecino: 'Desde vecino',
      iteracion: (n: string) => `Iteración ${n}`,
      titulo: 'Prueba de estrés',
      sub: (n: string) => `LNS · ${n} iteraciones desde tres planes`,
      texto: (n: string) => `Si existiera un plan claramente mejor, una búsqueda larga debería encontrarlo. LNS deshace y rehace el plan ${n} veces partiendo de tres puntos: sin planificar, del vecino más cercano y del propio plan de Rutia.`,
      leyenda: (desde: string, ini: string, fin: string): ReactNode => <>{desde}: {ini} → <strong>{fin}</strong></>,
      aria: (lista: string) => `Coste del plan en cada iteración de LNS. ${lista}.`,
      ariaItem: (c: string, i: string, f: string) => `Desde ${c}: de ${i} a ${f}`,
      empieza: (x: string, e: string) => `${x}: empieza en ${e}`,
      eje: 'Iteración de LNS',
      nota: (items: string) => `LNS se queda por encima de Rutia: ${items}.`,
      item: (p: string, de: string) => `un ${p} si parte ${de}`,
      parteCero: 'de cero',
      parteVecino: 'del vecino más cercano',
      parteDe: (c: string) => `de ${c}`,
      sinMejora: 'Desde el plan de Rutia no encuentra ningún cambio que lo abarate: está en un óptimo local robusto.',
      mejora: (e: string) => `Desde el plan de Rutia consigue bajar ${e}.`,
      tabla: 'Prueba de estrés',
      cols: { partida: 'Punto de partida', inicial: 'Coste inicial', final: 'Coste final', frente: 'Frente a Rutia', rutas: 'Rutas al final' },
    },
    limites: {
      titulo: 'Lo que esta evaluación no demuestra',
      l1: (palets: string, viajes: V, rutas: V) => `Rutia es un método heurístico: no garantiza el plan óptimo. La única cota segura es la de capacidad: con ${palets} palets hacen falta al menos ${viajes} viajes, y el plan usa ${rutas}.`,
      l2: (total: V) => `Los escenarios son muestras de los mismos ${total} pedidos, así que no son del todo independientes: el resultado vale para pedidos parecidos a estos.`,
      l3: 'Los costes son supuestos documentados. La sensibilidad muestra que el plan de Rutia apenas cambia con ellos, pero los euros sí; la comparación entre métodos se ha hecho con los valores base.',
      l4: (p: string, signif: boolean, nemenyi: boolean) => `Frente a Clarke-Wright la mejora es pequeña (${p})${signif
        ? (nemenyi ? ', pero Nemenyi y Wilcoxon la confirman.' : ': Wilcoxon la confirma, pero Nemenyi no llega a separarlos.')
        : ' y no es significativa.'}`,
      l5: 'El gasto de gasóleo sale de un modelo físico sencillo, lineal con la carga y con el equipo de frío aparte, con valores típicos de un tráiler frigorífico. No está medido en esta flota: sin telemetría de los camiones no se puede calibrar.',
      l6: 'El plan se calcula con tiempos previstos; el tráfico, las incidencias y las descargas inciertas se miden aparte con 300 simulaciones de Monte Carlo (Planificador → Riesgo del plan), no se optimizan dentro del modelo.',
      generado: 'Generado', semilla: 'Semilla aleatoria', remuestreos: 'Remuestreos bootstrap', datos: 'Datos', codigo: 'Código',
    },
  },
  en: {
    y: 'and',
    ic: '95 % CI',
    verTabla: 'View the data as a table',
    corto: {
      directo: 'One trip per order', vecino: 'Nearest neighbour', barrido: 'Angular sweep',
      lns: 'LNS', cw: 'Clarke-Wright', rutia: 'Rutia',
    },
    n: {
      ruta: 'route', rutas: 'routes', noche: 'night', noches: 'nights', entrega: 'delivery', entregas: 'deliveries',
      comparacion: 'comparison', comparaciones: 'comparisons', entregaBaja: 'delivery falls', entregasBajan: 'deliveries fall',
    },
    pagina: {
      titulo: 'Model evaluation',
      intro: 'Does Rutia plan better than other ways of delivering? It is compared with five methods on scenarios drawn from the real orders, with the same rules for everyone and statistical tests that tell a real improvement from luck.',
      calculando: 'Calculating the evaluation',
      resuelto: (p) => `Solved: ${p}`,
      preparando: 'Preparing the scenarios…',
      espera: 'The first time it takes around a minute and a half: 30 scenarios are planned with six methods, along with the real plan, fourteen variants of the assumptions and a stress test. After that it is saved and opens instantly.',
    },
    veredicto: {
      titulo: 'Verdict',
      escenarios: (n, p) => `${n} scenarios of ${p} orders`,
      masBarato: (a, n) => `Gives the cheapest plan in ${a} of ${n} scenarios`,
      ganaOtros: (otros, lento) => `In the others, ${otros} wins${lento}.`,
      lento: (veces) => `, which takes ${veces} times longer to compute`,
      ninguno: 'No other method beats it in any scenario.',
      todos: (k) => `Cheaper than all ${k} methods, and not by luck`,
      algunos: (s, k) => `Cheaper than ${s} of the ${k} methods`,
      wilcoxon: (p, alfa) => `Paired Wilcoxon signed-rank test with Holm correction: p ≤ ${p} in the comparisons (α = ${alfa}).`,
      directo: (p) => `Costs ${p} less than one trip per order`,
      directoDetalle: (ic, e, pedidos) => `95 % CI: ${ic}. That is ${e} less in each scenario of ${pedidos} orders.`,
      nadie: 'Nobody makes its real plan cheaper',
      nadieDetalle: (it) => `LNS with ${it} iterations, starting from Rutia’s plan, finds no change that improves it.`,
      lnsAbarata: 'LNS manages to make its real plan cheaper',
      lnsDetalle: (it, m) => `With ${it} iterations it saves ${m}: the plan is not a local optimum.`,
      cw: 'Local search adds little on top of Clarke-Wright',
      cwDetalle: (p, e, v, n) => `${p} on average (${e} per scenario), but it improves ${v} of ${n}: small and consistent.`,
    },
    diseno: {
      titulo: 'How it was measured',
      semilla: (s) => `Seed ${s}`,
      texto: (pedidos, total, palets) => `Each scenario draws ${pedidos} orders at random from the ${total} in the database. All six methods plan those same orders, and a single simulator prices every plan under the same rules: EU driving and rest times, refuelling, minimum freshness${palets ? ` and ${palets} pallets per lorry` : ''}. That way, every difference is down to the method and not to the scenario.`,
    },
    escenarios: {
      titulo: 'Extra cost in each scenario',
      sub: '0 % is the cheapest of the six plans in that scenario',
      texto: 'Each dot is a scenario: the further left, the closer to the best plan. The capsule shows the 95 % confidence interval of the mean and the line marks the mean. Hover over a dot to follow that scenario across all methods.',
      leyUno: 'One scenario', leyBanda: '95 % CI of the mean', leyMedia: 'Mean',
      aria: (n) => `Extra cost of each method compared with the best plan across ${n} scenarios. The data are in the table.`,
      eje: 'Extra cost compared with the cheapest plan in the scenario',
      media: (s) => `mean ${s}`,
      fuera: (a, b) => `off scale: from ${a} to ${b}`,
      tip: (id, nombre) => `Scenario ${id} · ${nombre}`,
      masBarato: 'the cheapest plan',
      sobreMejor: (s) => `${s} above the best`,
      mejor: (m, e) => `Best: ${m}, ${e}`,
      tabla: 'Results of each method across the scenarios',
      cols: {
        metodo: 'Method', puesto: 'Mean rank', masBaratoEn: 'Cheapest in', sobrecoste: 'Mean extra cost', coste: 'Mean cost',
        rutas: 'Routes', km: 'Km', carga: 'Mean load', calculo: 'Compute time',
      },
      mejorEn: (a, n) => `${a} of ${n}`,
    },
    ranking: {
      titulo: 'Friedman ranking',
      aria: (lista, cd) => `Mean rank of each method: ${lista}. Critical difference ${cd}.`,
      cd: (cd) => `Critical difference (CD) = ${cd}`,
      eje: 'Mean rank · 1 = cheapest',
      nota: (k, p, cd) => `In each scenario the ${k} methods are ranked from 1 (cheapest) to ${k}. The Friedman test checks whether the mean ranks differ by more than chance would explain, and p = ${p} rules that out: they do not perform equally. The Nemenyi test says which pairs can be told apart: those joined by a bar are less than ${cd} ranks apart, and this test cannot separate them.`,
      companeros: (lista, k) => ` Rutia is grouped with ${lista} because the Nemenyi test is conservative when comparing ${k} methods at once; the paired Wilcoxon test does separate them.`,
    },
    ahorros: {
      titulo: 'How much Rutia saves',
      sub: 'Mean and 95 % CI · logarithmic scale',
      tipTitulo: (c) => `Rutia versus ${c}`,
      tipMasBarato: (p, ic) => `${p} cheaper · 95 % CI ${ic}`,
      tipMenos: (e) => `${e} less per scenario`,
      tipRes: (v, e, d) => `Wins ${v}, ties ${e}, loses ${d}`,
      tipHolm: (p) => `p with Holm = ${p}`,
      aria: (lista) => `Mean saving of Rutia: ${lista}.`,
      ariaItem: (p, c) => `${p} versus ${c}`,
      eje: 'Cost saved with Rutia',
      gana: (v, n) => `wins ${v} of ${n}`,
      nota: 'Paired comparison: in each scenario, Rutia’s cost is subtracted from the other method’s cost for the same orders. The scale is logarithmic because the saving ranges from under 1 % to over 50 %.',
    },
    pruebas: {
      titulo: 'Significance tests',
      sub: (alfa, n) => `H₁: Rutia costs less · α = ${alfa} · ${n} paired scenarios`,
      tabla: 'Rutia versus each method',
      cols: {
        frente: 'Versus', ahorro: 'Mean saving', euros: '€ per scenario', gpp: 'Wins · ties · losses', holm: 'p with Holm',
        efecto: 'Effect size r', resultado: 'Result',
      },
      signif: 'Significant',
      noSignif: 'Not significant',
      noNormales: (cuenta, lista, alfa) => `In ${cuenta} (${lista}) the differences are not normally distributed (Shapiro-Wilk p < ${alfa}), so the Wilcoxon test, which does not require normality, is used for all of them instead of Student’s t-test.`,
      normales: 'The differences look normal (Shapiro-Wilk), but the Wilcoxon test is used for all of them because it does not depend on that assumption.',
      minimo: (n) => <>With {n} scenarios, winning every one gives the smallest possible p of the exact test: 1 in 2<sup>{n}</sup>.</>,
      leer: 'How to read the tests',
      glosario: {
        friedman: { t: 'Friedman', d: 'Ranks the methods in each scenario and compares the mean ranks. A very small p means they do not perform equally.' },
        nemenyi: { t: 'Nemenyi and CD', d: 'Two methods can be told apart if their mean ranks are further apart than the critical difference. It is cautious: with many methods it separates little.' },
        wilcoxon: { t: 'Wilcoxon signed-rank', d: 'Compares Rutia with another method scenario by scenario, on the same orders, without assuming that the differences are normally distributed.' },
        holm: { t: 'Holm correction', d: 'Running five tests at once raises the probability of a false positive; Holm adjusts the p-values so that the overall risk stays at α.' },
        bootstrap: { t: 'Bootstrap 95 % CI', d: (n) => `The scenarios are resampled ${n} times. The true saving lies within that interval with 95 % confidence.` },
        efecto: { t: 'Effect size r', d: 'Rank-biserial correlation: 1 if Rutia wins in every scenario, 0 if they tie, −1 if it loses in every one.' },
      },
    },
    plan: {
      titulo: 'The real plan with each method',
      sub: (pedidos, palets) => `${pedidos} orders · ${palets} pallets`,
      tipCarga: (p, noches) => `Mean load ${p} · ${noches} away`,
      tipCalc: (ms) => `Computed in ${ms}`,
      aria: (lista) => `Cost of the real plan: ${lista}.`,
      capacidad: (cap, viajes, rutas) => `With ${cap} pallets per lorry at least ${viajes} trips are needed, and Rutia uses ${rutas}. `,
      menos: (nombre, rutas, km, e) => `${nombre} uses ${rutas}, but drives ${km} more and costs ${e} more: fewer lorries is not always cheaper.`,
      ninguno: 'No method delivers with fewer lorries and at a lower cost at the same time.',
      tabla: 'Real plan with each method',
      cols: {
        metodo: 'Method', coste: 'Cost', rutas: 'Routes', km: 'Km', vacio: 'Empty km', carga: 'Mean load', noches: 'Nights away',
        frescura: 'Mean freshness', calculo: 'Compute time',
      },
    },
    frescura: {
      titulo: 'Freshness at destination',
      sub: (e) => `${e} from Rutia’s plan`,
      tipSpan: (a, b) => `with between ${a} and ${b} of shelf life`,
      aria: (min, med, umbral) => `Distribution of freshness at destination: minimum ${min}, median ${med}, threshold ${umbral}.`,
      eje: 'Shelf life remaining on the product at delivery',
      umbral: (p) => `Required minimum · ${p}`,
      nota: (min, med) => `The tightest delivery arrives with ${min} of its shelf life, and half exceed ${med}.`,
      ningunaBaja: ' None falls below the two-thirds minimum: the one-third rule is met with room to spare.',
      bajan: (c) => ` ${c} below the minimum.`,
    },
    sensibilidad: {
      titulo: 'What if the assumptions change?',
      sub: (coste, rutas) => `Real plan recalculated · base ${coste}, ${rutas} routes`,
      texto: (v, m) => `The database holds no fleet or tariff data, so the costs are assumptions. Here everything is re-planned with each assumption ${v} lower and higher (capacity, ${m}; minimum freshness, ten points) to see how far the result depends on them.`,
      bajo: 'Low value',
      alto: 'High value',
      tipFrente: (e, s) => `${e} · ${s} compared with the base plan`,
      aria: (lista) => `Change in the cost of the real plan under each assumption: ${lista}.`,
      ariaItem: (n, a, b) => `${n} ${a} and ${b}`,
      eje: 'Change in cost compared with the base plan',
      rutasN: (n) => ` · ${n} routes`,
      sinCambio: (n, total, rutas) => `${n} of the ${total} assumptions move the cost but not the plan: it still comes out at ${rutas} routes. `,
      cambian: (nombres, uno, detalle) => `${nombres} ${uno ? 'does' : 'do'} change the plan: ${detalle}. `,
      detalle: (vb, rb, va, ra) => `${vb} → ${rb} routes; ${va} → ${ra}`,
      precio: 'The price of diesel weighs more than any of the three consumption figures taken separately: it applies to every litre, whether for the loaded lorry, the empty return trip or the refrigeration unit.',
      tabla: 'Sensitivity of the real plan to the assumptions',
      cols: {
        supuesto: 'Assumption', base: 'Base', valorBajo: 'Low value', costeBajo: 'Cost (low)', rutasBajo: 'Routes (low)',
        valorAlto: 'High value', costeAlto: 'Cost (high)', rutasAlto: 'Routes (high)',
      },
    },
    estres: {
      partida: { rutia: 'Rutia', vecino: 'from neighbour', directo: 'from zero' },
      desde: {
        rutia: 'From Rutia’s plan', vecino: 'From the nearest neighbour', directo: 'From zero (one trip per order)',
      },
      desdeOtro: (c) => `From ${c}`,
      planRutia: 'Rutia’s plan',
      desdeCero: 'From zero',
      desdeVecino: 'From neighbour',
      iteracion: (n) => `Iteration ${n}`,
      titulo: 'Stress test',
      sub: (n) => `LNS · ${n} iterations from three plans`,
      texto: (n) => `If a clearly better plan existed, a long search should find it. LNS tears down and rebuilds the plan ${n} times, starting from three points: unplanned, the nearest neighbour and Rutia’s own plan.`,
      leyenda: (desde, ini, fin) => <>{desde}: {ini} → <strong>{fin}</strong></>,
      aria: (lista) => `Cost of the plan at each LNS iteration. ${lista}.`,
      ariaItem: (c, i, f) => `From ${c}: from ${i} to ${f}`,
      empieza: (x, e) => `${x}: starts at ${e}`,
      eje: 'LNS iteration',
      nota: (items) => `LNS stays above Rutia: ${items}.`,
      item: (p, de) => `${p} higher if it starts ${de}`,
      parteCero: 'from zero',
      parteVecino: 'from the nearest neighbour',
      parteDe: (c) => `from ${c}`,
      sinMejora: 'From Rutia’s plan it finds no change that makes it cheaper: it is a robust local optimum.',
      mejora: (e) => `From Rutia’s plan it manages to cut ${e}.`,
      tabla: 'Stress test',
      cols: { partida: 'Starting point', inicial: 'Initial cost', final: 'Final cost', frente: 'Versus Rutia', rutas: 'Routes at the end' },
    },
    limites: {
      titulo: 'What this evaluation does not prove',
      l1: (palets, viajes, rutas) => `Rutia is a heuristic method: it does not guarantee the optimal plan. The only safe bound is the capacity one: with ${palets} pallets at least ${viajes} trips are needed, and the plan uses ${rutas}.`,
      l2: (total) => `The scenarios are samples of the same ${total} orders, so they are not fully independent: the result holds for orders similar to these.`,
      l3: 'The costs are documented assumptions. The sensitivity analysis shows that Rutia’s plan barely changes with them, but the euro figures do; the comparison between methods was made with the base values.',
      l4: (p, signif, nemenyi) => `Against Clarke-Wright the improvement is small (${p})${signif
        ? (nemenyi ? ', but Nemenyi and Wilcoxon confirm it.' : ': Wilcoxon confirms it, but Nemenyi cannot quite separate them.')
        : ' and is not significant.'}`,
      l5: 'Diesel consumption comes from a simple physical model, linear in load, with the refrigeration unit accounted for separately, using typical values for a refrigerated trailer. It has not been measured on this fleet: without telemetry from the lorries it cannot be calibrated.',
      l6: 'The plan is computed with planned times; traffic, incidents and uncertain unloading are measured separately with 300 Monte Carlo simulations (AI planner → Plan risk), not optimised inside the model.',
      generado: 'Generated', semilla: 'Random seed', remuestreos: 'Bootstrap resamples', datos: 'Data', codigo: 'Code',
    },
  },
  ca: {
    y: 'i',
    ic: 'IC 95 %',
    verTabla: 'Veure les dades en una taula',
    corto: {
      directo: 'Un viatge per comanda', vecino: 'Veí més proper', barrido: 'Escombratge angular',
      lns: 'LNS', cw: 'Clarke-Wright', rutia: 'Rutia',
    },
    n: {
      ruta: 'ruta', rutas: 'rutes', noche: 'nit', noches: 'nits', entrega: 'lliurament', entregas: 'lliuraments',
      comparacion: 'comparació', comparaciones: 'comparacions', entregaBaja: 'lliurament baixa', entregasBajan: 'lliuraments baixen',
    },
    pagina: {
      titulo: 'Avaluació del model',
      intro: 'Planifica Rutia millor que altres maneres de repartir? Es compara amb cinc mètodes en escenaris extrets de les comandes reals, amb les mateixes regles per a tots i proves estadístiques que separen una millora real de la sort.',
      calculando: 'Calculant l’avaluació',
      resuelto: (p) => `Resolt: ${p}`,
      preparando: 'Preparant els escenaris…',
      espera: 'La primera vegada triga al voltant d’un minut i mig: es planifiquen 30 escenaris amb sis mètodes, el pla real, catorze variants dels supòsits i una prova d’estrès. Després queda desat i s’obre a l’instant.',
    },
    veredicto: {
      titulo: 'Veredicte',
      escenarios: (n, p) => `${n} escenaris de ${p} comandes`,
      masBarato: (a, n) => `Dona el pla més barat en ${a} de ${n} escenaris`,
      ganaOtros: (otros, lento) => `En els altres guanya ${otros}${lento}.`,
      lento: (veces) => `, que triga ${veces} vegades més a calcular`,
      ninguno: 'Cap altre mètode el millora en cap escenari.',
      todos: (k) => `És més barat que els ${k} mètodes, i no per sort`,
      algunos: (s, k) => `És més barat que ${s} dels ${k} mètodes`,
      wilcoxon: (p, alfa) => `Wilcoxon aparellat amb correcció de Holm: p ≤ ${p} en les comparacions (α = ${alfa}).`,
      directo: (p) => `Costa un ${p} menys que un viatge per comanda`,
      directoDetalle: (ic, e, pedidos) => `IC 95 %: ${ic}. Són ${e} menys en cada escenari de ${pedidos} comandes.`,
      nadie: 'Ningú abarateix el seu pla real',
      nadieDetalle: (it) => `LNS amb ${it} iteracions, partint del pla de Rutia, no troba cap canvi que el millori.`,
      lnsAbarata: 'LNS aconsegueix abaratir el seu pla real',
      lnsDetalle: (it, m) => `Amb ${it} iteracions baixa ${m}: el pla no és un òptim local.`,
      cw: 'La cerca local afina poc sobre Clarke-Wright',
      cwDetalle: (p, e, v, n) => `${p} de mitjana (${e} per escenari), però millora ${v} de ${n}: petit i constant.`,
    },
    diseno: {
      titulo: 'Com s’ha mesurat',
      semilla: (s) => `Llavor ${s}`,
      texto: (pedidos, total, palets) => `Cada escenari pren ${pedidos} comandes a l’atzar de les ${total} de la base de dades. Els sis mètodes planifiquen aquestes mateixes comandes i un únic simulador posa preu a cada pla amb les mateixes regles: temps de conducció i descans de la UE, repostatges, frescor mínima${palets ? ` i ${palets} palets per camió` : ''}. Així, cada diferència es deu al mètode i no a l’escenari.`,
    },
    escenarios: {
      titulo: 'Sobrecost en cada escenari',
      sub: '0 % és el pla més barat dels sis en aquell escenari',
      texto: 'Cada punt és un escenari: com més a l’esquerra, més a prop del millor pla. La càpsula marca l’interval de confiança del 95 % de la mitjana i la ratlla, la mitjana. Passa el punter per un punt per seguir aquest escenari en tots els mètodes.',
      leyUno: 'Un escenari', leyBanda: 'IC 95 % de la mitjana', leyMedia: 'Mitjana',
      aria: (n) => `Sobrecost de cada mètode respecte al millor pla en ${n} escenaris. Les dades són a la taula.`,
      eje: 'Sobrecost respecte al pla més barat de l’escenari',
      media: (s) => `mitjana ${s}`,
      fuera: (a, b) => `fora d’escala: de ${a} a ${b}`,
      tip: (id, nombre) => `Escenari ${id} · ${nombre}`,
      masBarato: 'el pla més barat',
      sobreMejor: (s) => `${s} sobre el millor`,
      mejor: (m, e) => `Millor: ${m}, ${e}`,
      tabla: 'Resultats de cada mètode en els escenaris',
      cols: {
        metodo: 'Mètode', puesto: 'Rang mitjà', masBaratoEn: 'Més barat en', sobrecoste: 'Sobrecost mitjà', coste: 'Cost mitjà',
        rutas: 'Rutes', km: 'Km', carga: 'Càrrega mitjana', calculo: 'Càlcul',
      },
      mejorEn: (a, n) => `${a} de ${n}`,
    },
    ranking: {
      titulo: 'Rànquing de Friedman',
      aria: (lista, cd) => `Rang mitjà de cada mètode: ${lista}. Diferència crítica ${cd}.`,
      cd: (cd) => `Diferència crítica (CD) = ${cd}`,
      eje: 'Rang mitjà · 1 = el més barat',
      nota: (k, p, cd) => `En cada escenari els ${k} mètodes s’ordenen de l’1 (el més barat) al ${k}. Friedman comprova si els rangs mitjans difereixen més del que donaria l’atzar, i p = ${p} ho descarta: no rendeixen igual. Nemenyi diu quins parells es distingeixen: els units per una barra són a menys de ${cd} posicions i aquesta prova no els separa.`,
      companeros: (lista, k) => ` Rutia queda unida a ${lista} perquè Nemenyi és conservadora en comparar ${k} mètodes alhora; la prova aparellada de Wilcoxon sí que els separa.`,
    },
    ahorros: {
      titulo: 'Quant estalvia Rutia',
      sub: 'Mitjana i IC 95 % · escala logarítmica',
      tipTitulo: (c) => `Rutia davant de ${c}`,
      tipMasBarato: (p, ic) => `${p} més barat · IC 95 % ${ic}`,
      tipMenos: (e) => `${e} menys per escenari`,
      tipRes: (v, e, d) => `Guanya ${v}, empata ${e}, perd ${d}`,
      tipHolm: (p) => `p amb Holm = ${p}`,
      aria: (lista) => `Estalvi mitjà de Rutia: ${lista}.`,
      ariaItem: (p, c) => `${p} davant de ${c}`,
      eje: 'Cost que s’estalvia amb Rutia',
      gana: (v, n) => `guanya ${v} de ${n}`,
      nota: 'Comparació aparellada: en cada escenari es resta el cost de Rutia al de l’altre mètode amb les mateixes comandes. L’escala és logarítmica perquè l’estalvi va de menys de l’1 % a més del 50 %.',
    },
    pruebas: {
      titulo: 'Proves de significació',
      sub: (alfa, n) => `H₁: Rutia costa menys · α = ${alfa} · ${n} escenaris aparellats`,
      tabla: 'Rutia davant de cada mètode',
      cols: {
        frente: 'Davant de', ahorro: 'Estalvi mitjà', euros: '€ per escenari', gpp: 'Guanya · empata · perd', holm: 'p amb Holm',
        efecto: 'Mida de l’efecte r', resultado: 'Resultat',
      },
      signif: 'Significativa',
      noSignif: 'No significativa',
      noNormales: (cuenta, lista, alfa) => `En ${cuenta} (${lista}) les diferències no segueixen una normal (Shapiro-Wilk p < ${alfa}), de manera que en totes s’utilitza Wilcoxon, que no la necessita, en lloc de la t de Student.`,
      normales: 'Les diferències semblen normals (Shapiro-Wilk), però s’utilitza Wilcoxon en totes perquè no depèn d’aquesta suposició.',
      minimo: (n) => <>Amb {n} escenaris, guanyar-los tots dona la p més petita possible de la prova exacta: 1 entre 2<sup>{n}</sup>.</>,
      leer: 'Com llegir les proves',
      glosario: {
        friedman: { t: 'Friedman', d: 'Ordena els mètodes en cada escenari i compara els rangs mitjans. Una p molt petita vol dir que no rendeixen igual.' },
        nemenyi: { t: 'Nemenyi i CD', d: 'Dos mètodes es distingeixen si els seus rangs mitjans se separen més que la diferència crítica. És prudent: amb molts mètodes en separa pocs.' },
        wilcoxon: { t: 'Wilcoxon amb signe', d: 'Compara Rutia amb un altre mètode escenari a escenari, amb les mateixes comandes, sense suposar que les diferències segueixin una normal.' },
        holm: { t: 'Correcció de Holm', d: 'En fer cinc proves alhora creix la probabilitat d’un fals positiu; Holm ajusta les p perquè el risc total es mantingui en α.' },
        bootstrap: { t: 'IC 95 % per bootstrap', d: (n) => `Es remostregen els escenaris ${n} vegades. L’estalvi real és en aquest interval amb un 95 % de confiança.` },
        efecto: { t: 'Mida de l’efecte r', d: 'Correlació biserial de rangs: 1 si Rutia guanya en tots els escenaris, 0 si empaten, −1 si perd en tots.' },
      },
    },
    plan: {
      titulo: 'El pla real amb cada mètode',
      sub: (pedidos, palets) => `${pedidos} comandes · ${palets} palets`,
      tipCarga: (p, noches) => `Càrrega mitjana ${p} · ${noches} fora`,
      tipCalc: (ms) => `Calculat en ${ms}`,
      aria: (lista) => `Cost del pla real: ${lista}.`,
      capacidad: (cap, viajes, rutas) => `Amb ${cap} palets per camió calen almenys ${viajes} viatges i Rutia en fa ${rutas}. `,
      menos: (nombre, rutas, km, e) => `${nombre} en fa ${rutas}, però recorre ${km} més i costa ${e} més: menys camions no sempre surt més barat.`,
      ninguno: 'Cap mètode reparteix amb menys camions i menys cost alhora.',
      tabla: 'Pla real amb cada mètode',
      cols: {
        metodo: 'Mètode', coste: 'Cost', rutas: 'Rutes', km: 'Km', vacio: 'Km en buit', carga: 'Càrrega mitjana', noches: 'Nits fora',
        frescura: 'Frescor mitjana', calculo: 'Càlcul',
      },
    },
    frescura: {
      titulo: 'Frescor en destinació',
      sub: (e) => `${e} del pla de Rutia`,
      tipSpan: (a, b) => `amb entre ${a} i ${b} de vida útil`,
      aria: (min, med, umbral) => `Distribució del frescor en destinació: mínim ${min}, mediana ${med}, llindar ${umbral}.`,
      eje: 'Vida útil que li queda al producte en lliurar-lo',
      umbral: (p) => `Mínim exigit · ${p}`,
      nota: (min, med) => `El lliurament més just arriba amb un ${min} de vida útil i la meitat supera el ${med}.`,
      ningunaBaja: ' Cap no baixa del mínim de dos terços: la regla del terç es compleix amb marge.',
      bajan: (c) => ` ${c} del mínim.`,
    },
    sensibilidad: {
      titulo: 'I si canvien els supòsits?',
      sub: (coste, rutas) => `Pla real recalculat · base ${coste}, ${rutas} rutes`,
      texto: (v, m) => `La base de dades no inclou flota ni tarifes, de manera que els costos són supòsits. Aquí es torna a planificar tot amb cada supòsit un ${v} més baix i més alt (la capacitat, un ${m}; el frescor mínim, deu punts) per veure quant depèn el resultat d’ells.`,
      bajo: 'Valor baix',
      alto: 'Valor alt',
      tipFrente: (e, s) => `${e} · ${s} respecte al pla base`,
      aria: (lista) => `Canvi del cost del pla real amb cada supòsit: ${lista}.`,
      ariaItem: (n, a, b) => `${n} ${a} i ${b}`,
      eje: 'Canvi del cost respecte al pla base',
      rutasN: (n) => ` · ${n} rutes`,
      sinCambio: (n, total, rutas) => `${n} dels ${total} supòsits mouen el cost però no el pla: continuen sortint ${rutas} rutes. `,
      cambian: (nombres, uno, detalle) => `${nombres} ${uno ? 'sí que canvia' : 'sí que canvien'} el pla: ${detalle}. `,
      detalle: (vb, rb, va, ra) => `${vb} → ${rb} rutes; ${va} → ${ra}`,
      precio: 'El preu del gasoil pesa més que qualsevol dels tres consums per separat: s’aplica a tots els litres, els del camió carregat, els del retorn en buit i els de l’equip de fred.',
      tabla: 'Sensibilitat del pla real als supòsits',
      cols: {
        supuesto: 'Supòsit', base: 'Base', valorBajo: 'Valor baix', costeBajo: 'Cost (baix)', rutasBajo: 'Rutes (baix)',
        valorAlto: 'Valor alt', costeAlto: 'Cost (alt)', rutasAlto: 'Rutes (alt)',
      },
    },
    estres: {
      partida: { rutia: 'Rutia', vecino: 'des del veí', directo: 'des de zero' },
      desde: {
        rutia: 'Des del pla de Rutia', vecino: 'Des del veí més proper', directo: 'Des de zero (un viatge per comanda)',
      },
      desdeOtro: (c) => `Des de ${c}`,
      planRutia: 'Pla de Rutia',
      desdeCero: 'Des de zero',
      desdeVecino: 'Des del veí',
      iteracion: (n) => `Iteració ${n}`,
      titulo: 'Prova d’estrès',
      sub: (n) => `LNS · ${n} iteracions des de tres plans`,
      texto: (n) => `Si hi hagués un pla clarament millor, una cerca llarga l’hauria de trobar. LNS desfà i refà el pla ${n} vegades partint de tres punts: sense planificar, del veí més proper i del mateix pla de Rutia.`,
      leyenda: (desde, ini, fin) => <>{desde}: {ini} → <strong>{fin}</strong></>,
      aria: (lista) => `Cost del pla a cada iteració de LNS. ${lista}.`,
      ariaItem: (c, i, f) => `Des de ${c}: de ${i} a ${f}`,
      empieza: (x, e) => `${x}: comença en ${e}`,
      eje: 'Iteració de LNS',
      nota: (items) => `LNS es queda per sobre de Rutia: ${items}.`,
      item: (p, de) => `un ${p} si parteix ${de}`,
      parteCero: 'de zero',
      parteVecino: 'del veí més proper',
      parteDe: (c) => `de ${c}`,
      sinMejora: 'Des del pla de Rutia no troba cap canvi que l’abarateixi: és en un òptim local robust.',
      mejora: (e) => `Des del pla de Rutia aconsegueix baixar ${e}.`,
      tabla: 'Prova d’estrès',
      cols: { partida: 'Punt de partida', inicial: 'Cost inicial', final: 'Cost final', frente: 'Davant de Rutia', rutas: 'Rutes al final' },
    },
    limites: {
      titulo: 'El que aquesta avaluació no demostra',
      l1: (palets, viajes, rutas) => `Rutia és un mètode heurístic: no garanteix el pla òptim. L’única cota segura és la de capacitat: amb ${palets} palets calen almenys ${viajes} viatges, i el pla en fa servir ${rutas}.`,
      l2: (total) => `Els escenaris són mostres de les mateixes ${total} comandes, de manera que no són del tot independents: el resultat val per a comandes semblants a aquestes.`,
      l3: 'Els costos són supòsits documentats. La sensibilitat mostra que el pla de Rutia gairebé no canvia amb ells, però els euros sí; la comparació entre mètodes s’ha fet amb els valors base.',
      l4: (p, signif, nemenyi) => `Davant de Clarke-Wright la millora és petita (${p})${signif
        ? (nemenyi ? ', però Nemenyi i Wilcoxon la confirmen.' : ': Wilcoxon la confirma, però Nemenyi no arriba a separar-los.')
        : ' i no és significativa.'}`,
      l5: 'La despesa de gasoil surt d’un model físic senzill, lineal amb la càrrega i amb l’equip de fred a part, amb valors típics d’un tràiler frigorífic. No està mesurada en aquesta flota: sense telemetria dels camions no es pot calibrar.',
      l6: 'El pla es calcula amb temps previstos; el trànsit, les incidències i les descàrregues incertes es mesuren a part amb 300 simulacions de Monte Carlo (Planificador → Risc del pla), no s’optimitzen dins del model.',
      generado: 'Generat', semilla: 'Llavor aleatòria', remuestreos: 'Remostrejos bootstrap', datos: 'Dades', codigo: 'Codi',
    },
  },
});
/** Un método tan lejos del resto (más de un 75 % de sobrecoste medio) se anota fuera de escala. */
const FUERA_DE_ESCALA = 0.75;

const signo = (ratio: number, digits = 1) =>
  ratio > 0.00005 ? `+${pct(ratio, digits)}` : ratio < -0.00005 ? `−${pct(-ratio, digits)}` : pct(0, digits);
const intervalo = ([bajo, alto]: [number, number], digits = 1) => `${num(bajo * 100, digits)}–${num(alto * 100, digits)} %`;
const milisegundos = (valor: number) => (valor >= 1000 ? `${num(valor / 1000, 1)} s` : `${num(valor, valor < 10 ? 1 : 0)} ms`);

function rango(desde: number, hasta: number, paso: number) {
  const valores: number[] = [];
  for (let i = 0; desde + i * paso <= hasta + paso * 1e-6; i++) valores.push(desde + i * paso);
  return valores;
}

/** El método más barato de un escenario. Ante un empate gana Rutia. */
function mejorDe(resultados: Record<ClaveMetodo, MedidaPlan>): ClaveMetodo {
  let mejor: ClaveMetodo = 'rutia';
  for (const clave of Object.keys(resultados) as ClaveMetodo[]) {
    if (resultados[clave].coste < resultados[mejor].coste - 0.005) mejor = clave;
  }
  return mejor;
}

/** Barra horizontal de `base` a `fin` con solo el extremo del dato redondeado. */
function barra(base: number, fin: number, y: number, alto: number, radio = 4) {
  const largo = Math.abs(fin - base);
  if (largo < 0.5) return '';
  const r = Math.min(radio, largo, alto / 2);
  const derecha = fin >= base;
  const giro = derecha ? 1 : 0;
  const recto = fin - (derecha ? r : -r);
  return `M${base},${y}H${recto}A${r},${r} 0 0 ${giro} ${fin},${y + r}V${y + alto - r}A${r},${r} 0 0 ${giro} ${recto},${y + alto}H${base}Z`;
}

/** Columna vertical desde la línea base `y0` hasta `y1`, redondeada arriba. */
export function columna(x: number, ancho: number, y0: number, y1: number, radio = 4) {
  const alto = y0 - y1;
  if (alto < 0.5 || ancho <= 0) return '';
  const r = Math.min(radio, alto, ancho / 2);
  return `M${x},${y0}V${y1 + r}A${r},${r} 0 0 1 ${x + r},${y1}H${x + ancho - r}A${r},${r} 0 0 1 ${x + ancho},${y1 + r}V${y0}Z`;
}

export function useAncho<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [ancho, setAncho] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const medir = () => setAncho(Math.floor(element.clientWidth));
    medir();
    const observer = new ResizeObserver(medir);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, ancho] as const;
}

export const puntero = (event: ReactPointerEvent<Element>) => {
  const box = event.currentTarget.getBoundingClientRect();
  return { x: event.clientX - box.left, y: event.clientY - box.top };
};

export type Tip = { x: number; y: number; contenido: ReactNode };

/** Ficha flotante del gráfico. Solo complementa: todos los datos están también en la tabla. */
export function ChartTip({ tip, ancho }: { tip: Tip | null; ancho: number }) {
  if (!tip) return null;
  const izquierda = tip.x > ancho * 0.55;
  const debajo = tip.y < 96;
  return (
    <div className="chart-tip" aria-hidden="true" style={{
      left: tip.x, top: tip.y,
      transform: `translate(${izquierda ? 'calc(-100% - 14px)' : '14px'}, ${debajo ? '14px' : 'calc(-100% - 12px)'})`,
    }}>
      {tip.contenido}
    </div>
  );
}

export function Datos({ children }: { children: ReactNode }) {
  const t = useTextos(T);
  return (
    <details className="chart-data">
      <summary><ChevronRight className="chart-data-icon" size={18} aria-hidden="true" />{t.verTabla}</summary>
      {children}
    </details>
  );
}

// ------------------------------------------------------------------ página
export function EvaluationPage() {
  const t = useTextos(T);
  const [intento, setIntento] = useState(0);
  const { carga, progreso } = useEvaluacion(intento);
  const titulo = (
    <PageTitle title={t.pagina.titulo}>
      {t.pagina.intro}
    </PageTitle>
  );
  if (carga.estado === 'error') return <>{titulo}<Failure error={carga.error} onRetry={() => setIntento((valor) => valor + 1)} /></>;
  if (carga.estado === 'cargando') {
    return <>
      {titulo}
      <section className="sheet eval-pending" aria-labelledby="calculando">
        <StripHead id="calculando" title={t.pagina.calculando} />
        <Loading label={progreso ? t.pagina.resuelto(progreso) : t.pagina.preparando} />
        <p className="sheet-text">{t.pagina.espera}</p>
      </section>
    </>;
  }
  return <>{titulo}<Informe datos={carga.datos} /></>;
}

function Informe({ datos }: { datos: Evaluacion }) {
  const metodo = useMemo(() => Object.fromEntries(datos.metodos.map((m) => [m.clave, m])) as Record<ClaveMetodo, MetodoEvaluado>, [datos]);
  const orden = useMemo(() => [...datos.metodos].sort((a, b) => a.rangoMedio - b.rangoMedio), [datos]);
  return (
    <div className="evaluation">
      <div className="planner-grid">
        <Veredicto datos={datos} metodo={metodo} />
        <Diseno datos={datos} />
      </div>
      <Escenarios datos={datos} orden={orden} />
      <div className="planner-grid">
        <Ranking datos={datos} orden={orden} />
        <Ahorros datos={datos} />
      </div>
      <Pruebas datos={datos} />
      <div className="planner-grid">
        <PlanReal datos={datos} />
        <Frescuras datos={datos} />
      </div>
      <Sensibilidad datos={datos} />
      <Estres datos={datos} />
      <LearningSection />
      <Limites datos={datos} />
    </div>
  );
}

// ------------------------------------------------------------------ veredicto
type Hallazgo = { tipo: 'ok' | 'info'; titulo: string; detalle: string; valor: string };

function Veredicto({ datos, metodo }: { datos: Evaluacion; metodo: Record<ClaveMetodo, MetodoEvaluado> }) {
  const t = useTextos(T);
  const CORTO = t.corto;
  const n = datos.diseno.instancias;
  const rutia = metodo.rutia;
  const frente = (clave: ClaveMetodo) => datos.pareadas.find((fila) => fila.contra === clave);
  const ganadores = new Map<ClaveMetodo, number>();
  for (const escenario of datos.instancias) {
    const mejor = mejorDe(escenario.resultados);
    if (mejor !== 'rutia') ganadores.set(mejor, (ganadores.get(mejor) ?? 0) + 1);
  }
  const otros = [...ganadores].map(([clave, veces]) => `${CORTO[clave]} (${veces})`).join(` ${t.y} `);
  const lento = metodo.lns && ganadores.has('lns') ? t.veredicto.lento(num(metodo.lns.msMedio / Math.max(rutia.msMedio, 0.1))) : '';
  const significativas = datos.pareadas.filter((fila) => fila.significativa).length;
  const peorP = Math.max(...datos.pareadas.map((fila) => fila.pHolm));
  const directo = frente('directo');
  const cw = frente('cw');
  const desdeRutia = datos.estres.curvas.find((curva) => curva.inicio === 'rutia');
  const mejora = desdeRutia ? desdeRutia.costeInicial - desdeRutia.costeFinal : 0;

  const hallazgos: Hallazgo[] = [{
    tipo: rutia.mejorEn >= n / 2 ? 'ok' : 'info',
    titulo: t.veredicto.masBarato(rutia.mejorEn, n),
    detalle: ganadores.size ? t.veredicto.ganaOtros(otros, lento) : t.veredicto.ninguno,
    valor: `${rutia.mejorEn}/${n}`,
  }, {
    tipo: significativas === datos.pareadas.length ? 'ok' : 'info',
    titulo: significativas === datos.pareadas.length
      ? t.veredicto.todos(datos.pareadas.length)
      : t.veredicto.algunos(significativas, datos.pareadas.length),
    detalle: t.veredicto.wilcoxon(pValor(peorP), num(datos.diseno.alfa, 2)),
    valor: `${significativas}/${datos.pareadas.length}`,
  }];
  if (directo) hallazgos.push({
    tipo: 'ok',
    titulo: t.veredicto.directo(pct(directo.ahorroMedio, 1)),
    detalle: t.veredicto.directoDetalle(intervalo(directo.ahorroIc), euros(directo.ahorroEurosMedio), datos.diseno.pedidos),
    valor: `−${pct(directo.ahorroMedio, 1)}`,
  });
  if (desdeRutia) hallazgos.push(mejora < 1 ? {
    tipo: 'ok',
    titulo: t.veredicto.nadie,
    detalle: t.veredicto.nadieDetalle(num(datos.estres.iteraciones)),
    valor: euros(0),
  } : {
    tipo: 'info',
    titulo: t.veredicto.lnsAbarata,
    detalle: t.veredicto.lnsDetalle(num(datos.estres.iteraciones), euros(mejora)),
    valor: `−${euros(mejora)}`,
  });
  if (cw) hallazgos.push({
    tipo: 'info',
    titulo: t.veredicto.cw,
    detalle: t.veredicto.cwDetalle(pct(cw.ahorroMedio, 1), euros(cw.ahorroEurosMedio), cw.victorias, n),
    valor: `−${pct(cw.ahorroMedio, 1)}`,
  });

  return (
    <section className="sheet" aria-labelledby="veredicto">
      <StripHead id="veredicto" title={t.veredicto.titulo}>
        <span>{t.veredicto.escenarios(n, datos.diseno.pedidos)}</span>
      </StripHead>
      <ul className="compliance findings">
        {hallazgos.map((hallazgo) => (
          <li key={hallazgo.titulo} data-cumple={hallazgo.tipo === 'ok' ? 'true' : 'info'}>
            <span className="compliance-mark" aria-hidden="true">
              {hallazgo.tipo === 'ok' ? <Check size={13} strokeWidth={3} /> : <Info size={14} strokeWidth={2.5} />}
            </span>
            <span className="compliance-rule"><strong>{hallazgo.titulo}</strong><small>{hallazgo.detalle}</small></span>
            <span className="compliance-value"><strong>{hallazgo.valor}</strong></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Diseno({ datos }: { datos: Evaluacion }) {
  const t = useTextos(T);
  const diseno = datos.diseno;
  const palets = datos.sensibilidad.parametros.find((parametro) => parametro.clave === 'palets_por_camion')?.base;
  return (
    <section className="sheet" aria-labelledby="diseno">
      <StripHead id="diseno" title={t.diseno.titulo}>
        <span>{t.diseno.semilla(diseno.semilla)}</span>
      </StripHead>
      <p className="sheet-text">{t.diseno.texto(diseno.pedidos, diseno.pedidosTotales, palets)}</p>
      <ul className="method-list">
        {datos.metodos.map((m) => (
          <li key={m.clave} data-clave={m.clave}>
            <p className="method-name"><strong>{m.nombre}</strong><span>{m.familia}</span></p>
            <p className="method-text">{m.descripcion}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ------------------------------------------------------------------ escenarios
function Escenarios({ datos, orden }: { datos: Evaluacion; orden: MetodoEvaluado[] }) {
  const t = useTextos(T);
  const CORTO = t.corto;
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [foco, setFoco] = useState<{ id: number; fila: number } | null>(null);
  const escenarios = useMemo(() => datos.instancias.map((escenario) => {
    const mejor = mejorDe(escenario.resultados);
    const base = escenario.resultados[mejor].coste;
    const exceso = {} as Record<ClaveMetodo, number>;
    for (const clave of Object.keys(escenario.resultados) as ClaveMetodo[]) exceso[clave] = Math.max(0, escenario.resultados[clave].coste / base - 1);
    return { id: escenario.id, resultados: escenario.resultados, mejor, base, exceso };
  }), [datos]);

  const dentro = orden.filter((m) => m.excesoMedio <= FUERA_DE_ESCALA);
  const maximo = Math.max(0.01, ...dentro.flatMap((m) => escenarios.map((escenario) => escenario.exceso[m.clave])));
  const xMax = Math.ceil(maximo * 20) / 20;
  const estrecho = ancho < 620;
  const etiquetaW = estrecho ? 0 : 172;
  const filaH = estrecho ? 66 : 52;
  const arriba = 4;
  const fondo = arriba + orden.length * filaH;
  const alto = fondo + 46;
  const x0 = etiquetaW + 12;
  const x1 = Math.max(x0 + 120, ancho - 14);
  const x = (valor: number) => x0 + (Math.min(valor, xMax) / xMax) * (x1 - x0);
  const cy = (fila: number) => arriba + fila * filaH + (estrecho ? 44 : filaH / 2);
  const salto = (id: number) => ((((id * 37) % 13) - 6) / 6) * (estrecho ? 8 : 10);
  const paso = (x1 - x0) / (xMax / 0.05) < 48 ? 0.1 : 0.05;
  const marcas = rango(0, xMax, paso);

  const mover = (event: ReactPointerEvent<SVGSVGElement>) => {
    const p = puntero(event);
    const fila = Math.floor((p.y - arriba) / filaH);
    const m = orden[fila];
    if (!m || m.excesoMedio > FUERA_DE_ESCALA) { setFoco(null); return; }
    let cercano: number | null = null;
    let distancia = 18;
    for (const escenario of escenarios) {
      const d = Math.hypot(x(escenario.exceso[m.clave]) - p.x, cy(fila) + salto(escenario.id) - p.y);
      if (d < distancia) { distancia = d; cercano = escenario.id; }
    }
    setFoco(cercano === null ? null : { id: cercano, fila });
  };

  let tip: Tip | null = null;
  const enFoco = foco ? escenarios.find((escenario) => escenario.id === foco.id) : undefined;
  if (foco && enFoco) {
    const m = orden[foco.fila];
    const r = enFoco.resultados[m.clave];
    const exceso = enFoco.exceso[m.clave];
    tip = {
      x: x(exceso), y: cy(foco.fila) + salto(enFoco.id),
      contenido: <>
        <strong>{t.escenarios.tip(enFoco.id, CORTO[m.clave])}</strong>
        <span>{euros(r.coste)} · {enFoco.mejor === m.clave ? t.escenarios.masBarato : t.escenarios.sobreMejor(signo(exceso))}</span>
        <span>{contar(r.rutas, t.n.ruta, t.n.rutas)} · {km(r.km)}</span>
        {enFoco.mejor !== m.clave && <span>{t.escenarios.mejor(CORTO[enFoco.mejor], euros(enFoco.base))}</span>}
      </>,
    };
  }

  return (
    <section className="sheet" aria-labelledby="escenarios">
      <StripHead id="escenarios" title={t.escenarios.titulo}>
        <span>{t.escenarios.sub}</span>
      </StripHead>
      <p className="sheet-text">{t.escenarios.texto}</p>
      <ul className="chart-legend" aria-hidden="true">
        <li><span className="key key--dot" />{t.escenarios.leyUno}</li>
        <li><span className="key key--band" />{t.escenarios.leyBanda}</li>
        <li><span className="key key--tick" />{t.escenarios.leyMedia}</li>
      </ul>
      <figure className="chart-figure">
        <div ref={ref} className="chart" style={{ minBlockSize: alto }}>
          {ancho > 0 && (
            <svg width={ancho} height={alto} role="img"
              aria-label={t.escenarios.aria(escenarios.length)}
              onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setFoco(null)}>
              <g className="grid">
                {marcas.map((valor) => <line key={valor} x1={x(valor)} x2={x(valor)} y1={arriba} y2={fondo} />)}
              </g>
              <g className="axis">
                {marcas.map((valor) => <text key={valor} x={x(valor)} y={fondo + 18} textAnchor="middle">{num(valor * 100)} %</text>)}
                <text className="axis-title" x={(x0 + x1) / 2} y={fondo + 38} textAnchor="middle">{t.escenarios.eje}</text>
              </g>
              {orden.map((m, fila) => {
                const c = cy(fila);
                const acento = m.clave === 'rutia';
                const etiquetaY = estrecho ? arriba + fila * filaH + 16 : c - 3;
                const fuera = m.excesoMedio > FUERA_DE_ESCALA;
                const valores = escenarios.map((escenario) => escenario.exceso[m.clave]);
                return (
                  <g key={m.clave}>
                    <text className={`row-label${acento ? ' row-label--accent' : ''}`} x={estrecho ? x0 : 0} y={etiquetaY}>{CORTO[m.clave]}</text>
                    <text className="row-note" x={estrecho ? x1 : 0} y={estrecho ? etiquetaY : c + 14} textAnchor={estrecho ? 'end' : 'start'}>
                      {t.escenarios.media(signo(m.excesoMedio))}
                    </text>
                    {fuera ? (
                      <g className="off-scale">
                        <path d={`M${x1 - 8},${c - 6}l6,6l-6,6`} />
                        <text x={x1 - 16} y={c + 4} textAnchor="end">
                          {t.escenarios.fuera(signo(Math.min(...valores), 0), signo(Math.max(...valores), 0))}
                        </text>
                      </g>
                    ) : (
                      <rect className={`ci-band${acento ? ' ci-band--accent' : ''}`} x={x(m.excesoIc[0]) - 7} y={c - 13}
                        width={Math.max(14, x(m.excesoIc[1]) - x(m.excesoIc[0]) + 14)} height={26} rx={13} />
                    )}
                  </g>
                );
              })}
              {enFoco && (
                <polyline className="scenario-thread"
                  points={orden.map((m, fila) => (m.excesoMedio > FUERA_DE_ESCALA ? null : `${x(enFoco.exceso[m.clave])},${cy(fila) + salto(enFoco.id)}`))
                    .filter(Boolean).join(' ')} />
              )}
              <g>
                {orden.map((m, fila) => (m.excesoMedio > FUERA_DE_ESCALA ? null : escenarios.map((escenario) => (
                  <circle key={`${m.clave}-${escenario.id}`}
                    className={`dot${m.clave === 'rutia' ? ' dot--accent' : ''}${foco && foco.id !== escenario.id ? ' dot--dim' : ''}`}
                    cx={x(escenario.exceso[m.clave])} cy={cy(fila) + salto(escenario.id)} r={4.5} />
                ))))}
              </g>
              <g>
                {orden.map((m, fila) => (m.excesoMedio > FUERA_DE_ESCALA ? null : (
                  <g key={m.clave} className={`mean-tick${m.clave === 'rutia' ? ' mean-tick--accent' : ''}`}>
                    <line className="mean-tick-halo" x1={x(m.excesoMedio)} x2={x(m.excesoMedio)} y1={cy(fila) - 15} y2={cy(fila) + 15} />
                    <line x1={x(m.excesoMedio)} x2={x(m.excesoMedio)} y1={cy(fila) - 15} y2={cy(fila) + 15} />
                  </g>
                )))}
              </g>
              {enFoco && (
                <g>
                  {orden.map((m, fila) => (m.excesoMedio > FUERA_DE_ESCALA ? null : (
                    <circle key={m.clave} className={`dot dot--focus${m.clave === 'rutia' ? ' dot--accent' : ''}`}
                      cx={x(enFoco.exceso[m.clave])} cy={cy(fila) + salto(enFoco.id)} r={foco?.fila === fila ? 7 : 5.5} />
                  )))}
                </g>
              )}
            </svg>
          )}
          <ChartTip tip={tip} ancho={ancho} />
        </div>
      </figure>
      <Datos>
        <DataTable label={t.escenarios.tabla} columns={[
          { label: t.escenarios.cols.metodo }, { label: t.escenarios.cols.puesto, numeric: true }, { label: t.escenarios.cols.masBaratoEn, numeric: true },
          { label: t.escenarios.cols.sobrecoste, numeric: true }, { label: t.ic, numeric: true }, { label: t.escenarios.cols.coste, numeric: true },
          { label: t.escenarios.cols.rutas, numeric: true }, { label: t.escenarios.cols.km, numeric: true }, { label: t.escenarios.cols.carga, numeric: true }, { label: t.escenarios.cols.calculo, numeric: true },
        ]} rows={orden.map((m) => ({
          id: m.clave,
          cells: [m.nombre, num(m.rangoMedio, 2), t.escenarios.mejorEn(m.mejorEn, escenarios.length), signo(m.excesoMedio), intervalo(m.excesoIc),
            euros(m.costeMedio), num(m.rutasMedias, 1), km(m.kmMedio), pct(m.ocupacionMedia, 1), milisegundos(m.msMedio)],
        }))} />
      </Datos>
    </section>
  );
}

// ------------------------------------------------------------------ Friedman y Nemenyi
/** Grupos de métodos a menos de la diferencia crítica entre sí (índices sobre la lista ordenada). */
function grupos(rangos: number[], cd: number) {
  const salida: [number, number][] = [];
  for (let i = 0; i < rangos.length; i++) {
    let j = i;
    while (j + 1 < rangos.length && rangos[j + 1] - rangos[i] < cd) j++;
    if (j > i && !salida.some(([a, b]) => a <= i && b >= j)) salida.push([i, j]);
  }
  return salida;
}

function Ranking({ datos, orden }: { datos: Evaluacion; orden: MetodoEvaluado[] }) {
  const t = useTextos(T);
  const CORTO = t.corto;
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const { cd, k, estadistico, gl, p } = datos.friedman;
  const unidos = useMemo(() => grupos(orden.map((m) => m.rangoMedio), cd), [orden, cd]);
  const x0 = 16;
  const x1 = Math.max(x0 + 160, ancho - 16);
  const x = (puesto: number) => x0 + ((puesto - 1) / (k - 1)) * (x1 - x0);
  const ejeY = 66;
  const grupoY = (indice: number) => ejeY + 16 + indice * 9;
  const primera = grupoY(unidos.length) + 24;
  // Cada etiqueta va centrada bajo su punto; si choca con otra baja a la fila siguiente.
  const ocupadas: [number, number][][] = [];
  const etiquetas = orden.map((m) => {
    const w = `${CORTO[m.clave]} · ${num(m.rangoMedio, 2)}`.length * 7.1 + 6;
    const centro = Math.min(Math.max(x(m.rangoMedio), w / 2), ancho - w / 2);
    let fila = 0;
    while ((ocupadas[fila] ??= []).some(([a, b]) => centro - w / 2 < b + 12 && centro + w / 2 > a - 12)) fila++;
    ocupadas[fila].push([centro - w / 2, centro + w / 2]);
    return { m, centro, fila };
  });
  const filas = Math.max(1, ...etiquetas.map((etiqueta) => etiqueta.fila + 1));
  const alto = primera + (filas - 1) * 26 + 10;
  const rutia = orden.findIndex((m) => m.clave === 'rutia');
  const companeros = unidos.filter(([a, b]) => a <= rutia && b >= rutia)
    .flatMap(([a, b]) => orden.slice(a, b + 1)).filter((m) => m.clave !== 'rutia');

  return (
    <section className="sheet" aria-labelledby="ranking">
      <StripHead id="ranking" title={t.ranking.titulo}>
        <span>χ²({gl}) = {num(estadistico, 1)} · p = {pValor(p)}</span>
      </StripHead>
      <figure className="chart-figure">
        <div ref={ref} className="chart" style={{ minBlockSize: alto }}>
          {ancho > 0 && (
            <svg width={ancho} height={alto} role="img"
              aria-label={t.ranking.aria(orden.map((m) => `${CORTO[m.clave]} ${num(m.rangoMedio, 2)}`).join(', '), num(cd, 2))}>
              <g className="cd-scale">
                <line x1={x(1)} x2={x(1 + cd)} y1={16} y2={16} />
                <line x1={x(1)} x2={x(1)} y1={11} y2={21} />
                <line x1={x(1 + cd)} x2={x(1 + cd)} y1={11} y2={21} />
                <text className="halo" x={x(1 + cd) + 8} y={20}>{t.ranking.cd(num(cd, 2))}</text>
              </g>
              <line className="rank-axis" x1={x0} x2={x1} y1={ejeY} y2={ejeY} />
              {rango(1, k, 1).map((puesto) => (
                <g key={puesto} className="rank-tick">
                  <line x1={x(puesto)} x2={x(puesto)} y1={ejeY - 5} y2={ejeY} />
                  <text x={x(puesto)} y={ejeY - 11} textAnchor="middle">{puesto}</text>
                </g>
              ))}
              <text className="axis-title" x={x0} y={ejeY - 30}>{t.ranking.eje}</text>
              {etiquetas.map(({ m, fila }) => (
                <line key={m.clave} className="leader" x1={x(m.rangoMedio)} x2={x(m.rangoMedio)} y1={ejeY} y2={primera + fila * 26 - 14} />
              ))}
              {unidos.map(([a, b]) => (
                <line key={`${a}-${b}`} className="clique" x1={x(orden[a].rangoMedio) - 5} x2={x(orden[b].rangoMedio) + 5}
                  y1={grupoY(unidos.findIndex(([c, d]) => c === a && d === b))} y2={grupoY(unidos.findIndex(([c, d]) => c === a && d === b))} />
              ))}
              {orden.map((m) => (
                <circle key={m.clave} className={`rank-dot${m.clave === 'rutia' ? ' rank-dot--accent' : ''}`} cx={x(m.rangoMedio)} cy={ejeY} r={5.5} />
              ))}
              {etiquetas.map(({ m, centro, fila }) => (
                <text key={m.clave} className="halo row-label" x={centro} y={primera + fila * 26} textAnchor="middle">
                  <tspan className={m.clave === 'rutia' ? 'row-label--accent' : undefined}>{CORTO[m.clave]}</tspan>
                  <tspan className="row-note"> · {num(m.rangoMedio, 2)}</tspan>
                </text>
              ))}
            </svg>
          )}
        </div>
      </figure>
      <p className="ledger-note">
        {t.ranking.nota(k, pValor(p), num(cd, 2))}
        {companeros.length > 0 && t.ranking.companeros(companeros.map((m) => CORTO[m.clave]).join(` ${t.y} `), k)}
      </p>
    </section>
  );
}

// ------------------------------------------------------------------ ahorro de Rutia (forest plot)
function Ahorros({ datos }: { datos: Evaluacion }) {
  const t = useTextos(T);
  const CORTO = t.corto;
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [foco, setFoco] = useState<number | null>(null);
  const filas = useMemo(() => [...datos.pareadas].sort((a, b) => a.ahorroMedio - b.ahorroMedio), [datos]);
  const n = datos.diseno.instancias;
  const estrecho = ancho < 500;
  const etiquetaW = estrecho ? 0 : 132;
  const valorW = 76;
  const filaH = estrecho ? 52 : 50;
  const arriba = 4;
  const fondo = arriba + filas.length * filaH;
  const alto = fondo + 46;
  const x0 = etiquetaW + 12;
  const x1 = Math.max(x0 + 100, ancho - valorW - 12);
  const minimo = Math.max(1e-4, Math.min(...filas.map((fila) => fila.ahorroIc[0])) * 0.7);
  const maximo = Math.min(1, Math.max(...filas.map((fila) => fila.ahorroIc[1])) * 1.35);
  const log = (valor: number) => Math.log10(Math.min(Math.max(valor, minimo), maximo));
  const x = (valor: number) => x0 + ((log(valor) - log(minimo)) / (log(maximo) - log(minimo))) * (x1 - x0);
  const candidatas = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1].filter((valor) => valor >= minimo && valor <= maximo);
  const marcas = (x1 - x0) / Math.max(1, candidatas.length) < 42 ? candidatas.filter((_, indice) => indice % 2 === 0) : candidatas;
  const cy = (fila: number) => arriba + fila * filaH + (estrecho ? 34 : filaH / 2);

  const mover = (event: ReactPointerEvent<SVGSVGElement>) => {
    const fila = Math.floor((puntero(event).y - arriba) / filaH);
    setFoco(fila >= 0 && fila < filas.length ? fila : null);
  };
  const elegida = foco === null ? undefined : filas[foco];
  const tip: Tip | null = elegida && foco !== null ? {
    x: x(elegida.ahorroMedio), y: cy(foco),
    contenido: <>
      <strong>{t.ahorros.tipTitulo(CORTO[elegida.contra])}</strong>
      <span>{t.ahorros.tipMasBarato(pct(elegida.ahorroMedio, 1), intervalo(elegida.ahorroIc))}</span>
      <span>{t.ahorros.tipMenos(euros(elegida.ahorroEurosMedio))}</span>
      <span>{t.ahorros.tipRes(elegida.victorias, elegida.empates, elegida.derrotas)}</span>
      <span>{t.ahorros.tipHolm(pValor(elegida.pHolm))}</span>
    </>,
  } : null;

  return (
    <section className="sheet" aria-labelledby="ahorros">
      <StripHead id="ahorros" title={t.ahorros.titulo}>
        <span>{t.ahorros.sub}</span>
      </StripHead>
      <figure className="chart-figure">
        <div ref={ref} className="chart" style={{ minBlockSize: alto }}>
          {ancho > 0 && (
            <svg width={ancho} height={alto} role="img"
              aria-label={t.ahorros.aria(filas.map((fila) => t.ahorros.ariaItem(pct(fila.ahorroMedio, 1), CORTO[fila.contra])).join(', '))}
              onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setFoco(null)}>
              <g className="grid">
                {marcas.map((valor) => <line key={valor} x1={x(valor)} x2={x(valor)} y1={arriba} y2={fondo} />)}
              </g>
              <g className="axis">
                {marcas.map((valor) => (
                  <text key={valor} x={x(valor)} y={fondo + 18} textAnchor="middle">{num(valor * 100, valor < 0.01 ? 1 : 0)} %</text>
                ))}
                <text className="axis-title" x={(x0 + x1) / 2} y={fondo + 38} textAnchor="middle">{t.ahorros.eje}</text>
              </g>
              {filas.map((fila, indice) => {
                const c = cy(indice);
                const etiquetaY = estrecho ? arriba + indice * filaH + 16 : c + 5;
                return (
                  <g key={fila.contra} className={foco !== null && foco !== indice ? 'row--dim' : undefined}>
                    <text className="row-label" x={estrecho ? x0 : 0} y={etiquetaY}>{CORTO[fila.contra]}</text>
                    <rect className="ci-capsule" x={x(fila.ahorroIc[0]) - 4} y={c - 4}
                      width={Math.max(8, x(fila.ahorroIc[1]) - x(fila.ahorroIc[0]) + 8)} height={8} rx={4} />
                    <circle className="ci-dot" cx={x(fila.ahorroMedio)} cy={c} r={foco === indice ? 7 : 5.5} />
                    <text className="value" x={ancho} y={estrecho ? etiquetaY : c - 2} textAnchor="end">{pct(fila.ahorroMedio, 1)}</text>
                    {!estrecho && <text className="row-note" x={ancho} y={c + 14} textAnchor="end">{t.ahorros.gana(fila.victorias, n)}</text>}
                  </g>
                );
              })}
            </svg>
          )}
          <ChartTip tip={tip} ancho={ancho} />
        </div>
      </figure>
      <p className="ledger-note">{t.ahorros.nota}</p>
    </section>
  );
}

// ------------------------------------------------------------------ pruebas
function Pruebas({ datos }: { datos: Evaluacion }) {
  const t = useTextos(T);
  const CORTO = t.corto;
  const n = datos.diseno.instancias;
  const filas = [...datos.pareadas].sort((a, b) => a.ahorroMedio - b.ahorroMedio);
  const noNormales = filas.filter((fila) => fila.shapiroP < datos.diseno.alfa);
  return (
    <section className="sheet" aria-labelledby="pruebas">
      <StripHead id="pruebas" title={t.pruebas.titulo}>
        <span>{t.pruebas.sub(num(datos.diseno.alfa, 2), n)}</span>
      </StripHead>
      <DataTable label={t.pruebas.tabla} columns={[
        { label: t.pruebas.cols.frente }, { label: t.pruebas.cols.ahorro, numeric: true }, { label: t.ic, numeric: true },
        { label: t.pruebas.cols.euros, numeric: true }, { label: t.pruebas.cols.gpp, numeric: true }, { label: 'W', numeric: true },
        { label: 'p', numeric: true }, { label: t.pruebas.cols.holm, numeric: true }, { label: t.pruebas.cols.efecto, numeric: true },
        { label: 'Shapiro-Wilk p', numeric: true }, { label: t.pruebas.cols.resultado },
      ]} rows={filas.map((fila) => ({
        id: fila.contra,
        cells: [
          datos.metodos.find((m) => m.clave === fila.contra)?.nombre ?? CORTO[fila.contra],
          pct(fila.ahorroMedio, 2), intervalo(fila.ahorroIc, 2), euros(fila.ahorroEurosMedio),
          `${fila.victorias} · ${fila.empates} · ${fila.derrotas}`, num(fila.w, 0), pValor(fila.p), pValor(fila.pHolm),
          num(fila.r, 2), pValor(fila.shapiroP),
          <Status key="estado" label={fila.significativa ? t.pruebas.signif : t.pruebas.noSignif} tone={fila.significativa ? 'green' : 'neutral'} />,
        ],
      }))} />
      <p className="ledger-note">
        {noNormales.length > 0
          ? t.pruebas.noNormales(contar(noNormales.length, t.n.comparacion, t.n.comparaciones), noNormales.map((fila) => CORTO[fila.contra]).join(', '), num(datos.diseno.alfa, 2))
          : t.pruebas.normales}
        {' '}{t.pruebas.minimo(n)}
      </p>
      <h3 className="sheet-subhead">{t.pruebas.leer}</h3>
      <dl className="glossary">
        <div><dt>{t.pruebas.glosario.friedman.t}</dt><dd>{t.pruebas.glosario.friedman.d}</dd></div>
        <div><dt>{t.pruebas.glosario.nemenyi.t}</dt><dd>{t.pruebas.glosario.nemenyi.d}</dd></div>
        <div><dt>{t.pruebas.glosario.wilcoxon.t}</dt><dd>{t.pruebas.glosario.wilcoxon.d}</dd></div>
        <div><dt>{t.pruebas.glosario.holm.t}</dt><dd>{t.pruebas.glosario.holm.d}</dd></div>
        <div><dt>{t.pruebas.glosario.bootstrap.t}</dt><dd>{t.pruebas.glosario.bootstrap.d(num(datos.diseno.remuestreos))}</dd></div>
        <div><dt>{t.pruebas.glosario.efecto.t}</dt><dd>{t.pruebas.glosario.efecto.d}</dd></div>
      </dl>
    </section>
  );
}

// ------------------------------------------------------------------ plan real
function PlanReal({ datos }: { datos: Evaluacion }) {
  const t = useTextos(T);
  const CORTO = t.corto;
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [foco, setFoco] = useState<number | null>(null);
  const filas = useMemo(() => (Object.entries(datos.planReal.metodos) as [ClaveMetodo, MedidaPlan][])
    .sort((a, b) => a[1].coste - b[1].coste), [datos]);
  const estrecho = ancho < 500;
  const etiquetaW = estrecho ? 0 : 136;
  const filaH = estrecho ? 52 : 40;
  const barraH = 16;
  const arriba = 2;
  const alto = arriba + filas.length * filaH + 4;
  const x0 = etiquetaW + 8;
  const x1 = Math.max(x0 + 80, ancho - 154);
  const maximo = Math.max(...filas.map(([, medida]) => medida.coste));
  const x = (valor: number) => x0 + (valor / maximo) * (x1 - x0);
  const barraY = (fila: number) => arriba + fila * filaH + (estrecho ? 26 : (filaH - barraH) / 2);
  const rutia = datos.planReal.metodos.rutia;
  const capacidad = datos.sensibilidad.parametros.find((parametro) => parametro.clave === 'palets_por_camion')?.base;
  const menosCamiones = filas.find(([clave, medida]) => clave !== 'rutia' && medida.rutas < rutia.rutas && medida.coste > rutia.coste);

  const mover = (event: ReactPointerEvent<SVGSVGElement>) => {
    const fila = Math.floor((puntero(event).y - arriba) / filaH);
    setFoco(fila >= 0 && fila < filas.length ? fila : null);
  };
  const elegida = foco === null ? undefined : filas[foco];
  const tip: Tip | null = elegida && foco !== null ? {
    x: Math.min(x(elegida[1].coste), x1), y: barraY(foco) + barraH / 2,
    contenido: <>
      <strong>{CORTO[elegida[0]]}</strong>
      <span>{euros(elegida[1].coste)} · {contar(elegida[1].rutas, t.n.ruta, t.n.rutas)} · {km(elegida[1].km)}</span>
      <span>{t.plan.tipCarga(pct(elegida[1].ocupacion, 1), contar(elegida[1].noches, t.n.noche, t.n.noches))}</span>
      <span>{t.plan.tipCalc(milisegundos(elegida[1].ms))}</span>
    </>,
  } : null;

  return (
    <section className="sheet" aria-labelledby="plan-real">
      <StripHead id="plan-real" title={t.plan.titulo}>
        <span>{t.plan.sub(datos.diseno.pedidosTotales, num(datos.planReal.palets))}</span>
      </StripHead>
      <figure className="chart-figure">
        <div ref={ref} className="chart" style={{ minBlockSize: alto }}>
          {ancho > 0 && (
            <svg width={ancho} height={alto} role="img"
              aria-label={t.plan.aria(filas.map(([clave, medida]) => `${CORTO[clave]} ${euros(medida.coste)}`).join(', '))}
              onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setFoco(null)}>
              <line className="baseline" x1={x0} x2={x0} y1={arriba} y2={alto - 4} />
              {filas.map(([clave, medida], fila) => {
                const y = barraY(fila);
                return (
                  <g key={clave} className={foco !== null && foco !== fila ? 'row--dim' : undefined}>
                    <text className={`row-label${clave === 'rutia' ? ' row-label--accent' : ''}`} x={estrecho ? x0 : 0}
                      y={estrecho ? arriba + fila * filaH + 16 : y + 12}>{CORTO[clave]}</text>
                    <path className={`bar${clave === 'rutia' ? ' bar--accent' : ''}`} d={barra(x0, x(medida.coste), y, barraH)} />
                    <text x={x(medida.coste) + 8} y={y + 12}>
                      <tspan className="value">{euros(medida.coste)}</tspan>
                      <tspan> · {contar(medida.rutas, t.n.ruta, t.n.rutas)}</tspan>
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
          <ChartTip tip={tip} ancho={ancho} />
        </div>
      </figure>
      <p className="ledger-note">
        {capacidad ? t.plan.capacidad(capacidad, datos.planReal.viajesMinimos, rutia.rutas) : ''}
        {menosCamiones
          ? t.plan.menos(CORTO[menosCamiones[0]], menosCamiones[1].rutas, km(menosCamiones[1].km - rutia.km), euros(menosCamiones[1].coste - rutia.coste))
          : t.plan.ninguno}
      </p>
      <Datos>
        <DataTable label={t.plan.tabla} columns={[
          { label: t.plan.cols.metodo }, { label: t.plan.cols.coste, numeric: true }, { label: t.plan.cols.rutas, numeric: true }, { label: t.plan.cols.km, numeric: true },
          { label: t.plan.cols.vacio, numeric: true }, { label: t.plan.cols.carga, numeric: true }, { label: t.plan.cols.noches, numeric: true },
          { label: t.plan.cols.frescura, numeric: true }, { label: t.plan.cols.calculo, numeric: true },
        ]} rows={filas.map(([clave, medida]) => ({
          id: clave,
          cells: [CORTO[clave], euros(medida.coste), num(medida.rutas), km(medida.km), km(medida.kmVacio), pct(medida.ocupacion, 1),
            num(medida.noches), pct(medida.frescuraMedia, 1), milisegundos(medida.ms)],
        }))} />
      </Datos>
    </section>
  );
}

// ------------------------------------------------------------------ frescura en destino
function Frescuras({ datos }: { datos: Evaluacion }) {
  const t = useTextos(T);
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [foco, setFoco] = useState<number | null>(null);
  const valores = datos.planReal.frescuras;
  const umbral = datos.planReal.frescuraMinima;
  const desde = Math.min(0.6, Math.floor(umbral * 10) / 10);
  const paso = 0.02;
  const cajas = useMemo(() => rango(desde, 1 - paso / 2, paso).map((inicio) => ({
    inicio, fin: inicio + paso,
    cuenta: valores.filter((valor) => valor >= inicio - 1e-9 && (valor < inicio + paso - 1e-9 || (inicio + paso >= 1 - 1e-9 && valor <= 1))).length,
  })), [valores, desde]);
  const mayor = Math.max(1, ...cajas.map((caja) => caja.cuenta));
  const yMax = Math.ceil(mayor / 5) * 5;
  const izquierda = 34;
  const arriba = 26;
  const fondo = 196;
  const alto = fondo + 46;
  const x0 = izquierda;
  const x1 = Math.max(x0 + 120, ancho - 8);
  const x = (valor: number) => x0 + ((valor - desde) / (1 - desde)) * (x1 - x0);
  const y = (cuenta: number) => fondo - (cuenta / yMax) * (fondo - arriba);
  const marcasY = rango(0, yMax, yMax <= 10 ? 2 : yMax <= 30 ? 5 : 10);
  const marcasX = rango(desde, 1, 0.1);
  const bajo = valores.filter((valor) => valor < umbral - 1e-6).length;
  const mediana = valores.length ? valores[Math.floor(valores.length / 2)] : 0;

  const mover = (event: ReactPointerEvent<SVGSVGElement>) => {
    const p = puntero(event);
    const indice = Math.floor(((p.x - x0) / (x1 - x0)) * cajas.length);
    setFoco(indice >= 0 && indice < cajas.length && cajas[indice].cuenta > 0 ? indice : null);
  };
  const elegida = foco === null ? undefined : cajas[foco];
  const tip: Tip | null = elegida ? {
    x: x(elegida.inicio + paso / 2), y: y(elegida.cuenta),
    contenido: <>
      <strong>{contar(elegida.cuenta, t.n.entrega, t.n.entregas)}</strong>
      <span>{t.frescura.tipSpan(pct(elegida.inicio), pct(elegida.fin))}</span>
    </>,
  } : null;

  return (
    <section className="sheet" aria-labelledby="frescura">
      <StripHead id="frescura" title={t.frescura.titulo}>
        <span>{t.frescura.sub(contar(valores.length, t.n.entrega, t.n.entregas))}</span>
      </StripHead>
      <figure className="chart-figure">
        <div ref={ref} className="chart" style={{ minBlockSize: alto }}>
          {ancho > 0 && (
            <svg width={ancho} height={alto} role="img"
              aria-label={t.frescura.aria(pct(valores[0] ?? 0, 1), pct(mediana, 1), pct(umbral, 1))}
              onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setFoco(null)}>
              <g className="grid">
                {marcasY.map((valor) => <line key={valor} x1={x0} x2={x1} y1={y(valor)} y2={y(valor)} />)}
              </g>
              <g className="axis">
                {marcasY.map((valor) => <text key={valor} x={x0 - 8} y={y(valor) + 4} textAnchor="end">{valor}</text>)}
                {marcasX.map((valor) => <text key={valor} x={x(valor)} y={fondo + 18} textAnchor="middle">{num(valor * 100)} %</text>)}
                <text className="axis-title" x={(x0 + x1) / 2} y={fondo + 38} textAnchor="middle">{t.frescura.eje}</text>
              </g>
              {cajas.map((caja, indice) => (
                <path key={caja.inicio} className={`column${foco === indice ? ' column--focus' : ''}`}
                  d={columna(x(caja.inicio) + 1, x(caja.fin) - x(caja.inicio) - 2, fondo, y(caja.cuenta))} />
              ))}
              <line className="baseline" x1={x0} x2={x1} y1={fondo} y2={fondo} />
              <g className="threshold">
                <line x1={x(umbral)} x2={x(umbral)} y1={arriba - 14} y2={fondo} />
                <text className="halo" x={x(umbral) + 6} y={arriba - 6}>{t.frescura.umbral(pct(umbral, 1))}</text>
              </g>
            </svg>
          )}
          <ChartTip tip={tip} ancho={ancho} />
        </div>
      </figure>
      <p className="ledger-note">
        {t.frescura.nota(pct(valores[0] ?? 0, 1), pct(mediana, 1))}
        {bajo === 0 ? t.frescura.ningunaBaja : t.frescura.bajan(contar(bajo, t.n.entregaBaja, t.n.entregasBajan))}
      </p>
    </section>
  );
}

// ------------------------------------------------------------------ sensibilidad
function valorSupuesto(valor: number, unidad: string) {
  if (unidad === '%') return pct(valor, 0);
  if (unidad === '€') return euros(valor);
  const digitos = Number.isInteger(valor) ? 0 : Number.isInteger(Math.round(valor * 1e6) / 1e5) ? 1 : 2;
  return `${num(valor, digitos)} ${unidad}`;
}

/** «25,6 / 38,4 L/100 km»: la unidad una sola vez, salvo € y %, que van pegados a cada cifra. */
function parSupuesto(bajo: number, alto: number, unidad: string) {
  if (unidad === '%' || unidad === '€') return `${valorSupuesto(bajo, unidad)} / ${valorSupuesto(alto, unidad)}`;
  const solo = (valor: number) => valorSupuesto(valor, unidad).replace(` ${unidad}`, '');
  return `${solo(bajo)} / ${solo(alto)} ${unidad}`;
}

function Sensibilidad({ datos }: { datos: Evaluacion }) {
  const t = useTextos(T);
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [foco, setFoco] = useState<{ fila: number; caso: 'bajo' | 'alto' } | null>(null);
  const base = datos.sensibilidad.base;
  const filas = useMemo(() => datos.sensibilidad.parametros.map((parametro) => ({
    ...parametro,
    dBajo: parametro.bajo.coste / base.coste - 1,
    dAlto: parametro.alto.coste / base.coste - 1,
  })).sort((a, b) => Math.max(Math.abs(b.dBajo), Math.abs(b.dAlto)) - Math.max(Math.abs(a.dBajo), Math.abs(a.dAlto))), [datos, base.coste]);
  const estrecho = ancho < 640;
  const etiquetaW = estrecho ? 0 : 200;
  const filaH = estrecho ? 70 : 52;
  const barraH = 11;
  const arriba = 4;
  const fondo = arriba + filas.length * filaH;
  const alto = fondo + 46;
  const x0 = etiquetaW + 8;
  const x1 = Math.max(x0 + 160, ancho - 4);
  const centro = (x0 + x1) / 2;
  const mayor = Math.max(0.01, ...filas.flatMap((fila) => [Math.abs(fila.dBajo), Math.abs(fila.dAlto)]));
  const dominio = Math.ceil(mayor * 20) / 20;
  const mitad = Math.max(40, (x1 - x0) / 2 - (estrecho ? 70 : 104));
  const x = (delta: number) => centro + (delta / dominio) * mitad;
  const pasoX = [0.05, 0.1, 0.2, 0.25, 0.5].find((paso) => (paso / dominio) * mitad >= 46) ?? dominio;
  const positivas = rango(pasoX, dominio, pasoX);
  const marcas = [...positivas.map((valor) => -valor).reverse(), 0, ...positivas];
  const barraY = (fila: number, caso: 'bajo' | 'alto') => arriba + fila * filaH + (estrecho ? 30 : (filaH - 2 * barraH - 3) / 2) + (caso === 'alto' ? barraH + 3 : 0);
  const sinCambio = filas.filter((fila) => fila.bajo.rutas === base.rutas && fila.alto.rutas === base.rutas);
  const cambian = filas.filter((fila) => fila.bajo.rutas !== base.rutas || fila.alto.rutas !== base.rutas);
  const gasoleo = filas.find((fila) => fila.clave === 'precio_gasoleo');
  const consumos = filas.filter((fila) => ['consumo_lleno_l_100km', 'consumo_vacio_l_100km', 'frio_l_h'].includes(fila.clave));
  const efecto = (fila: { alto: { coste: number } }) => Math.abs(fila.alto.coste - base.coste);
  const precioDomina = gasoleo !== undefined && consumos.length === 3 && consumos.every((fila) => efecto(fila) < efecto(gasoleo));

  const mover = (event: ReactPointerEvent<SVGSVGElement>) => {
    const p = puntero(event);
    const fila = Math.floor((p.y - arriba) / filaH);
    if (fila < 0 || fila >= filas.length) { setFoco(null); return; }
    setFoco({ fila, caso: p.y < barraY(fila, 'alto') - 1 ? 'bajo' : 'alto' });
  };
  let tip: Tip | null = null;
  if (foco) {
    const fila = filas[foco.fila];
    const caso = fila[foco.caso];
    const delta = foco.caso === 'bajo' ? fila.dBajo : fila.dAlto;
    tip = {
      x: x(delta), y: barraY(foco.fila, foco.caso) + barraH / 2,
      contenido: <>
        <strong>{fila.nombre}: {valorSupuesto(caso.valor, fila.unidad)}</strong>
        <span>{t.sensibilidad.tipFrente(euros(caso.coste), signo(delta))}</span>
        <span>{contar(caso.rutas, t.n.ruta, t.n.rutas)} · {km(caso.km)}</span>
      </>,
    };
  }

  return (
    <section className="sheet" aria-labelledby="sensibilidad">
      <StripHead id="sensibilidad" title={t.sensibilidad.titulo}>
        <span>{t.sensibilidad.sub(euros(base.coste), base.rutas)}</span>
      </StripHead>
      <p className="sheet-text">{t.sensibilidad.texto(pct(datos.sensibilidad.variacion), pct(datos.sensibilidad.variacion / 2))}</p>
      <ul className="chart-legend" aria-hidden="true">
        <li><span className="key key--low" />{t.sensibilidad.bajo}</li>
        <li><span className="key key--high" />{t.sensibilidad.alto}</li>
      </ul>
      <figure className="chart-figure">
        <div ref={ref} className="chart" style={{ minBlockSize: alto }}>
          {ancho > 0 && (
            <svg width={ancho} height={alto} role="img"
              aria-label={t.sensibilidad.aria(filas.map((fila) => t.sensibilidad.ariaItem(fila.nombre, signo(fila.dBajo), signo(fila.dAlto))).join('; '))}
              onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setFoco(null)}>
              <g className="grid">
                {marcas.map((valor) => <line key={valor} x1={x(valor)} x2={x(valor)} y1={arriba} y2={fondo} />)}
              </g>
              <g className="axis">
                {marcas.map((valor) => <text key={valor} x={x(valor)} y={fondo + 18} textAnchor="middle">{Math.abs(valor) < 1e-9 ? '0 %' : signo(valor, 0)}</text>)}
                <text className="axis-title" x={centro} y={fondo + 38} textAnchor="middle">{t.sensibilidad.eje}</text>
              </g>
              <line className="baseline" x1={centro} x2={centro} y1={arriba} y2={fondo} />
              {filas.map((fila, indice) => {
                const etiquetaY = estrecho ? arriba + indice * filaH + 16 : arriba + indice * filaH + filaH / 2 - 2;
                return (
                  <g key={fila.clave} className={foco && foco.fila !== indice ? 'row--dim' : undefined}>
                    <text className="row-label" x={estrecho ? x0 : 0} y={etiquetaY}>{fila.nombre}</text>
                    <text className="row-note" x={estrecho ? x1 : 0} y={estrecho ? etiquetaY : etiquetaY + 16} textAnchor={estrecho ? 'end' : 'start'}>
                      {parSupuesto(fila.bajo.valor, fila.alto.valor, fila.unidad)}
                    </text>
                    {(['bajo', 'alto'] as const).map((caso) => {
                      const delta = caso === 'bajo' ? fila.dBajo : fila.dAlto;
                      const y = barraY(indice, caso);
                      const rutas = fila[caso].rutas;
                      return (
                        <g key={caso}>
                          <path className={`bar bar--${caso === 'bajo' ? 'low' : 'high'}`} d={barra(centro, x(delta), y, barraH, 3)} />
                          {Math.abs(delta) < 0.0005 && <line className={`bar-zero bar-zero--${caso === 'bajo' ? 'low' : 'high'}`} x1={centro} x2={centro} y1={y} y2={y + barraH} />}
                          <text className="bar-note" x={delta >= 0 ? x(delta) + 6 : x(delta) - 6} y={y + barraH - 1.5} textAnchor={delta >= 0 ? 'start' : 'end'}>
                            {signo(delta)}{rutas !== base.rutas && !estrecho ? t.sensibilidad.rutasN(rutas) : ''}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </svg>
          )}
          <ChartTip tip={tip} ancho={ancho} />
        </div>
      </figure>
      <p className="ledger-note">
        {sinCambio.length > 0 && t.sensibilidad.sinCambio(sinCambio.length, filas.length, base.rutas)}
        {cambian.length > 0 && t.sensibilidad.cambian(cambian.map((fila) => fila.nombre).join(` ${t.y} `), cambian.length === 1, cambian.map((fila) => t.sensibilidad.detalle(valorSupuesto(fila.bajo.valor, fila.unidad), fila.bajo.rutas, valorSupuesto(fila.alto.valor, fila.unidad), fila.alto.rutas)).join('. '))}
        {precioDomina && t.sensibilidad.precio}
      </p>
      <Datos>
        <DataTable label={t.sensibilidad.tabla} columns={[
          { label: t.sensibilidad.cols.supuesto }, { label: t.sensibilidad.cols.base, numeric: true }, { label: t.sensibilidad.cols.valorBajo, numeric: true }, { label: t.sensibilidad.cols.costeBajo, numeric: true },
          { label: t.sensibilidad.cols.rutasBajo, numeric: true }, { label: t.sensibilidad.cols.valorAlto, numeric: true }, { label: t.sensibilidad.cols.costeAlto, numeric: true }, { label: t.sensibilidad.cols.rutasAlto, numeric: true },
        ]} rows={filas.map((fila) => ({
          id: fila.clave,
          cells: [fila.nombre, valorSupuesto(fila.base, fila.unidad),
            valorSupuesto(fila.bajo.valor, fila.unidad), `${euros(fila.bajo.coste)} (${signo(fila.dBajo)})`, num(fila.bajo.rutas),
            valorSupuesto(fila.alto.valor, fila.unidad), `${euros(fila.alto.coste)} (${signo(fila.dAlto)})`, num(fila.alto.rutas)],
        }))} />
      </Datos>
    </section>
  );
}

// ------------------------------------------------------------------ prueba de estrés
const SERIE_ORDEN: ClaveMetodo[] = ['rutia', 'vecino', 'directo'];

function Estres({ datos }: { datos: Evaluacion }) {
  const t = useTextos(T);
  const CORTO = t.corto;
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [foco, setFoco] = useState<number | null>(null);
  const clip = `estres-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const curvas = useMemo(() => [...datos.estres.curvas]
    .sort((a, b) => SERIE_ORDEN.indexOf(a.inicio) - SERIE_ORDEN.indexOf(b.inicio))
    .map((curva) => ({ ...curva, puntos: [[0, curva.costeInicial] as [number, number], ...curva.traza] })), [datos]);
  const rutia = datos.estres.rutia;
  const iteraciones = datos.estres.iteraciones;
  const valores = curvas.flatMap((curva) => curva.puntos.map(([, coste]) => coste));
  const yMin = Math.floor((Math.min(...valores) - 400) / 1000) * 1000;
  const cercanos = curvas.filter((curva) => curva.costeInicial < rutia * 1.2).map((curva) => curva.costeInicial);
  const yMaxBruto = Math.max(...cercanos, ...curvas.map((curva) => curva.costeFinal)) + 500;
  const yMax = Math.ceil(yMaxBruto / 1000) * 1000;
  const conEtiquetas = ancho >= 560;
  const izquierda = 70;
  const derecha = conEtiquetas ? 142 : 12;
  const arriba = 30;
  const fondo = ancho < 500 ? 230 : 290;
  const alto = fondo + 46;
  const x0 = izquierda;
  const x1 = Math.max(x0 + 120, ancho - derecha);
  const x = (iteracion: number) => x0 + (iteracion / iteraciones) * (x1 - x0);
  const y = (coste: number) => fondo - ((coste - yMin) / (yMax - yMin)) * (fondo - arriba);
  const pasoY = (yMax - yMin) / 1000 > 8 ? 2000 : 1000;
  const marcasY = rango(yMin, yMax, pasoY);
  const marcasX = rango(0, iteraciones, iteraciones / 4);
  const fuera = curvas.filter((curva) => curva.costeInicial > yMax);
  const ruta = (puntos: [number, number][]) => puntos.map(([i, coste], indice) => `${indice ? 'L' : 'M'}${x(i).toFixed(1)},${y(coste).toFixed(1)}`).join('');

  // Las etiquetas del final se separan si quedan demasiado juntas.
  const finales = curvas.map((curva) => ({ clave: curva.inicio, coste: curva.costeFinal, y: y(curva.costeFinal) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < finales.length; i++) finales[i].y = Math.max(finales[i].y, finales[i - 1].y + 17);

  const mover = (event: ReactPointerEvent<SVGSVGElement>) => {
    const p = puntero(event);
    if (p.x < x0 - 10 || p.x > x1 + 10) { setFoco(null); return; }
    const iteracion = ((p.x - x0) / (x1 - x0)) * iteraciones;
    const puntos = curvas[0].puntos;
    let indice = 0;
    for (let i = 1; i < puntos.length; i++) if (Math.abs(puntos[i][0] - iteracion) < Math.abs(puntos[indice][0] - iteracion)) indice = i;
    setFoco(indice);
  };
  const iteracionFoco = foco === null ? null : curvas[0].puntos[foco]?.[0];
  const tip: Tip | null = foco !== null && iteracionFoco !== undefined && iteracionFoco !== null ? {
    x: x(iteracionFoco), y: arriba + 20,
    contenido: <>
      <strong>{t.estres.iteracion(num(iteracionFoco))}</strong>
      {curvas.map((curva) => (
        <span key={curva.inicio} className="tip-row">
          <i className={`swatch swatch--${curva.inicio}`} />{curva.inicio === 'rutia' ? t.estres.planRutia : curva.inicio === 'directo' ? t.estres.desdeCero : t.estres.desdeVecino}<b>{euros(curva.puntos[foco]?.[1] ?? curva.costeFinal)}</b>
        </span>
      ))}
    </>,
  } : null;

  return (
    <section className="sheet" aria-labelledby="estres">
      <StripHead id="estres" title={t.estres.titulo}>
        <span>{t.estres.sub(num(iteraciones))}</span>
      </StripHead>
      <p className="sheet-text">{t.estres.texto(num(iteraciones))}</p>
      <ul className="chart-legend">
        {curvas.map((curva) => (
          <li key={curva.inicio}>
            <span className={`key key--line key--${curva.inicio}`} aria-hidden="true" />
            {t.estres.leyenda(t.estres.desde[curva.inicio] ?? t.estres.desdeOtro(CORTO[curva.inicio]), euros(curva.costeInicial), euros(curva.costeFinal))}
          </li>
        ))}
      </ul>
      <figure className="chart-figure">
        <div ref={ref} className="chart" style={{ minBlockSize: alto }}>
          {ancho > 0 && (
            <svg width={ancho} height={alto} role="img"
              aria-label={t.estres.aria(curvas.map((curva) => t.estres.ariaItem(CORTO[curva.inicio], euros(curva.costeInicial), euros(curva.costeFinal))).join('. '))}
              onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setFoco(null)}>
              <defs>
                <clipPath id={clip}><rect x={x0} y={arriba - 2} width={x1 - x0 + 2} height={fondo - arriba + 4} /></clipPath>
              </defs>
              <g className="grid">
                {marcasY.map((valor) => <line key={valor} x1={x0} x2={x1} y1={y(valor)} y2={y(valor)} />)}
              </g>
              <g className="axis">
                {marcasY.map((valor) => <text key={valor} x={x0 - 10} y={y(valor) + 4} textAnchor="end">{euros(valor)}</text>)}
                {marcasX.map((valor) => <text key={valor} x={x(valor)} y={fondo + 18} textAnchor="middle">{num(valor)}</text>)}
                <text className="axis-title" x={(x0 + x1) / 2} y={fondo + 38} textAnchor="middle">{t.estres.eje}</text>
              </g>
              <line className="baseline" x1={x0} x2={x1} y1={fondo} y2={fondo} />
              <g clipPath={`url(#${clip})`}>
                {curvas.map((curva) => <path key={curva.inicio} className={`serie serie--${curva.inicio}`} d={ruta(curva.puntos)} />)}
              </g>
              {fuera.map((curva, indice) => (
                <g key={curva.inicio} className="off-chart">
                  <path d={`M${x0 + 8},${arriba - 8 + indice * 16}l5,-6l5,6`} className={`serie serie--${curva.inicio}`} />
                  <text className="halo" x={x0 + 22} y={arriba - 4 + indice * 16}>
                    {t.estres.empieza(curva.inicio === 'directo' ? t.estres.desdeCero : CORTO[curva.inicio], euros(curva.costeInicial))}
                  </text>
                </g>
              ))}
              {conEtiquetas && finales.map((final) => (
                <g key={final.clave} className="end-label">
                  <circle className={`end-dot serie--${final.clave}`} cx={x1} cy={y(final.coste)} r={4} />
                  <text x={x1 + 10} y={final.y + 4}>
                    <tspan className={final.clave === 'rutia' ? 'value row-label--accent' : 'value'}>{euros(final.coste)}</tspan>
                    <tspan> · {t.estres.partida[final.clave]}</tspan>
                  </text>
                </g>
              ))}
              {foco !== null && iteracionFoco !== undefined && iteracionFoco !== null && (
                <g className="crosshair">
                  <line x1={x(iteracionFoco)} x2={x(iteracionFoco)} y1={arriba - 4} y2={fondo} />
                  {curvas.map((curva) => {
                    const coste = curva.puntos[foco]?.[1];
                    return coste !== undefined && coste <= yMax
                      ? <circle key={curva.inicio} className={`end-dot serie--${curva.inicio}`} cx={x(iteracionFoco)} cy={y(coste)} r={4.5} />
                      : null;
                  })}
                </g>
              )}
            </svg>
          )}
          <ChartTip tip={tip} ancho={ancho} />
        </div>
      </figure>
      <p className="ledger-note">
        {t.estres.nota(curvas.filter((curva) => curva.inicio !== 'rutia')
          .map((curva) => t.estres.item(pct(curva.costeFinal / rutia - 1, 1), curva.inicio === 'directo' ? t.estres.parteCero : curva.inicio === 'vecino' ? t.estres.parteVecino : t.estres.parteDe(CORTO[curva.inicio]))).join(` ${t.y} `))}
        {' '}{(() => {
          const propia = curvas.find((curva) => curva.inicio === 'rutia');
          if (!propia) return '';
          return propia.costeFinal >= propia.costeInicial - 1
            ? t.estres.sinMejora
            : t.estres.mejora(euros(propia.costeInicial - propia.costeFinal));
        })()}
      </p>
      <Datos>
        <DataTable label={t.estres.tabla} columns={[
          { label: t.estres.cols.partida }, { label: t.estres.cols.inicial, numeric: true }, { label: t.estres.cols.final, numeric: true },
          { label: t.estres.cols.frente, numeric: true }, { label: t.estres.cols.rutas, numeric: true },
        ]} rows={curvas.map((curva) => ({
          id: curva.inicio,
          cells: [curva.inicio === 'rutia' ? t.estres.planRutia : CORTO[curva.inicio], euros(curva.costeInicial), euros(curva.costeFinal),
            signo(curva.costeFinal / rutia - 1), num(curva.rutasFinal)],
        }))} />
      </Datos>
    </section>
  );
}

// ------------------------------------------------------------------ límites
function Limites({ datos }: { datos: Evaluacion }) {
  const t = useTextos(T);
  const rutia = datos.planReal.metodos.rutia;
  const cw = datos.pareadas.find((fila) => fila.contra === 'cw');
  const rango = (clave: ClaveMetodo) => datos.metodos.find((metodo) => metodo.clave === clave)?.rangoMedio ?? 0;
  const nemenyiSepara = Math.abs(rango('cw') - rango('rutia')) > datos.friedman.cd;
  return (
    <section className="sheet" aria-labelledby="limites">
      <StripHead id="limites" title={t.limites.titulo} />
      <ul className="rules limits">
        <li>{t.limites.l1(num(datos.planReal.palets), datos.planReal.viajesMinimos, rutia.rutas)}</li>
        <li>{t.limites.l2(datos.diseno.pedidosTotales)}</li>
        <li>{t.limites.l3}</li>
        {cw && <li>{t.limites.l4(pct(cw.ahorroMedio, 1), cw.significativa, nemenyiSepara)}</li>}
        <li>{t.limites.l5}</li>
        <li>{t.limites.l6}</li>
      </ul>
      <dl className="facts-grid reproducible">
        <Fact label={t.limites.generado} value={fechaHora(datos.generado)} />
        <Fact label={t.limites.semilla} value={datos.diseno.semilla} />
        <Fact label={t.limites.remuestreos} value={num(datos.diseno.remuestreos)} />
        <Fact label={t.limites.datos} value={<Code>GET /api/evaluacion</Code>} />
        <Fact label={t.limites.codigo} value={<Code>backend/app/evaluacion.py</Code>} />
      </dl>
    </section>
  );
}
