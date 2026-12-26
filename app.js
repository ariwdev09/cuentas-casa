/* app.js — pantalla, guardado en el equipo y sincronización. Las cuentas están en calculo.js. */
(function () {
  'use strict';
  const C = Calc, $ = s => document.querySelector(s);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const S = n => (n < 0 ? '−' : '') + 'S/\u00a0' + Math.abs(Number(n) || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fch = iso => iso ? iso.slice(8) + '/' + iso.slice(5, 7) : '';
  const GASTO = ['Comida', 'Comer fuera', 'Pasajes', 'Casa y servicios', 'Salud', 'Estudios', 'Deudas', 'Ropa', 'Otros'];
  const INGRESO = ['Sueldo', 'Ingreso del día', 'Alquiler', 'Otros ingresos', 'Dinero de antes', 'Préstamo'];
  const AHORRO = ['Mudanza', 'Emergencias', 'Otra meta'];
  const CATS = { gasto: GASTO, ingreso: INGRESO, ahorro: AHORRO };

  /* ---------- guardado en este equipo ---------- */
  const lee = (k, d) => { try { return JSON.parse(localStorage.getItem('casa.' + k)) ?? d; } catch { return d; } };
  const pon = (k, v) => { try { localStorage.setItem('casa.' + k, JSON.stringify(v)); return true; } catch { avisar('Este equipo no tiene espacio: no se guardó. Libera memoria.'); return false; } };
  let datos = lee('datos', {}), pend = new Set(lee('pend', [])), red = lee('red', null), yo = lee('yo', ''), planes = lee('planes', []), ultima = lee('ultima', 0);
  const lista = () => Object.values(datos);
  const persistir = () => pon('datos', datos) && pon('pend', [...pend]);
  const uid = k => k + ':' + crypto.randomUUID();

  function guardar(r) {
    const antes = datos[r.id];
    datos[r.id] = { ...r, t: Math.max(Date.now(), (antes ? antes.t : 0) + 1) };
    pend.add(r.id);
    const ok = persistir();
    if (!ok) { if (antes) datos[r.id] = antes; else delete datos[r.id]; }
    pintar(); programar();
    return ok;
  }
  /* Varios cambios de una vez: se guarda y se dibuja una sola vez. */
  function varios(rs) { rs.forEach(r => { datos[r.id] = { ...r, t: Math.max(Date.now(), ((datos[r.id] || {}).t || 0) + 1) }; pend.add(r.id); }); persistir(); pintar(); programar(); }
  function falta(ns, u) { varios(ns.map(n => { const p = C.vivos(lista(), 'prod').find(x => Prod.clave(x.nombre) === Prod.clave(n)); return p ? { ...p, falta: 1 } : { id: uid('prod'), k: 'prod', nombre: Prod.nombre(n), unidad: u || Prod.dato(n).u || 'unidad', aviso: 3, falta: 1 }; })); }
  const borrar = id => guardar({ ...datos[id], x: 1 });

  // Otra pestaña abierta en el mismo equipo
  addEventListener('storage', e => { if (e.key === 'casa.datos') { C.unir(datos, Object.values(lee('datos', {}))); lee('pend', []).forEach(i => pend.add(i)); if (!escribiendo()) pintar(); } });

  /* ---------- sincronización ---------- */
  let ocupado = false, falla = '', reloj, completo = true, porPintar = false;
  const programar = (ms = 1200) => { clearTimeout(reloj); reloj = setTimeout(sincronizar, ms); };
  const urlValida = u => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) || (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && u.startsWith(location.origin + '/'));
  async function sincronizar(aviso) {
    if (!red || ocupado) return;
    if (!navigator.onLine) { falla = 'red'; return estado(); }
    ocupado = true; estado();
    let sigue = false;
    try {
      const env = [...pend].slice(0, 300).map(i => datos[i]).filter(Boolean);
      // Al abrir se baja todo: si alguien borró filas en la hoja, el número de orden se repite y «solo lo nuevo» dejaría gastos sin llegar.
      const todo = completo, corte = AbortSignal.timeout ? AbortSignal.timeout(40000) : undefined;
      const r = await fetch(red.u, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ clave: red.c, desde: todo ? 0 : red.orden || 0, cambios: env }), signal: corte });
      const j = await r.json();
      if (!j.ok) throw Object.assign(new Error(j.error), { clave: j.error === 'sin permiso' });
      env.forEach(x => { if (datos[x.id] && datos[x.id].t === x.t) pend.delete(x.id); });
      C.unir(datos, j.cambios || []).forEach(i => pend.delete(i));
      if (persistir()) { completo = j.orden < (red.orden || 0) && !todo; red.orden = j.orden; pon('red', red); }
      if (Array.isArray(j.planes)) { planes = j.planes; pon('planes', planes); }
      ultima = Date.now(); pon('ultima', ultima); falla = '';
      sigue = pend.size > 0 || completo;
      if (aviso === true) avisar('Todo al día');
    } catch (e) { falla = e.clave ? 'clave' : 'red'; if (aviso === true) avisar(e.clave ? 'La clave de la casa ya no sirve. Conecta otra vez en Ajustes.' : 'No se pudo conectar. Lo anotado está guardado aquí.'); }
    ocupado = false;
    if (!escribiendo()) pintar(); else { porPintar = true; estado(); }
    if (sigue) programar(300);
  }
  const escribiendo = () => $('#dlg').open || $('#hoja').open || (document.activeElement && /INPUT|SELECT/.test(document.activeElement.tagName));
  // Lo que llegó mientras alguien escribía se muestra apenas termina.
  document.addEventListener('focusout', () => setTimeout(() => { if (porPintar && !escribiendo()) pintar(); }, 250));
  function estado() {
    const b = $('#estado'), n = pend.size;
    b.className = !red || falla || n ? 'mal' : '';
    b.textContent = !red ? 'Solo en este equipo' : ocupado ? 'Sincronizando…' : falla === 'clave' ? 'Reconectar' : falla || !navigator.onLine ? (n ? `Sin conexión · ${n} por subir` : 'Sin conexión') : n ? `${n} por subir` : 'Al día';
  }
  addEventListener('online', () => sincronizar()); addEventListener('offline', estado);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { sincronizar(); if (!escribiendo()) pintar(); } });
  setInterval(() => { if (!document.hidden) sincronizar(); }, 60000);

  /* ---------- piezas ---------- */
  let tAviso;
  function avisar(t, deshacer) {
    const a = $('#aviso'); a.textContent = t;
    if (deshacer) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Deshacer'; b.onclick = () => { deshacer(); avisar('Deshecho'); }; a.append(b); }
    a.classList.add('ver'); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('ver'), deshacer ? 6000 : 3500);
  }
  const opc = (xs, v) => xs.map(x => { const [a, b] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(a)}"${String(a) === String(v ?? '') ? ' selected' : ''}>${esc(b)}</option>`; }).join('');
  const quienes = () => { const p = C.cfg(lista()).personas; return p && p.length ? p : ['Mamá', 'Papá', 'Yo']; };

  const conElegir = v => [...(quienes().includes(v) ? [] : [['', 'Elegir…']]), ...quienes()];

  /* campos: [nombre, etiqueta, tipo, valor, opciones] */
  function ficha(titulo, campos, listo, extra = {}) {
    const f = $('#dlgf');
    f.innerHTML = `<h2>${esc(titulo)}</h2>${extra.nota ? `<p class="nota">${esc(extra.nota)}</p><br>` : ''}` + campos.map(([n, e, t, v, o]) =>
      t === 'si' ? `<label class="fila"><input type="checkbox" name="${n}"${v ? ' checked' : ''}>${esc(e)}</label>`
        : `<label>${esc(e)}${t === 'lista' ? `<select name="${n}">${opc(o, v)}</select>`
          : `<input name="${n}" ${t === 'num' ? 'inputmode="decimal" type="text"' : `type="${t === 'fecha' ? 'date' : 'text'}"`} maxlength="120" autocomplete="off" value="${esc(v)}">`}</label>`).join('') +
      `<p class="err" role="alert"></p><div class="bot"><button class="si" type="submit">${esc(extra.boton || 'Guardar')}</button><button type="button" data-a="cerrar">Cancelar</button>${extra.borrar ? '<button type="button" class="malo" id="dlgx">Borrar</button>' : ''}</div>`;
    f.onsubmit = e => {
      e.preventDefault();
      const v = {};
      for (const [n, et, t] of campos) {
        const i = f.elements[n];
        v[n] = t === 'si' ? i.checked : t === 'num' ? C.num(i.value) : i.value.trim();
        if (t === 'num' && i.value.trim() && (!/^\d+([.,]\d+)?$/.test(i.value.trim()))) { f.querySelector('.err').textContent = `Revisa «${et}»: va un número, por ejemplo 12.50`; i.focus(); return; }
      }
      const err = listo(v);
      if (err) f.querySelector('.err').textContent = err; else $('#dlg').close();
    };
    const x = $('#dlgx'); if (x) x.onclick = () => { if (x.dataset.ok) { $('#dlg').close(); extra.borrar(); } else { x.dataset.ok = 1; x.textContent = 'Sí, borrar'; } };
    $('#dlg').showModal();
  }

  /* ---------- pantallas ---------- */
  let ver = 'casa', sub = 'mes', nuevo = { tipo: 'gasto', cat: 'Comida' }, filtro = { quien: '', cat: '', per: '' }, salida = '', real = '', luego = lee('luego', ''), sg = 'resumen', pf = { per: 'mes', mom: '', cat: 'Comida', abierto: '' }, busca = '', A, G, V = null, Vantes = 0;
  const { icono } = Dib, NAV = { casa: 'Casa', ingresos: 'Ingresos', gastos: 'Gastos', compras: 'Compras', plan: 'Plan' };
  const F = { mama: ['Mamá', 'Sueldo'], papa: ['Papá', 'Ingreso del día'], alquiler: ['Primer piso', 'Alquiler'], otro: ['Otros', 'Otros ingresos'] };
  const clave = q => q === 'Mamá' ? 'mama' : q === 'Papá' ? 'papa' : 'otro';
  const quienDe = { Sueldo: 'Mamá', 'Ingreso del día': 'Papá' };
  const av = q => `<span class="av ${clave(q)}" aria-hidden="true">${esc((q || '?')[0])}</span>`;
  const gi = (n, c = '') => `<span class="gi ${c}">${icono(n)}</span>`;
  const DS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'], diaS = f => `${DS[new Date(f + 'T12:00').getDay()]} ${fch(f)}`;
  const cuenta = (k, n) => `<b data-n="${k}" data-v="${n}">${S(n)}</b>`;
  const E = n => 'S/\u00a0' + Math.round(n).toLocaleString('es-PE');
  const riel = (pct, c = '', txt = '') => `<span class="riel ${c}" role="img" aria-label="${esc(txt || Math.round(pct) + '%')}"><i data-w="${Math.max(0, Math.min(100, pct))}%"></i></span>`;
  const medida = (n, u) => `${n} ${esc(n === 1 || u === 'kg' ? u : u + (/[dn]$/.test(u) ? 'es' : 's')).replace('galónes', 'galones')}`;
  const titulo = m => { if (m.nota) return m.nota; const xs = Prod.renglones(m).map(i => i.n); return xs.length ? xs.slice(0, 3).join(', ') + (xs.length > 3 ? ` y ${xs.length - 3} más` : '') : m.cat; };
  const linea = m => { const sd = m.cat === 'Comida' && !m.sd ? Prod.sinDetalle(m) : 0; return `<li>${gi(m.cat, m.tipo === 'ingreso' ? C.fuente(m) : '')}<div><h3>${esc(titulo(m))}</h3><span class="nota">${[titulo(m) !== m.cat ? m.cat : '', m.quien, m.tienda, sd >= 1 ? `falta detallar ${S(sd)}` : '', m.rev === 'no' ? 'se podía evitar' : ''].filter(Boolean).map(esc).join(' · ')}</span></div><div class="m ${m.tipo === 'ingreso' ? 'mas' : ''}">${m.tipo === 'ingreso' ? '+' : '−'} ${S(m.monto)}<br><button class="link" data-a="editar" data-id="${esc(m.id)}">Cambiar</button></div></li>`; };
  const porDias = xs => { let d = ''; return `<ul>${xs.map(m => (m.fecha !== d ? `<li class="dh">${diaS(d = m.fecha)}</li>` : '') + linea(m)).join('')}</ul>`; };
  const orden = xs => xs.slice().sort((a, b) => a.fecha === b.fecha ? b.creado - a.creado : a.fecha < b.fecha ? 1 : -1);
  const pendDe = cat => A.pend.find(f => f.tipo === 'ingreso' && f.cat === cat);
  const cab = (ic, t, s, c = '') => `<div class="cab">${gi(ic, c)}<div><h2>${t}</h2>${s ? `<p class="nota">${s}</p>` : ''}</div></div>`;

  /* Columnas por día: se recorren con el dedo, el mouse o las flechas. */
  const graf = {};
  function columnas(k, xs, c, que) {
    graf[k] = xs; const max = Math.max(1, ...xs.map(x => x.monto));
    return `<div class="dias ${c}" data-g="${k}" tabindex="0" role="img" aria-label="${esc(que)}: total ${S(C.suma(xs))}. Usa las flechas para ver cada día.">${xs.map(x => `<i class="${x.monto ? 'hay' : x.falta ? 'falta' : ''}" data-h="${x.monto ? Math.max(4, x.monto / max * 100) : 0}%"></i>`).join('')}</div>
      <div class="eje"><span>${fch(xs[0].fecha)}</span><span>${fch(xs[15].fecha)}</span><span>${fch(xs[xs.length - 1].fecha)}</span></div><p class="lee" data-l="${k}" aria-live="polite">${que === 'Papá' ? 'Toca el gráfico para ver un día' : 'Toca el gráfico para ver cuánto gastaron ese día'}</p>`;
  }
  function leer(g, i) {
    const x = graf[g.dataset.g][i]; if (!x) return;
    g.dataset.i = i; [...g.children].forEach((b, j) => b.classList.toggle('sel', j === i));
    document.querySelector(`[data-l=${g.dataset.g}]`).textContent = `${diaS(x.fecha)}: ${x.monto ? S(x.monto) : x.futuro ? 'todavía no llega' : x.libre ? 'no trabajó' : x.falta ? 'sin anotar' : 'nada'}`;
  }

  /* Lo que le toca a quien usa el equipo. */
  function toca() {
    if (!quienes().includes(yo)) return `<section class="hoja toca"><h2>¿Quién usa este equipo?</h2><p class="nota">Así cada cosa queda anotada con su nombre.</p><div class="pers mt">${quienes().map(q => `<button type="button" data-a="soy" data-v="${esc(q)}">${av(q)}${esc(q)}</button>`).join('')}</div></section>`;
    const h = G.hoy, rev = C.revision(A), xs = [];
    if (yo === 'Papá') xs.push(h && h.monto ? `<section class="hoja toca">${cab('Ingreso del día', `Hoy trajiste ${S(h.monto)}`, 'Ya está anotado.')}</section>`
      : h && h.libre ? '' : `<section class="hoja toca">${cab('Ingreso del día', '¿Cuánto trajiste hoy?', '')}${formPapa()}</section>`);
    if (yo === 'Mamá') { const s = pendDe('Sueldo'); if (s) xs.push(`<section class="hoja toca">${cab('Sueldo', '¿Ya te pagaron este mes?', `Se espera ${S(s.monto)}`)}<div class="bot"><button data-a="fijoOk" data-id="${esc(s.id)}">Sí, ya me pagaron</button></div></section>`); }
    const c = A.correos.find(m => m.quien === yo) || A.correos[0], sd = A.sinDetallar[0];
    if (c) xs.push(`<section class="hoja toca">${cab('correo', `${esc(c.quien || 'El banco')}: ${c.clase === 'ingreso' ? 'recibió' : c.clase === 'retiro' ? 'sacó' : 'pagó'} ${S(c.falta)}`, `${esc(c.destino)} · ${diaS(c.fecha)}. ${c.clase === 'ingreso' ? '¿De dónde vino?' : '¿En qué se fue?'}${A.correos.length > 1 ? ` Hay ${A.correos.length} por explicar.` : ''}`)}<div class="bot">${botonesCorreo(c)}</div></section>`);
    xs.push(faltaIngreso());
    if (sd) xs.push(`<section class="hoja toca">${cab('Comida', `${esc(titulo(sd))} · ${S(sd.monto)}`, `${diaS(sd.fecha)}. ¿Qué compraron? Falta detallar ${S(Prod.sinDetalle(sd))}`)}<div class="bot"><button data-a="editar" data-id="${esc(sd.id)}">Poner los productos</button><button data-a="sinDet" data-id="${esc(sd.id)}">No me acuerdo</button></div></section>`);
    if (rev.faltan.length) xs.push(revisar(rev));
    return xs.filter(Boolean).slice(0, 3).join('');
  }
  /* Gastaron más de lo que dicen que entró: se pregunta todos los días hasta aclararlo. */
  function faltaIngreso() {
    if (A.descubierto < 1 || luego === C.local()) return '';
    const s = pendDe('Sueldo');
    return `<section class="hoja toca">${cab('ingresos', `Falta anotar de dónde salieron ${S(A.descubierto)}`, 'Gastaron más de lo que está anotado como ingreso')}<div class="bot">${s ? `<button data-a="fijoOk" data-id="${esc(s.id)}">Fue del sueldo</button>` : ''}<button data-a="falto" data-v="Ingreso del día">Lo trajo papá</button><button data-a="falto" data-v="Dinero de antes">Ya lo teníamos</button><button data-a="falto" data-v="Préstamo">Fue prestado</button><button data-a="falto" data-v="Otros ingresos">Otro ingreso</button><button data-a="luego">Preguntar mañana</button></div></section>`;
  }
  /* Si uno paga y el otro recibe lo mismo, el dinero sigue en casa. Si ya lo anotaron a mano, no se cuenta dos veces. */
  const parDe = m => A.correos.find(o => o.id !== m.id && o.quien && m.quien && o.quien !== m.quien && (o.clase === 'ingreso') !== (m.clase === 'ingreso') && o.monto === m.monto && Math.abs(C.entre(o.fecha, m.fecha)) <= 1);
  const yaEsta = m => m.clase === 'retiro' ? null : C.vivos(lista(), 'mov').find(x => !x.correo && x.tipo === (m.clase === 'ingreso' ? 'ingreso' : 'gasto') && Math.abs(C.num(x.monto) - m.falta) < .01 && Math.abs(C.entre(x.fecha, m.fecha)) <= 1);
  function botonesCorreo(m) {
    const id = `data-id="${esc(m.id)}"`, par = parDe(m), ya = yaEsta(m);
    return `${ya ? `<button class="si" data-a="correoYa" ${id} data-mov="${esc(ya.id)}">Es «${esc(titulo(ya))}», ya anotado</button>` : ''}${par ? `<button class="${ya ? '' : 'si'}" data-a="correoPar" ${id} data-par="${esc(par.id)}">Fue entre nosotros</button>` : ''}<button class="${ya || par ? '' : 'si'}" data-a="correoSi" ${id}>${m.clase === 'ingreso' ? 'Decir de dónde vino' : 'Decir en qué se fue'}</button><button data-a="correoNo" ${id}>${m.clase === 'retiro' ? 'Aún lo tengo' : 'No contar'}</button>`;
  }
  const correosDe = ms => ms.length ? `<section class="hoja">${cab('correo', 'Movimientos del banco', 'Nada se cuenta hasta que digan qué fue')}<ul>${ms.map(m => `<li class="alto"><h3>${esc(m.destino)} · ${S(m.monto)}</h3><p class="nota">${m.quien ? esc(m.quien) + ' · ' : ''}${fch(m.fecha)} · ${esc(m.medio)} · ${m.clase === 'ingreso' ? 'recibió' : m.clase === 'retiro' ? 'sacó efectivo' : 'pagó'}${m.falta < m.monto ? ` · falta explicar ${S(m.falta)}` : ''}</p>${parDe(m) ? '<p class="ok">Parece dinero que pasó de uno al otro: no es gasto ni ingreso.</p>' : ''}<div class="bot">${botonesCorreo(m)}</div></li>`).join('')}</ul></section>` : '';
  const topCompras = () => { const xs = A.rk.filter(p => p.cat === 'Comida').slice(0, 3); return xs.length ? `<section class="hoja">${cab('Comida', 'Lo que más compran', 'En comida, últimos 90 días')}<ul>${xs.map(p => `<li>${gi(p.cat)}<div><h3>${esc(p.n)}</h3><span class="nota">${p.veces} ${p.veces === 1 ? 'vez' : 'veces'}</span></div><div class="m">${S(p.total)}</div></li>`).join('')}</ul><div class="bot"><button data-a="verProd">Ver todo</button></div></section>` : ''; };
  /* Producto por producto: cuánto, cada cuánto, a qué precio y si conviene el paquete. */
  function productos() {
    const movs = C.vivos(lista(), 'mov'), r = pf.per === 'mes' ? { desde: A.ci.desde, hasta: A.ci.hasta } : { desde: C.mas(C.local(), -90), hasta: C.local() };
    const xs = Prod.ranking(movs, { ...r, cat: pf.cat, momento: pf.cat && !/^Com/.test(pf.cat) ? '' : pf.mom }), gs = Prod.grupos(xs), mx = Math.max(1, ...xs.map(p => p.total)), mg = Math.max(1, ...gs.map(g => g.total));
    const sd = C.r2(movs.filter(m => m.cat === 'Comida' && m.tipo === 'gasto' && m.fecha >= r.desde && m.fecha <= r.hasta).reduce((s, m) => s + Prod.sinDetalle(m), 0)), t = C.suma(xs, p => p.total);
    const chip = (a, v, n, on) => `<button data-a="${a}" data-v="${esc(v)}" aria-pressed="${on}">${n}</button>`;
    return `<section class="hoja ancho"><div class="seg" role="group" aria-label="Periodo">${chip('per', 'mes', 'Este mes', pf.per === 'mes')}${chip('per', '3m', 'Últimos 3 meses', pf.per === '3m')}</div><label>Sector<select data-p="cat">${opc([['', 'Todos'], ...GASTO], pf.cat)}</select></label>${!pf.cat || /^Com/.test(pf.cat) ? `<div class="chips" role="group" aria-label="Momento">${chip('mom', '', 'Todo', !pf.mom)}${Prod.MOMENTOS.map(m => chip('mom', m, m, pf.mom === m)).join('')}</div>` : ''}
        <span class="gigante mt">${S(t)}</span><p class="nota">en ${xs.length} ${xs.length === 1 ? 'producto o detalle' : 'productos o detalles'}${sd >= 1 && (!pf.cat || pf.cat === 'Comida') ? `. Hay ${S(sd)} de comida sin detallar` : ''}</p></section>
      <div class="pila"><section class="hoja"><h2>Lo que más pesa</h2><p class="nota">Toca uno para ver precios y si conviene el paquete</p>${xs.length ? `<div class="mt">${xs.slice(0, 60).map(p => `<button class="cat" data-a="abreProd" data-v="${esc(p.id)}" aria-expanded="${pf.abierto === p.id}">${gi(p.cat)}<span>${esc(p.n)}<br><span class="nota">${p.veces} ${p.veces === 1 ? 'vez' : 'veces'}${p.u ? ` · ${medida(p.cant, p.u)}` : ''}</span></span><span class="m">${S(p.total)}</span>${riel(p.total / mx * 100)}</button>${pf.abierto === p.id ? detalle(p) : ''}`).join('')}</div>` : '<p class="mt">Todavía no hay productos aquí. Al anotar un gasto, escriban leche, huevo, carne… con su precio.</p>'}</section></div>
      <div class="pila">${gs.length ? `<section class="hoja"><h2>Por grupo</h2><div class="mt">${gs.map(g => `<div class="cat">${gi(g.n === 'Limpieza y aseo' ? 'Casa y servicios' : 'Comida')}<span>${esc(g.n)}</span><span class="m">${S(g.total)}</span>${riel(g.total / mg * 100)}</div>`).join('')}</div></section>` : ''}
      <section class="hoja">${cab('Ahorro', 'En qué pueden ahorrar', '')}${A.consejos.length ? `<ul>${A.consejos.map(c => `<li><div class="cre">${esc(c.txt)}</div></li>`).join('')}</ul>` : '<p class="nota">Con varias compras anotadas, aquí sale qué conviene comprar en paquete y dónde está más barato.</p>'}</section></div>`;
  }
  function detalle(p) {
    const pq = Prod.paquete(p), pr = A.prods.find(q => Prod.clave(q.nombre) === Prod.clave(p.n)), comida = p.grupo || p.cat === 'Comida', id = `data-v="${esc(p.id)}"`;
    return `<div class="det">${p.u ? `<div class="cifras"><div>Precio promedio<b>${S(p.precioU)}</b>por ${esc(p.u)}</div><div>Último precio<b>${S(p.ultimo)}</b></div>${p.cada ? `<div>Lo compran<b>cada ${p.cada} ${p.cada === 1 ? 'día' : 'días'}</b></div>` : ''}</div>` : ''}
      ${p.subio ? `<p class="no">Subió ${S(p.subio)}${p.u ? ' por ' + esc(p.u) : ''} frente a las compras anteriores.</p>` : ''}${p.barata ? `<p class="ok">Más barato en ${esc(p.barata.n)}: ${S(p.barata.p)}. En ${esc(p.barata.cara.n)}: ${S(p.barata.cara.p)}.</p>` : ''}
      ${pr && pr.saco ? `<p class="${pr.saco.ok ? 'ok' : 'no'}">${pr.saco.ok ? 'El paquete conviene: ' : 'Paquete: '}${esc(pr.saco.motivo)}.</p>` : pq ? `<p class="${pq.ok ? 'ok' : 'nota mt'}">${esc(pq.txt)}</p>` : ''}
      <ul>${p.xs.slice(-6).reverse().map(x => `<li><div class="cre">${diaS(x.fecha)}${x.d ? ' · ' + esc(x.d) : ''}${x.tienda ? ' · ' + esc(x.tienda) : ''}<br><span class="nota">${x.u ? `${medida(x.c, x.u)}` : ''}</span></div><div class="m">${S(x.m)}</div></li>`).join('')}</ul>
      <div class="bot">${comida ? `<button data-a="paq" ${id}>Comparar paquete</button><button data-a="aLista" ${id}>Falta comprar</button>` : ''}<button data-a="renombra" ${id}>Corregir nombre</button></div></div>`;
  }
  const formPapa = () => `<form id="papa" novalidate><div class="linea"><input name="monto" inputmode="decimal" autocomplete="off" placeholder="0.00" aria-label="Cuánto trajo papá hoy"><button class="si" type="submit">Guardar</button></div><p class="err" role="alert"></p><button type="button" class="mt" data-a="noTrabajo" data-f1="${C.local()}">Hoy no trabajó</button></form>`;
  function revisar(r) {
    const m = orden(r.faltan)[0];
    return `<section class="hoja toca">${cab(m.cat, `${esc(m.nota || m.cat)} · ${S(m.monto)}`, `¿Hacía falta? ${m.quien ? esc(m.quien) + ', ' : ''}${diaS(m.fecha)}`)}${riel(r.hechos / r.total * 100, '', `${r.hechos} de ${r.total} gastos revisados`)}<p class="nota">${r.hechos} de ${r.total} gastos revisados</p><div class="bot"><button data-a="rev" data-v="si" data-id="${esc(m.id)}">Hacía falta</button><button data-a="rev" data-v="no" data-id="${esc(m.id)}">Se podía evitar</button></div></section>`;
  }
  function pasos() {
    const p = [['Sueldo', 'Sueldo de mamá', !!G.sueldo || G.por.mama > 0, 'data-a="sueldo"'], ['Ingreso del día', 'Lo que trae papá', G.por.papa > 0 || C.vivos(lista(), 'mov').some(m => C.fuente(m) === 'papa' && m.tipo === 'ingreso'), 'data-ir="ingresos"'],
      ['Alquiler', 'Alquiler del primer piso', !!G.alquiler || G.por.alquiler > 0, 'data-a="renta"'], ['Casa y servicios', 'Pagos fijos: luz, internet, cuotas', A.fijos.some(f => f.tipo === 'gasto' && !f.boleta), 'data-a="fijo"']];
    const n = p.filter(x => x[2]).length;
    return n === 4 ? '' : `<section class="hoja pasos"><h2>Para empezar: ${n} de 4</h2><p class="nota">Con estos cuatro datos la app ya puede decir cuánto se puede gastar.</p>${riel(n * 25, 'mt')}<ul class="mt">${p.map(x => `<li class="${x[2] ? 'hecho' : ''}">${gi(x[0])}<div><h3>${x[1]}</h3></div>${x[2] ? '<span class="nota">Listo</span>' : `<button ${x[3]}>Poner</button>`}</li>`).join('')}</ul></section>`;
  }
  const trio = () => `<section class="hoja"><h2>Quién aportó este mes</h2><div class="trio mt">${['mama', 'papa', 'alquiler'].map(k => `<button class="f-${k}" data-ir="ingresos"><span class="av ${k}" aria-hidden="true">${k === 'alquiler' ? icono('Alquiler') : F[k][0][0]}</span>${F[k][0]}<b>${E(G.por[k])}</b></button>`).join('')}</div></section>`;
  function monedas() {
    const ms = C.monedas(A); if (!A.totG) return '';
    return `<section class="hoja"><h2>De cada 10 soles, ¿a dónde van?</h2><div class="monedas" aria-hidden="true">${ms.flatMap(m => Array(m.n).fill(`<span class="mon ${m.que === 'Queda' || m.que === 'Ahorro' ? m.que : ''}">${icono(m.que)}</span>`)).join('')}</div><ul>${ms.filter(m => m.n).map(m => `<li>${gi(m.que)}<div><h3>${esc(m.que)}</h3></div><div class="m">${m.n} de 10</div></li>`).join('')}</ul>${ms.some(m => !m.n) ? `<p class="nota">Menos de 1 sol cada uno: ${ms.filter(m => !m.n).map(m => esc(m.que)).join(', ')}.</p>` : ''}</section>`;
  }
  const fondo = () => { const m = A.mud; return m.max && m.dias != null ? `<section class="hoja">${cab('Mudanza', `Mudanza: faltan ${m.dias} días`, `Juntaron ${S(m.junto)} de ${S(m.min)} como mínimo`)}${riel(m.min ? m.junto / m.min * 100 : 0, 'gordo meta')}<div class="bot"><button data-a="verMud">Ver la cuenta</button><button data-a="apartar">Separar dinero</button></div></section>` : ''; };

  const P = {
    casa() {
      const sinIng = !A.totI && !A.porCobrar, neg = A.libre < 0, rap = C.vivos(lista(), 'rapido'), ult = orden(C.vivos(lista(), 'mov')).slice(0, 4), pl = planes.filter(p => p.fecha >= C.local());
      return `<section class="hoja hero ancho${!sinIng && neg ? ' mal' : ''}">${Dib.casa(V, Vantes, new Date().getHours())}<div>${sinIng ? '<h2>Anoten primero el dinero que entra</h2><p class="nota">Las ventanas se encienden con los ingresos y se apagan con los gastos.</p>'
        : `<p>${neg ? 'Faltan para cubrir el mes' : 'Hoy pueden gastar hasta'}</p>${cuenta('hero', neg ? -A.libre : A.porDia)}<p class="nota">${neg ? `Contando pagos pendientes${A.faltaMeta ? ' y la meta de ahorro' : ''}.` : `Ventanas encendidas: el dinero libre que queda, ${S(A.libre)} para ${A.ci.quedan} ${A.ci.quedan === 1 ? 'día' : 'días'}.`}</p>`}</div></section>
      <div class="pila">${toca()}${pasos()}${rap.length ? `<section class="hoja"><h2>Anotar de un toque</h2><div class="chips">${rap.map(r => `<button type="button" data-a="rapido" data-id="${esc(r.id)}">${icono(r.cat)}${esc(r.nombre)} · ${S(r.monto)}</button>`).join('')}</div></section>` : ''}${trio()}</div>
      <div class="pila"><section class="hoja"><h2>Avisos</h2>${A.alertas.length ? A.alertas.map(a => `<button class="al n${a.n}" ${a.ir === 'mudanza' ? 'data-a="verMud"' : `data-ir="${a.ir}"`}>${esc(a.txt)}</button>`).join('') : `<p class="nota">${A.hayDatos ? 'Nada urgente por ahora.' : 'Aquí saldrán los límites, los pagos por vencer y lo que falta comprar.'}</p>`}</section>${topCompras()}${fondo()}
      ${pl.length ? `<section class="hoja"><h2>Planes que cuestan dinero</h2><ul>${pl.map(p => `<li><div class="cre">${esc(p.que)}</div><span class="nota">${diaS(p.fecha)} ${esc(p.hora)}</span></li>`).join('')}</ul></section>` : ''}
      ${ult.length ? `<section class="hoja"><h2>Lo último</h2><ul>${ult.map(linea).join('')}</ul></section>` : ''}</div>`;
    },
    ingresos() {
      const ks = Object.keys(F), xs = orden(A.mes.filter(m => m.tipo === 'ingreso')), ps = pendDe('Sueldo'), pa = pendDe('Alquiler'), mx = Math.max(G.bruto, G.neto, 1);
      const fila = (t, v, c, r = '') => `<li class="alto"><div class="cab"><div class="cre">${t}</div><div></div><div class="m">${v}</div></div>${riel(c)}${r}</li>`;
      return `<section class="hoja ancho"><p class="nota">Entró del ${fch(A.ci.desde)} al ${fch(A.ci.hasta)}</p><span class="gigante">${cuenta('ing', A.totI)}</span>${A.totI ? `<div class="barra" aria-hidden="true">${ks.filter(k => G.por[k]).map(k => `<i class="f-${k}" data-w="${G.por[k] / A.totI * 100}%"></i>`).join('')}</div>` : '<br>'}
        <div class="ley">${ks.map(k => `<div class="f-${k}"><i></i>${F[k][0]}<b>${S(G.por[k])}</b>${A.totI ? Math.round(G.por[k] / A.totI * 100) + '% del total' : 'aún nada'}</div>`).join('')}</div>${A.porCobrar ? `<p class="nota mt">Todavía falta que entren ${S(A.porCobrar)}.</p>` : ''}</section>
      <div class="pila">${faltaIngreso()}${correosDe(A.correos.filter(m => m.clase === 'ingreso'))}<section class="hoja"><div class="cab"><span class="av mama">M</span><div><h2>Mamá</h2><p class="nota">Sueldo de cada mes · próximo pago en ${G.paraPago} ${G.paraPago === 1 ? 'día' : 'días'}</p></div></div>
        ${G.sueldo ? `<ul>${G.bruto ? fila('Gana', S(G.bruto), G.bruto / mx * 100) : ''}${G.desc.map(d => fila(`${esc(d.nombre)}${d.hasta ? `<br><span class="nota">termina el ${d.hasta.split('-').reverse().join('/')}</span>` : ''}`, `− ${S(d.monto)}`, C.num(d.monto) / mx * 100, `<button class="link" data-a="fijo" data-id="${esc(d.id)}">Cambiar</button>`)).join('')}${fila('<b>Le llega</b>', S(G.neto), G.neto / mx * 100)}</ul>
          ${G.sinExplicar > 0 ? `<p class="ok no">Le descuentan ${S(G.sinExplicar)} más de lo que está anotado. Revisen la boleta.</p>` : ''}${ps ? `<div class="bot"><button class="si" data-a="fijoOk" data-id="${esc(ps.id)}">Ya le pagaron</button></div>` : '<p class="ok">El pago de este mes ya está anotado.</p>'}`
          : '<p>Pongan cuánto gana y cuánto le llega. Así se ve cuánto se va en deudas.</p>'}<div class="bot"><button data-a="sueldo">${G.sueldo ? 'Cambiar sueldo' : 'Poner sueldo'}</button>${G.sueldo ? '<button data-a="descuento">Agregar descuento</button>' : ''}</div></section>
        <section class="hoja">${cab('Alquiler', 'Primer piso', 'Alquiler que cobran cada mes', 'alquiler')}${G.alquiler ? `<span class="gigante">${S(G.alquiler.monto)}</span>${pa ? `<p class="nota">${pa.fecha < C.local() ? `Debió pagar el ${fch(pa.fecha)}` : `Paga el ${fch(pa.fecha)}`}</p><div class="bot"><button class="si" data-a="fijoOk" data-id="${esc(pa.id)}">Ya pagó</button><button data-a="renta">Cambiar</button></div>` : '<p class="ok">Este mes ya pagó.</p><div class="bot"><button data-a="renta">Cambiar</button></div>'}` : '<p>¿Cuánto paga y qué día?</p><div class="bot"><button data-a="renta">Poner alquiler</button></div>'}</section></div>
      <div class="pila"><section class="hoja"><div class="cab"><span class="av papa">P</span><div><h2>Papá</h2><p class="nota">Lo que trae cada día</p></div></div><span class="gigante">${S(G.por.papa)}</span>
        ${G.hoy && !G.hoy.monto && !G.hoy.libre ? formPapa() : ''}${columnas('papa', G.dias, 'papa', 'Papá')}<div class="cifras mt"><div>Días con ingreso<b>${G.trabajados}</b></div><div>Promedio por día<b>${S(G.promedio)}</b></div><div>Mejor día<b>${G.mejor ? S(G.mejor.monto) : '—'}</b></div></div>
        ${G.faltan.length ? `<h3 class="mt">Días sin anotar</h3><div class="chips">${G.faltan.slice(-6).map(d => `<button data-a="diaPapa" data-f1="${d.fecha}">${diaS(d.fecha)}</button>`).join('')}</div>` : ''}</section>
      ${xs.length ? `<section class="hoja"><h2>Todos los ingresos</h2>${porDias(xs.slice(0, 100))}</section>` : ''}${(v => v.length ? `<section class="hoja"><h2>Ingresos de meses anteriores</h2>${porDias(v.slice(0, 60))}</section>` : '')(orden(C.vivos(lista(), 'mov').filter(m => m.tipo === 'ingreso' && m.fecha < A.ci.desde)))}</div>`;
    },
    gastos() {
      const tabs = `<div class="seg ancho" role="group" aria-label="Ver">${[['resumen', 'Resumen'], ['productos', 'Qué compramos']].map(([k, n]) => `<button data-a="sg" data-v="${k}" aria-pressed="${sg === k}">${n}</button>`).join('')}</div>`;
      if (sg === 'productos') return tabs + productos();
      const b = Prod.nombre(busca).toLowerCase(), halla = m => !busca || [titulo(m), m.nota, m.tienda, ...Prod.renglones(m).map(i => i.n)].join(' ').toLowerCase().includes(b) || [m.nota, m.tienda].join(' ').toLowerCase().includes(busca.toLowerCase());
      const xs = orden((filtro.per ? C.vivos(lista(), 'mov').filter(m => filtro.per === 'todo' || m.fecha < A.ci.desde) : A.mes).filter(m => m.tipo !== 'ingreso' && (!filtro.quien || m.quien === filtro.quien) && (!filtro.cat || m.cat === filtro.cat) && halla(m))), rev = C.revision(A), mx = Math.max(1, ...A.cats.map(k => k.va));
      const viejos = C.vivos(lista(), 'mov').filter(m => m.tipo === 'gasto' && m.fecha < A.ci.desde);
      return tabs + `<section class="hoja ancho"><p class="nota">Gastado del ${fch(A.ci.desde)} al ${fch(A.ci.hasta)}</p><span class="gigante">${cuenta('gas', A.totG)}</span><p class="nota">${A.totI ? `De ${S(A.totI)} que entraron` : 'Todavía no hay ingresos anotados'}${rev.evitable ? ` · ${S(rev.evitable)} se podían evitar` : ''}</p>${columnas('gastos', C.porDiaGasto(A, C.local()), '', 'Gastos por día')}${viejos.length ? `<p class="nota mt">Aparte hay ${viejos.length} ${viejos.length === 1 ? 'gasto' : 'gastos'} por ${S(C.suma(viejos))} con fecha anterior al ${fch(A.ci.desde)}: son de otro mes de pago.</p><div class="bot"><button data-a="viejos">${filtro.per === 'antes' ? 'Volver a este mes' : 'Ver los anteriores'}</button></div>` : ''}</section>
      <div class="pila">${correosDe(A.correos)}
        ${rev.faltan.length ? revisar(rev) : ''}
        <section class="hoja"><h2>En qué se va</h2><p class="nota">Toca una categoría para ver sus gastos</p>${A.cats.length ? `<div class="mt">${A.cats.map(k => `<button class="cat" data-a="filtraCat" data-v="${esc(k.cat)}" aria-pressed="${filtro.cat === k.cat}">${gi(k.cat)}<span>${esc(k.cat)}${k.lim ? `<br><span class="nota">${k.uso}% del límite de ${S(k.lim)}</span>` : ''}</span><span class="m">${S(k.va)}</span>${riel(k.lim ? k.uso : k.va / mx * 100, k.uso > 100 ? 'n3' : k.uso >= 80 ? 'n2' : '')}</button>`).join('')}</div>` : '<p class="mt">Todavía no hay gastos. Usen el botón Anotar.</p>'}<div class="bot"><button data-a="limite">Poner límites</button></div></section>${monedas()}</div>
      <div class="pila"><section class="hoja"><h2 id="todos">Todos los gastos y ahorros</h2><form id="buscar"><div class="linea"><input name="b" type="search" enterkeyhint="search" autocomplete="off" placeholder="leche, taxi…" aria-label="Buscar un gasto" value="${esc(busca)}"><button type="submit">Buscar</button></div></form><label>Cuándo<select data-f="per">${opc([['', 'Este mes de pago'], ['antes', 'Meses anteriores'], ['todo', 'Todo']], filtro.per)}</select></label><div class="dos"><label>Quién<select data-f="quien">${opc([['', 'Todos'], ...quienes()], filtro.quien)}</select></label><label>Categoría<select data-f="cat">${opc([['', 'Todas'], ...GASTO, ...AHORRO], filtro.cat)}</select></label></div>${xs.length ? porDias(xs.slice(0, 300)) : '<p class="nota mt">No hay nada con ese filtro.</p>'}</section></div>`;
    },
    compras() {
      const ps = A.prods.slice().sort((a, b) => (a.dias ?? 999) - (b.dias ?? 999));
      return `<div class="pila"><section class="hoja falta">${cab('compras', 'Falta comprar', A.comprar.length ? '' : 'Nada por ahora')}<form id="lista"><div class="linea"><input name="q" list="cat" autocomplete="off" maxlength="120" placeholder="leche, pan…" aria-label="Qué falta comprar"><button class="si" type="submit">Agregar</button></div></form><datalist id="cat">${A.rk.filter(p => p.cat === 'Comida').slice(0, 40).map(p => `<option value="${esc(p.n)}">`).join('')}</datalist>${A.comprar.length ? `<ul>${A.comprar.map(p => `<li><div class="cre"><h3>${esc(p.nombre)}</h3><span class="nota">${p.falta ? 'Lo marcaron como falta' : p.dias <= 0 ? 'Ya debe haberse acabado' : `Queda para ${p.dias} ${p.dias === 1 ? 'día' : 'días'}`}</span></div><button class="si" data-a="compre" data-id="${esc(p.id)}">Ya compré</button></li>`).join('')}</ul>${A.comprar.length > 1 ? '<div class="bot"><button data-a="todo">Compré todo: poner precios</button></div>' : ''}` : ''}</section></div>
      <div class="pila"><section class="hoja">${cab('Comida', 'Productos de la casa', 'La barra muestra para cuánto tiempo alcanza')}${ps.length ? `<ul>${ps.map(p => `<li class="alto"><h3>${esc(p.nombre)}</h3>${p.dias != null ? riel(p.dias / 30 * 100, p.dias <= 3 ? 'n3' : p.dias <= 7 ? 'n2' : 'meta', `Alcanza para ${p.dias} días`) : ''}<p class="nota">${p.consumoDia || p.queda ? `Queda ${p.queda} ${esc(p.unidad)}${p.dias != null ? `, para ${p.dias} días` : ''}` : 'Falta decir cuánto hay y cuánto se usa'}${p.precioU ? ` · ${S(p.precioU)} por ${esc(p.unidad)}` : ''}${p.estimado ? ' · consumo calculado con sus compras' : ''}</p>${p.saco ? `<p class="${p.saco.ok ? 'ok' : 'nota'}">${p.saco.ok ? 'Por saco sí: ' : 'Por saco: '}${esc(p.saco.motivo)}.</p>` : ''}
        <div class="bot">${A.comprar.some(q => q.id === p.id) ? '' : `<button data-a="compre" data-id="${esc(p.id)}">Compré</button><button data-a="falta" data-id="${esc(p.id)}">Falta</button>`}<button data-a="producto" data-id="${esc(p.id)}">Editar</button></div></li>`).join('')}</ul>` : '<p>Agreguen lo que compran cada semana: arroz, azúcar, avena, papa…</p>'}<div class="bot"><button class="si" data-a="producto">Agregar producto</button></div></section></div>`;
    },
    plan() {
      const seg = `<div class="seg ancho" role="group" aria-label="Ver">${[['mes', 'Este mes'], ['mudanza', 'Mudanza']].map(([k, n]) => `<button data-a="sub" data-v="${k}" aria-pressed="${sub === k}">${n}</button>`).join('')}</div>`;
      return seg + (sub === 'mudanza' ? mudanza() : mes());
    },
    ajustes() {
      const c = A.c, r = C.vivos(lista(), 'rapido'), cor = q => C.vivos(lista(), 'correo').filter(m => m.quien === q).reduce((f, m) => m.fecha > f ? m.fecha : f, '');
      return `<div class="pila"><section class="hoja"><h2>¿Quién usa este equipo?</h2><div class="pers mt">${quienes().map(q => `<button data-a="soy" data-v="${esc(q)}" aria-pressed="${q === yo}">${av(q)}${esc(q)}</button>`).join('')}</div></section>
      <section class="hoja"><h2>Compartir entre celulares</h2><p class="nota">${red ? `Conectado.${ultima ? ' Última vez: ' + new Date(ultima).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' }) : ''}. En este equipo hay ${(n => `${n} ${n === 1 ? 'movimiento' : 'movimientos'}`)(C.vivos(lista(), 'mov').length)}.` : 'Ahora los datos viven solo en este equipo. Para que los tres vean lo mismo, conéctenlo con la hoja de Google.'}</p><div class="bot"><button class="${red ? '' : 'si'}" data-a="conectar">${red ? 'Cambiar conexión' : 'Conectar'}</button>${red ? '<button data-a="bajarTodo">Volver a bajar todo</button><button data-a="enlace">Copiar enlace para la familia</button>' : ''}</div></section>
      <section class="hoja">${cab('correo', 'Gmail de mamá y papá', 'Lee solo las constancias del banco. No envía correos ni mueve dinero')}<ul>${['Mamá', 'Papá'].map(q => `<li>${av(q)}<div><h3>${q}</h3><span class="nota">${cor(q) ? 'Último pago leído: ' + fch(cor(q)) : 'Todavía no llegó ningún pago'}</span></div><button data-a="lector" data-v="${q}">Copiar lector</button></li>`).join('')}</ul><p class="nota mt">${red ? 'El lector copiado ya lleva la clave de la casa: pégalo solo en el Apps Script de esa persona.' : 'Primero conecten la hoja de Google.'}</p><div class="bot"><button data-a="permisos">Copiar permisos</button></div></section></div>
      <div class="pila"><section class="hoja"><h2>La casa</h2><p class="nota">El mes empieza el día ${esc(c.dia)} · Meta de ahorro ${S(c.meta)} · Tope de salidas a comer: ${esc(c.salidas)}</p><div class="bot"><button data-a="casa">Cambiar</button></div></section>
      <section class="hoja"><h2>Botones de un toque</h2>${r.length ? `<ul>${r.map(x => `<li>${gi(x.cat)}<div>${esc(x.nombre)} · ${S(x.monto)}</div><button data-a="rapidoEd" data-id="${esc(x.id)}">Editar</button></li>`).join('')}</ul>` : ''}<div class="bot"><button data-a="rapidoEd">Agregar botón</button></div></section>
      <section class="hoja"><h2>Copia de seguridad</h2><div class="bot"><button data-a="exportar">Descargar copia</button><button data-a="excel">Descargar para Excel</button><button data-a="importar">Cargar copia</button></div><input type="file" id="archivo" accept=".json,application/json" hidden></section></div>`;
    }
  };
  function cuadre() {
    if (real === '') return ''; const x = C.cuadre(A, real), v = Math.abs(x.dif);
    return x.tipo === 'ok' ? '<p class="ok" role="status">Cuadra: lo anotado coincide con lo que tienen.</p>' : `<p class="no" role="status">Según lo anotado deberían tener ${S(A.enMano)}. ${x.tipo === 'gasto' ? `Faltan ${S(v)}: hay gastos sin anotar.` : `Sobran ${S(v)}: hay ingresos sin anotar o dinero de antes.`}</p><div class="bot">${x.tipo === 'gasto' ? `<button class="si" data-a="hueco" data-m="${v}">Anotar en qué se fue</button>` : `<button class="si" data-a="falto" data-v="Dinero de antes" data-m="${v}">Era dinero de antes</button><button data-a="falto" data-v="Otros ingresos" data-m="${v}">Fue un ingreso</button>`}</div>`;
  }
  function mes() {
    const t = salida ? C.salir(A, salida) : null, l = (n, v, s) => `<li><div class="cre">${n}</div><div class="m">${s} ${S(v)}</div></li>`;
    return `<div class="pila"><section class="hoja"><h2>La cuenta del mes</h2><ul class="cuenta mt">${l('Entró', A.totI, '')}${l('Falta que entre', A.porCobrar, '+')}${l('Ya gastaron', A.totG, '−')}${l('Ya ahorraron', A.ahorrado, '−')}${l('Falta pagar', A.porPagar, '−')}${A.faltaMeta ? l('Falta para la meta de ahorro', A.faltaMeta, '−') : ''}<li><div class="cre">Libre de verdad</div><div class="m">${S(A.libre)}</div></li></ul><p class="nota mt">${A.cierre == null ? `${A.ci.van === 1 ? 'Va 1 día' : `Van ${A.ci.van} días`} del mes. Desde el día 5 se calcula cómo cerrarían.` : `A este ritmo gastarán ${S(A.gastoFinal)} y entrarán ${S(A.ingresoFinal)}. ${A.cierre >= 0 ? `Sobrarían ${S(A.cierre)}` : `Faltarían ${S(-A.cierre)}`}${C.num(A.c.meta) ? ' después de ahorrar' : ''}.`}</p></section>
      <section class="hoja">${cab('Queda', '¿Cuánto dinero tienen ahora?', 'Cuenten efectivo, banco y Yape. Así se descubre lo que no anotaron')}<form id="cuadre"><div class="linea"><input name="real" inputmode="decimal" autocomplete="off" placeholder="0.00" aria-label="Dinero que tienen ahora" value="${esc(real)}"><button class="si" type="submit">Comparar</button></div></form>${cuadre()}</section>
      <section class="hoja">${cab('Comer fuera', '¿Podemos salir a comer?', '¿Cuánto costaría para todos?')}<form id="salir"><div class="linea"><input name="costo" inputmode="decimal" autocomplete="off" placeholder="0.00" aria-label="Costo de la salida" value="${esc(salida)}"><button class="si" type="submit">Ver si alcanza</button></div></form>${t ? `<p class="${t.ok ? 'ok' : 'no'}" role="status">${esc(t.txt)}</p>` : ''}</section>
      <section class="hoja">${cab('Ahorro', 'En qué pueden ahorrar', '')}${A.consejos.length ? `<ul>${A.consejos.map(c => `<li><div class="cre">${esc(c.txt)}</div></li>`).join('')}</ul>` : '<p class="nota">Con una semana de gastos y los precios de sus productos, aquí salen consejos con montos.</p>'}</section></div>
      <div class="pila"><section class="hoja"><h2>Fijos de cada mes</h2>${A.fijos.length ? `<ul>${A.fijos.map(f => { const p = A.pend.find(x => x.id === f.id); return `<li class="alto"><div class="cab">${gi(f.cat, f.tipo === 'ingreso' ? C.fuente(f) : '')}<div><h3>${esc(f.nombre)} · ${S(f.monto)}</h3><p class="nota">${f.boleta ? 'Ya viene descontado del sueldo' : `Día ${esc(f.dia)} · ${f.tipo === 'ingreso' ? 'entra' : 'se paga'}${p ? '' : ' · listo este mes'}`}${f.hasta ? ` · termina el ${f.hasta.split('-').reverse().join('/')}` : ''}</p></div></div><div class="bot">${p ? `<button class="si" data-a="fijoOk" data-id="${esc(f.id)}">${f.tipo === 'ingreso' ? 'Ya entró' : 'Ya pagué'}</button>` : ''}<button data-a="fijo" data-id="${esc(f.id)}">Editar</button></div></li>`; }).join('')}</ul>` : '<p class="nota">Luz, agua, internet, cuotas.</p>'}<div class="bot"><button data-a="fijo">Agregar fijo</button></div></section></div>`;
  }
  function mudanza() {
    const m = A.mud, c = A.c.mud, ds = C.vivos(lista(), 'depto').map(d => C.depto(d, A.c)).sort((a, b) => a.mes - b.mes);
    return `<div class="pila"><section class="hoja">${cab('Mudanza', 'Fondo para mudarse', m.dias != null ? `Faltan ${m.dias} días` : '')}${m.max ? `<span class="gigante">${cuenta('mud', m.junto)}</span><p class="nota">juntaron, de ${S(m.min)} a ${S(m.max)} que necesitan</p>${riel(m.junto / m.max * 100, 'gordo meta mt')}${m.dias ? `<p class="mt">Toca separar entre <b>${S(m.diaMin)}</b> y <b>${S(m.diaMax)}</b> por día.</p>` : ''}
      <p class="nota mt">Cuenta: alquiler ${S(c.alquiler)} × (${c.adelanto} de adelanto + ${c.garMin} a ${c.garMax} de garantía) + flete ${S(c.fleteMin)} a ${S(c.fleteMax)} + otros ${S(c.otros)}.</p>` : '<p>Pongan el alquiler que buscan y el costo del flete.</p>'}<div class="bot"><button class="si" data-a="apartar">Separar dinero</button><button data-a="mudConf">Cambiar la cuenta</button></div></section></div>
      <div class="pila"><section class="hoja">${cab('casa', 'Departamentos', 'Del más barato al más caro, contando mantenimiento y pasajes')}${ds.length ? `<ul>${ds.map(d => `<li class="alto"><h3>${esc(d.nombre)}</h3><span class="gigante">${S(d.mes)}</span><p class="nota">al mes · ${S(d.entrada)} para entrar${d.dorm ? ` · ${d.dorm} dorm.` : ''}${d.m2 ? ` · ${d.m2} m²` : ''}${d.min ? ` · ${d.min} min al trabajo` : ''}</p>${d.pasa ? `<p class="err">Pasa el tope por ${S(d.pasa)}</p>` : ''}${d.nota ? `<p class="nota">${esc(d.nota)}</p>` : ''}<div class="bot"><button data-a="depto" data-id="${esc(d.id)}">Editar</button></div></li>`).join('')}</ul>` : ''}<div class="bot"><button class="si" data-a="depto">Agregar departamento</button></div></section></div>`;
  }

  /* La política de seguridad no permite estilos escritos en el HTML: las medidas se ponen aquí. */
  const quieto = () => document.hidden || matchMedia('(prefers-reduced-motion:reduce)').matches;
  const vistos = {};
  function vestir(raiz) {
    raiz.querySelectorAll('[data-w]').forEach(e => e.style.setProperty('--w', e.dataset.w));
    raiz.querySelectorAll('[data-h]').forEach(e => e.style.setProperty('--h', e.dataset.h));
    raiz.querySelectorAll('[data-n]').forEach(e => {
      const k = e.dataset.n, b = Number(e.dataset.v), a = vistos[k] ?? 0; vistos[k] = b;
      if (a === b || quieto()) return;
      const t0 = performance.now(), paso = t => { if (!e.isConnected) return; const p = Math.min(1, Math.max(0, (t - t0) / 700)); e.textContent = S(p === 1 ? b : a + (b - a) * (1 - (1 - p) ** 3)); if (p < 1) requestAnimationFrame(paso); };
      requestAnimationFrame(paso);
    });
  }
  function pintar(entra) {
    porPintar = false;
    A = C.analisis(lista(), C.local()); G = C.ingresos(lista(), A, C.local());
    V = C.ventanas(A);
    const v = $('#vista');
    v.className = entra === true ? 'entra' : ''; v.innerHTML = P[ver](); vestir(v);
    if (ver === 'casa') Vantes = V || 0;
    $('#titulo').textContent = NAV[ver] || 'Ajustes';
    document.querySelectorAll('nav button,#aj').forEach(b => b.dataset.ir === ver ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    estado();
    if (navigator.setAppBadge) { const n = A.correos.length + (A.descubierto >= 1 ? 1 : 0); (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {}); }
  }
  function ir(a) { filtro.per = ''; ver = P[a] ? a : 'casa'; pintar(true); scrollTo(0, 0); $('#vista').focus({ preventScroll: true }); }

  /* ---------- anotar ---------- */
  const PR = Prod, conCant = c => /^(Comida|Comer fuera|Casa y servicios)$/.test(c), comidas = c => /^(Comida|Comer fuera)$/.test(c);
  const LUGAR = 'Dónde (opcional)';
  let turno = 0;
  /* Lo que ya compraron antes: último precio, medida y momento, para no escribirlo otra vez. */
  const memoria = cat => PR.ranking(C.vivos(lista(), 'mov'), { cat, desde: C.mas(C.local(), -180) }).sort((a, b) => b.veces - a.veces);
  const recuerda = (cat, n) => { const p = memoria(cat).find(x => PR.clave(x.n) === PR.clave(n)); return p ? { u: p.u, pu: p.ultimo, d: (p.xs[p.xs.length - 1] || {}).d } : null; };
  const suma = () => C.r2((nuevo.items || []).reduce((s, i) => s + C.num(i.m), 0));
  function tomar() {
    const f = $('#anotar'); if (!f.elements.monto) return;
    for (const n of ['monto', 'nota', 'fecha', 'tienda']) if (f.elements[n]) nuevo[n] = f.elements[n].value;
    if (f.elements.unico) nuevo.unico = f.elements.unico.checked;
    f.querySelectorAll('.fila').forEach(l => l.querySelectorAll('[data-c]').forEach(i => { nuevo.items[l.dataset.i][i.dataset.c] = i.value; }));
  }
  const filas = () => (nuevo.items || []).map((x, i) => `<li class="fila" data-i="${i}"><div class="f1"><h3>${esc(x.n)}${x.o && PR.clave(x.o) !== PR.clave(x.n) ? `<br><span class="nota">${esc(x.o)}</span>` : ''}</h3>${nuevo.cat === 'Comida' ? `<select data-c="d" aria-label="Momento de ${esc(x.n)}">${opc([['', 'Sin momento'], ...PR.MOMENTOS], x.d)}</select>` : ''}<button type="button" class="link" data-a="quitar" data-i="${i}" aria-label="Quitar ${esc(x.n)}">Quitar</button></div>
      <div class="f2${conCant(nuevo.cat) ? '' : ' solo'}">${conCant(nuevo.cat) ? `<label>Cantidad<input data-c="c" inputmode="decimal" autocomplete="off" value="${esc(x.c)}"></label><label>Medida<select data-c="u">${opc([...new Set([x.u, ...PR.UNIDADES])].filter(Boolean), x.u)}</select></label>` : ''}<label>Pagó S/<input data-c="m" class="pre" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${esc(x.m)}"></label></div>${x.auto ? '<p class="nota">Precio de la última vez. Cámbialo si subió.</p>' : ''}</li>`).join('');
  function pintarSug() {
    const q = $('#anotar').elements.q; if (!q) return;
    const t = q.value.trim(), xs = PR.sugerir(t, nuevo.cat, nuevo.momento, memoria(nuevo.cat).filter(p => !nuevo.momento || p.xs.some(x => x.d === nuevo.momento)).map(p => p.n)), igual = xs.some(x => PR.clave(x) === PR.clave(t));
    $('#sug').innerHTML = xs.map(x => `<button type="button" data-a="agrega" data-v="${esc(x)}">${icono('mas')}${esc(x)}</button>`).join('') + (t && !igual ? `<button type="button" data-a="agrega" data-v="${esc(t)}">${icono('mas')}Agregar «${esc(t)}»</button>` : '');
  }
  function totales() {
    const f = $('#anotar'), s = suma(), m = C.num(nuevo.monto), n = (nuevo.items || []).length;
    if (n && !nuevo.correo && (!nuevo.manual || s > m + .009)) { nuevo.manual = false; nuevo.monto = s ? s.toFixed(2) : ''; f.elements.monto.value = nuevo.monto; }
    const r = $('#resto'); if (!r) return; const falta = C.r2(C.num(nuevo.monto) - s);
    r.textContent = !n ? '' : falta > .009 ? `Falta detallar ${S(falta)}` : falta < -.009 ? `Los productos suman ${S(-falta)} más que el pago` : `${n} ${n === 1 ? 'producto' : 'productos'}: todo detallado`;
  }
  function pintarFilas() { const u = $('#filas'); if (u) { u.innerHTML = filas(); totales(); } }
  function pintarAnotar() {
    const n = nuevo, t = n.tipo, g = t === 'gasto', ay = C.mas(C.local(), -1), f = n.fecha || C.local(), c = n.correo && datos[n.correo], tiendas = [...new Set(C.vivos(lista(), 'mov').map(m => m.tienda).filter(Boolean))].slice(0, 30);
    const nom = c => t === 'ingreso' ? { Sueldo: 'Sueldo de mamá', 'Ingreso del día': 'Papá, del día', Alquiler: 'Primer piso' }[c] || c : c;
    const monto = `<input name="monto" inputmode="decimal" autocomplete="off" placeholder="0.00" aria-label="${g ? 'Total en soles' : 'Monto en soles'}" value="${esc(n.monto || '')}">`;
    $('#anotar').innerHTML = `${n.edit || c ? `<h2>${c ? `${esc(c.destino)} · ${S(c.monto)}` : 'Cambiar lo anotado'}</h2>${c ? `<p class="nota">${esc(c.quien || '')} · ${diaS(c.fecha)} · ${esc(c.medio)}. Si se usó en varias cosas, guarda una y la app pregunta por el resto.</p>` : ''}` : `<div class="seg" role="group" aria-label="Qué anotas">${[['gasto', 'Gasto'], ['ingreso', 'Ingreso'], ['ahorro', 'Ahorro']].map(([k, x]) => `<button type="button" data-a="tipo" data-v="${k}" aria-pressed="${t === k}">${x}</button>`).join('')}</div>`}
      ${g ? '' : `<div class="plata"><span>S/</span>${monto}</div>`}
      <p class="nota mt">${g ? '¿En qué fue?' : t === 'ingreso' ? '¿De dónde vino?' : '¿Para qué es?'}</p><div class="tejas${g ? ' chicas' : ''}" role="group" aria-label="Categoría">${CATS[t].map(c => `<button type="button" data-a="cat" data-v="${esc(c)}" aria-pressed="${n.cat === c}">${icono(c)}${esc(nom(c))}</button>`).join('')}</div>
      ${g ? `${comidas(n.cat) ? `<p class="nota mt">¿Para qué comida?</p><div class="seg momentos" role="group" aria-label="Momento">${PR.MOMENTOS.map(m => `<button type="button" data-a="momento" data-v="${m}" aria-pressed="${n.momento === m}">${m}</button>`).join('')}</div>` : ''}
      <label for="q">${n.cat === 'Comida' ? '¿Qué compraron? Uno por uno' : 'Detalle, uno por uno'}</label><input id="q" name="q" autocomplete="off" autocapitalize="off" enterkeyhint="done" maxlength="50" placeholder="${esc(PR.EJ[n.cat] || '')}"><div id="sug" class="chips"></div>
      <ul id="filas"></ul><p id="resto" class="lee" aria-live="polite"></p>${n.cat === 'Deudas' ? '' : `<div class="bot"><button type="button" data-a="foto">${icono('foto')} Leer boleta con foto</button></div><p id="leyendo" class="nota" role="status"></p>`}` : ''}
      <div id="qq"${!g && quienDe[n.cat] ? ' hidden' : ''}><p class="nota mt">¿Quién?</p><div class="pers" role="group" aria-label="Quién">${quienes().map(q => `<button type="button" data-a="quien" data-v="${esc(q)}" aria-pressed="${(n.quien || yo) === q}">${av(q)}${esc(q)}</button>`).join('')}</div></div>
      <div class="dos"><label>Fecha<input type="date" name="fecha" max="${C.local()}" value="${f}"></label>${g ? `<label>${LUGAR}<input name="tienda" list="tiendas" maxlength="40" autocomplete="off" value="${esc(n.tienda || '')}"><datalist id="tiendas">${tiendas.map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>` : `<label>Detalle (opcional)<input name="nota" maxlength="80" autocomplete="off" value="${esc(n.nota || '')}"></label>`}</div>
      <div class="chips"><button type="button" data-a="fecha" data-v="${C.local()}">Hoy</button><button type="button" data-a="fecha" data-v="${ay}">Ayer</button></div>
      ${g ? `<label>Nota (opcional)<input name="nota" maxlength="80" autocomplete="off" value="${esc(n.nota || '')}"></label><label class="fila1"><input type="checkbox" name="unico"${n.unico ? ' checked' : ''}>Compra grande de una sola vez</label>` : ''}
      ${n.edit ? '<div class="bot"><button type="button" class="malo" data-a="borraMov">Borrar</button></div>' : ''}
      <div class="fin${g ? ' con' : ''}"><p class="err" role="alert"></p>${g ? `<label class="tot">Total S/${monto}</label>` : ''}<button type="button" data-a="cerrarHoja">Cancelar</button><button class="si" type="submit">${n.edit ? 'Guardar cambios' : `Guardar ${t}`}</button></div>`;
    pintarFilas(); pintarSug();
  }
  function abrir(o) {
    turno++; nuevo = { tipo: 'gasto', cat: 'Comida', monto: '', nota: '', fecha: '', quien: '', tienda: '', momento: '', items: [], edit: '', correo: '', manual: false, unico: false, ...o };
    pintarAnotar(); if (!$('#hoja').open) $('#hoja').showModal(); $('#hoja').scrollTop = 0;
    if (nuevo.tipo !== 'gasto') $('#anotar').elements.monto.focus(); else if (document.activeElement) document.activeElement.blur();
  }
  const fila = (n, x = {}) => { const r = recuerda(nuevo.cat, n), d = PR.dato(n); return { n: PR.nombre(n), c: 1, u: (r && r.u) || d.u || 'unidad', d: nuevo.momento || (r && r.d) || '', m: r ? r.pu.toFixed(2) : '', auto: !!r, ...x }; };
  function agregar(n) {
    if (!PR.nombre(n)) return; tomar(); if (nuevo.items.length >= 60) return avisar('Van 60 productos. Guarda y sigue en otro gasto.');
    nuevo.items.unshift(fila(n)); pintarFilas(); $('#anotar').elements.q.value = ''; pintarSug();
    const p = document.querySelector('#filas .pre'); p.focus(); p.select();
  }
  /* La foto se achica aquí y va solo a la hoja de la familia; Google devuelve el texto. */
  async function leerFoto(archivo) {
    const mio = turno, di = t => { if (mio === turno && $('#leyendo')) $('#leyendo').textContent = t; };
    if (!red) return di('Para leer fotos, primero conecten la hoja de Google en Ajustes.');
    if (!navigator.onLine) return di('Leer la foto necesita internet. Pueden escribir los productos y guardar igual.');
    di('Leyendo la boleta. Puede tardar unos segundos…');
    try {
      const b = await createImageBitmap(archivo), k = Math.min(1, 1900 / Math.max(b.width, b.height)), c = document.createElement('canvas');
      c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
      const r = await fetch(red.u, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ clave: red.c, foto: c.toDataURL('image/jpeg', .85).split(',')[1] }), signal: AbortSignal.timeout ? AbortSignal.timeout(60000) : undefined });
      const j = await r.json(); if (mio !== turno || !$('#hoja').open) return;
      if (j.ok && j.texto === undefined) return di('Falta actualizar el programa de la hoja de Google para leer fotos.');
      if (!j.ok) return di(j.error === 'sin permiso' ? 'La clave de la casa ya no sirve. Conecta otra vez en Ajustes.' : 'Google no pudo leer esta foto. Prueba otra vez, o escribe los productos.');
      const x = PR.boleta(j.texto); if (!x.items.length) return di('No encontré productos. Toma la foto de cerca, con luz y con la boleta estirada.');
      tomar(); nuevo.items = [...x.items.map(i => fila(i.n, { ...i, m: i.m.toFixed(2), auto: false })), ...nuevo.items].slice(0, 60);
      if (x.tienda && !nuevo.tienda) nuevo.tienda = x.tienda;
      if (x.fecha && x.fecha <= C.local() && x.fecha >= C.mas(C.local(), -60) && !nuevo.correo) nuevo.fecha = x.fecha;
      if (!nuevo.correo) { nuevo.manual = x.total >= suma(); nuevo.monto = nuevo.manual ? x.total.toFixed(2) : ''; }
      pintarAnotar(); di(x.cuadra ? `Leí ${x.items.length} productos y suman lo que dice la boleta. Dales una mirada antes de guardar.` : `Leí ${x.items.length} productos por ${S(x.suma)}${x.total ? `, pero la boleta dice ${S(x.total)}` : ''}. Revisa los nombres y precios.`);
    } catch { di('No se pudo leer la foto. Revisa el internet o escribe los productos.'); }
  }
  function moneda(sale) {
    if (quieto() || !document.body.animate) return;
    const m = document.createElement('span'); m.className = 'vuela mon'; m.innerHTML = icono('Queda'); document.body.append(m);
    const x = innerWidth / 2 - 23, y = innerHeight * .55, c = document.querySelector('.casa'), r = c && c.getBoundingClientRect(), d = r && r.bottom > 0 ? [r.left + r.width / 2 - 23, r.top + r.height / 2] : [x, -60];
    const pts = [{ transform: `translate(${x}px,${y}px) scale(1.5)` }, { transform: `translate(${(x + d[0]) / 2}px,${Math.min(y, d[1]) - 40}px) rotateY(540deg) scale(1.2)` }, { transform: `translate(${d[0]}px,${d[1]}px) rotateY(1080deg) scale(.4)`, opacity: .2 }];
    m.style.left = m.style.top = '0'; if (navigator.vibrate) navigator.vibrate(12);
    m.animate(sale ? pts.reverse() : pts, { duration: 850, easing: 'cubic-bezier(.3,.6,.3,1)' }).onfinish = () => m.remove(); setTimeout(() => m.remove(), 1500);
  }
  /* Un sueldo o alquiler anotado a mano cumple el fijo del mes: así no se espera dos veces. */
  function atar(o) { const f = o.tipo === 'ingreso' && /^(Sueldo|Alquiler)$/.test(o.cat) && o.fecha >= A.ci.desde && pendDe(o.cat); return f ? { ...o, id: `mov:${f.id}:${A.ci.desde}`, fijo: f.id } : o; }
  function anotado(o) { const m = mov(atar(o)); if (!guardar(m)) return false; moneda(m.tipo === 'gasto'); avisar(`${S(m.monto)} en ${titulo(m)}: anotado${m.fecha < A.ci.desde ? ` con fecha ${fch(m.fecha)}, en el mes de pago anterior` : ''}`, () => borrar(m.id)); return true; }
  const buenMonto = t => /^\d+([.,]\d{1,2})?$/.test(t.trim()) && C.num(t) > 0;

  const mov = o => ({ id: uid('mov'), k: 'mov', creado: Date.now(), quien: yo, fecha: C.local(), ...o });
  /* Un ingreso extra también suma a la persona que lo trajo. */
  const de = o => o.cat === 'Otros ingresos' && clave(o.quien) !== 'otro' ? { de: clave(o.quien) } : {};
  const marca = b => [...b.parentNode.children].forEach(x => x.setAttribute('aria-pressed', x === b));

  /* ---------- acciones ---------- */
  const H = {
    cerrar() { $('#dlg').close(); },
    sincronizar() { red ? sincronizar(true) : ir('ajustes'); },
    anotar() { abrir(ver === 'ingresos' ? { tipo: 'ingreso', cat: yo === 'Papá' ? 'Ingreso del día' : 'Sueldo' } : { tipo: 'gasto', cat: 'Comida' }); },
    apartar() { abrir({ tipo: 'ahorro', cat: 'Mudanza' }); },
    cerrarHoja() { $('#hoja').close(); },
    tipo(b) { tomar(); nuevo.tipo = b.dataset.v; nuevo.cat = CATS[nuevo.tipo][0]; nuevo.items = []; pintarAnotar(); if (nuevo.tipo !== 'gasto') $('#anotar').elements.monto.focus(); },
    cat(b) { tomar(); nuevo.cat = b.dataset.v; if (!comidas(nuevo.cat)) nuevo.momento = ''; pintarAnotar(); document.querySelector(`#anotar [data-a=cat][data-v="${CSS.escape(nuevo.cat)}"]`).focus({ preventScroll: true }); },
    quien(b) { nuevo.quien = b.dataset.v; marca(b); },
    fecha(b) { $('#anotar').elements.fecha.value = b.dataset.v; },
    soy(b) { yo = b.dataset.v; pon('yo', yo); pintar(); avisar('Listo: ' + yo); },
    sub(b) { sub = b.dataset.v; pintar(true); },
    verMud() { sub = 'mudanza'; ir('plan'); },
    viejos() { filtro.per = filtro.per === 'antes' ? '' : 'antes'; pintar(); if (filtro.per) $('#todos').scrollIntoView({ block: 'center' }); },
    bajarTodo() { completo = true; sincronizar(true); },
    filtraCat(b) { filtro.cat = filtro.cat === b.dataset.v ? '' : b.dataset.v; pintar(); },
    rev(b) { guardar({ ...datos[b.dataset.id], rev: b.dataset.v, revPor: yo }); },
    noTrabajo(b) { const f = b.dataset.f1; guardar({ id: 'dia:' + f, k: 'dia', fecha: f, libre: true }); avisar(diaS(f) + ': no trabajó', () => borrar('dia:' + f)); },
    diaPapa(b) {
      const f = b.dataset.f1;
      ficha(`Papá, ${diaS(f)}`, [['monto', '¿Cuánto trajo?', 'num', ''], ['no', 'Ese día no trabajó', 'si', false]], v => {
        if (v.no) return void guardar({ id: 'dia:' + f, k: 'dia', fecha: f, libre: true });
        if (!v.monto) return 'Escribe el monto o marca que no trabajó.';
        anotado({ tipo: 'ingreso', cat: 'Ingreso del día', de: 'papa', quien: 'Papá', monto: v.monto, fecha: f });
      });
    },
    sueldo() {
      const f = G.sueldo || {};
      ficha('Sueldo de mamá', [['bruto', 'Cuánto gana, antes de descuentos', 'num', A.c.bruto || ''], ['monto', 'Cuánto le llega de verdad', 'num', f.monto || ''], ['dia', 'Qué día le pagan', 'num', f.dia || A.c.dia]], v => {
        if (!v.monto) return 'Falta cuánto le llega.'; if (v.bruto && v.bruto < v.monto) return 'Lo que gana no puede ser menos de lo que le llega.'; if (!(v.dia >= 1 && v.dia <= 31)) return 'El día va del 1 al 31.';
        guardar({ ...datos.cfg, id: 'cfg', k: 'cfg', bruto: v.bruto }); guardar({ nombre: 'Sueldo de mamá', ...f, id: f.id || 'fijo:sueldo', k: 'fijo', tipo: 'ingreso', cat: 'Sueldo', monto: v.monto, dia: v.dia, fecha: undefined });
      }, { nota: 'Está en la boleta. Las deudas que le descuentan se agregan después.' });
    },
    descuento() {
      ficha('Descuento de la boleta', [['nombre', '¿De qué es?', 'texto', ''], ['monto', 'Cuánto le quitan al mes', 'num', ''], ['hasta', 'Termina el (si se sabe)', 'fecha', '']], v => { if (!v.nombre || !v.monto) return 'Faltan el nombre y el monto.'; guardar({ id: uid('fijo'), k: 'fijo', tipo: 'gasto', cat: 'Deudas', boleta: true, dia: '', ...v }); });
    },
    renta() {
      const f = G.alquiler || {};
      ficha('Alquiler del primer piso', [['monto', 'Cuánto paga al mes', 'num', f.monto || ''], ['dia', 'Qué día paga', 'num', f.dia || '']], v => { if (!v.monto) return 'Falta el monto.'; if (!(v.dia >= 1 && v.dia <= 31)) return 'El día va del 1 al 31.'; guardar({ nombre: 'Alquiler del primer piso', ...f, id: f.id || 'fijo:renta', k: 'fijo', tipo: 'ingreso', cat: 'Alquiler', ...v }); }, f.id ? { borrar: () => borrar(f.id) } : {});
    },
    async lector(b) {
      if (!red) { avisar('Primero conecten la hoja de Google'); return H.conectar(); }
      try {
        const t = await (await fetch('lector-correo.txt')).text();
        await navigator.clipboard.writeText(t.replace("const QUIEN = 'Mamá';", () => `const QUIEN = '${b.dataset.v}';`).replace("const DIRECCION = '';", () => `const DIRECCION = ${JSON.stringify(red.u)};`).replace("const CLAVE_CASA = '';", () => `const CLAVE_CASA = ${JSON.stringify(red.c)};`));
        avisar(`Lector de ${b.dataset.v} copiado. Pégalo en su Apps Script.`);
      } catch { avisar('No se pudo copiar. Prueba desde la laptop.'); }
    },
    async permisos() { try { await navigator.clipboard.writeText(await (await fetch('lector-permisos.json')).text()); avisar('Permisos copiados. Van en appsscript.json'); } catch { avisar('No se pudo copiar. Prueba desde la laptop.'); } },
    rapido(b) { if (!quienes().includes(yo)) { ir('casa'); return avisar('Primero elige quién usa este equipo'); } const r = datos[b.dataset.id]; anotado({ tipo: r.tipo || 'gasto', monto: r.monto, cat: r.cat, nota: r.nombre, ...(r.menu ? { menu: 1, platos: 1 } : {}) }); },
    editar(b) { const m = datos[b.dataset.id]; abrir({ ...m, edit: m.id, correo: '', monto: C.num(m.monto).toFixed(2), manual: true, tienda: m.tienda || '', nota: m.nota || '', momento: m.momento || '', items: (m.items || []).map(i => ({ ...i, m: C.num(i.m).toFixed(2) })) }); },
    borraMov(b) { if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = 'Sí, borrar'; return; } const id = nuevo.edit; $('#hoja').close(); borrar(id); avisar('Borrado', () => guardar({ ...datos[id], x: undefined })); },
    momento(b) { tomar(); nuevo.momento = nuevo.momento === b.dataset.v ? '' : b.dataset.v; [...b.parentNode.children].forEach(x => x.setAttribute('aria-pressed', x.dataset.v === nuevo.momento)); pintarSug(); },
    agrega(b) { agregar(b.dataset.v); },
    quitar(b) { tomar(); nuevo.items.splice(Number(b.dataset.i), 1); if (!nuevo.items.length && !nuevo.manual && !nuevo.correo) nuevo.monto = $('#anotar').elements.monto.value = ''; pintarFilas(); $('#q').focus(); },
    foto() { $('#foto').click(); },
    sg(b) { sg = b.dataset.v; pintar(true); },
    verProd() { sg = 'productos'; ir('gastos'); },
    per(b) { pf.per = b.dataset.v; pintar(); }, mom(b) { pf.mom = b.dataset.v; pintar(); },
    abreProd(b) { pf.abierto = pf.abierto === b.dataset.v ? '' : b.dataset.v; pintar(); },
    sinDet(b) { guardar({ ...datos[b.dataset.id], sd: 1 }); },
    luego() { luego = C.local(); pon('luego', luego); pintar(); },
    falto(b) { const c = b.dataset.v; abrir({ tipo: 'ingreso', cat: c, monto: C.num(b.dataset.m || A.descubierto).toFixed(2) }); },
    hueco(b) { abrir({ monto: C.num(b.dataset.m).toFixed(2), manual: true }); },
    todo() { abrir({}); nuevo.items = A.comprar.map(p => fila(p.nombre, { u: p.unidad || 'unidad' })); pintarFilas(); },
    aLista(b) { const p = A.rk.find(x => x.id === b.dataset.v) || Prod.ranking(C.vivos(lista(), 'mov')).find(x => x.id === b.dataset.v); falta([p.n], p.u); avisar(`${p.n}: en la lista de compras`); },
    paq(b) {
      const p = Prod.ranking(C.vivos(lista(), 'mov')).find(x => x.id === b.dataset.v), pr = A.prods.find(q => Prod.clave(q.nombre) === Prod.clave(p.n)) || {}, u = p.u || pr.unidad || 'unidad';
      ficha(`${p.n} en paquete`, [['sacoCant', `¿Cuánto trae? (${u})`, 'num', pr.sacoCant || ''], ['sacoPrecio', '¿Cuánto cuesta el paquete?', 'num', pr.sacoPrecio || ''], ['vence', 'Se malogra en cuántos días (vacío: 90)', 'num', pr.vence || '']], v => {
        if (!v.sacoCant || !v.sacoPrecio) return 'Faltan la cantidad y el precio del paquete.';
        guardar({ aviso: 3, stock: 0, stockT: p.xs[0].creado - 1, ...(pr.id ? datos[pr.id] : {}), id: pr.id || uid('prod'), k: 'prod', nombre: p.n, unidad: u, precio: p.precioU, ...v });
      }, { nota: `Ahora pagan ${S(p.precioU)} por ${u}.` });
    },
    renombra(b) {
      const [cat] = b.dataset.v.split('|'), p = Prod.ranking(C.vivos(lista(), 'mov')).find(x => x.id === b.dataset.v), k = Prod.clave(p.n);
      ficha('Corregir nombre', [['n', 'Nombre', 'texto', p.n]], v => {
        if (!Prod.nombre(v.n)) return 'Falta el nombre.';
        varios(C.vivos(lista(), 'mov').filter(m => m.cat === cat && Prod.renglones(m).some(i => Prod.clave(i.n) === k)).map(m => m.items && m.items.length ? { ...m, items: m.items.map(i => Prod.clave(i.n) === k ? { ...i, n: Prod.nombre(v.n) } : i) } : { ...m, nota: v.n })); pf.abierto = '';
      }, { nota: 'Si pones el nombre de otro producto, los dos se juntan.' });
    },
    correoYa(b) { guardar({ ...datos[b.dataset.mov], correo: b.dataset.id }); guardar({ ...datos[b.dataset.id], estado: 'contado' }); avisar('Listo: no se cuenta dos veces'); },
    correoSi(b) {
      const m = A.correos.find(x => x.id === b.dataset.id), ing = m.clase === 'ingreso';
      abrir({ tipo: ing ? 'ingreso' : 'gasto', cat: ing ? (m.quien === 'Papá' ? 'Ingreso del día' : 'Otros ingresos') : 'Comida', monto: m.falta.toFixed(2), manual: true, correo: m.id, fecha: m.fecha, quien: m.quien || yo });
    },
    correoNo(b) { guardar({ ...datos[b.dataset.id], estado: 'no' }); },
    correoPar(b) { for (const i of [b.dataset.id, b.dataset.par]) guardar({ ...datos[i], estado: 'no' }); avisar('No se cuenta: el dinero sigue en casa'); },
    producto(b) {
      const p = datos[b.dataset.id] || {}, q = A.prods.find(x => x.id === p.id);
      ficha(p.id ? p.nombre : 'Nuevo producto', [['nombre', 'Producto', 'texto', p.nombre], ['unidad', 'Se mide en', 'lista', p.unidad, ['kg', 'litro', 'unidad', 'bolsa', 'lata', 'atado', 'galón']],
        ['hay', '¿Cuánto hay ahora en casa?', 'num', q ? q.queda : ''], ['semana', '¿Cuánto usan por semana? (vacío: se calcula solo)', 'num', p.consumo ? C.r2(p.consumo * 7) : ''], ['precio', 'Precio normal por unidad', 'num', p.precio],
        ['sacoCant', 'El saco o paquete grande trae', 'num', p.sacoCant], ['sacoPrecio', 'Precio del saco', 'num', p.sacoPrecio], ['vence', 'Se malogra en cuántos días (vacío: 90)', 'num', p.vence || ''], ['aviso', 'Avisar cuando quede para (días)', 'num', p.aviso || 3]],
      v => {
        if (!v.nombre) return 'Falta el nombre.';
        const { hay, semana, ...r } = v, conto = !p.id || hay !== q.queda;
        guardar({ ...p, id: p.id || uid('prod'), k: 'prod', ...r, consumo: semana / 7, stock: conto ? hay : p.stock || 0, stockT: conto ? Date.now() : p.stockT });
      }, p.id ? { borrar: () => borrar(p.id) } : {});
    },
    falta(b) { guardar({ ...datos[b.dataset.id], falta: 1 }); },
    compre(b) {
      const p = datos[b.dataset.id];
      ficha('Compra: ' + p.nombre, [['cant', `¿Cuánto? (${p.unidad})`, 'num', ''], ['monto', '¿Cuánto pagaron en total?', 'num', ''], ['saco', 'Fue por saco o paquete grande', 'si', false], ['quien', 'Quién compró', 'lista', yo, conElegir(yo)]], v => {
        if (!v.cant || !v.monto) return 'Faltan la cantidad y el precio.'; if (!v.quien) return 'Elige quién compró.';
        guardar(mov({ tipo: 'gasto', cat: 'Comida', nota: `${p.nombre}, ${v.cant} ${p.unidad}`, prod: p.id, cant: v.cant, monto: v.monto, quien: v.quien, ...(v.saco ? { saco: 1, unico: 1 } : {}) }));
        if (p.falta) guardar({ ...datos[p.id], falta: 0 });
      });
    },
    limite() {
      const ya = c => (datos['lim:' + c] || {}).monto || '';
      ficha('Límites del mes', GASTO.map((c, i) => ['c' + i, c, 'num', ya(c)]), v => { GASTO.forEach((c, i) => { if (C.num(ya(c)) !== v['c' + i]) guardar({ id: 'lim:' + c, k: 'lim', cat: c, monto: v['c' + i] }); }); }, { nota: 'En soles. Vacío quiere decir sin límite.' });
    },
    fijo(b) {
      const f = datos[b.dataset.id] || {};
      ficha(f.id ? f.nombre : 'Nuevo fijo', [['nombre', 'Nombre', 'texto', f.nombre], ['tipo', 'Es un', 'lista', f.tipo || 'gasto', [['gasto', 'Pago'], ['ingreso', 'Ingreso']]], ['monto', 'Monto (el sueldo: lo que llega de verdad)', 'num', f.monto], ['dia', 'Día del mes', 'num', f.dia], ['cat', 'Categoría', 'lista', f.cat || 'Casa y servicios', [...GASTO, ...INGRESO]], ['hasta', 'Termina el (si es una deuda)', 'fecha', f.hasta], ['boleta', 'Ya viene descontado en la boleta de sueldo', 'si', f.boleta]],
        v => { if (!v.nombre || !v.monto) return 'Faltan el nombre y el monto.'; if (!v.boleta && !(v.dia >= 1 && v.dia <= 31)) return 'El día va del 1 al 31.'; if (!CATS[v.tipo].includes(v.cat)) return 'Esa categoría no corresponde a ' + (v.tipo === 'gasto' ? 'un pago.' : 'un ingreso.'); if (v.boleta && v.tipo === 'ingreso') return 'Un descuento de la boleta va como pago.'; guardar({ ...f, id: f.id || uid('fijo'), k: 'fijo', ...v }); }, f.id ? { borrar: () => borrar(f.id) } : {});
    },
    fijoOk(b) {
      const f = datos[b.dataset.id];
      ficha(f.nombre, [['monto', 'Monto exacto', 'num', f.monto], ['fecha', 'Fecha', 'fecha', C.local()]], v => { if (!v.monto || !v.fecha) return 'Faltan datos.'; if (v.fecha < A.ci.desde || v.fecha > A.ci.hasta) return `La fecha debe estar entre el ${fch(A.ci.desde)} y el ${fch(A.ci.hasta)}.`; guardar(mov({ id: `mov:${f.id}:${A.ci.desde}`, tipo: f.tipo, cat: f.cat, nota: f.nombre, fijo: f.id, ...(quienDe[f.cat] ? { quien: quienDe[f.cat] } : {}), ...v })); moneda(f.tipo === 'gasto'); });
    },
    mudConf() {
      const m = A.c.mud;
      ficha('Cuenta de la mudanza', [['fecha', 'Fecha', 'fecha', m.fecha], ['alquiler', 'Alquiler al mes', 'num', m.alquiler], ['tope', 'Lo máximo que pagarían', 'num', m.tope], ['adelanto', 'Meses de adelanto', 'num', m.adelanto], ['garMin', 'Meses de garantía (mínimo)', 'num', m.garMin], ['garMax', 'Meses de garantía (máximo)', 'num', m.garMax], ['fleteMin', 'Flete (mínimo)', 'num', m.fleteMin], ['fleteMax', 'Flete (máximo)', 'num', m.fleteMax], ['otros', 'Otros: pasajes, instalación', 'num', m.otros]], v => { guardar({ ...datos.cfg, id: 'cfg', k: 'cfg', mud: v }); });
    },
    depto(b) {
      const d = datos[b.dataset.id] || {};
      ficha(d.id ? d.nombre : 'Nuevo departamento', [['nombre', 'Dirección o referencia', 'texto', d.nombre], ['alquiler', 'Alquiler', 'num', d.alquiler], ['mant', 'Mantenimiento y agua', 'num', d.mant], ['adelanto', 'Meses de adelanto', 'num', d.adelanto ?? 1], ['garantia', 'Meses de garantía', 'num', d.garantia ?? 1], ['m2', 'Metros cuadrados', 'num', d.m2], ['dorm', 'Dormitorios', 'num', d.dorm], ['min', 'Minutos al trabajo', 'num', d.min], ['pasajeDia', 'Pasajes de todos por día', 'num', d.pasajeDia], ['nota', 'Notas: luz, seguridad, contacto', 'texto', d.nota]],
        v => { if (!v.nombre || !v.alquiler) return 'Faltan la referencia y el alquiler.'; guardar({ ...d, id: d.id || uid('depto'), k: 'depto', ...v }); }, d.id ? { borrar: () => borrar(d.id) } : {});
    },
    casa() {
      const c = A.c;
      ficha('La casa', [['dia', 'Día en que empieza el mes (el del sueldo)', 'num', c.dia], ['meta', 'Meta de ahorro al mes', 'num', c.meta], ['salidas', 'Tope de salidas a comer al mes', 'num', c.salidas], ['plato', 'Cuánto cuesta un plato cocinado en casa', 'num', c.plato], ['personas', 'Quiénes son (separados por coma)', 'texto', quienes().join(', ')]], v => {
        if (!(v.dia >= 1 && v.dia <= 31)) return 'El día va del 1 al 31.';
        guardar({ ...datos.cfg, id: 'cfg', k: 'cfg', ...v, personas: v.personas.split(',').map(x => x.trim()).filter(Boolean) });
      });
    },
    rapidoEd(b) {
      const r = datos[b.dataset.id] || {};
      ficha('Botón de un toque', [['nombre', 'Nombre', 'texto', r.nombre], ['monto', 'Monto', 'num', r.monto], ['cat', 'Categoría', 'lista', r.cat || 'Pasajes', GASTO], ['menu', 'Es un menú (no cuenta como salida a comer)', 'si', r.menu]], v => { if (!v.nombre || !v.monto) return 'Faltan el nombre y el monto.'; guardar({ ...r, id: r.id || uid('rapido'), k: 'rapido', tipo: 'gasto', ...v }); }, r.id ? { borrar: () => borrar(r.id) } : {});
    },
    conectar() {
      ficha('Conectar con la hoja', [['u', 'Dirección de la aplicación web (termina en /exec)', 'texto', red ? red.u : ''], ['c', 'Clave de la casa', 'texto', red ? red.c : '']], v => { if (!urlValida(v.u)) return 'Esa dirección no es de Google Apps Script.'; if (v.c.length < 20) return 'La clave está incompleta.'; conectar(v); }, { boton: 'Conectar' });
      $('#dlgf').elements.u.maxLength = 300;
    },
    async enlace() {
      const l = location.origin + location.pathname + '#casa=' + btoa(JSON.stringify({ u: red.u, c: red.c }));
      try { await navigator.clipboard.writeText(l); avisar('Copiado. Mándalo solo a tu familia: quien lo tenga ve las cuentas.'); } catch { ficha('Enlace para la familia', [['l', 'Cópialo y mándalo solo a tu familia', 'texto', l]], () => {}, { boton: 'Listo' }); }
    },
    exportar() { bajar('cuentas-de-casa-' + C.local() + '.json', JSON.stringify({ app: 'casa', datos: lista() }, null, 1), 'application/json'); },
    excel() {
      const q = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
      const n2 = n => String(n).replace('.', ','), xs = C.vivos(lista(), 'mov').sort((a, b) => a.fecha < b.fecha ? -1 : 1);
      // Una fila por producto; lo que quedó sin detallar va en su propia fila, para que la suma cuadre.
      const fs = xs.flatMap(m => { const it = m.items && m.items.length ? Prod.renglones(m) : [], r = it.length ? Prod.sinDetalle(m) : C.num(m.monto), f = (monto, p = '', c = '', u = '', d = '') => [m.fecha, m.tipo, n2(monto), m.cat, d, p, c, u, m.quien, m.tienda, m.nota]; return [...it.map(i => f(i.m, i.n, n2(i.c), i.u, i.d)), ...(r > .009 ? [f(r, it.length ? 'Sin detallar' : '', '', '', m.momento)] : [])]; });
      bajar('movimientos-' + C.local() + '.csv', '\ufeff' + ['Fecha;Tipo;Monto;Categoría;Momento;Producto;Cantidad;Medida;Quién;Dónde;Nota', ...fs.map(f => f.map(q).join(';'))].join('\r\n'), 'text/csv');
    },
    importar() { $('#archivo').click(); }
  };
  function bajar(n, t, tipo) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: tipo })); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  function conectar(v) { red = { u: v.u, c: v.c, orden: 0 }; pon('red', red); lista().forEach(r => pend.add(r.id)); persistir(); pintar(); sincronizar(true); }

  document.addEventListener('click', e => { const b = e.target.closest('[data-ir],[data-a]'); if (!b) return; if (b.dataset.ir) ir(b.dataset.ir); else H[b.dataset.a](b); });
  document.addEventListener('change', async e => {
    const i = e.target;
    if (i.id === 'foto') { if (i.files[0]) await leerFoto(i.files[0]); i.value = ''; }
    else if (i.dataset.p) { pf[i.dataset.p] = i.value; pintar(); }
    else if (i.dataset.f) { filtro[i.dataset.f] = i.value; pintar(); }
    else if (i.id === 'archivo' && i.files[0]) {
      try {
        const j = JSON.parse(await i.files[0].text());
        if (j.app !== 'casa' || !Array.isArray(j.datos)) throw 0;
        const xs = C.unir(datos, j.datos); xs.forEach(x => pend.add(x)); persistir(); pintar(); programar(); avisar(`Cargado: ${xs.length} datos nuevos`);
      } catch { avisar('Ese archivo no es una copia de esta app.'); }
      i.value = '';
    }
  });
  document.addEventListener('submit', e => {
    const f = e.target;
    if (f.id === 'salir') { e.preventDefault(); salida = f.elements.costo.value; pintar(); }
    if (f.id === 'cuadre') { e.preventDefault(); const t = f.elements.real.value.trim(); if (/^\d+([.,]\d{1,2})?$/.test(t)) real = t; else avisar('Escribe el monto, por ejemplo 250'); pintar(); }
    if (f.id === 'buscar') { e.preventDefault(); busca = f.elements.b.value.trim(); f.elements.b.blur(); pintar(); }
    if (f.id === 'lista') { e.preventDefault(); const ns = f.elements.q.value.split(',').map(x => x.trim()).filter(Boolean).slice(0, 20); f.elements.q.blur(); if (ns.length) falta(ns); }
    if (f.id === 'papa') {
      e.preventDefault(); const t = f.elements.monto.value;
      if (!buenMonto(t)) { f.querySelector('.err').textContent = 'Escribe el monto, por ejemplo 45'; return f.elements.monto.focus(); }
      f.elements.monto.blur(); anotado({ tipo: 'ingreso', cat: 'Ingreso del día', monto: C.num(t), quien: 'Papá' });
    }
    if (f.id !== 'anotar') return;
    e.preventDefault(); tomar();
    const err = t => { f.querySelector('.err').textContent = t; }, quien = quienDe[nuevo.tipo === 'ingreso' ? nuevo.cat : ''] || nuevo.quien || yo;
    const its = nuevo.tipo === 'gasto' ? nuevo.items : [], mal = its.findIndex(x => !buenMonto(String(x.m)) || !(C.num(x.c) > 0));
    if (mal >= 0) { document.querySelectorAll('#filas .fila')[mal].querySelector('.pre').focus(); return err(`Falta el precio de ${its[mal].n}, o la cantidad no es un número.`); }
    totales();
    if (!buenMonto(nuevo.monto)) { f.elements.monto.focus(); return err('Escribe el monto, por ejemplo 12.50'); }
    if (suma() > C.num(nuevo.monto) + .009) return err(`Los productos suman ${S(suma())} y el pago fue de ${S(nuevo.monto)}. Revisa los precios.`);
    if (!nuevo.fecha || nuevo.fecha > C.local()) return err('La fecha no puede ser futura.');
    if (!quienes().includes(quien)) return err('Elige quién.');
    const n = nuevo, o = { tipo: n.tipo, monto: C.num(n.monto), cat: n.cat, nota: n.nota.trim(), quien, fecha: n.fecha };
    if (o.tipo === 'gasto') {
      Object.assign(o, { items: its.length ? its.map(x => ({ n: x.n, ...(x.o ? { o: x.o } : {}), ...(conCant(n.cat) ? { c: C.num(x.c), u: x.u } : {}), m: C.num(x.m), ...(x.d && comidas(n.cat) ? { d: x.d } : {}) })) : undefined, tienda: (n.tienda || '').trim() || undefined, momento: n.momento || undefined, unico: n.unico || undefined });
      if (n.cat === 'Comer fuera' && its.length && its.every(x => x.n === 'Menú')) Object.assign(o, { menu: 1, platos: its.reduce((s, x) => s + C.num(x.c), 0) }); else if (n.edit && its.length) o.menu = undefined;
    } else if (o.tipo === 'ingreso') Object.assign(o, { de: undefined, ...de(o), unico: /^(Dinero de antes|Préstamo)$/.test(o.cat) || undefined });
    if (n.correo) o.correo = n.correo;
    if (n.edit) {
      const v = datos[n.edit], r = { ...v, ...o };
      if (v.prod && its.length) { delete r.prod; delete r.cant; }
      if (!guardar(r)) return; avisar('Cambiado', () => guardar(v));
    } else if (!anotado(o)) return;
    if (its.length) { const ks = its.map(x => Prod.clave(x.n)), ps = C.vivos(lista(), 'prod').filter(p => p.falta && ks.includes(Prod.clave(p.nombre))); if (ps.length) varios(ps.map(p => ({ ...p, falta: 0 }))); }
    $('#hoja').close();
    if (o.cat === 'Préstamo' && !n.edit) ficha('¿Cuándo lo devuelven?', [['monto', 'Cuánto van a devolver', 'num', o.monto], ['dia', 'Qué día del mes', 'num', ''], ['hasta', 'Último pago', 'fecha', '']], v => { if (!v.monto || !(v.dia >= 1 && v.dia <= 31)) return 'Faltan el monto y el día, del 1 al 31.'; if (!v.hasta) return 'Falta la fecha del último pago.'; guardar({ id: uid('fijo'), k: 'fijo', tipo: 'gasto', cat: 'Deudas', nombre: o.nota || 'Devolver préstamo', ...v }); }, { nota: 'Así queda apartado y la app avisa antes. Si es en cuotas, pon la cuota de cada mes.' });
  });
  document.addEventListener('input', e => {
    const i = e.target; if (!i.closest('#anotar')) return;
    if (i.name === 'q') return pintarSug();
    if (i.name === 'monto') { nuevo.monto = i.value; nuevo.manual = !!i.value.trim(); const r = $('#resto'); if (r && nuevo.items.length) { const d = C.r2(C.num(i.value) - suma()); r.textContent = d > .009 ? `Falta detallar ${S(d)}` : d < -.009 ? `Los productos suman ${S(-d)} más` : 'Todo detallado'; } return; }
    if (!i.dataset.c) return; tomar();
    const l = i.closest('.fila'), x = nuevo.items[l.dataset.i];
    if (i.dataset.c === 'm') x.auto = false;
    if (i.dataset.c === 'c' && x.auto && C.num(x.c) > 0) { const r = recuerda(nuevo.cat, x.n); if (r && r.u === x.u) l.querySelector('.pre').value = x.m = (r.pu * C.num(x.c)).toFixed(2); }
    totales();
  });
  /* Enter en el detalle agrega el producto; en el precio, vuelve al detalle para el siguiente. */
  $('#anotar').addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    if (e.target.name === 'q') { e.preventDefault(); if (e.target.value.trim()) agregar(e.target.value); }
    else if (e.target.dataset.c) { e.preventDefault(); $('#q').focus(); }
  });
  for (const d of ['#dlg', '#hoja']) $(d).addEventListener('close', () => pintar());
  const enGraf = e => { const g = e.target.closest && e.target.closest('.dias'); if (!g) return; const r = g.getBoundingClientRect(), n = g.children.length; leer(g, Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left) / r.width * n)))); };
  document.addEventListener('pointermove', enGraf); document.addEventListener('pointerdown', enGraf);
  document.addEventListener('keydown', e => { const g = document.activeElement; if (!g || !g.classList.contains('dias') || !/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault(); const n = g.children.length, i = g.dataset.i == null ? 0 : Number(g.dataset.i) + (e.key === 'ArrowRight' ? 1 : -1); leer(g, (i + n) % n); });

  /* ---------- arranque ---------- */
  function porEnlace() {
    const h = location.hash.match(/^#casa=(.+)$/); if (!h) return;
    history.replaceState(null, '', location.pathname);
    try {
      const v = JSON.parse(atob(decodeURIComponent(h[1])));
      if (!urlValida(v.u) || !v.c) throw 0;
      if (red && red.u === v.u && red.c === v.c) return;
      ficha('Conectar este equipo', [], () => { conectar(v); ir('ajustes'); avisar('Ahora elige quién usa este equipo'); }, { nota: 'Vas a compartir las cuentas de la casa en este equipo. Acepta solo si el enlace te lo mandó tu familia.', boton: 'Conectar' });
    } catch { avisar('El enlace está incompleto. Pide que lo manden otra vez.'); }
  }
  addEventListener('hashchange', porEnlace);
  document.querySelector('nav').innerHTML = Object.entries(NAV).map(([k, n]) => `<button type="button" data-ir="${k}">${icono(k)}${n}</button>`).join('');
  $('#aj').innerHTML = icono('ajustes'); $('#mas').innerHTML = icono('mas') + 'Anotar';
  pintar(true); porEnlace(); sincronizar();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
