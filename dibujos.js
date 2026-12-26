/* dibujos.js — iconos y la casa de las 12 ventanas. */
(function () {
  'use strict';
  const I = {
    casa: '<path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    ingresos: '<circle cx="12" cy="7" r="4"/><path d="M12 13v8M8.5 17.5 12 21l3.5-3.5"/>',
    gastos: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    compras: '<path d="M3 9h18l-2 11H5z"/><path d="m8 9 3-6M16 9l-3-6M9 13v3M15 13v3"/>',
    plan: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 12h.01"/>',
    ajustes: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/>',
    mas: '<path d="M12 5v14M5 12h14"/>', correo: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 7 9-7"/>', revisar: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4M8 11l2 2 4-4"/>',
    Comida: '<path d="M4 11h16a8 8 0 0 1-5 8v1H9v-1a8 8 0 0 1-5-8z"/><path d="M9 7c0-2 2-2 2-4M14 7c0-2 2-2 2-4"/>',
    'Comer fuera': '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-7h-3V7c0-2 1-4 3-4z"/>',
    Pasajes: '<rect x="4" y="4" width="16" height="13" rx="2"/><path d="M4 11h16M7 17v3M17 17v3M8 14h.01M16 14h.01"/>',
    'Casa y servicios': '<path d="M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-1 1-1 2-1 4H9c0-2 0-3-1-4z"/>',
    Salud: '<path d="M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z"/>',
    Estudios: '<path d="M12 6c-2-2-5-2-9-2v14c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2zM12 6v14"/>',
    Deudas: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
    Ropa: '<path d="m8 3-5 4 2 4 2-1v11h10V10l2 1 2-4-5-4a4 4 0 0 1-8 0z"/>',
    Otros: '<path d="M6 12h.01M12 12h.01M18 12h.01"/>',
    Sueldo: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 13h18"/>',
    'Ingreso del día': '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
    Alquiler: '<circle cx="8" cy="8" r="5"/><path d="m12 12 8 8M17 17l2-2"/>',
    'Otros ingresos': '<path d="M12 3v18M17 7c-1-2-9-3-9 1s9 3 9 7-8 4-10 1"/>',
    Mudanza: '<path d="M2 6h12v11H2zM14 10h4l4 4v3h-8"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
    Emergencias: '<path d="M12 3 4 6v6c0 5 4 8 8 9 4-1 8-4 8-9V6z"/><path d="M12 8v4M12 16h.01"/>',
    'Otra meta': '<path d="M5 21V4h13l-3 4 3 4H5"/>'
  };
  I.foto = '<path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13" r="4"/>'; I['Dinero de antes'] = I.compras; I['Préstamo'] = I.Deudas;
  I['Lo demás'] = I.Otros; I.Ahorro = I.Emergencias.replace('M12 8v4M12 16h.01', 'm9 12 2 2 4-4'); I.Queda = I['Otros ingresos'];
  const icono = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${I[n] || I.Otros}</svg>`;

  /* n = ventanas encendidas (null: todavía no se sabe); antes = las que había, para animar solo el cambio. */
  function casa(n, antes, hora) {
    const cuando = hora >= 6 && hora < 16 ? 'dia' : hora >= 16 && hora < 19 ? 'tarde' : 'noche';
    let v = '';
    for (let i = 0; i < 12; i++) {
      const x = 128 + (i % 4) * 37, y = 74 + Math.floor(i / 4) * 38, on = i < (n || 0), era = i < (antes || 0);
      v += `<g class="v ${on ? 'on' : 'off'}${on !== era ? (on ? ' prende' : ' apaga') : ''} r${i}"><rect x="${x}" y="${y}" width="24" height="25" rx="2"/><path d="M${x + 12} ${y}v25M${x} ${y + 11}h24"/></g>`;
    }
    const estrellas = [[30, 24], [70, 52], [104, 18], [330, 60], [372, 26], [300, 22], [48, 80], [240, 14]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4"/>`).join('');
    return `<svg class="casa ${cuando}" viewBox="0 0 400 206" preserveAspectRatio="xMidYMax slice" role="img" aria-label="${n == null ? 'Casa con las ventanas apagadas: faltan los ingresos' : `Casa con ${n} de 12 ventanas encendidas`}">
      <defs><linearGradient id="cielo" x1="0" y1="0" x2="0" y2="1"><stop class="c1" offset="0"/><stop class="c2" offset="1"/></linearGradient></defs>
      <rect width="400" height="206" x="0" fill="url(#cielo)"/><g class="estrellas">${estrellas}</g><circle class="astro" cx="346" cy="46" r="17"/>
      <path class="cerro3" d="M-200 206V120L20 70l40 26 52-46 60 50 80-34 56 40 60-34 232 60v154z"/><path class="nieve" d="m112 50-22 20 12 4 9-6 10 8 11-7z"/>
      <path class="cerro2" d="M-200 206v-50L60 128l90 24 120-26 330 40v40z"/>
      <path class="pared2" d="M282 112h54v94h-54z"/><path class="puerta" d="M298 158h24v48h-24z"/><circle class="perilla" cx="317" cy="184" r="1.6"/><path class="techo" d="M277 106h64v8h-64z"/>
      <path class="pared" d="M112 60h170v146H112z"/><path class="sombra" d="M268 60h14v146h-14z"/><path class="techo" d="M106 53h182v9H106z"/>
      <path class="fierro" d="M120 53V40M126 53V42M268 53V41M274 53V38"/><path class="tanque" d="M228 53V34q0-5 14-5t14 5v19z"/>
      ${v}<path class="suelo" d="M-200 200h800v8h-800z"/></svg>`;
  }
  self.Dib = { icono, casa };
})();
