import { useId, useMemo, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useApi, type Aprendizaje, type Flota, type PuntoFlota, type Riesgo } from './api';
import { ChartTip, columna, puntero, useAncho, type Tip } from './Evaluation';
import { contar, euros, fechaHora, num, pct, pValor } from './format';
import { textos, useTextos } from './i18n';
import { Cargado, Code, DataTable, Detalle, Fact, StripHead } from './ui';
import './insights.css';

/* Tres respuestas que el plan por sí solo no da: cuántos camiones comprar (flota mínima e inversión),
   qué riesgo corre el plan cuando la carretera no va como se espera (Monte Carlo) y qué ha aprendido
   el modelo de los escenarios ya resueltos (λ y μ de los ahorros). */

const OBJETIVOS = [3, 5, 7, 10, 14] as const;

const T = textos({
  es: {
    camion: 'camión', camiones: 'camiones', conductor: 'conductor', conductores: 'conductores', dia: 'día', dias: 'días',
    flota: {
      titulo: 'Flota mínima e inversión',
      sub: (rutas: number) => `${rutas} rutas · mismas rutas, distinto número de camiones`,
      objetivo: 'Plazo objetivo',
      objetivoAyuda: 'Días desde que el pedido está fabricado hasta que se entrega',
      respuesta: (plazo: string, camiones: string, inversion: string) => `Para entregar en ${plazo} como mucho: ${camiones}, ${inversion}.`,
      ahora: (camiones: string, plazo: string) => ` El plan usa ${camiones} y el peor pedido tarda ${plazo}.`,
      verCifras: 'Ver cifras y supuestos',
      minima: 'Flota mínima',
      minimaValor: (camiones: string, conductores: string) => `${camiones} · ${conductores}`,
      ninguna: 'Ninguna flota lo consigue',
      inversion: 'Inversión en camiones',
      inversionValor: (total: string, unidad: string) => `${total} · ${unidad} por camión`,
      plazo: 'Plazo con esa flota',
      plazoValor: (max: string, medio: string) => `${max} el peor pedido · ${medio} de media`,
      sinEsperas: 'Sin esperas en la base',
      sinEsperasValor: (camiones: string, inversion: string, plazo: string) => `${camiones} · ${inversion} · ${plazo}`,
      actual: 'Plan actual',
      actualValor: (camiones: string, plazo: string, espera: string) => `${camiones} · ${plazo} · espera media ${espera}`,
      nota: (inversion: string, ratio: string) =>
        'Con menos camiones, las rutas esperan en la base a que quede uno libre. La frescura no cambia, porque se fabrica justo antes de salir: '
        + `lo que crece es el plazo. Supuestos: ${inversion} por camión frigorífico y ${ratio} conductores por camión.`,
      eje: 'Camiones propios',
      ejeY: 'Plazo del peor pedido (días)',
      objetivoLinea: (d: string) => `Objetivo · ${d}`,
      marcaMinima: (n: string) => `Mínima · ${n}`,
      marcaActual: (n: string) => `Actual · ${n}`,
      fuera: (n: number, dias: string) => `Con menos de ${n} camiones el plazo pasa de ${dias}`,
      tip: (camiones: string, conductores: string) => `${camiones} · ${conductores}`,
      tipPlazo: 'Plazo del peor pedido',
      tipMedio: 'Plazo medio',
      tipEspera: 'Espera media en la base',
      tipInversion: 'Inversión',
      aria: (minima: string, objetivo: string) => `Plazo de entrega según el número de camiones. Flota mínima para ${objetivo}: ${minima}.`,
      tabla: 'Plazo de entrega por tamaño de flota',
      cols: { camiones: 'Camiones', conductores: 'Conductores', inversion: 'Inversión', plazoMax: 'Plazo máx.', plazoMedio: 'Plazo medio', espera: 'Espera media', desdePedido: 'Desde el pedido (máx.)', ultima: 'Última llegada' },
      noCabe: 'no cabe en un año',
    },
    riesgo: {
      titulo: 'Riesgo del plan',
      sub: (muestras: string) => `${muestras} simulaciones con tráfico e imprevistos`,
      esperado: 'Coste esperado',
      esperadoValor: (medio: string, sobre: string) => `${medio} · ${sobre} sobre el plan`,
      intervalo: 'Intervalo del 90 %',
      bajo: 'Alguna entrega bajo 2/3',
      bajoValor: (p: string) => `${p} de las simulaciones`,
      noches: 'Noches extra',
      nochesValor: (n: string) => `${n} de media en todo el plan`,
      frescura: 'Frescura mínima (peor 5 %)',
      frescuraValor: (p5: string, plan: string) => `${p5} · ${plan} en el plan`,
      eje: 'Coste total de la simulación',
      planLinea: (c: string) => `Plan · ${c}`,
      aria: (p5: string, p95: string, plan: string) => `Distribución del coste: el 90 % de las simulaciones cuesta entre ${p5} y ${p95}; el plan, ${plan}.`,
      tip: (desde: string, hasta: string) => `${desde} – ${hasta}`,
      tipMuestras: (n: number) => `${n} ${n === 1 ? 'simulación' : 'simulaciones'}`,
      rutasTitulo: 'Rutas más expuestas',
      cols: { ruta: 'Ruta', noche: 'Noche extra', retraso: 'Retraso medio', retrasoP95: 'Retraso (peor 5 %)', frescura: 'Frescura (peor 5 %)', coste: 'Coste (peor 5 %)' },
      horas: (h: string) => `${h} h`,
      nota: (sesgo: string, sigma: string, prob: string, desde: string, hasta: string, descarga: string) =>
        `Cada tramo tarda su tiempo previsto × un factor aleatorio (de media ${sesgo} más, dispersión ${sigma}); `
        + `una ruta de cada ${prob} sufre además una incidencia de ${desde} a ${hasta} h, y las descargas varían un ${descarga}. `
        + 'Las rutas mantienen su orden de paradas y se vuelven a aplicar todas las reglas: pausas, noches fuera, gasóleo y frescura.',
      respuesta: (prob: string): string => prob === '0'
        ? 'Aunque haya retrasos, ninguna entrega baja de la frescura mínima.'
        : `En el ${prob} de las simulaciones alguna entrega baja de la frescura mínima.`,
      sobrecoste: (p: string) => ` El coste sube un ${p} de media.`,
      verCifras: 'Ver cifras y rutas más expuestas',
    },
    aprende: {
      titulo: 'Machine learning: qué ha aprendido',
      idea: 'Dos números deciden qué viajes se juntan primero. El modelo no los trae fijos: los ha aprendido probando.',
      pasos: (parejas: number, escenarios: number, l: string, m: string, nuevos: number) => [
        { titulo: 'Prueba', texto: `${parejas} parejas de números en ${escenarios} escenarios` },
        { titulo: 'Elige', texto: `La más barata: λ = ${l} y μ = ${m}` },
        { titulo: 'Comprueba', texto: `En ${nuevos} escenarios que no había visto` },
      ],
      ahorra: (e: string, p: string) => `En el plan real ahorra ${e} (${p}).`,
      pocoSeguro: ' Es poco y puede ser casualidad: casi todo el ahorro viene de la optimización.',
      seguro: ' La mejora se repite en los escenarios nuevos.',
      verCifras: 'Ver la fórmula y los resultados',
      sub: (n: number, pedidos: string) => `${n} escenarios · ${pedidos} pedidos`,
      texto: 'Clarke-Wright decide qué viajes unir primero con un ahorro. Rutia usa la versión generalizada de Paessens (1988), '
        + 's = d(i,0) + d(0,j) − λ·d(i,j) + μ·|d(i,0) − d(0,j)|, y en lugar de fijar λ y μ a mano los aprende: prueba cada pareja en '
        + 'escenarios ya resueltos (generados con capitales de España, Portugal y Andorra, y trozos de los pedidos reales) y se queda con la '
        + 'que da planes más baratos después de la búsqueda local. Luego lo comprueba en escenarios reservados que no vio al aprender.',
      elegido: 'Valores en uso',
      elegidoValor: (l: string, m: string) => `λ = ${l} · μ = ${m}`,
      clasico: 'clásico (λ = 1, μ = 0)',
      entrenamiento: 'En entrenamiento',
      mejora: (p: string) => `${p} de coste frente al clásico`,
      prueba: 'En escenarios reservados',
      pruebaValor: (p: string, g: number, e: number, pi: number) => `${p} · gana ${g}, empata ${e}, pierde ${pi}`,
      significacion: 'Significación (Wilcoxon)',
      real: 'Plan real',
      realValor: (a: string, b: string) => `${a} → ${b}`,
      rejilla: 'Coste medio frente al clásico en entrenamiento',
      fila: 'λ',
      columna: 'μ',
      mejorCelda: 'la mejor',
      clasicoCelda: 'clásico',
      leyendaMejor: 'más barato que el clásico',
      leyendaPeor: 'más caro',
      honesto: (sig: boolean): string => sig
        ? 'La mejora se mantiene en los escenarios reservados y es estadísticamente significativa.'
        : 'La mejora es pequeña y, en los escenarios reservados, todavía no es estadísticamente significativa: hace falta más experiencia para afirmarla. Se adopta porque mejora en entrenamiento sin empeorar en la prueba.',
      noAdoptado: 'Lo aprendido no mejora en la prueba, así que el modelo sigue con el clásico.',
      repetir: 'Para aprender con más escenarios:',
      generado: (f: string, s: string) => `Aprendido el ${f} en ${s} s`,
    },
  },
  en: {
    camion: 'truck', camiones: 'trucks', conductor: 'driver', conductores: 'drivers', dia: 'day', dias: 'days',
    flota: {
      titulo: 'Minimum fleet and investment',
      sub: (rutas: number) => `${rutas} routes · same routes, different number of trucks`,
      objetivo: 'Target lead time',
      objetivoAyuda: 'Days from when the order is manufactured to when it is delivered',
      respuesta: (plazo: string, camiones: string, inversion: string) => `To deliver within ${plazo}: ${camiones}, ${inversion}.`,
      ahora: (camiones: string, plazo: string) => ` The plan uses ${camiones}, and the worst order takes ${plazo}.`,
      verCifras: 'See figures and assumptions',
      minima: 'Minimum fleet',
      minimaValor: (camiones: string, conductores: string) => `${camiones} · ${conductores}`,
      ninguna: 'No fleet achieves it',
      inversion: 'Investment in trucks',
      inversionValor: (total: string, unidad: string) => `${total} · ${unidad} per truck`,
      plazo: 'Lead time with that fleet',
      plazoValor: (max: string, medio: string) => `${max} worst order · ${medio} on average`,
      sinEsperas: 'No waiting at the base',
      sinEsperasValor: (camiones: string, inversion: string, plazo: string) => `${camiones} · ${inversion} · ${plazo}`,
      actual: 'Current plan',
      actualValor: (camiones: string, plazo: string, espera: string) => `${camiones} · ${plazo} · average wait ${espera}`,
      nota: (inversion: string, ratio: string) =>
        'With fewer trucks, routes wait at the base for one to become free. Freshness does not change, because goods are made just before departure: '
        + `what grows is the lead time. Assumptions: ${inversion} per refrigerated truck and ${ratio} drivers per truck.`,
      eje: 'Own trucks',
      ejeY: 'Lead time of the worst order (days)',
      objetivoLinea: (d: string) => `Target · ${d}`,
      marcaMinima: (n: string) => `Minimum · ${n}`,
      marcaActual: (n: string) => `Current · ${n}`,
      fuera: (n: number, dias: string) => `With fewer than ${n} trucks the lead time exceeds ${dias}`,
      tip: (camiones: string, conductores: string) => `${camiones} · ${conductores}`,
      tipPlazo: 'Worst-order lead time',
      tipMedio: 'Average lead time',
      tipEspera: 'Average wait at the base',
      tipInversion: 'Investment',
      aria: (minima: string, objetivo: string) => `Delivery lead time by number of trucks. Minimum fleet for ${objetivo}: ${minima}.`,
      tabla: 'Delivery lead time by fleet size',
      cols: { camiones: 'Trucks', conductores: 'Drivers', inversion: 'Investment', plazoMax: 'Max lead time', plazoMedio: 'Average lead time', espera: 'Average wait', desdePedido: 'From order (max)', ultima: 'Last arrival' },
      noCabe: 'does not fit in a year',
    },
    riesgo: {
      titulo: 'Plan risk',
      sub: (muestras: string) => `${muestras} simulations with traffic and incidents`,
      esperado: 'Expected cost',
      esperadoValor: (medio: string, sobre: string) => `${medio} · ${sobre} above the plan`,
      intervalo: '90 % interval',
      bajo: 'Any delivery below 2/3',
      bajoValor: (p: string) => `${p} of simulations`,
      noches: 'Extra nights',
      nochesValor: (n: string) => `${n} on average across the plan`,
      frescura: 'Minimum freshness (worst 5 %)',
      frescuraValor: (p5: string, plan: string) => `${p5} · ${plan} in the plan`,
      eje: 'Total cost of the simulation',
      planLinea: (c: string) => `Plan · ${c}`,
      aria: (p5: string, p95: string, plan: string) => `Cost distribution: 90 % of simulations cost between ${p5} and ${p95}; the plan, ${plan}.`,
      tip: (desde: string, hasta: string) => `${desde} – ${hasta}`,
      tipMuestras: (n: number) => `${n} ${n === 1 ? 'simulation' : 'simulations'}`,
      rutasTitulo: 'Most exposed routes',
      cols: { ruta: 'Route', noche: 'Extra night', retraso: 'Average delay', retrasoP95: 'Delay (worst 5 %)', frescura: 'Freshness (worst 5 %)', coste: 'Cost (worst 5 %)' },
      horas: (h: string) => `${h} h`,
      nota: (sesgo: string, sigma: string, prob: string, desde: string, hasta: string, descarga: string) =>
        `Each leg takes its planned time × a random factor (${sesgo} more on average, spread ${sigma}); `
        + `one route in ${prob} also suffers an incident of ${desde} to ${hasta} h, and unloading varies by ${descarga}. `
        + 'Routes keep their stop order and every rule is applied again: breaks, nights away, diesel and freshness.',
      respuesta: (prob: string): string => prob === '0'
        ? 'Even with delays, no delivery falls below the minimum freshness.'
        : `In ${prob} of the simulations some delivery falls below the minimum freshness.`,
      sobrecoste: (p: string) => ` The cost rises by ${p} on average.`,
      verCifras: 'See figures and most exposed routes',
    },
    aprende: {
      titulo: 'Machine learning: what it has learned',
      idea: 'Two numbers decide which trips are joined first. The model does not have them fixed: it learned them by trying.',
      pasos: (parejas: number, escenarios: number, l: string, m: string, nuevos: number) => [
        { titulo: 'Try', texto: `${parejas} pairs of numbers in ${escenarios} scenarios` },
        { titulo: 'Choose', texto: `The cheapest: λ = ${l} and μ = ${m}` },
        { titulo: 'Check', texto: `In ${nuevos} scenarios it had not seen` },
      ],
      ahorra: (e: string, p: string) => `In the real plan it saves ${e} (${p}).`,
      pocoSeguro: ' That is little and may be chance: almost all the saving comes from the optimisation.',
      seguro: ' The improvement holds in the new scenarios.',
      verCifras: 'See the formula and the results',
      sub: (n: number, pedidos: string) => `${n} scenarios · ${pedidos} orders`,
      texto: 'Clarke-Wright decides which trips to merge first using a saving. Rutia uses the generalised version by Paessens (1988), '
        + 's = d(i,0) + d(0,j) − λ·d(i,j) + μ·|d(i,0) − d(0,j)|, and instead of fixing λ and μ by hand it learns them: it tries every pair on '
        + 'already-solved scenarios (generated with capitals of Spain, Portugal and Andorra, plus slices of the real orders) and keeps the one '
        + 'that gives the cheapest plans after local search. It then checks it on held-out scenarios it did not see while learning.',
      elegido: 'Values in use',
      elegidoValor: (l: string, m: string) => `λ = ${l} · μ = ${m}`,
      clasico: 'classic (λ = 1, μ = 0)',
      entrenamiento: 'In training',
      mejora: (p: string) => `${p} cost versus the classic`,
      prueba: 'On held-out scenarios',
      pruebaValor: (p: string, g: number, e: number, pi: number) => `${p} · wins ${g}, ties ${e}, loses ${pi}`,
      significacion: 'Significance (Wilcoxon)',
      real: 'Actual plan',
      realValor: (a: string, b: string) => `${a} → ${b}`,
      rejilla: 'Average cost versus the classic in training',
      fila: 'λ',
      columna: 'μ',
      mejorCelda: 'best',
      clasicoCelda: 'classic',
      leyendaMejor: 'cheaper than the classic',
      leyendaPeor: 'more expensive',
      honesto: (sig: boolean): string => sig
        ? 'The improvement holds on the held-out scenarios and is statistically significant.'
        : 'The improvement is small and, on the held-out scenarios, not yet statistically significant: more experience is needed to claim it. It is adopted because it improves in training without getting worse in testing.',
      noAdoptado: 'What was learned does not improve in testing, so the model keeps the classic.',
      repetir: 'To learn from more scenarios:',
      generado: (f: string, s: string) => `Learned on ${f} in ${s} s`,
    },
  },
  ca: {
    camion: 'camió', camiones: 'camions', conductor: 'conductor', conductores: 'conductors', dia: 'dia', dias: 'dies',
    flota: {
      titulo: 'Flota mínima i inversió',
      sub: (rutas: number) => `${rutas} rutes · mateixes rutes, diferent nombre de camions`,
      objetivo: 'Termini objectiu',
      objetivoAyuda: 'Dies des que la comanda està fabricada fins que es lliura',
      respuesta: (plazo: string, camiones: string, inversion: string) => `Per lliurar en ${plazo} com a màxim: ${camiones}, ${inversion}.`,
      ahora: (camiones: string, plazo: string) => ` El pla fa servir ${camiones} i la pitjor comanda triga ${plazo}.`,
      verCifras: 'Mostra les xifres i els supòsits',
      minima: 'Flota mínima',
      minimaValor: (camiones: string, conductores: string) => `${camiones} · ${conductores}`,
      ninguna: 'Cap flota ho aconsegueix',
      inversion: 'Inversió en camions',
      inversionValor: (total: string, unidad: string) => `${total} · ${unidad} per camió`,
      plazo: 'Termini amb aquesta flota',
      plazoValor: (max: string, medio: string) => `${max} la pitjor comanda · ${medio} de mitjana`,
      sinEsperas: 'Sense esperes a la base',
      sinEsperasValor: (camiones: string, inversion: string, plazo: string) => `${camiones} · ${inversion} · ${plazo}`,
      actual: 'Pla actual',
      actualValor: (camiones: string, plazo: string, espera: string) => `${camiones} · ${plazo} · espera mitjana ${espera}`,
      nota: (inversion: string, ratio: string) =>
        'Amb menys camions, les rutes esperen a la base que en quedi un de lliure. La frescor no canvia, perquè es fabrica just abans de sortir: '
        + `el que creix és el termini. Supòsits: ${inversion} per camió frigorífic i ${ratio} conductors per camió.`,
      eje: 'Camions propis',
      ejeY: 'Termini de la pitjor comanda (dies)',
      objetivoLinea: (d: string) => `Objectiu · ${d}`,
      marcaMinima: (n: string) => `Mínima · ${n}`,
      marcaActual: (n: string) => `Actual · ${n}`,
      fuera: (n: number, dias: string) => `Amb menys de ${n} camions el termini passa de ${dias}`,
      tip: (camiones: string, conductores: string) => `${camiones} · ${conductores}`,
      tipPlazo: 'Termini de la pitjor comanda',
      tipMedio: 'Termini mitjà',
      tipEspera: 'Espera mitjana a la base',
      tipInversion: 'Inversió',
      aria: (minima: string, objetivo: string) => `Termini de lliurament segons el nombre de camions. Flota mínima per a ${objetivo}: ${minima}.`,
      tabla: 'Termini de lliurament per mida de flota',
      cols: { camiones: 'Camions', conductores: 'Conductors', inversion: 'Inversió', plazoMax: 'Termini màx.', plazoMedio: 'Termini mitjà', espera: 'Espera mitjana', desdePedido: 'Des de la comanda (màx.)', ultima: 'Última arribada' },
      noCabe: 'no hi cap en un any',
    },
    riesgo: {
      titulo: 'Risc del pla',
      sub: (muestras: string) => `${muestras} simulacions amb trànsit i imprevistos`,
      esperado: 'Cost esperat',
      esperadoValor: (medio: string, sobre: string) => `${medio} · ${sobre} sobre el pla`,
      intervalo: 'Interval del 90 %',
      bajo: 'Algun lliurament sota 2/3',
      bajoValor: (p: string) => `${p} de les simulacions`,
      noches: 'Nits extra',
      nochesValor: (n: string) => `${n} de mitjana en tot el pla`,
      frescura: 'Frescor mínima (pitjor 5 %)',
      frescuraValor: (p5: string, plan: string) => `${p5} · ${plan} en el pla`,
      eje: 'Cost total de la simulació',
      planLinea: (c: string) => `Pla · ${c}`,
      aria: (p5: string, p95: string, plan: string) => `Distribució del cost: el 90 % de les simulacions costa entre ${p5} i ${p95}; el pla, ${plan}.`,
      tip: (desde: string, hasta: string) => `${desde} – ${hasta}`,
      tipMuestras: (n: number) => `${n} ${n === 1 ? 'simulació' : 'simulacions'}`,
      rutasTitulo: 'Rutes més exposades',
      cols: { ruta: 'Ruta', noche: 'Nit extra', retraso: 'Retard mitjà', retrasoP95: 'Retard (pitjor 5 %)', frescura: 'Frescor (pitjor 5 %)', coste: 'Cost (pitjor 5 %)' },
      horas: (h: string) => `${h} h`,
      nota: (sesgo: string, sigma: string, prob: string, desde: string, hasta: string, descarga: string) =>
        `Cada tram triga el temps previst × un factor aleatori (de mitjana ${sesgo} més, dispersió ${sigma}); `
        + `una ruta de cada ${prob} pateix a més una incidència de ${desde} a ${hasta} h, i les descàrregues varien un ${descarga}. `
        + 'Les rutes mantenen l’ordre de parades i es tornen a aplicar totes les regles: pauses, nits fora, gasoil i frescor.',
      respuesta: (prob: string): string => prob === '0'
        ? 'Encara que hi hagi retards, cap lliurament baixa de la frescor mínima.'
        : `En el ${prob} de les simulacions algun lliurament baixa de la frescor mínima.`,
      sobrecoste: (p: string) => ` El cost puja un ${p} de mitjana.`,
      verCifras: 'Mostra les xifres i les rutes més exposades',
    },
    aprende: {
      titulo: 'Machine learning: què ha après',
      idea: 'Dos números decideixen quins viatges s’ajunten primer. El model no els porta fixos: els ha après provant.',
      pasos: (parejas: number, escenarios: number, l: string, m: string, nuevos: number) => [
        { titulo: 'Prova', texto: `${parejas} parelles de números en ${escenarios} escenaris` },
        { titulo: 'Tria', texto: `La més barata: λ = ${l} i μ = ${m}` },
        { titulo: 'Comprova', texto: `En ${nuevos} escenaris que no havia vist` },
      ],
      ahorra: (e: string, p: string) => `En el pla real estalvia ${e} (${p}).`,
      pocoSeguro: ' És poc i pot ser casualitat: gairebé tot l’estalvi ve de l’optimització.',
      seguro: ' La millora es repeteix en els escenaris nous.',
      verCifras: 'Mostra la fórmula i els resultats',
      sub: (n: number, pedidos: string) => `${n} escenaris · ${pedidos} comandes`,
      texto: 'Clarke-Wright decideix quins viatges uneix primer amb un estalvi. Rutia fa servir la versió generalitzada de Paessens (1988), '
        + 's = d(i,0) + d(0,j) − λ·d(i,j) + μ·|d(i,0) − d(0,j)|, i en lloc de fixar λ i μ a mà els aprèn: prova cada parella en '
        + 'escenaris ja resolts (generats amb capitals d’Espanya, Portugal i Andorra, i trossos de les comandes reals) i es queda amb la '
        + 'que dona plans més barats després de la cerca local. Després ho comprova en escenaris reservats que no va veure en aprendre.',
      elegido: 'Valors en ús',
      elegidoValor: (l: string, m: string) => `λ = ${l} · μ = ${m}`,
      clasico: 'clàssic (λ = 1, μ = 0)',
      entrenamiento: 'En entrenament',
      mejora: (p: string) => `${p} de cost respecte al clàssic`,
      prueba: 'En escenaris reservats',
      pruebaValor: (p: string, g: number, e: number, pi: number) => `${p} · guanya ${g}, empata ${e}, perd ${pi}`,
      significacion: 'Significació (Wilcoxon)',
      real: 'Pla real',
      realValor: (a: string, b: string) => `${a} → ${b}`,
      rejilla: 'Cost mitjà respecte al clàssic en entrenament',
      fila: 'λ',
      columna: 'μ',
      mejorCelda: 'la millor',
      clasicoCelda: 'clàssic',
      leyendaMejor: 'més barat que el clàssic',
      leyendaPeor: 'més car',
      honesto: (sig: boolean): string => sig
        ? 'La millora es manté en els escenaris reservats i és estadísticament significativa.'
        : 'La millora és petita i, en els escenaris reservats, encara no és estadísticament significativa: cal més experiència per afirmar-la. S’adopta perquè millora en entrenament sense empitjorar en la prova.',
      noAdoptado: 'El que s’ha après no millora en la prova, així que el model continua amb el clàssic.',
      repetir: 'Per aprendre amb més escenaris:',
      generado: (f: string, s: string) => `Après el ${f} en ${s} s`,
    },
  },
});

