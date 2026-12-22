/* app.js — pantalla, guardado en el equipo y sincronización. Las cuentas están en calculo.js. */
(function () {
  'use strict';
  const C = Calc, $ = s => document.querySelector(s);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const S = n => (n < 0 ? '−' : '') + 'S/ ' + Math.abs(Number(n) || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fch = iso => iso ? iso.slice(8) + '/' + iso.slice(5, 7) : '';
  const GASTO = ['Comida', 'Comer fuera', 'Pasajes', 'Casa y servicios', 'Salud', 'Estudios', 'Deudas', 'Ropa', 'Otros'];
  const INGRESO = ['Sueldo', 'Ingreso del día', 'Alquiler', 'Otros ingresos'];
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
  const borrar = id => guardar({ ...datos[id], x: 1 });

  // Otra pestaña abierta en el mismo equipo
  addEventListener('storage', e => { if (e.key === 'casa.datos') { C.unir(datos, Object.values(lee('datos', {}))); lee('pend', []).forEach(i => pend.add(i)); pintar(); } });

  /* ---------- sincronización ---------- */
  let ocupado = false, falla = '', reloj;
  const programar = (ms = 1200) => { clearTimeout(reloj); reloj = setTimeout(sincronizar, ms); };
  const urlValida = u => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) || (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && u.startsWith(location.origin + '/'));
  async function sincronizar(aviso) {
    if (!red || ocupado) return;
    if (!navigator.onLine) { falla = 'red'; return estado(); }
    ocupado = true; estado();
    let sigue = false;
    try {
      const env = [...pend].slice(0, 300).map(i => datos[i]).filter(Boolean);
      const corte = AbortSignal.timeout ? AbortSignal.timeout(40000) : undefined;
      const r = await fetch(red.u, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ clave: red.c, desde: red.orden || 0, cambios: env }), signal: corte });
      const j = await r.json();
      if (!j.ok) throw Object.assign(new Error(j.error), { clave: j.error === 'sin permiso' });
      env.forEach(x => { if (datos[x.id] && datos[x.id].t === x.t) pend.delete(x.id); });
      C.unir(datos, j.cambios || []).forEach(i => pend.delete(i));
      if (persistir()) { red.orden = j.orden; pon('red', red); }
      if (Array.isArray(j.planes)) { planes = j.planes; pon('planes', planes); }
      ultima = Date.now(); pon('ultima', ultima); falla = '';
      sigue = pend.size > 0;
      if (aviso === true) avisar('Todo al día');
    } catch (e) { falla = e.clave ? 'clave' : 'red'; if (aviso === true) avisar(e.clave ? 'La clave de la casa ya no sirve. Conecta otra vez en Ajustes.' : 'No se pudo conectar. Lo anotado está guardado aquí.'); }
    ocupado = false;
    if (!escribiendo()) pintar(); else estado();
    if (sigue) programar(300);
  }
  const escribiendo = () => $('#dlg').open || (document.activeElement && /INPUT|SELECT/.test(document.activeElement.tagName));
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
  function avisar(t) { const a = $('#aviso'); a.textContent = t; a.classList.add('ver'); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('ver'), 3500); }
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
  let ver = 'hoy', nuevo = { tipo: 'gasto', cat: 'Comida' }, filtro = { quien: '', cat: '' }, salida = '', A;
  const NOMBRES = { hoy: 'Hoy', movs: 'Historial', compras: 'Compras', plan: 'Plan del mes', mudanza: 'Mudanza', ajustes: 'Ajustes' };
  const linea = m => `<li><div><h3>${esc(m.nota || m.cat)}</h3><span class="nota">${fch(m.fecha)} · ${esc(m.cat)}${m.quien ? ' · ' + esc(m.quien) : ''}</span></div><div class="m ${m.tipo === 'ingreso' ? 'mas' : 'menos'}">${m.tipo === 'ingreso' ? '+' : '−'} ${S(m.monto)}<br><button class="link" data-a="editar" data-id="${esc(m.id)}">Cambiar</button></div></li>`;

  const P = {
    hoy() {
      const sinIng = !A.totI && !A.porCobrar, neg = A.libre < 0;
      const rap = C.vivos(lista(), 'rapido');
      return `<section class="hoja grande ancho${!sinIng && neg ? ' mal' : ''}">${sinIng ? '<p>Para saber cuánto pueden gastar, anoten primero el dinero que entra.</p>' :
        neg ? `<p>Faltan para cubrir el mes</p><b>${S(-A.libre)}</b><p class="nota">Contando pagos pendientes${A.faltaMeta ? ' y la meta de ahorro' : ''}.</p>`
          : `<p>Pueden gastar por día</p><b>${S(A.porDia)}</b><p class="nota">Quedan ${A.ci.quedan} días, hasta el ${fch(A.ci.hasta)}. Ya están separados los pagos pendientes${A.faltaMeta ? ' y el ahorro' : ''}.</p>`}</section>
      <section class="hoja"><h2>Anotar</h2><form id="anotar" novalidate>
        <div class="seg">${[['gasto', 'Gasto'], ['ingreso', 'Ingreso'], ['ahorro', 'Ahorro']].map(([k, n]) => `<button type="button" data-a="tipo" data-v="${k}" aria-pressed="${nuevo.tipo === k}">${n}</button>`).join('')}</div>
        <label>Monto en soles<input class="monto" name="monto" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${esc(nuevo.monto || '')}"></label>
        <div class="chips" role="group" aria-label="Categoría">${CATS[nuevo.tipo].map(c => `<button type="button" data-a="cat" data-v="${esc(c)}" aria-pressed="${nuevo.cat === c}">${esc(c)}</button>`).join('')}</div>
        <label>Detalle (opcional)<input name="nota" maxlength="80" autocomplete="off" value="${esc(nuevo.nota || '')}"></label>
        <div class="dos"><label>Quién<select name="quien">${opc(conElegir(nuevo.quien || yo), nuevo.quien || yo)}</select></label><label>Fecha<input type="date" name="fecha" max="${C.local()}" value="${nuevo.fecha || C.local()}"></label></div>
        <p class="err" role="alert"></p><button class="si" type="submit">Guardar ${nuevo.tipo}</button></form>
        ${rap.length ? `<br><h3>De un toque</h3><div class="chips">${rap.map(r => `<button type="button" data-a="rapido" data-id="${esc(r.id)}">${esc(r.nombre)} · ${S(r.monto)}</button>`).join('')}</div>` : ''}</section>
      <div><section class="hoja"><h2>Avisos</h2>${A.alertas.length ? A.alertas.map(a => `<button class="al n${a.n}" data-ir="${a.ir}">${esc(a.txt)}</button>`).join('') : `<p class="nota">${A.hayDatos ? 'Nada urgente por ahora.' : 'Aquí saldrán los límites, los pagos por vencer y lo que falta comprar.'}</p>`}</section>
      ${planes.length ? `<br><section class="hoja"><h2>Planes de la semana que mueven plata</h2><ul>${planes.filter(p => p.fecha >= C.local()).map(p => `<li><div>${esc(p.que)}</div><span class="nota">${fch(p.fecha)} ${esc(p.hora)}</span></li>`).join('')}</ul></section>` : ''}</div>`;
    },
    movs() {
      const xs = A.mes.filter(m => (!filtro.quien || m.quien === filtro.quien) && (!filtro.cat || m.cat === filtro.cat)).sort((a, b) => a.fecha === b.fecha ? b.creado - a.creado : a.fecha < b.fecha ? 1 : -1);
      return `<section class="hoja ancho"><p class="nota">Del ${fch(A.ci.desde)} al ${fch(A.ci.hasta)}</p><br><div class="cifras"><div>Entró<b>${S(A.totI)}</b></div><div>Se gastó<b>${S(A.totG)}</b></div><div>Ahorraron<b>${S(A.ahorrado)}</b></div><div>Queda en mano<b>${S(A.enMano)}</b></div></div></section>
      ${A.correos.length ? `<section class="hoja ancho"><h2>Llegaron por correo</h2><p class="nota">Un pago a alguien de la casa no es un gasto: es la misma plata que cambia de mano.</p><ul>${A.correos.map(m => `<li class="alto"><div><h3>${esc(m.destino)} · ${S(m.monto)}</h3><span class="nota">${fch(m.fecha)} · ${esc(m.medio)}</span></div><div class="bot"><button class="si" data-a="correoSi" data-id="${esc(m.id)}">Es gasto</button><button data-a="correoNo" data-id="${esc(m.id)}">No contar</button></div></li>`).join('')}</ul></section>` : ''}
      <section class="hoja ancho"><div class="dos"><label>Quién<select data-f="quien">${opc([['', 'Todos'], ...quienes()], filtro.quien)}</select></label><label>Categoría<select data-f="cat">${opc([['', 'Todas'], ...GASTO, ...INGRESO, ...AHORRO], filtro.cat)}</select></label></div>
      ${xs.length ? `<ul>${xs.slice(0, 300).map(linea).join('')}</ul>` : '<p class="nota">No hay movimientos con ese filtro.</p>'}</section>`;
    },
    compras() {
      const ps = A.prods.slice().sort((a, b) => (a.dias ?? 999) - (b.dias ?? 999));
      return `<section class="hoja"><h2>Falta comprar</h2>${A.comprar.length ? `<ul>${A.comprar.map(p => `<li><div><h3>${esc(p.nombre)}</h3><span class="nota">${p.falta ? 'Lo marcaron como falta' : p.dias <= 0 ? 'Ya debe haberse acabado' : `Queda para ${p.dias} ${p.dias === 1 ? 'día' : 'días'}`}</span></div><button class="si" data-a="compre" data-id="${esc(p.id)}">Ya compré</button></li>`).join('')}</ul>` : '<p class="nota">Nada por ahora.</p>'}</section>
      <section class="hoja"><h2>Productos de la casa</h2>${ps.length ? `<ul>${ps.map(p => `<li class="alto"><div><h3>${esc(p.nombre)}</h3><p class="nota">${p.consumoDia || p.queda ? `Queda ${p.queda} ${esc(p.unidad)}${p.dias != null ? `, para ${p.dias} días` : ''}` : 'Falta decir cuánto hay y cuánto se usa'}${p.precioU ? ` · ${S(p.precioU)} por ${esc(p.unidad)}` : ''}${p.estimado ? ' · consumo calculado con sus compras' : ''}</p>${p.saco ? `<p class="nota">${p.saco.ok ? '<b>Por saco sí:</b> ' : 'Por saco: '}${esc(p.saco.motivo)}.</p>` : ''}</div>
        <div class="bot">${A.comprar.some(q => q.id === p.id) ? '' : `<button data-a="compre" data-id="${esc(p.id)}">Compré</button><button data-a="falta" data-id="${esc(p.id)}">Falta</button>`}<button data-a="producto" data-id="${esc(p.id)}">Editar</button></div></li>`).join('')}</ul>` : '<p class="nota">Agreguen lo que compran cada semana: arroz, azúcar, avena, papa…</p>'}<div class="bot"><button class="si" data-a="producto">Agregar producto</button></div></section>`;
    },
    plan() {
      const t = salida ? C.salir(A, salida) : null;
      return `<section class="hoja ancho"><h2>Cómo cierra el mes</h2><div class="cifras"><div>Queda en mano<b>${S(A.enMano)}</b></div><div>Por cobrar<b>${S(A.porCobrar)}</b></div><div>Por pagar<b>${S(A.porPagar)}</b></div><div>Libre de verdad<b>${S(A.libre)}</b></div></div><br><p class="nota">${A.cierre == null ? `${A.ci.van === 1 ? "Va 1 día" : `Van ${A.ci.van} días`} del mes. La proyección sale desde el día 5, cuando ya hay con qué calcular.` : `A este ritmo gastarán ${S(A.gastoFinal)} y entrarán ${S(A.ingresoFinal)}. ${A.cierre >= 0 ? `Sobrarían ${S(A.cierre)}` : `Faltarían ${S(-A.cierre)}`}${C.num(A.c.meta) ? ' después de ahorrar' : ''}.`}</p></section>
      <section class="hoja"><h2>¿Podemos salir a comer?</h2><form id="salir"><label>¿Cuánto costaría para todos?<input name="costo" inputmode="decimal" autocomplete="off" value="${esc(salida)}"></label><button type="submit">Ver si alcanza</button></form>${t ? `<p class="${t.ok ? 'ok' : 'no'}" role="status">${esc(t.txt)}</p>` : ''}</section>
      <section class="hoja"><h2>En qué pueden ahorrar</h2>${A.consejos.length ? `<ul>${A.consejos.map(c => `<li><div>${esc(c.txt)}</div></li>`).join('')}</ul>` : '<p class="nota">Con una semana de gastos y los precios de sus productos, aquí salen consejos con montos.</p>'}</section>
      <section class="hoja"><h2>Límites por categoría</h2>${A.cats.length ? `<ul>${A.cats.map(k => `<li class="alto"><div><h3>${esc(k.cat)}</h3><span class="nota">${S(k.va)}${k.lim ? ` de ${S(k.lim)}` : ' · sin límite'}</span>${k.lim ? `<progress max="100" value="${Math.min(100, k.uso)}" class="${k.uso > 100 ? 'n3' : k.uso >= 80 ? 'n2' : ''}" aria-label="${esc(k.cat)}: ${k.uso}%"></progress>` : ''}</div></li>`).join('')}</ul>` : ''}<div class="bot"><button data-a="limite">Poner un límite</button></div></section>
      <section class="hoja"><h2>Fijos de cada mes</h2>${A.fijos.length ? `<ul>${A.fijos.map(f => { const p = A.pend.find(x => x.id === f.id); return `<li class="alto"><div><h3>${esc(f.nombre)} · ${S(f.monto)}</h3><p class="nota">${f.boleta ? 'Ya viene descontado del sueldo' : `Día ${esc(f.dia)} · ${f.tipo === 'ingreso' ? 'entra' : 'se paga'}${p ? '' : ' · listo este mes'}`}${f.hasta ? ` · termina el ${f.hasta.split('-').reverse().join('/')}` : ''}</p></div><div class="bot">${p ? `<button class="si" data-a="fijoOk" data-id="${esc(f.id)}">${f.tipo === 'ingreso' ? 'Ya entró' : 'Ya pagué'}</button>` : ''}<button data-a="fijo" data-id="${esc(f.id)}">Editar</button></div></li>`; }).join('')}</ul>` : '<p class="nota">Sueldo, alquiler del primer piso, luz, internet, cuotas.</p>'}<div class="bot"><button data-a="fijo">Agregar fijo</button></div></section>`;
    },
    mudanza() {
      const m = A.mud, c = A.c.mud, ds = C.vivos(lista(), 'depto').map(d => C.depto(d, A.c)).sort((a, b) => a.mes - b.mes);
      return `<section class="hoja"><h2>Fondo para mudarse</h2>${m.max ? `<div class="cifras"><div>Necesitan entre<b>${S(m.min)}</b>y ${S(m.max)}</div><div>Ya juntaron<b>${S(m.junto)}</b></div></div><progress max="${m.max}" value="${Math.min(m.junto, m.max)}" aria-label="Fondo de mudanza"></progress><br>${m.dias ? `<p>Faltan ${m.dias} días. Toca separar entre <b>${S(m.diaMin)}</b> y <b>${S(m.diaMax)}</b> por día.</p>` : ''}
        <br><p class="nota">Cuenta: alquiler ${S(c.alquiler)} × (${c.adelanto} de adelanto + ${c.garMin} a ${c.garMax} de garantía) + flete ${S(c.fleteMin)} a ${S(c.fleteMax)} + otros ${S(c.otros)}.</p>` : '<p class="nota">Pongan el alquiler que buscan y el costo del flete.</p>'}<div class="bot"><button data-a="mudConf">Cambiar la cuenta</button></div></section>
      <section class="hoja"><h2>Departamentos</h2><p class="nota">Ordenados por lo que cuestan de verdad al mes: alquiler + mantenimiento + pasajes de 22 días.</p>${ds.length ? `<ul>${ds.map(d => `<li class="alto"><div><h3>${esc(d.nombre)}</h3><p>${S(d.mes)} al mes · ${S(d.entrada)} para entrar</p><p class="nota">Alquiler ${S(d.alquiler)}${d.mant ? ` + ${S(d.mant)} mant.` : ''}${d.dorm ? ` · ${d.dorm} dorm.` : ''}${d.m2 ? ` · ${d.m2} m²` : ''}${d.min ? ` · ${d.min} min al trabajo` : ''}</p>${d.pasa ? `<p class="err">Pasa el tope por ${S(d.pasa)}</p>` : ''}${d.nota ? `<p class="nota">${esc(d.nota)}</p>` : ''}</div><div class="bot"><button data-a="depto" data-id="${esc(d.id)}">Editar</button></div></li>`).join('')}</ul>` : ''}<div class="bot"><button class="si" data-a="depto">Agregar departamento</button></div></section>`;
    },
    ajustes() {
      const c = A.c, r = C.vivos(lista(), 'rapido');
      return `<section class="hoja"><h2>La casa</h2><p class="nota">El mes empieza el día ${esc(c.dia)} · Meta de ahorro ${S(c.meta)} · Tope de salidas a comer: ${esc(c.salidas)} · En casa: ${esc(quienes().join(', '))}</p><div class="bot"><button data-a="casa">Cambiar</button></div></section>
      <section class="hoja"><h2>Este equipo</h2><label>¿Quién lo usa?<select data-f="yo">${opc(conElegir(yo), yo)}</select></label></section>
      <section class="hoja"><h2>Botones de un toque</h2>${r.length ? `<ul>${r.map(x => `<li><div>${esc(x.nombre)} · ${S(x.monto)}</div><button data-a="rapidoEd" data-id="${esc(x.id)}">Editar</button></li>`).join('')}</ul>` : ''}<div class="bot"><button data-a="rapidoEd">Agregar botón</button></div></section>
      <section class="hoja"><h2>Compartir entre celulares</h2><p class="nota">${red ? `Conectado.${ultima ? ' Última vez: ' + new Date(ultima).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' }) : ''}` : 'Ahora los datos viven solo en este equipo. Para que los tres vean lo mismo, conéctenlo con la hoja de Google (README).'}</p><div class="bot"><button data-a="conectar">${red ? 'Cambiar conexión' : 'Conectar'}</button>${red ? '<button data-a="enlace">Copiar enlace para la familia</button>' : ''}</div></section>
      <section class="hoja"><h2>Copia de seguridad</h2><div class="bot"><button data-a="exportar">Descargar copia</button><button data-a="excel">Descargar para Excel</button><button data-a="importar">Cargar copia</button></div><input type="file" id="archivo" accept=".json,application/json" hidden></section>`;
    }
  };

  function pintar() {
    A = C.analisis(lista(), C.local());
    const v = $('#vista');
    v.className = 'col'; v.innerHTML = P[ver]();
    $('#titulo').textContent = NOMBRES[ver];
    document.querySelectorAll('nav button,#aj').forEach(b => b.dataset.ir === ver ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    estado();
  }
  function ir(a) { tomar(); ver = P[a] ? a : 'hoy'; pintar(); scrollTo(0, 0); $('#vista').focus({ preventScroll: true }); }
  function tomar() { const f = $('#anotar'); if (f) for (const n of ['monto', 'nota', 'quien', 'fecha']) nuevo[n] = f.elements[n].value; }

  const mov = o => ({ id: uid('mov'), k: 'mov', creado: Date.now(), quien: yo, fecha: C.local(), ...o });
  const fichaMov = m => ficha('Cambiar movimiento', [['monto', 'Monto', 'num', m.monto], ['cat', 'Categoría', 'lista', m.cat, CATS[m.tipo]], ['nota', 'Detalle', 'texto', m.nota], ['quien', 'Quién', 'lista', m.quien, conElegir(m.quien)], ['fecha', 'Fecha', 'fecha', m.fecha],
    ...(m.tipo === 'gasto' ? [['unico', 'Fue una compra grande de una sola vez', 'si', m.unico]] : [])],
  v => { if (!v.monto) return 'Falta el monto.'; if (!v.fecha) return 'Falta la fecha.'; guardar({ ...datos[m.id], ...v }); }, { borrar: () => borrar(m.id) });

  /* ---------- acciones ---------- */
  const H = {
    cerrar() { $('#dlg').close(); },
    sincronizar() { red ? sincronizar(true) : ir('ajustes'); },
    tipo(b) { tomar(); nuevo.tipo = b.dataset.v; nuevo.cat = CATS[nuevo.tipo][0]; pintar(); $('#anotar').elements.monto.focus(); },
    cat(b) { tomar(); nuevo.cat = b.dataset.v; pintar(); document.querySelector(`[data-a=cat][data-v="${CSS.escape(nuevo.cat)}"]`).focus(); },
    rapido(b) { tomar(); if (!quienes().includes(yo)) { ir('ajustes'); return avisar('Primero elige quién usa este equipo'); } const r = datos[b.dataset.id]; if (guardar(mov({ tipo: r.tipo || 'gasto', monto: r.monto, cat: r.cat, nota: r.nombre, ...(r.menu ? { menu: 1, platos: 1 } : {}) }))) avisar(`${r.nombre}: anotado`); },
    editar(b) { fichaMov(datos[b.dataset.id]); },
    correoSi(b) {
      const m = datos[b.dataset.id];
      ficha(`${m.destino} · ${S(m.monto)}`, [['cat', '¿En qué fue?', 'lista', 'Comida', GASTO], ['nota', 'Detalle', 'texto', m.destino]], v => {
        guardar(mov({ id: 'mov:' + m.id, tipo: 'gasto', monto: m.monto, fecha: m.fecha, ...v })); guardar({ ...m, estado: 'gasto' });
      });
    },
    correoNo(b) { guardar({ ...datos[b.dataset.id], estado: 'no' }); },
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
      ficha(f.nombre, [['monto', 'Monto exacto', 'num', f.monto], ['fecha', 'Fecha', 'fecha', C.local()]], v => { if (!v.monto || !v.fecha) return 'Faltan datos.'; if (v.fecha < A.ci.desde || v.fecha > A.ci.hasta) return `La fecha debe estar entre el ${fch(A.ci.desde)} y el ${fch(A.ci.hasta)}.`; guardar(mov({ id: `mov:${f.id}:${A.ci.desde}`, tipo: f.tipo, cat: f.cat, nota: f.nombre, fijo: f.id, ...v })); });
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
      const xs = C.vivos(lista(), 'mov').sort((a, b) => a.fecha < b.fecha ? -1 : 1);
      bajar('movimientos-' + C.local() + '.csv', '\ufeff' + ['Fecha;Tipo;Monto;Categoría;Quién;Detalle', ...xs.map(m => [m.fecha, m.tipo, String(m.monto).replace('.', ','), m.cat, m.quien, m.nota].map(q).join(';'))].join('\r\n'), 'text/csv');
    },
    importar() { $('#archivo').click(); }
  };
  function bajar(n, t, tipo) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: tipo })); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  function conectar(v) { red = { u: v.u, c: v.c, orden: 0 }; pon('red', red); lista().forEach(r => pend.add(r.id)); persistir(); pintar(); sincronizar(true); }

  document.addEventListener('click', e => { const b = e.target.closest('[data-ir],[data-a]'); if (!b) return; if (b.dataset.ir) ir(b.dataset.ir); else H[b.dataset.a](b); });
  document.addEventListener('change', async e => {
    const i = e.target;
    if (i.dataset.f === 'yo') { yo = i.value; pon('yo', yo); avisar('Listo: ' + yo); }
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
    if (f.id !== 'anotar') return;
    e.preventDefault(); tomar();
    const crudo = nuevo.monto.trim(), err = t => { f.querySelector('.err').textContent = t; };
    if (!/^\d+([.,]\d{1,2})?$/.test(crudo) || !C.num(crudo)) { f.elements.monto.focus(); return err('Escribe el monto, por ejemplo 12.50'); }
    if (!nuevo.fecha || nuevo.fecha > C.local()) return err('La fecha no puede ser futura.');
    if (!nuevo.quien) return err('Elige quién.');
    const o = { tipo: nuevo.tipo, monto: C.num(crudo), cat: nuevo.cat, nota: nuevo.nota.trim(), quien: nuevo.quien, fecha: nuevo.fecha };
    document.activeElement && document.activeElement.blur();
    nuevo = { tipo: nuevo.tipo, cat: nuevo.cat, quien: nuevo.quien };
    if (guardar(mov(o))) avisar(`Guardado: ${S(o.monto)} en ${o.cat}`); else { nuevo = { ...o, monto: crudo }; pintar(); }
  });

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
  pintar(); porEnlace(); sincronizar();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
