/* productos.js — qué se compra: nombres, precios, ranking y lectura de boletas. Sin pantalla ni internet. */
(function (raiz) {
  'use strict';
  const r2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  const dia = iso => { const [a, m, d] = iso.split('-').map(Number); return Date.UTC(a, m - 1, d) / 86400000; };
  const UNIDADES = ['unidad', 'kg', 'litro', 'lata', 'bolsa', 'paquete', 'atado', 'botella', 'galón'];
  const MOMENTOS = ['Desayuno', 'Almuerzo', 'Cena', 'Otro'];

  /* grupo | unidad | se malogra rápido (1) | productos; «a=b» quiere decir que b es otra forma de decir a */
  const LISTA = `Lácteos y huevos|unidad||Huevo
Lácteos y huevos|lata||Leche=leche evaporada
Lácteos y huevos|unidad|1|Queso,Yogur=yogurt,Mantequilla,Margarina,Crema de leche
Carnes y pescado|kg|1|Carne=res=bistec=carne molida,Pollo=pechuga,Pescado=jurel=bonito=trucha,Chancho=cerdo,Cordero,Menudencia,Hígado,Mondongo
Carnes y pescado|unidad|1|Hot dog=salchicha,Jamonada=jamon,Chorizo
Carnes y pescado|lata||Atún=filete de atun
Verduras|kg|1|Papa,Cebolla,Tomate,Zanahoria,Zapallo,Camote,Yuca,Olluco,Alverja=arveja,Limón,Ajo,Ají,Habas=haba,Vainita,Beterraga
Verduras|unidad|1|Lechuga,Choclo,Palta,Pepino,Brócoli,Repollo=col,Rocoto,Apio,Poro,Culantro,Verduras=verdura
Frutas|kg|1|Plátano=platano,Manzana,Naranja,Mandarina,Uva,Papaya,Mango,Pera,Fresa,Durazno,Fruta
Frutas|unidad|1|Piña,Sandía,Melón
Abarrotes|kg||Arroz,Azúcar,Avena=quaker,Lenteja,Frejol=frijol=frejoles,Quinua,Harina,Trigo,Maíz,Pallar,Garbanzo,Chuño,Sal
Abarrotes|paquete||Fideos=fideo=tallarin=spaghetti,Café,Galleta,Té,Cocoa=chocolate,Sémola,Mermelada,Gelatina,Cereal
Abarrotes|litro||Aceite,Vinagre,Sillao
Abarrotes|bolsa||Kiwigen,Mayonesa,Salsa de tomate=ketchup,Condimentos=sazonador=ajinomoto=comino=pimienta
Pan|unidad|1|Pan,Pan de molde,Bizcocho,Queque,Torta
Bebidas|botella||Gaseosa=coca cola=inca kola=inka cola=pepsi,Agua mineral=agua embotellada,Jugo=frugos=nectar,Refresco,Cerveza
Golosinas|unidad||Dulces=dulce=caramelo,Helado,Papitas=chifle,Chicle
Limpieza y aseo|unidad||Papel higiénico=papel hig,Jabón=jabon de tocador,Champú=shampoo,Pasta dental=crema dental=colgate,Lejía=cloro,Detergente=ace=bolivar,Lavavajilla=ayudin,Escoba,Esponja,Desodorante,Toallas higiénicas,Servilleta,Bolsas de basura,Fósforos=fosforo
Mascotas|kg||Comida de perro=ricocan=dog chow,Comida de gato`;
  const SUG = {
    'Comida|Desayuno': 'Leche,Pan,Huevo,Avena,Queso,Café,Azúcar,Palta', 'Comida|Almuerzo': 'Arroz,Carne,Pollo,Papa,Cebolla,Tomate,Aceite,Verduras',
    'Comida|Cena': 'Pan,Arroz,Huevo,Fideos,Té,Atún,Leche,Queso', 'Comida|Otro': 'Fruta,Yogur,Galleta,Gaseosa,Papitas,Plátano,Agua mineral,Dulces', Comida: 'Leche,Huevo,Carne,Pollo,Pan,Arroz,Papa,Azúcar',
    'Comer fuera': 'Menú,Pollo a la brasa,Chifa,Caldo,Salchipapa,Gaseosa', Pasajes: 'Al trabajo,Al colegio,Al mercado,Al gym,Taxi,Viaje a Lima',
    'Casa y servicios': 'Luz,Agua,Gas,Internet,Recarga de celular,Detergente,Papel higiénico,Jabón', Salud: 'Medicina,Consulta,Análisis,Dentista,Vitaminas',
    Estudios: 'Útiles,Copias,Libro,Matrícula,Uniforme', Deudas: 'Préstamo,Tarjeta,Cooperativa,Junta', Ropa: 'Zapatos,Pantalón,Polo,Chompa,Medias', Otros: 'Regalo,Corte de pelo,Reparación,Donación'
  };
  const EJ = { Comida: 'leche, huevo, carne…', 'Comer fuera': 'menú, chifa…', Pasajes: 'al mercado, taxi…', 'Casa y servicios': 'luz, detergente…', Salud: 'medicina, consulta…', Estudios: 'útiles, copias…', Deudas: 'préstamo, junta…', Ropa: 'zapatos, polo…', Otros: 'regalo, reparación…' };

  const llano = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const uno = w => w.length > 4 && /[^s]s$/.test(w) ? w.replace(/([rlndz])es$/, '$1').replace(/([^s])s$/, '$1') : w;
  const base = s => llano(s).split(' ').map(uno).join(' ');
  const CAT = {}, POR = {};
  LISTA.split('\n').forEach(l => { const [grupo, u, malo, xs] = l.split('|'); xs.split(',').forEach(x => { const [n, ...otros] = x.split('='), f = { n, grupo, u, malo: !!malo }; CAT[n] = f; [n, ...otros].forEach(o => { POR[base(o)] = f; }); }); });
  Object.values(SUG).join(',').split(',').forEach(n => { const k = base(n); if (!POR[k]) POR[k] = { n, grupo: '', u: '', malo: false }; });
  Object.entries({ 'un menu': 'menu', 'pasaje al gym': 'al gym', 'pasaje al mercado': 'al mercado', movilidad: 'taxi' }).forEach(([a, b]) => { POR[a] = POR[b]; });
  const CLAVES = Object.keys(POR).sort((a, b) => b.length - a.length);

  /* «huevos», «HUEVO» y «huevo» son lo mismo; lo que no está en la lista conserva su nombre. */
  const nombre = s => { const f = POR[base(s)]; if (f) return f.n; const t = String(s || '').replace(/\s+/g, ' ').trim().slice(0, 50); return t ? t[0].toUpperCase() + t.slice(1) : ''; };
  const clave = s => base(nombre(s));
  const dato = s => POR[base(s)] || { n: nombre(s), grupo: '', u: '', malo: false };

  function lejos(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    let f = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const g = [i]; for (let j = 1; j <= b.length; j++) g[j] = Math.min(f[j] + 1, g[j - 1] + 1, f[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); f = g; }
    return f[b.length];
  }
  /* Lo que la app propone mientras escriben: lo suyo primero, luego la lista, y al final lo parecido. */
  function sugerir(txt, cat, momento, suyos = []) {
    const t = base(txt), ini = (SUG[`${cat}|${momento}`] || SUG[cat] || '').split(',').filter(Boolean);
    const unicos = xs => { const v = new Set(); return xs.filter(x => { const k = clave(x); return !v.has(k) && v.add(k); }); };
    if (!t) return unicos([...suyos.slice(0, 6), ...ini]).slice(0, 8);
    const comida = /^(Comida|Casa y servicios)$/.test(cat), todos = unicos([...suyos, ...ini, ...(comida ? Object.keys(CAT) : [])]);
    const p = llano(txt), ok = todos.filter(x => llano(x).startsWith(p) || base(x).startsWith(t)), con = todos.filter(x => !ok.includes(x) && llano(x).includes(' ' + p));
    const cerca = ok.length || t.length < 4 ? [] : todos.map(x => [lejos(t, base(x)), x]).filter(([d]) => d <= (t.length > 5 ? 2 : 1)).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    return [...ok, ...con, ...cerca].slice(0, 6);
  }

  /* Lo que se compró en un movimiento, producto por producto. */
  function renglones(m) {
    if (m.tipo !== 'gasto') return [];
    if (Array.isArray(m.items) && m.items.length) return m.items.map(i => ({ n: nombre(i.n), c: Number(i.c) || 1, u: i.u || '', m: Number(i.m) || 0, d: i.d || m.momento || '' }));
    if (m.prod) return [{ n: nombre(String(m.nota).split(',')[0]), c: Number(m.cant) || 1, u: '', m: Number(m.monto), d: '' }];
    const n = m.nota && (m.cat !== 'Comida' || POR[base(m.nota)]) ? nombre(m.nota) : '';
    return n ? [{ n, c: 1, u: '', m: Number(m.monto), d: m.momento || '' }] : [];
  }
  const sinDetalle = m => r2(Math.max(0, Number(m.monto) - renglones(m).reduce((s, i) => s + i.m, 0)));

  function ranking(movs, { desde = '', hasta = '9999', cat = '', momento = '' } = {}) {
    const g = {};
    movs.filter(m => m.tipo === 'gasto' && m.fecha >= desde && m.fecha <= hasta && (!cat || m.cat === cat)).forEach(m => renglones(m).forEach(i => {
      if (momento && (i.d || 'Otro') !== momento) return;
      const k = m.cat + '|' + clave(i.n); (g[k] = g[k] || { id: k, n: i.n, cat: m.cat, ...(({ grupo, malo }) => ({ grupo, malo }))(dato(i.n)), xs: [] }).xs.push({ fecha: m.fecha, creado: m.creado, m: i.m, c: i.c, u: i.u, d: i.d, tienda: m.tienda || '', id: m.id });
    }));
    return Object.values(g).map(p => {
      const xs = p.xs.sort((a, b) => a.fecha === b.fecha ? a.creado - b.creado : a.fecha < b.fecha ? -1 : 1), total = r2(xs.reduce((s, x) => s + x.m, 0));
      // El precio por unidad solo se compara dentro de la misma medida.
      const cu = {}; xs.forEach(x => { cu[x.u] = (cu[x.u] || 0) + 1; }); const u = Object.keys(cu).sort((a, b) => cu[b] - cu[a])[0];
      const ig = xs.filter(x => x.u === u), cant = ig.reduce((s, x) => s + x.c, 0), pu = x => x.m / x.c, ult = ig[ig.length - 1], ant = ig.slice(0, -1);
      const antes = ant.length ? ant.reduce((s, x) => s + x.m, 0) / ant.reduce((s, x) => s + x.c, 0) : 0, ds = [...new Set(xs.map(x => x.fecha))];
      const T = {}; ig.filter(x => x.tienda).forEach(x => { const t = T[x.tienda] = T[x.tienda] || { m: 0, c: 0 }; t.m += x.m; t.c += x.c; });
      const ts = Object.entries(T).map(([n, t]) => ({ n, p: r2(t.m / t.c) })).sort((a, b) => a.p - b.p);
      return { ...p, xs, total, veces: xs.length, u, cant: Math.round(cant * 1000) / 1000, precioU: r2(ig.reduce((s, x) => s + x.m, 0) / cant), ultimo: r2(pu(ult)), subio: antes && pu(ult) > antes * 1.1 ? r2(pu(ult) - antes) : 0,
        cada: ds.length >= 3 ? Math.max(1, Math.round((dia(ds[ds.length - 1]) - dia(ds[0])) / (ds.length - 1))) : null, barata: ts.length > 1 && ts[0].p < ts[ts.length - 1].p ? { ...ts[0], cara: ts[ts.length - 1] } : null };
    }).sort((a, b) => b.total - a.total);
  }
  /* ¿Vale la pena preguntar por el paquete? Dice hasta cuánto pagar para que convenga. */
  function paquete(p) {
    if (!/^(Comida|Casa y servicios)$/.test(p.cat) || !p.grupo || p.veces < 4) return null;
    if (p.malo) return { ok: false, txt: 'Lo compran seguido, pero se malogra rápido: mejor de a pocos.' };
    const n = p.u === 'kg' || p.u === 'litro' ? 5 : 12, m = p.u === 'kg' ? 'kg' : p.u === 'litro' ? 'litros' : 'unidades';
    return { ok: true, txt: `Lo compraron ${p.veces} veces. Un paquete de ${n} ${m} conviene si cuesta menos de S/ ${(p.precioU * n).toFixed(2)}.` };
  }
  function grupos(rk) { const g = {}; rk.filter(p => p.grupo || p.cat === 'Comida').forEach(p => { const k = p.grupo || 'Otros'; g[k] = r2((g[k] || 0) + p.total); }); return Object.entries(g).map(([n, total]) => ({ n, total })).sort((a, b) => b.total - a.total); }

  /* ---------- boletas ---------- */
  const NO = /\b(ruc|r u c|boleta|factura|ticket|nota de venta|fecha|hora|cajer\w*|cliente|dni|direccion|telf?|telefono|gracias|vuelto|efectivo|tarjeta|visa|mastercard|yape|plin|igv|i g v|gravad\w*|exonerad\w*|inafect\w*|redondeo|son|www|http\w*|autorizad\w*|representacion|consulte|descripcion|p unit|precio|importe|moneda|vendedor|hash|serie|total|subtotal|sub total|av|jr|calle|s a c|sac|e i r l|eirl|cant)\b|\bcaja \d/;
  const plata = s => { s = s.replace(/[^\d.,-]/g, ''); if (/,\d{3}[.]/.test(s)) s = s.replace(/,/g, ''); return parseFloat(s.replace(',', '.')); };
  const esPlata = t => /^-?\d{1,3}(,\d{3})*[.,]\d{2}$|^-?\d+[.,]\d{2}$/.test(t);
  function reconoce(s) {
    const b = ' ' + base(s) + ' '; let mejor = null;
    for (const k of CLAVES) { const i = b.indexOf(' ' + k + ' '); if (i >= 0 && POR[k].grupo && (!mejor || i < mejor.i)) mejor = { i, n: POR[k].n }; }
    if (mejor) return mejor.n;
    const t = s.toLowerCase().replace(/\s+/g, ' ').trim(); return nombre(t);
  }
  function boleta(txt) {
    const ls = String(txt || '').replace(/\ufeff/g, '').split(/\r?\n/).map(l => l.replace(/S\/\.?/gi, ' ').replace(/[|_*]+/g, ' ').replace(/(\d)\s*([.,])\s+(\d{2})\b/g, '$1$2$3').replace(/\s+/g, ' ').trim()).filter(Boolean);
    const items = [], sueltos = [], precios = [], orden = []; let total = 0, fecha = '', tienda = '', fin = false;
    ls.forEach((l, i) => {
      const f = l.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](20\d{2}|\d{2})\b/), ll = llano(l);
      if (f && !fecha && +f[2] <= 12 && +f[1] <= 31) fecha = `${f[3].length === 2 ? '20' + f[3] : f[3]}-${f[2].padStart(2, '0')}-${f[1].padStart(2, '0')}`;
      if (!tienda && i < 4 && (l.match(/[a-záéíóúñ]/gi) || []).length >= 4 && !/\b(ruc|boleta|factura|fecha|av|jr|calle)\b/.test(ll)) { tienda = l.replace(/\bS\.?\s?A\.?(\s?C\.?)?$|\bE\.?I\.?R\.?L\.?$/i, '').trim().slice(0, 40); return; }
      const montos = l.split(' ').filter(esPlata);
      if (/\btotal\b/.test(ll) && !/\bsub ?total\b/.test(ll)) { if (montos.length) total = plata(montos[montos.length - 1]); if (items.length || sueltos.length) fin = true; return; }
      if (/\b(dscto|descuento|desc)\b/.test(ll) && montos.length && items.length) { const u = items[items.length - 1]; u.m = r2(u.m - Math.abs(plata(montos[montos.length - 1]))); return; }
      if (NO.test(ll)) { if ((items.length || sueltos.length) && /sub ?total|gravad|igv|efectivo|vuelto/.test(ll)) fin = true; return; }
      // Del final hacia atrás: números y medidas; lo que queda delante es el nombre.
      const w = l.replace(/^\d{5,}\s+/, '').split(' '), cola = [];
      while (w.length && (/^-?[\d.,]*\d[.,]?$/.test(w[w.length - 1]) || /^(x|@|kg|kgs|k|und?|unid|un|nd|a|e|g)$/i.test(w[w.length - 1]))) cola.unshift(w.pop());
      let c = 0, u = '';
      if (w.length > 1 && /^\d{1,3}([.,]\d{1,3})?$/.test(w[0])) { c = plata(w.shift()); if (/^(x|und?|unid|un|kg)$/i.test(w[0]) && w.length > 1) { if (/kg/i.test(w[0])) u = 'kg'; w.shift(); } }
      const nom = w.join(' ').replace(/^\d{5,}\s*/, ''), nums = cola.filter(x => /\d/.test(x)), ultimo = nums[nums.length - 1], hay = ultimo && esPlata(ultimo), letras = /[a-záéíóúñ]{2}/i.test(nom);
      if (cola.some(x => /^kgs?$/i.test(x))) u = 'kg';
      const lee = () => { const m = plata(ultimo), otros = nums.slice(0, -1).map(plata).filter(n => n > 0); if (!c && otros.length) { const par = otros.find(a => otros.some(b => a !== b && Math.abs(a * b - m) < .06)); c = par ? (otros.find(n => Number.isInteger(n)) || Math.min(...otros)) : u === 'kg' || Number.isInteger(otros[0]) && otros[0] <= 60 && otros[0] !== m ? otros[0] : Math.abs(m / otros[0] - Math.round(m / otros[0])) < .01 ? Math.round(m / otros[0]) : 1; } return { m: r2(m), c: c > 0 && c <= 200 ? c : 1, u }; };
      if (letras && hay && !fin) { const x = lee(); if (x.m > 0) items.push({ o: nom, ...x }); }
      else if (letras && !hay && !fin && nom.length >= 3) { sueltos.push({ o: nom, c: c || 1, u }); orden.push('N'); }
      else if (!letras && hay) {
        const x = lee(), s = sueltos[sueltos.length - 1];
        if (nums.length > 1 && s && !fin && orden[orden.length - 1] === 'N') { sueltos.pop(); orden.pop(); items.push({ o: s.o, ...x }); }
        else { precios.push(x.m); orden.push('P'); }
      }
    });
    // Google a veces lee primero la columna de nombres y después la de precios.
    let duda = false;
    if (sueltos.length && precios.length) {
      const alterna = sueltos.length <= precios.length && orden.slice(0, sueltos.length * 2).every((x, i) => x === (i % 2 ? 'P' : 'N'));
      if (alterna || precios.length >= sueltos.length && !items.length) {
        sueltos.forEach((s, i) => items.push({ ...s, m: precios[i] })); const resto = precios.slice(sueltos.length), sm = r2(sueltos.reduce((s, _, i) => s + precios[i], 0));
        if (!total && resto.length) total = resto.includes(sm) ? sm : Math.max(...resto);
        duda = !alterna && Math.abs(sm - total) > .05;
      } else duda = true;
    }
    const xs = items.filter(i => i.m > 0).slice(0, 60).map(i => { const n = reconoce(i.o); return { n, o: i.o.slice(0, 60), c: i.c, u: i.u || dato(n).u || 'unidad', m: i.m }; });
    const suma = r2(xs.reduce((s, i) => s + i.m, 0));
    return { items: xs, total, suma, fecha, tienda, cuadra: xs.length > 0 && !duda && (!total || Math.abs(total - suma) <= .11) };
  }

  const api = { UNIDADES, MOMENTOS, EJ, nombre, clave, dato, sugerir, renglones, sinDetalle, ranking, paquete, grupos, boleta };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Prod = api;
})(typeof self !== 'undefined' ? self : this);