const dias = (valor: number, t: { dia: string; dias: string }) => `${num(valor, 1)} ${valor === 1 ? t.dia : t.dias}`;
/** Diferencia ya expresada en puntos porcentuales (−0,75 → «−0,75 %»). */
const puntos = (valor: number, digits = 2) => `${valor > 0 ? '+' : valor < 0 ? '−' : ''}${pct(Math.abs(valor) / 100, digits)}`;

function pasoEje(maximo: number) {
  if (maximo <= 8) return 1;
  if (maximo <= 16) return 2;
  if (maximo <= 40) return 5;
  if (maximo <= 80) return 10;
  return 20;
}

// ------------------------------------------------------------------ flota
/** Sección del planificador: elige el plazo objetivo y lee la flota mínima. */
export function FleetSection() {
  const t = useTextos(T);
  const [objetivo, setObjetivo] = useState<number>(7);
  const [intento, setIntento] = useState(0);
  const carga = useApi<Flota>(`/flota?objetivo=${objetivo}`, intento);
  const grupo = useId();
  return (
    <section className="sheet" aria-labelledby="flota-minima">
      <StripHead id="flota-minima" title={t.flota.titulo}>
        {carga.estado === 'listo' && <span>{t.flota.sub(carga.datos.rutas)}</span>}
      </StripHead>
      <Objetivo valor={objetivo} onChange={setObjetivo} nombre={grupo} />
      <Cargado carga={carga} onRetry={() => setIntento((v) => v + 1)}>
        {(datos) => <FleetBody datos={datos} />}
      </Cargado>
    </section>
  );
}

