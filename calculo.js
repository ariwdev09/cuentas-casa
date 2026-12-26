/* calculo.js — todas las cuentas de la app, sin pantalla ni internet (se prueban con node).
 * Registros: {id, k, t, x?, ...}. k = mov | prod | lim | fijo | depto | rapido | correo | dia | cfg. x = borrado. */
(function (raiz) {
  'use strict';
  const PR = typeof module !== 'undefined' ? require('./productos.js') : raiz.Prod;
  const DIA = 86400000;
  const r2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : 0; };
  const aUTC = iso => { const [a, m, d] = iso.split('-').map(Number); return Date.UTC(a, m - 1, d); };
  const deUTC = ms => new Date(ms).toISOString().slice(0, 10);
  const mas = (iso, n) => deUTC(aUTC(iso) + n * DIA);
  const entre = (a, b) => Math.round((aUTC(b) - aUTC(a)) / DIA);
  const local = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const CFG = { dia: 21, meta: 0, salidas: 2, plato: 0, menu: 10,
    mud: { fecha: '', alquiler: 0, tope: 0, adelanto: 1, garMin: 1, garMax: 2, fleteMin: 0, fleteMax: 0, otros: 0 } };
  const vivos = (rs, k) => rs.filter(r => r.k === k && !r.x);
  function cfg(rs) {
    const c = rs.find(r => r.id === 'cfg' && !r.x) || {};
    return { ...CFG, ...c, mud: { ...CFG.mud, ...(c.mud || {}) } };
  }

  /* El mes de la casa va de pago a pago (21 al 20), no del 1 al 30. */
  function ciclo(hoy, dia) {
    const ini = (a, m) => { const ult = new Date(Date.UTC(a, m + 1, 0)).getUTCDate(); return Date.UTC(a, m, Math.min(dia, ult)); };
    const [a, m] = hoy.split('-').map(Number);
    let desde = ini(a, m - 1), hasta = ini(a, m);
    if (aUTC(hoy) < desde) { hasta = desde; desde = ini(a, m - 2); }
    const d0 = deUTC(desde), d1 = deUTC(hasta - DIA);
    return { desde: d0, hasta: d1, dias: entre(d0, d1) + 1, van: entre(d0, hoy) + 1, quedan: entre(hoy, d1) + 1 };
  }

  const suma = (xs, f = x => x.monto) => r2(xs.reduce((s, x) => s + num(f(x)), 0));

  /* Lo que queda en casa de un producto: lo contado + lo comprado después − lo que se consume por día. */
  function producto(p, movs, ahora) {
    const compras = movs.filter(m => m.prod === p.id && num(m.cant) > 0).sort((a, b) => a.creado - b.creado);
    let consumo = num(p.consumo), estimado = false;
    if (!consumo && compras.length >= 2) {
      const dias = (compras[compras.length - 1].creado - compras[0].creado) / DIA;
      if (dias >= 3) { consumo = suma(compras.slice(0, -1), c => c.cant) / dias; estimado = true; }
    }
    // Avanza compra por compra: el stock nunca baja de cero entre una y otra.
    let stock = num(p.stock), t = p.stockT || p.t || ahora;
    for (const c of compras.filter(c => c.creado > t)) {
      stock = Math.max(0, stock - consumo * (c.creado - t) / DIA) + num(c.cant); t = c.creado;
    }
    stock = Math.max(0, stock - consumo * Math.max(0, ahora - t) / DIA);
    const ult = compras[compras.length - 1];
    const precio = ult && !ult.saco ? num(ult.monto) / num(ult.cant) : num(p.precio);
    return { ...p, consumoDia: consumo, estimado, queda: r2(stock), dias: consumo ? Math.floor(stock / consumo + 1e-9) : null,
      precioU: r2(precio), subio: num(p.precio) && precio > num(p.precio) * 1.1 ? r2(precio - num(p.precio)) : 0 };
  }

  /* ¿Conviene el saco? Solo si es más barato por unidad y se acaba antes de malograrse. */
  function saco(p, disponible) {
    const cant = num(p.sacoCant), precio = num(p.sacoPrecio), u = num(p.precioU);
    if (!cant || !precio || !u) return null;
    const porU = precio / cant, ahorroPct = Math.round((1 - porU / u) * 100);
    const dura = p.consumoDia ? Math.round(cant / p.consumoDia) : null;
    const max = num(p.vence) || 90;
    const ahorroMes = p.consumoDia ? r2((u - porU) * p.consumoDia * 30) : null;
    let ok = false, motivo;
    if (porU >= u) motivo = 'por unidad sale igual o más caro que comprar suelto';
    else if (dura == null) motivo = 'es más barato, pero falta saber cuánto consumen por día';
    else if (dura > max) motivo = `les duraría ${dura} días y se puede malograr antes (tope ${max})`;
    else if (disponible != null && precio > disponible) motivo = `conviene, pero cuesta S/ ${precio.toFixed(2)} y ahora no entra en lo disponible`;
    else { ok = true; motivo = `les dura ${dura} días y ahorran S/ ${ahorroMes.toFixed(2)} al mes`; }
    return { ok, porU: r2(porU), ahorroPct, dura, ahorroMes, motivo };
  }

  function mudanza(c, movs, hoy) {
    const m = c.mud, a = num(m.alquiler);
    const min = r2(a * (num(m.adelanto) + num(m.garMin)) + num(m.fleteMin) + num(m.otros));
    const max = r2(a * (num(m.adelanto) + num(m.garMax)) + num(m.fleteMax) + num(m.otros));
    const junto = suma(movs.filter(x => x.tipo === 'ahorro' && x.cat === 'Mudanza'));
    const dias = m.fecha ? Math.max(0, entre(hoy, m.fecha)) : null;
    const pd = falta => dias ? r2(falta / dias) : falta;
    return { min, max, junto, dias, faltaMin: r2(Math.max(0, min - junto)), faltaMax: r2(Math.max(0, max - junto)),
      diaMin: pd(Math.max(0, min - junto)), diaMax: pd(Math.max(0, max - junto)) };
  }

  function depto(d, c) {
    const mes = r2(num(d.alquiler) + num(d.mant) + num(d.pasajeDia) * 22);
    const entrada = r2(num(d.alquiler) * (num(d.adelanto) + num(d.garantia)));
    const tope = num(c.mud.tope), base = num(d.alquiler) + num(d.mant);
    return { ...d, mes, entrada, pasa: tope && base > tope ? r2(base - tope) : 0, m2sol: num(d.m2) ? r2(num(d.alquiler) / num(d.m2)) : null };
  }

  function analisis(rs, hoy, ahora = Date.now()) {
    const c = cfg(rs), ci = ciclo(hoy, num(c.dia) || 21), movs = vivos(rs, 'mov');
    const mes = movs.filter(m => m.fecha >= ci.desde && m.fecha <= ci.hasta);
    const gastos = mes.filter(m => m.tipo === 'gasto'), ing = mes.filter(m => m.tipo === 'ingreso');
    const ahorrado = suma(mes.filter(m => m.tipo === 'ahorro'));
    const fijos = vivos(rs, 'fijo').filter(f => !f.hasta || f.hasta >= ci.desde);
    const hechos = new Set(mes.map(m => m.fijo).filter(Boolean));
    const fechaFijo = f => { for (let i = 0; i < ci.dias; i++) { const d = mas(ci.desde, i); if (Number(d.slice(8)) === num(f.dia)) return d; } return ci.hasta; };
    // Lo que ya viene descontado de la boleta no se vuelve a restar.
    const pend = fijos.filter(f => !f.boleta && !hechos.has(f.id)).map(f => ({ ...f, fecha: fechaFijo(f) })).sort((a, b) => a.fecha < b.fecha ? -1 : 1);
    const porPagar = suma(pend.filter(f => f.tipo === 'gasto')), porCobrar = suma(pend.filter(f => f.tipo === 'ingreso'));
    const totG = suma(gastos), totI = suma(ing);
    const faltaMeta = Math.max(0, num(c.meta) - ahorrado);
    const enMano = r2(totI - totG - ahorrado);
    const libre = r2(enMano + porCobrar - porPagar - faltaMeta);
    // Se proyecta solo lo de todos los días: ni pagos fijos ni compras grandes de una sola vez.
    const diario = gastos.filter(m => !m.fijo && !m.unico), alcanza = ci.van >= 5;
    const proy = xs => r2(suma(xs) + suma(xs.filter(m => !m.fijo && !m.unico)) / ci.van * (ci.quedan - 1));
    const gastoFinal = alcanza ? r2(proy(gastos) + porPagar) : null;
    const ingDiario = ing.filter(m => !m.fijo && !m.unico);
    const ingresoFinal = alcanza ? r2(proy(ing) + porCobrar) : null;
    const cierre = alcanza ? r2(ingresoFinal - gastoFinal - Math.max(ahorrado, num(c.meta))) : null;

    const lims = Object.fromEntries(vivos(rs, 'lim').map(l => [l.cat, num(l.monto)]));
    const cats = [...new Set([...gastos.map(g => g.cat), ...Object.keys(lims).filter(k => lims[k] > 0)])].map(cat => {
      const xs = gastos.filter(g => g.cat === cat), va = suma(xs), lim = lims[cat] || 0;
      return { cat, va, lim, veces: xs.length, pct: totG ? Math.round(va / totG * 100) : 0, uso: lim ? Math.round(va / lim * 100) : null, final: alcanza ? proy(xs) : null };
    }).sort((a, b) => b.va - a.va);

    // Lo comprado dentro de una lista (leche, pan…) también cuenta para el stock del producto.
    const fichas = vivos(rs, 'prod').map(p => ({ id: p.id, u: p.unidad, k: PR.clave(p.nombre) }));
    const dentro = movs.filter(m => m.items && !m.prod).flatMap(m => PR.renglones(m).flatMap(i => fichas.filter(f => f.k === PR.clave(i.n) && (!i.u || !f.u || i.u === f.u)).map(f => ({ prod: f.id, cant: i.c, monto: i.m, creado: m.creado }))));
    const compradas = movs.concat(dentro);
    const prods = vivos(rs, 'prod').map(p => producto(p, compradas, ahora)).map(p => ({ ...p, saco: saco(p, libre) }));
    const comprar = prods.filter(p => p.falta || (p.dias != null && p.dias <= (num(p.aviso) || 3)));
    const mud = mudanza(c, movs, hoy);
    const salidas = gastos.filter(g => g.cat === 'Comer fuera' && !g.menu);
    const menus = gastos.filter(g => g.menu);
    // Un pago del banco sigue pendiente hasta explicar todo su monto.
    const dicho = {}; movs.forEach(m => { if (m.correo) dicho[m.correo] = r2((dicho[m.correo] || 0) + num(m.monto)); });
    const correos = vivos(rs, 'correo').filter(m => m.estado === 'pendiente').map(m => ({ ...m, falta: r2(num(m.monto) - (dicho[m.id] || 0)) })).filter(m => m.falta > 0.009).sort((a, b) => a.fecha < b.fecha ? 1 : -1);
    const descubierto = r2(Math.max(0, totG + ahorrado - totI));
    const sinDetallar = gastos.filter(m => m.cat === 'Comida' && !m.sd && m.fecha >= mas(hoy, -10) && PR.sinDetalle(m) >= 10).sort((a, b) => a.fecha < b.fecha ? 1 : -1);
    const rk = PR.ranking(movs, { desde: mas(hoy, -90), hasta: hoy });

    const al = [], S = n => 'S/ ' + Number(n).toFixed(2);
    const hayDatos = movs.length > 0;
    if (hayDatos && libre < 0) al.push({ n: 3, txt: `Lo que tienen no cubre los pagos que faltan${faltaMeta ? ' y la meta de ahorro' : ''}: faltan ${S(-libre)}.`, ir: 'plan' });
    else if (cierre != null && cierre < 0) al.push({ n: 2, txt: `A este ritmo cierran el mes con ${S(-cierre)} menos de lo que necesitan.`, ir: 'plan' });
    for (const k of cats) if (k.lim) {
      if (k.va > k.lim) al.push({ n: 3, txt: `${k.cat}: se pasaron del límite por ${S(k.va - k.lim)}.`, ir: 'gastos' });
      else if (k.uso >= 80) al.push({ n: 2, txt: `${k.cat}: ya usaron el ${k.uso}% del límite y quedan ${ci.quedan} días.`, ir: 'plan' });
      else if (k.final > k.lim) al.push({ n: 1, txt: `${k.cat}: a este ritmo se pasan del límite por ${S(k.final - k.lim)}.`, ir: 'plan' });
    }
    if (num(c.salidas) && salidas.length >= num(c.salidas)) al.push({ n: 2, txt: `Ya comieron fuera ${salidas.length} ${salidas.length === 1 ? 'vez' : 'veces'} (tope: ${c.salidas}). Lo que queda del mes, en casa.`, ir: 'plan' });
    for (const f of pend) if (f.tipo === 'gasto') {
      const d = entre(hoy, f.fecha);
      if (d < 0) al.push({ n: 2, txt: `${f.nombre} (${S(f.monto)}) venció hace ${-d} ${d === -1 ? 'día' : 'días'} y no está anotado.`, ir: 'plan' });
      else if (d <= 3) al.push({ n: 1, txt: `${f.nombre}: pagar ${S(f.monto)} ${d === 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`}.`, ir: 'plan' });
    }
    if (descubierto >= 1) al.push({ n: 2, txt: `Gastaron ${S(descubierto)} más de lo que anotaron como ingreso. Falta decir de dónde salió.`, ir: 'ingresos' });
    if (comprar.length) al.push({ n: 1, txt: `Por comprar: ${comprar.map(p => p.nombre).join(', ')}.`, ir: 'compras' });
    if (correos.length) al.push({ n: 1, txt: `${correos.length} ${correos.length === 1 ? 'movimiento del banco' : 'movimientos del banco'} sin explicar: ${S(suma(correos, m => m.falta))}.`, ir: 'gastos' });
    if (hayDatos && mud.dias != null && mud.faltaMin > 0) {
      if (mud.dias === 0) al.push({ n: 3, txt: `Llegó la fecha de la mudanza y faltan ${S(mud.faltaMin)} como mínimo.`, ir: 'mudanza' });
      else if (mud.diaMin * ci.quedan > Math.max(0, libre + faltaMeta) && mud.dias >= ci.quedan) al.push({ n: 2, txt: `Para la mudanza toca separar ${S(mud.diaMin)} al día y hoy no alcanza.`, ir: 'mudanza' });
    }
    const ultima = movs.reduce((u, m) => m.fecha > u && m.fecha <= hoy ? m.fecha : u, '');
    if (ultima && entre(ultima, hoy) >= 2) al.push({ n: 1, txt: `No anotan nada desde hace ${entre(ultima, hoy)} días. Sin eso, las cuentas no son reales.`, ir: 'casa' });
    al.sort((a, b) => b.n - a.n);

    const co = [];
    for (const p of prods) if (p.saco && p.saco.ok) co.push({ ahorro: p.saco.ahorroMes, txt: `Compren ${p.nombre} por saco: sale ${p.saco.ahorroPct}% más barato por ${p.unidad}, ${p.saco.motivo}.` });
    if (menus.length && num(c.plato)) {
      const platos = suma(menus, m => m.platos || 1), dif = r2(suma(menus) - platos * num(c.plato));
      if (dif > 0) co.push({ ahorro: dif, txt: `Este mes pagaron ${platos} ${platos === 1 ? 'menú' : 'menús'}. Cocinando habrían gastado ${S(dif)} menos.` });
    }
    if (alcanza && cats.length && cats[0].pct >= 30) co.push({ ahorro: r2(cats[0].va * 0.1), txt: `Lo que más pesa es ${cats[0].cat}: ${cats[0].pct}% de los gastos. Bajarlo 10% deja ${S(cats[0].va * 0.1)}.` });
    for (const p of rk) {
      const pq = PR.paquete(p), ya = prods.some(q => q.saco && PR.clave(q.nombre) === PR.clave(p.n));
      if (pq && pq.ok && !ya) co.push({ ahorro: p.total / 100, txt: `${p.n}: ${pq.txt}` });
      if (p.barata) co.push({ ahorro: r2((p.barata.cara.p - p.barata.p) * p.cant), txt: `${p.n} sale más barato en ${p.barata.n} (${S(p.barata.p)}) que en ${p.barata.cara.n} (${S(p.barata.cara.p)}).` });
      if (p.subio && !prods.some(q => q.subio && PR.clave(q.nombre) === PR.clave(p.n))) co.push({ ahorro: 0, txt: `${p.n} subió ${S(p.subio)}${p.u ? ' por ' + p.u : ''} frente a sus compras anteriores.` });
    }
    for (const p of prods) if (p.subio) co.push({ ahorro: 0, txt: `${p.nombre} subió ${S(p.subio)} por ${p.unidad}. Comparen en otro puesto.` });
    for (const f of fijos) if (f.hasta && entre(hoy, f.hasta) >= 0 && entre(hoy, f.hasta) <= 92) co.push({ ahorro: num(f.monto), txt: `«${f.nombre}» termina el ${f.hasta.split('-').reverse().join('/')}. Esos ${S(f.monto)} al mes pueden ir directo al ahorro.` });
    co.sort((a, b) => b.ahorro - a.ahorro);

    return { c, ci, mes, totG, totI, ahorrado, enMano, libre, porDia: r2(Math.max(0, libre) / ci.quedan), pend, porPagar, porCobrar, faltaMeta,
      gastoFinal, ingresoFinal, cierre, promedio: r2(suma(diario) / ci.van), ingPromedio: r2(suma(ingDiario) / ci.van), cats, prods, comprar, mud,
      salidas: salidas.length, menus: menus.length, correos, alertas: al, consejos: co.slice(0, 8), descubierto, sinDetallar, rk, fijos, hayDatos };
  }

  /* ---------- de quién viene cada ingreso ---------- */
  const POR_CAT = { Sueldo: 'mama', 'Ingreso del día': 'papa', Alquiler: 'alquiler' };
  const fuente = m => m.de || POR_CAT[m.cat] || 'otro';

  function ingresos(rs, a, hoy) {
    const ing = a.mes.filter(m => m.tipo === 'ingreso'), por = { mama: 0, papa: 0, alquiler: 0, otro: 0 };
    ing.forEach(m => { por[fuente(m)] = r2(por[fuente(m)] + num(m.monto)); });
    // Boleta: lo que gana, lo que le descuentan y lo que llega.
    const fijoDe = f => a.fijos.find(x => x.tipo === 'ingreso' && fuente(x) === f);
    const sueldo = fijoDe('mama'), alquiler = fijoDe('alquiler'), desc = a.fijos.filter(f => f.boleta);
    const bruto = num(a.c.bruto), descTotal = suma(desc), neto = sueldo ? num(sueldo.monto) : 0;
    const sinExplicar = bruto && neto ? r2(bruto - descTotal - neto) : 0;
    // Día a día de papá, desde la primera vez que se anotó algo suyo.
    const suyos = vivos(rs, 'mov').filter(m => m.tipo === 'ingreso' && fuente(m) === 'papa' && m.cat === 'Ingreso del día');
    const primera = suyos.reduce((f, m) => !f || m.fecha < f ? m.fecha : f, '');
    const libres = new Set(vivos(rs, 'dia').filter(d => d.libre).map(d => d.fecha)), dias = [];
    for (let i = 0; i < a.ci.dias; i++) {
      const f = mas(a.ci.desde, i), monto = suma(suyos.filter(m => m.fecha === f));
      dias.push({ fecha: f, monto, libre: libres.has(f), futuro: f > hoy, falta: !!primera && f >= primera && f < hoy && !monto && !libres.has(f) });
    }
    const con = dias.filter(d => d.monto > 0);
    return { por, total: a.totI, bruto, desc, descTotal, neto, sinExplicar, sueldo, alquiler, dias, trabajados: con.length,
      promedio: con.length ? r2(suma(con) / con.length) : 0, mejor: con.reduce((m, d) => !m || d.monto > m.monto ? d : m, null),
      faltan: dias.filter(d => d.falta), hoy: dias.find(d => d.fecha === hoy), paraPago: entre(hoy, mas(a.ci.hasta, 1)) };
  }

  /* Revisar gastos: cada uno dice si hacía falta o se podía evitar. */
  function revision(a) {
    const g = a.mes.filter(m => m.tipo === 'gasto' && !m.fijo);
    return { faltan: g.filter(m => !m.rev), evitable: suma(g.filter(m => m.rev === 'no')), hechos: g.filter(m => m.rev).length, total: g.length };
  }

  /* De cada 10 soles que entran, ¿a dónde van? Reparte 10 monedas que siempre suman 10. */
  function monedas(a) {
    const base = Math.max(a.totI, r2(a.totG + a.ahorrado));
    if (!base) return [];
    let xs = a.cats.filter(k => k.va > 0).map(k => ({ que: k.cat, v: k.va }));
    if (xs.length > 5) xs = [...xs.slice(0, 4), { que: 'Lo demás', v: suma(xs.slice(4), x => x.v) }];
    if (a.ahorrado) xs.push({ que: 'Ahorro', v: a.ahorrado });
    const queda = r2(base - a.totG - a.ahorrado);
    if (queda > 0) xs.push({ que: 'Queda', v: queda });
    xs.forEach(x => { x.ex = x.v / base * 10; x.n = Math.floor(x.ex + 1e-9); });
    let resto = 10 - xs.reduce((s, x) => s + x.n, 0);
    [...xs].sort((p, q) => (q.ex - q.n) - (p.ex - p.n)).forEach(x => { if (resto > 0) { x.n++; resto--; } });
    return xs;
  }

  /* Las 12 ventanas de la casa: cuántas siguen encendidas. */
  function ventanas(a) {
    const total = a.totI + a.porCobrar;
    if (!total) return null;
    const n = Math.round(12 * Math.max(0, a.libre) / total);
    return Math.min(12, a.libre > 0 ? Math.max(1, n) : 0);
  }

  /* Compara el dinero que tienen de verdad con el que dicen las cuentas. */
  function cuadre(a, real) {
    const dif = r2(num(real) - a.enMano);
    return { dif, tipo: Math.abs(dif) < 1 ? 'ok' : dif > 0 ? 'ingreso' : 'gasto' };
  }

  const porDiaGasto = (a, hoy) => Array.from({ length: a.ci.dias }, (_, i) => { const f = mas(a.ci.desde, i); return { fecha: f, monto: suma(a.mes.filter(m => m.tipo === 'gasto' && m.fecha === f)), futuro: f > hoy }; });

  /* ¿Podemos salir a comer? */
  function salir(a, costo) {
    costo = num(costo);
    if (!costo) return null;
    if (!a.hayDatos || !a.totI && !a.porCobrar) return { ok: false, txt: 'Primero anoten los ingresos del mes; sin eso no se puede saber.' };
    if (num(a.c.salidas) && a.salidas >= num(a.c.salidas)) return { ok: false, txt: `Este mes no: ya salieron ${a.salidas} de ${a.c.salidas} veces.` };
    const lim = a.cats.find(k => k.cat === 'Comer fuera');
    if (lim && lim.lim && lim.va + costo > lim.lim) return { ok: false, txt: `No: pasarían el límite de comer fuera por S/ ${(lim.va + costo - lim.lim).toFixed(2)}.` };
    const queda = a.libre - costo;
    if (queda < 0) return { ok: false, txt: `No: faltarían S/ ${(-queda).toFixed(2)} para los pagos y el ahorro.` };
    const pd = queda / a.ci.quedan;
    if (a.ci.van >= 5 && pd < a.promedio) return { ok: false, txt: `Mejor no: quedarían S/ ${pd.toFixed(2)} por día y vienen gastando S/ ${a.promedio.toFixed(2)}.` };
    return { ok: true, txt: `Sí se puede. Después quedan S/ ${pd.toFixed(2)} por día hasta el ${a.ci.hasta.slice(8)}/${a.ci.hasta.slice(5, 7)}.` };
  }

  /* Une dos copias: gana el cambio más reciente de cada registro. */
  function unir(mapa, nuevos) {
    const cambiados = [];
    for (const n of nuevos) {
      if (!n || typeof n.id !== 'string' || !n.k) continue;
      const v = mapa[n.id];
      if (!v || n.t > v.t) { mapa[n.id] = n; cambiados.push(n.id); }
    }
    return cambiados;
  }

  const api = { num, r2, local, mas, entre, ciclo, cfg, vivos, producto, saco, mudanza, depto, analisis, salir, unir, fuente, ingresos, revision, monedas, ventanas, porDiaGasto, cuadre, suma, CFG };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Calc = api;
})(typeof self !== 'undefined' ? self : this);