/** Control segmentado del plazo objetivo (un grupo de radios: se recorre con las flechas). */
export function Objetivo({ valor, onChange, nombre }: { valor: number; onChange: (valor: number) => void; nombre: string }) {
  const t = useTextos(T);
  return (
    <fieldset className="segmented">
      <legend>{t.flota.objetivo}<small>{t.flota.objetivoAyuda}</small></legend>
      <div className="segmented-options">
        {OBJETIVOS.map((opcion) => (
          <label key={opcion} data-active={opcion === valor || undefined}>
            <input type="radio" name={nombre} value={opcion} checked={opcion === valor} onChange={() => onChange(opcion)} />
            {contar(opcion, t.dia, t.dias)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Cifras, curva y tabla de una flota (se reutiliza en la pantalla de escenarios). */
export function FleetBody({ datos }: { datos: Flota }) {
  const t = useTextos(T);
  const { minima, menorPlazo, actual } = datos;
  return <>
    <p className="answer">
      {minima ? t.flota.respuesta(contar(datos.objetivoDias, t.dia, t.dias), contar(minima.camiones, t.camion, t.camiones), euros(minima.inversion)) : `${t.flota.ninguna}.`}
      {actual.cabe && t.flota.ahora(contar(actual.camiones, t.camion, t.camiones), dias(actual.plazoMaxDias ?? 0, t))}
    </p>
    <FleetCurve datos={datos} />
    <Detalle label={t.flota.verCifras}>
      <dl className="facts-grid">
        <Fact label={t.flota.minima} value={minima
          ? t.flota.minimaValor(contar(minima.camiones, t.camion, t.camiones), contar(minima.conductores, t.conductor, t.conductores))
          : t.flota.ninguna} />
        {minima && <Fact label={t.flota.inversion} value={t.flota.inversionValor(euros(minima.inversion), euros(datos.inversionCamion))} />}
        {minima && <Fact label={t.flota.plazo} value={t.flota.plazoValor(dias(minima.plazoMaxDias ?? 0, t), dias(minima.plazoMedioDias ?? 0, t))} />}
        <Fact label={t.flota.sinEsperas} value={t.flota.sinEsperasValor(contar(menorPlazo.camiones, t.camion, t.camiones), euros(menorPlazo.inversion), dias(menorPlazo.plazoMaxDias ?? 0, t))} />
        {actual.cabe && <Fact label={t.flota.actual} value={t.flota.actualValor(contar(actual.camiones, t.camion, t.camiones), dias(actual.plazoMaxDias ?? 0, t), dias(actual.esperaMediaDias ?? 0, t))} />}
      </dl>
      <p className="ledger-note">{t.flota.nota(euros(datos.inversionCamion), num(datos.conductoresPorCamion, 1))}</p>
      <DataTable label={t.flota.tabla} columns={[
        { label: t.flota.cols.camiones, numeric: true }, { label: t.flota.cols.conductores, numeric: true },
        { label: t.flota.cols.inversion, numeric: true }, { label: t.flota.cols.plazoMax, numeric: true },
        { label: t.flota.cols.plazoMedio, numeric: true }, { label: t.flota.cols.espera, numeric: true },
        { label: t.flota.cols.desdePedido, numeric: true }, { label: t.flota.cols.ultima },
      ]} rows={datos.puntos.map((p) => ({
        id: p.camiones,
        cells: p.cabe
          ? [num(p.camiones), num(p.conductores), euros(p.inversion), dias(p.plazoMaxDias ?? 0, t), dias(p.plazoMedioDias ?? 0, t),
            dias(p.esperaMediaDias ?? 0, t), p.desdePedidoMaxDias == null ? '—' : dias(p.desdePedidoMaxDias, t), p.ultimaLlegada ? fechaHora(p.ultimaLlegada) : '—']
          : [num(p.camiones), num(p.conductores), euros(p.inversion), t.flota.noCabe, '—', '—', '—', '—'],
      }))} />
    </Detalle>
  </>;
}

function FleetCurve({ datos }: { datos: Flota }) {
  const t = useTextos(T);
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [foco, setFoco] = useState<PuntoFlota | null>(null);
  const validos = datos.puntos.filter((p) => p.cabe && p.plazoMaxDias !== undefined);
  const objetivo = datos.objetivoDias;
  const maximo = Math.max(...validos.map((p) => p.plazoMaxDias ?? 0));
  // Con un solo camión el plazo se dispara: la escala se corta para que se lea la zona de decisión.
  const techoBruto = Math.min(maximo, Math.max(objetivo * 2.4, (datos.actual.plazoMaxDias ?? 0) * 1.15, 10));
  const pasoY = pasoEje(techoBruto);
  const techo = Math.ceil(techoBruto / pasoY) * pasoY;
  const visibles = validos.filter((p) => (p.plazoMaxDias ?? 0) <= techo + 1e-9);
  const ocultos = validos.filter((p) => (p.plazoMaxDias ?? 0) > techo + 1e-9);
  const xMin = Math.max(0, (visibles[0]?.camiones ?? 1) - 1);
  const xMax = visibles.at(-1)?.camiones ?? 1;
  const conEtiquetaY = ancho >= 420;
  const izquierda = 46;
  const derecha = 18;
  const arriba = conEtiquetaY ? 34 : 18;
  const fondo = ancho < 520 ? 220 : 270;
  const alto = fondo + 46;
  const x0 = izquierda;
  const x1 = Math.max(x0 + 120, ancho - derecha);
  const x = (n: number) => x0 + ((n - xMin) / Math.max(1, xMax - xMin)) * (x1 - x0);
  const y = (d: number) => fondo - (d / techo) * (fondo - arriba);
  const marcasY = Array.from({ length: Math.round(techo / pasoY) + 1 }, (_, i) => i * pasoY);
  const pasoX = pasoEje((xMax - xMin) / 1.2);
  const marcasX = Array.from({ length: Math.floor(xMax / pasoX) + 1 }, (_, i) => i * pasoX).filter((n) => n >= xMin && n <= xMax);
  const linea = visibles.map((p, i) => `${i ? 'L' : 'M'}${x(p.camiones).toFixed(1)},${y(p.plazoMaxDias ?? 0).toFixed(1)}`).join('');
  const minima = datos.minima;
  const actual = datos.actual.cabe && (datos.actual.plazoMaxDias ?? Infinity) <= techo ? datos.actual : null;
  const etiquetaDerecha = (n: number) => x(n) < (x0 + x1) * 0.62;

  const mover = (event: ReactPointerEvent<SVGSVGElement>) => {
    const p = puntero(event);
    if (p.x < x0 - 12 || p.x > x1 + 12 || !visibles.length) { setFoco(null); return; }
    const n = xMin + ((p.x - x0) / (x1 - x0)) * (xMax - xMin);
    setFoco(visibles.reduce((mejor, punto) => (Math.abs(punto.camiones - n) < Math.abs(mejor.camiones - n) ? punto : mejor)));
  };
  const tip: Tip | null = foco ? {
    x: x(foco.camiones), y: y(foco.plazoMaxDias ?? 0),
    contenido: <>
      <strong>{t.flota.tip(contar(foco.camiones, t.camion, t.camiones), contar(foco.conductores, t.conductor, t.conductores))}</strong>
      <span className="tip-row">{t.flota.tipPlazo}<b>{dias(foco.plazoMaxDias ?? 0, t)}</b></span>
      <span className="tip-row">{t.flota.tipMedio}<b>{dias(foco.plazoMedioDias ?? 0, t)}</b></span>
      <span className="tip-row">{t.flota.tipEspera}<b>{dias(foco.esperaMediaDias ?? 0, t)}</b></span>
      <span className="tip-row">{t.flota.tipInversion}<b>{euros(foco.inversion)}</b></span>
    </>,
  } : null;

  return (
    <figure className="chart-figure">
      <div ref={ref} className="chart" style={{ minBlockSize: alto }}>
        {ancho > 0 && visibles.length > 0 && (
          <svg width={ancho} height={alto} role="img"
            aria-label={t.flota.aria(minima ? contar(minima.camiones, t.camion, t.camiones) : t.flota.ninguna, contar(objetivo, t.dia, t.dias))}
            onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setFoco(null)}>
            <g className="grid">{marcasY.map((v) => <line key={v} x1={x0} x2={x1} y1={y(v)} y2={y(v)} />)}</g>
            <g className="axis">
              {marcasY.map((v) => <text key={v} x={x0 - 10} y={y(v) + 4} textAnchor="end">{num(v)}</text>)}
              {marcasX.map((v) => <text key={v} x={x(v)} y={fondo + 18} textAnchor="middle">{num(v)}</text>)}
              <text className="axis-title" x={(x0 + x1) / 2} y={fondo + 38} textAnchor="middle">{t.flota.eje}</text>
              {conEtiquetaY && <text className="axis-title" x={x0 - 36} y={arriba - 18}>{t.flota.ejeY}</text>}
            </g>
            <line className="baseline" x1={x0} x2={x1} y1={fondo} y2={fondo} />
            {objetivo <= techo && (
              <g className="target-line">
                <line x1={x0} x2={x1} y1={y(objetivo)} y2={y(objetivo)} />
                <text className="halo" x={x1} y={y(objetivo) - 7} textAnchor="end">{t.flota.objetivoLinea(contar(objetivo, t.dia, t.dias))}</text>
              </g>
            )}
            <path className="fleet-line" d={linea} />
            {visibles.map((p) => (
              <circle key={p.camiones} className={`fleet-dot${(p.plazoMaxDias ?? 0) <= objetivo + 1e-9 ? ' fleet-dot--ok' : ''}`}
                cx={x(p.camiones)} cy={y(p.plazoMaxDias ?? 0)} r={foco?.camiones === p.camiones ? 5 : 3.2} />
            ))}
            {actual && (
              <g className="fleet-mark fleet-mark--actual">
                <circle cx={x(actual.camiones)} cy={y(actual.plazoMaxDias ?? 0)} r={8} />
                <text className="halo" x={x(actual.camiones) + (etiquetaDerecha(actual.camiones) ? 13 : -13)} y={y(actual.plazoMaxDias ?? 0) - 10}
                  textAnchor={etiquetaDerecha(actual.camiones) ? 'start' : 'end'}>{t.flota.marcaActual(num(actual.camiones))}</text>
              </g>
            )}
            {minima && (minima.plazoMaxDias ?? 0) <= techo && (
              <g className="fleet-mark fleet-mark--minima">
                <circle cx={x(minima.camiones)} cy={y(minima.plazoMaxDias ?? 0)} r={6.5} />
                <text className="halo value" x={x(minima.camiones) + (etiquetaDerecha(minima.camiones) ? 12 : -12)} y={y(minima.plazoMaxDias ?? 0) + 22}
                  textAnchor={etiquetaDerecha(minima.camiones) ? 'start' : 'end'}>{t.flota.marcaMinima(num(minima.camiones))}</text>
              </g>
            )}
            {foco && <g className="crosshair"><line x1={x(foco.camiones)} x2={x(foco.camiones)} y1={arriba - 4} y2={fondo} /></g>}
          </svg>
        )}
        <ChartTip tip={tip} ancho={ancho} />
      </div>
      {ocultos.length > 0 && visibles.length > 0 && (
        <figcaption className="chart-caption">
          {t.flota.fuera(visibles[0].camiones, contar(techo, t.dia, t.dias))}
          {` (${contar(ocultos[ocultos.length - 1].camiones, t.camion, t.camiones)}: ${dias(ocultos[ocultos.length - 1].plazoMaxDias ?? 0, t)})`}
        </figcaption>
      )}
    </figure>
  );
}

// ------------------------------------------------------------------ riesgo
export function RiskSection() {
  const t = useTextos(T);
  const [intento, setIntento] = useState(0);
  const carga = useApi<Riesgo>('/incertidumbre', intento);
  return (
    <section className="sheet" aria-labelledby="riesgo">
      <StripHead id="riesgo" title={t.riesgo.titulo}>
        {carga.estado === 'listo' && <span>{t.riesgo.sub(num(carga.datos.diseno.muestras))}</span>}
      </StripHead>
      <Cargado carga={carga} onRetry={() => setIntento((v) => v + 1)}>
        {(datos) => <RiskBody datos={datos} />}
      </Cargado>
    </section>
  );
}

function RiskBody({ datos }: { datos: Riesgo }) {
  const t = useTextos(T);
  const { plan, diseno } = datos;
  const prob = pct(plan.probAlgunaBajoUmbral, plan.probAlgunaBajoUmbral > 0 && plan.probAlgunaBajoUmbral < 0.01 ? 1 : 0);
  return <>
    <p className="answer">
      {t.riesgo.respuesta(plan.probAlgunaBajoUmbral === 0 ? '0' : prob)}
      {plan.sobrecosteMedioPct > 0 && t.riesgo.sobrecoste(pct(plan.sobrecosteMedioPct / 100, 1))}
    </p>
    <RiskHistogram datos={datos} />
    <Detalle label={t.riesgo.verCifras}>
      <dl className="facts-grid">
        <Fact label={t.riesgo.esperado} value={t.riesgo.esperadoValor(euros(plan.costeMedio), puntos(plan.sobrecosteMedioPct, 1))} />
        <Fact label={t.riesgo.intervalo} value={`${euros(plan.costeP5)} – ${euros(plan.costeP95)}`} />
        <Fact label={t.riesgo.bajo} value={t.riesgo.bajoValor(prob)} />
        <Fact label={t.riesgo.noches} value={t.riesgo.nochesValor(num(plan.nochesExtraMedia, 1))} />
        <Fact label={t.riesgo.frescura} value={t.riesgo.frescuraValor(pct(plan.frescuraMinP5, 1), pct(plan.frescuraMinPlan, 1))} />
      </dl>
      <h3 className="sheet-subhead">{t.riesgo.rutasTitulo}</h3>
      <DataTable label={t.riesgo.rutasTitulo} columns={[
        { label: t.riesgo.cols.ruta }, { label: t.riesgo.cols.noche, numeric: true }, { label: t.riesgo.cols.retraso, numeric: true },
        { label: t.riesgo.cols.retrasoP95, numeric: true }, { label: t.riesgo.cols.frescura, numeric: true }, { label: t.riesgo.cols.coste, numeric: true },
      ]} rows={datos.rutas.slice(0, 6).map((r) => ({
        id: r.id,
        cells: [<a key={r.id} href={`#rutas/${r.id}`}><Code>{r.id}</Code></a>, pct(r.probNocheExtra), t.riesgo.horas(num(r.retrasoMedioH, 1)),
          t.riesgo.horas(num(r.retrasoP95H, 1)), pct(r.frescuraP5, 1), euros(r.costeP95)],
      }))} />
      <p className="ledger-note">{t.riesgo.nota(pct(diseno.sesgo - 1), pct(diseno.sigma_tramo), num(Math.round(1 / diseno.prob_incidencia)),
        num(diseno.incidenciaH[0], 1), num(diseno.incidenciaH[1], 1), pct(diseno.sigma_descarga))}</p>
    </Detalle>
  </>;
}

function RiskHistogram({ datos }: { datos: Riesgo }) {
  const t = useTextos(T);
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [foco, setFoco] = useState<number | null>(null);
  const { histograma, coste, costeP5, costeP95 } = datos.plan;
  const desde = Math.min(coste, histograma[0]?.[0] ?? coste);
  const hasta = Math.max(coste, histograma.at(-1)?.[1] ?? coste);
  const margen = Math.max(1, (hasta - desde) * 0.04);
  const xMin = desde - margen;
  const xMax = hasta + margen;
  const maxCuenta = Math.max(1, ...histograma.map(([, , c]) => c));
  const x0 = 12;
  const arriba = 34;
  const fondo = 190;
  const alto = fondo + 46;
  const x1 = Math.max(x0 + 120, ancho - 12);
  const x = (v: number) => x0 + ((v - xMin) / (xMax - xMin)) * (x1 - x0);
  const y = (c: number) => fondo - (c / maxCuenta) * (fondo - arriba);
  const marcas = useMemo(() => {
    const ancho_ = xMax - xMin;
    const paso = ancho_ > 6000 ? 2000 : ancho_ > 2500 ? 1000 : ancho_ > 1000 ? 500 : 200;
    const lista: number[] = [];
    for (let v = Math.ceil(xMin / paso) * paso; v <= xMax; v += paso) lista.push(v);
    return lista;
  }, [xMin, xMax]);
  const mover = (event: ReactPointerEvent<SVGSVGElement>) => {
    const p = puntero(event);
    const v = xMin + ((p.x - x0) / (x1 - x0)) * (xMax - xMin);
    const i = histograma.findIndex(([a, b]) => v >= a && v <= b);
    setFoco(i >= 0 ? i : null);
  };
  const barra = foco !== null ? histograma[foco] : null;
  const tip: Tip | null = barra ? {
    x: x((barra[0] + barra[1]) / 2), y: y(barra[2]),
    contenido: <><strong>{t.riesgo.tip(euros(barra[0]), euros(barra[1]))}</strong><span>{t.riesgo.tipMuestras(barra[2])}</span></>,
  } : null;
  const planIzquierda = x(coste) < (x0 + x1) / 2;
  return (
    <figure className="chart-figure">
      <div ref={ref} className="chart" style={{ minBlockSize: alto }}>
        {ancho > 0 && (
          <svg width={ancho} height={alto} role="img" aria-label={t.riesgo.aria(euros(costeP5), euros(costeP95), euros(coste))}
            onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setFoco(null)}>
            <rect className="risk-band" x={x(costeP5)} y={arriba - 8} width={Math.max(1, x(costeP95) - x(costeP5))} height={fondo - arriba + 8} rx={4} />
            {histograma.map(([a, b, c], i) => (
              <path key={a} className={foco === i ? 'column column--focus' : 'column'} d={columna(x(a) + 1, Math.max(0, x(b) - x(a) - 2), fondo, y(c), 3)} />
            ))}
            <line className="baseline" x1={x0} x2={x1} y1={fondo} y2={fondo} />
            <g className="axis">
              {marcas.map((v) => <text key={v} x={x(v)} y={fondo + 18} textAnchor="middle">{euros(v)}</text>)}
              <text className="axis-title" x={(x0 + x1) / 2} y={fondo + 38} textAnchor="middle">{t.riesgo.eje}</text>
            </g>
            <g className="plan-line">
              <line x1={x(coste)} x2={x(coste)} y1={arriba - 14} y2={fondo} />
              <text className="halo value" x={x(coste) + (planIzquierda ? 8 : -8)} y={arriba - 18}
                textAnchor={planIzquierda ? 'start' : 'end'}>{t.riesgo.planLinea(euros(coste))}</text>
            </g>
          </svg>
        )}
        <ChartTip tip={tip} ancho={ancho} />
      </div>
    </figure>
  );
}

// ------------------------------------------------------------------ aprendizaje
/** Sección de la evaluación: lo aprendido, cómo se aprendió y si se sostiene en la prueba. */
export function LearningSection() {
  const t = useTextos(T);
  const carga = useApi<Aprendizaje>('/aprendizaje');
  if (carga.estado !== 'listo') return null;   // sin aprendizaje, el modelo usa el clásico y no hay nada que contar
  const datos = carga.datos;
  const significativa = datos.prueba.pValor < 0.05;
  const ahorro = datos.real.costeClasico - datos.real.costeAprendido;
  return (
    <section className="sheet" aria-labelledby="aprendizaje">
      <StripHead id="aprendizaje" title={t.aprende.titulo}>
        <span>{t.aprende.sub(datos.experiencia.entrenamiento, num(datos.experiencia.pedidosEntrenamiento))}</span>
      </StripHead>
      <p className="answer">{t.aprende.idea}</p>
      <ol className="learn-steps">
        {t.aprende.pasos(datos.rejilla.length, datos.experiencia.entrenamiento, num(datos.elegido.lambda, 1), num(datos.elegido.mu, 1), datos.experiencia.prueba)
          .map((paso) => <li key={paso.titulo}><strong>{paso.titulo}</strong><span>{paso.texto}</span></li>)}
      </ol>
      <p className="answer">
        {!datos.adoptado ? t.aprende.noAdoptado : <>
          {ahorro > 0 && t.aprende.ahorra(euros(ahorro), pct(ahorro / datos.real.costeClasico, 1))}
          {significativa ? t.aprende.seguro : t.aprende.pocoSeguro}
        </>}
      </p>
      <Detalle label={t.aprende.verCifras}>
        <p className="sheet-text">{t.aprende.texto}</p>
        <dl className="facts-grid">
          <Fact label={t.aprende.elegido} value={datos.adoptado
            ? t.aprende.elegidoValor(num(datos.activo.lambda, 1), num(datos.activo.mu, 1)) : t.aprende.clasico} />
          <Fact label={t.aprende.entrenamiento} value={t.aprende.mejora(puntos(datos.mejorEntrenamiento.entrenamientoPct))} />
          <Fact label={t.aprende.prueba} value={t.aprende.pruebaValor(puntos(-datos.prueba.mejoraPct), datos.prueba.gana, datos.prueba.empata, datos.prueba.pierde)} />
          <Fact label={t.aprende.significacion} value={pValor(datos.prueba.pValor)} />
          <Fact label={t.aprende.real} value={t.aprende.realValor(euros(datos.real.costeClasico), euros(datos.real.costeAprendido))} />
        </dl>
        <LearningGrid datos={datos} />
        <p className="ledger-note">{datos.adoptado ? t.aprende.honesto(significativa) : t.aprende.noAdoptado}</p>
        <p className="ledger-note">{t.aprende.repetir} <Code>uv run python scripts/aprender.py</Code> · {t.aprende.generado(fechaHora(datos.generado), num(datos.segundos))}</p>
      </Detalle>
    </section>
  );
}

function LearningGrid({ datos }: { datos: Aprendizaje }) {
  const t = useTextos(T);
  const lambdas = [...new Set(datos.rejilla.map((c) => c.lambda))].sort((a, b) => a - b);
  const mus = [...new Set(datos.rejilla.map((c) => c.mu))].sort((a, b) => a - b);
  const celda = new Map(datos.rejilla.map((c) => [`${c.lambda}|${c.mu}`, c.entrenamientoPct]));
  const extremo = Math.max(...datos.rejilla.map((c) => Math.abs(c.entrenamientoPct)), 0.01);
  const mejor = datos.mejorEntrenamiento;
  // Divergente: violeta cuanto más barato que el clásico, ámbar cuanto más caro, gris en el cero.
  const tono = (v: number) => {
    const fuerza = Math.round(10 + (Math.abs(v) / extremo) * 60);
    if (v < -0.0005) return { background: `color-mix(in srgb, var(--route) ${fuerza}%, var(--surface))`, color: fuerza > 42 ? '#ffffff' : undefined };
    if (v > 0.0005) return { background: `color-mix(in srgb, var(--amber-ink) ${Math.round(fuerza * 0.75)}%, var(--surface))`, color: fuerza > 56 ? '#ffffff' : undefined };
    return { background: 'var(--land)' };
  };
  return (
    <figure className="chart-figure learn-figure">
      <figcaption className="sheet-subhead">{t.aprende.rejilla}</figcaption>
      <ul className="chart-legend">
        <li><span className="key key--band learn-key--better" aria-hidden="true" />{t.aprende.leyendaMejor}</li>
        <li><span className="key key--band learn-key--worse" aria-hidden="true" />{t.aprende.leyendaPeor}</li>
      </ul>
      <div className="table-region" role="region" aria-label={t.aprende.rejilla} tabIndex={0}>
        <table className="heat">
          <thead><tr><th scope="col">{t.aprende.fila} \ {t.aprende.columna}</th>{mus.map((m) => <th key={m} scope="col" className="numeric">{num(m, 1)}</th>)}</tr></thead>
          <tbody>
            {lambdas.map((l) => (
              <tr key={l}>
                <th scope="row">{num(l, 1)}</th>
                {mus.map((m) => {
                  const v = celda.get(`${l}|${m}`) ?? 0;
                  const esMejor = l === mejor.lambda && m === mejor.mu;
                  const esClasico = l === 1 && m === 0;
                  return (
                    <td key={m} className="numeric heat-cell" style={tono(v)} data-best={esMejor || undefined}>
                      {puntos(v)}
                      {esMejor && <small>{t.aprende.mejorCelda}</small>}
                      {esClasico && <small>{t.aprende.clasicoCelda}</small>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
