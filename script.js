/**
 * script.js · Gestor de inventario de pinturas y accesorios.
 *
 * Arquitectura (sin frameworks):
 *   Utils   → utilidades puras (escapar HTML, normalizar texto, debounce…).
 *   Store   → persistencia en LocalStorage del estado de cada elemento
 *             (disponible / favorito / nota personal) y de las preferencias.
 *   Inventory → combina los datos base (data.js) con el estado guardado,
 *             y resuelve filtros, ordenación y estadísticas.
 *   UI      → renderizado (HTML por plantillas) y gestión de eventos
 *             mediante delegación, para que sea rápido con cientos de filas.
 *
 * Depende de las constantes globales CATEGORIAS e INVENTARIO_INICIAL (data.js).
 */
(function () {
  'use strict';

  /* ==========================================================
   * Utils
   * ========================================================== */
  const Utils = {
    /** Escapa texto para insertarlo de forma segura en HTML. */
    esc(str) {
      return String(str ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[c]));
    },

    /** Minúsculas y sin tildes, para búsquedas tolerantes. */
    norm(str) {
      return String(str ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    },

    /** Retrasa la ejecución de fn hasta que dejen de llegar llamadas. */
    debounce(fn, ms) {
      let t;
      return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
    },

    /** [r,g,b] → '#RRGGBB' */
    rgbToHex([r, g, b]) {
      return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
    },

    /** Normaliza un HEX escrito a mano ('8a5', '#8A5A3C'…). Devuelve null si no es válido. */
    parseHex(txt) {
      let h = String(txt || '').trim().replace(/^#/, '');
      if (/^[0-9a-f]{3}$/i.test(h)) h = h.split('').map((c) => c + c).join('');
      return /^[0-9a-f]{6}$/i.test(h) ? '#' + h.toUpperCase() : null;
    },

    /** '#RRGGBB' → { h: 0-360, s: 0-1, l: 0-1 } */
    hexToHsl(hex) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.substr(i, 2), 16) / 255);
      const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
      if (!d) return { h: 0, s: 0, l };
      const s = d / (1 - Math.abs(2 * l - 1));
      let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h = (h * 60 + 360) % 360;
      return { h, s, l };
    },

    /** Propone una categoría de pintura a partir del color. */
    sugerirCategoria(hex) {
      if (!hex) return null;
      const { h, s, l } = Utils.hexToHsl(hex);
      if (l > 0.86 && s < 0.45) return 'Blancos';
      if (s < 0.14 || l < 0.12) return 'Grises';
      if (h >= 345 || h < 14) return l < 0.3 ? 'Marrones' : 'Rojos';
      if (h < 48) {
        if (l < 0.42) return 'Marrones';
        if (s < 0.6 && l > 0.55) return 'Carnes';
        return 'Amarillos';
      }
      if (h < 70) return l < 0.35 ? 'Marrones' : 'Amarillos';
      if (h < 170) return 'Verdes';
      if (h < 260) return 'Azules';
      return 'Rojos'; // rosas, magentas y violetas
    },

    /** Mediana de cada canal en una zona de un ImageData. */
    colorMediano(data, ancho, alto, cx, cy, radio) {
      const rs = [], gs = [], bs = [];
      for (let y = Math.max(0, cy - radio); y <= Math.min(alto - 1, cy + radio); y++) {
        for (let x = Math.max(0, cx - radio); x <= Math.min(ancho - 1, cx + radio); x++) {
          const i = (y * ancho + x) * 4;
          rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2]);
        }
      }
      const med = (arr) => arr.sort((a, b) => a - b)[arr.length >> 1];
      return [med(rs), med(gs), med(bs)];
    },

    /** Pluraliza de forma sencilla. */
    plural(n, sing, plur) { return n === 1 ? sing : plur; },

    /** Fecha AAAA-MM-DD local. */
    hoy() {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
  };

  /* ==========================================================
   * Store · persistencia en LocalStorage
   * ========================================================== */
  const Store = (() => {
    const KEY_ESTADO = 'isa-inventario-v1';
    const KEY_PREFS = 'isa-inventario-prefs';
    const VERSION = 1;

    const PREFS_DEFECTO = {
      tema: null,
      vista: 'inventario',
      filtros: { tipo: 'todo', estado: 'todos', favoritos: false, nombre: '', referencia: '', categoria: '' },
      orden: { campo: 'original', dir: 'asc' },
      agrupar: true
    };

    /** Lee JSON de LocalStorage sin romper la app si está corrupto. */
    function leer(key, defecto) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : defecto;
      } catch (e) {
        console.warn('No se pudo leer', key, e);
        return defecto;
      }
    }

    function escribir(key, valor) {
      try { localStorage.setItem(key, JSON.stringify(valor)); }
      catch (e) { console.warn('No se pudo guardar', key, e); }
    }

    /** Estado por elemento: { [id]: { disponible, favorito, nota } } */
    let estado = leer(KEY_ESTADO, null);
    if (!estado || typeof estado.items !== 'object') estado = { version: VERSION, items: {} };
    if (!Array.isArray(estado.extras)) estado.extras = [];
    if (!Array.isArray(estado.eliminados)) estado.eliminados = [];

    let prefs = Object.assign(structuredClone(PREFS_DEFECTO), leer(KEY_PREFS, {}));
    prefs.filtros = Object.assign(structuredClone(PREFS_DEFECTO.filtros), prefs.filtros);
    prefs.orden = Object.assign(structuredClone(PREFS_DEFECTO.orden), prefs.orden);

    return {
      /** Estado guardado de un elemento (o null si no se ha tocado). */
      get(id) { return estado.items[id] || null; },

      /** Actualiza parcialmente el estado de un elemento y lo guarda. */
      set(id, cambios) {
        estado.items[id] = Object.assign({}, estado.items[id], cambios);
        escribir(KEY_ESTADO, estado);
      },

      /** Sustituye todo el estado (usado al importar). */
      replace(items, extras = [], categorias = null, eliminados = []) {
        estado = { version: VERSION, items, extras, eliminados };
        if (categorias) estado.categorias = categorias;
        escribir(KEY_ESTADO, estado);
      },

      /** Vuelve a una copia completa anterior (para «Deshacer»). */
      restaurarCopia(copia) {
        estado = structuredClone(copia);
        escribir(KEY_ESTADO, estado);
      },

      /* --- Productos del PDF que el usuario ha eliminado --- */
      eliminados() { return estado.eliminados; },

      /** Elimina un producto: los añadidos se borran, los del PDF se ocultan. */
      eliminar(id) {
        if (estado.extras.some((e) => e.id === id)) {
          estado.extras = estado.extras.filter((e) => e.id !== id);
        } else if (!estado.eliminados.includes(id)) {
          estado.eliminados.push(id);
        }
        delete estado.items[id];
        escribir(KEY_ESTADO, estado);
      },

      /* --- Categorías configuradas por el usuario (null = las del documento) --- */
      categorias() { return estado.categorias || null; },
      setCategorias(cfg) {
        if (cfg) estado.categorias = cfg; else delete estado.categorias;
        escribir(KEY_ESTADO, estado);
      },

      /** Quita el cambio de categoría de todos los elementos del PDF. */
      limpiarCategoriasItems() {
        Object.values(estado.items).forEach((s) => delete s.categoria);
        escribir(KEY_ESTADO, estado);
      },

      /* --- Productos añadidos por el usuario (no están en data.js) --- */
      extras() { return estado.extras; },

      /** Crea o actualiza un producto propio (por id). */
      guardarExtra(item) {
        const i = estado.extras.findIndex((e) => e.id === item.id);
        if (i >= 0) estado.extras[i] = item; else estado.extras.push(item);
        escribir(KEY_ESTADO, estado);
      },

      borrarExtra(id) {
        estado.extras = estado.extras.filter((e) => e.id !== id);
        delete estado.items[id];
        escribir(KEY_ESTADO, estado);
      },

      /** Vuelve al estado original del PDF (conserva tema y preferencias visuales). */
      reset() {
        estado = { version: VERSION, items: {}, extras: [], eliminados: [] };
        localStorage.removeItem(KEY_ESTADO);
      },

      snapshot() { return structuredClone(estado); },

      prefs() { return prefs; },
      savePrefs() { escribir(KEY_PREFS, prefs); },
      prefsDefecto() { return structuredClone(PREFS_DEFECTO); },
      VERSION
    };
  })();

  /* ==========================================================
   * Inventory · datos combinados, filtros, orden y estadísticas
   * ========================================================== */
  const Inventory = (() => {
    // Índice de cada categoría según el orden configurado (o el del documento)
    let ordenCategorias = new Map();
    let config = { pintura: [], accesorio: [] };

    /** Elementos del PDF, con su posición original. */
    const original = INVENTARIO_INICIAL.map((item, i) => Object.freeze({ ...item, _pos: i }));
    let base = original;
    let porId = new Map();

    /** Reconstruye la lista base = PDF + productos añadidos por el usuario. */
    function recargar() {
      const extras = Store.extras().map((e, i) => ({ ...e, personalizado: true, _pos: 100000 + i }));
      const eliminados = new Set(Store.eliminados());
      base = [...original.filter((o) => !eliminados.has(o.id)), ...extras];
      porId = new Map(base.map((it) => [it.id, it]));

      // Categorías: las guardadas por el usuario o las del documento,
      // más cualquier categoría en uso que no esté en la lista.
      const guardadas = Store.categorias();
      config = {
        pintura: [...(guardadas ? guardadas.pintura : CATEGORIAS.pintura)],
        accesorio: [...(guardadas ? guardadas.accesorio : CATEGORIAS.accesorio)]
      };
      base.forEach((b) => {
        const cat = categoriaDe(b);
        if (!config[b.tipo].includes(cat)) config[b.tipo].push(cat);
      });
      ordenCategorias = new Map();
      [...config.pintura, ...config.accesorio].forEach((c, i) => { if (!ordenCategorias.has(c)) ordenCategorias.set(c, i); });
    }

    /** Categoría efectiva de un elemento base (la del PDF o la cambiada por el usuario). */
    function categoriaDe(b) {
      const s = Store.get(b.id);
      return (s && typeof s.categoria === 'string' && s.categoria) || b.categoria;
    }
    recargar();

    /** Devuelve un elemento con su estado actual aplicado. */
    function item(id) {
      const b = porId.get(id);
      if (!b) return null;
      const s = Store.get(id);
      return {
        ...b,
        categoria: categoriaDe(b),
        _catOriginal: b.categoria,
        disponible: s && typeof s.disponible === 'boolean' ? s.disponible : b.disponible,
        favorito: !!(s && s.favorito),
        nota: (s && s.nota) || ''
      };
    }

    function todos() { return base.map((b) => item(b.id)); }

    /** Aplica todos los filtros combinados. */
    function filtrar(lista, f) {
      const nombre = Utils.norm(f.nombre);
      const ref = Utils.norm(f.referencia);
      return lista.filter((it) => {
        if (f.tipo !== 'todo' && it.tipo !== f.tipo) return false;
        if (f.estado === 'disponible' && !it.disponible) return false;
        if (f.estado === 'falta' && it.disponible) return false;
        if (f.favoritos && !it.favorito) return false;
        if (f.categoria && it.categoria !== f.categoria) return false;
        if (nombre && !Utils.norm(`${it.nombre} ${it.marca || ''}`).includes(nombre)) return false;
        if (ref && !Utils.norm(it.referencia).includes(ref)) return false;
        return true;
      });
    }

    /** Comparadores de ordenación reutilizables. */
    const comparadores = {
      original: (a, b) => a._pos - b._pos,
      referencia: (a, b) => {
        const sa = a.referencia === '—', sb = b.referencia === '—';
        if (sa !== sb) return sa ? 1 : -1; // sin referencia, al final
        return a.referencia.localeCompare(b.referencia, 'es', { numeric: true }) || a.nombre.localeCompare(b.nombre, 'es');
      },
      nombre: (a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }),
      categoria: (a, b) => (catIndex(a.categoria) - catIndex(b.categoria)) || a._pos - b._pos,
      estado: (a, b) => (Number(a.disponible) - Number(b.disponible)) || a._pos - b._pos // primero lo que falta
    };

    function ordenar(lista, { campo, dir }) {
      const cmp = comparadores[campo] || comparadores.original;
      const signo = dir === 'desc' ? -1 : 1;
      return [...lista].sort((a, b) => signo * cmp(a, b));
    }

    /** Las categorías nuevas van detrás de las del documento. */
    function catIndex(cat) { return ordenCategorias.has(cat) ? ordenCategorias.get(cat) : 900; }

    /** Agrupa por categoría respetando el orden del documento. */
    function agruparPorCategoria(lista) {
      const grupos = new Map();
      lista.forEach((it) => {
        if (!grupos.has(it.categoria)) grupos.set(it.categoria, []);
        grupos.get(it.categoria).push(it);
      });
      return [...grupos.entries()].sort((a, b) => (catIndex(a[0]) - catIndex(b[0])) || a[0].localeCompare(b[0], 'es'));
    }

    function estadisticas(lista) {
      const p = lista.filter((i) => i.tipo === 'pintura');
      const a = lista.filter((i) => i.tipo === 'accesorio');
      const disp = lista.filter((i) => i.disponible).length;
      return {
        totalPinturas: p.length,
        pinturasDisponibles: p.filter((i) => i.disponible).length,
        pinturasPendientes: p.filter((i) => !i.disponible).length,
        accesoriosDisponibles: a.filter((i) => i.disponible).length,
        accesoriosPendientes: a.filter((i) => !i.disponible).length,
        totalGeneral: lista.length,
        disponibles: disp,
        pendientes: lista.length - disp,
        porcentaje: lista.length ? Math.round((disp / lista.length) * 100) : 100
      };
    }

    /**
     * Categorías por tipo, en el orden configurado. Con `todas` incluye
     * también las vacías (formulario de alta y editor de categorías).
     */
    function categoriasPorTipo(todas = false) {
      if (todas) return { pintura: [...config.pintura], accesorio: [...config.accesorio] };
      const usadas = { pintura: new Set(), accesorio: new Set() };
      todos().forEach((it) => usadas[it.tipo].add(it.categoria));
      return {
        pintura: config.pintura.filter((c) => usadas.pintura.has(c)),
        accesorio: config.accesorio.filter((c) => usadas.accesorio.has(c))
      };
    }

    /** Busca un elemento por referencia (ignora «—» y mayúsculas). */
    function buscarReferencia(ref, excluirId) {
      const r = Utils.norm(ref).replace(/\s+/g, '');
      if (!r || r === '—' || r === '-') return null;
      return base.find((b) => b.id !== excluirId && Utils.norm(b.referencia).replace(/\s+/g, '') === r) || null;
    }

    return {
      item, todos, filtrar, ordenar, agruparPorCategoria, estadisticas, categoriasPorTipo,
      buscarReferencia, recargar, existe: (id) => porId.has(id)
    };
  })();

  /* ==========================================================
   * Categorias · crear, renombrar, reordenar y borrar
   * Cada operación devuelve un texto de error o null si ha ido bien.
   * ========================================================== */
  const Categorias = (() => {
    const MAX = 40;

    function lista(tipo) { return Inventory.categoriasPorTipo(true)[tipo]; }

    function guardar(tipo, nueva) {
      const cfg = Inventory.categoriasPorTipo(true);
      cfg[tipo] = nueva;
      Store.setCategorias(cfg);
      Inventory.recargar();
    }

    function buscar(tipo, nombre) {
      return lista(tipo).find((c) => Utils.norm(c) === Utils.norm(nombre)) || null;
    }

    function elementos(tipo, nombre) {
      return Inventory.todos().filter((i) => i.tipo === tipo && i.categoria === nombre);
    }

    /** Pasa todos los elementos de una categoría a otra. */
    function moverElementos(tipo, de, a) {
      elementos(tipo, de).forEach((it) => {
        if (it.personalizado) {
          const extra = Store.extras().find((e) => e.id === it.id);
          if (extra) Store.guardarExtra({ ...extra, categoria: a });
        } else {
          // Si vuelve a su categoría del PDF, se quita el cambio
          Store.set(it.id, { categoria: a === it._catOriginal ? undefined : a });
        }
      });
    }

    function validar(nombre) {
      const n = String(nombre || '').trim().replace(/\s+/g, ' ');
      if (!n) return { error: 'Escribe un nombre.' };
      if (n.length > MAX) return { error: `Máximo ${MAX} caracteres.` };
      return { nombre: n };
    }

    function crear(tipo, nombre) {
      const v = validar(nombre);
      if (v.error) return v.error;
      if (buscar(tipo, v.nombre)) return `«${buscar(tipo, v.nombre)}» ya existe.`;
      guardar(tipo, [...lista(tipo), v.nombre]);
      return null;
    }

    /** Renombra. Si el nombre nuevo ya existe, une las dos categorías. */
    function renombrar(tipo, viejo, nuevo) {
      const v = validar(nuevo);
      if (v.error) return v.error;
      if (v.nombre === viejo) return null;
      const existente = buscar(tipo, v.nombre);
      const destino = existente && existente !== viejo ? existente : v.nombre;
      moverElementos(tipo, viejo, destino);
      const l = lista(tipo);
      const nueva = existente && existente !== viejo
        ? l.filter((c) => c !== viejo)
        : l.map((c) => (c === viejo ? destino : c));
      guardar(tipo, nueva);
      return null;
    }

    function mover(tipo, nombre, delta) {
      const l = lista(tipo);
      const i = l.indexOf(nombre), j = i + delta;
      if (i < 0 || j < 0 || j >= l.length) return null;
      [l[i], l[j]] = [l[j], l[i]];
      guardar(tipo, l);
      return null;
    }

    /** Borra una categoría; si tiene elementos, los mueve a `destino`. */
    function borrar(tipo, nombre, destino) {
      const n = elementos(tipo, nombre).length;
      if (n) {
        if (!destino || destino === nombre || !lista(tipo).includes(destino)) return 'Elige a qué categoría mover sus productos.';
        moverElementos(tipo, nombre, destino);
      }
      guardar(tipo, lista(tipo).filter((c) => c !== nombre));
      return null;
    }

    /** Vuelve a las categorías del documento (los productos añadidos conservan la suya). */
    function restaurar() {
      Store.limpiarCategoriasItems();
      Store.setCategorias(null);
      Inventory.recargar();
    }

    return { lista, crear, renombrar, mover, borrar, restaurar, contar: (t, n) => elementos(t, n).length };
  })();

  /* ==========================================================
   * UI · plantillas
   * ========================================================== */
  const Templates = {
    /** Cuadrado de color (o hueco si no hay muestra). */
    swatch(it) {
      if (it.tipo !== 'pintura') return '';
      if (!it.color) {
        return `<span class="swatch swatch--empty" title="Sin muestra en el documento"><i class="fa-solid fa-droplet-slash"></i></span>`;
      }
      return `<span class="swatch" style="--sw:${it.color}" title="${Utils.esc(it.color)}"></span>`;
    },

    estado(it) {
      return it.disponible
        ? `<span class="badge badge--ok"><i class="fa-solid fa-circle-check"></i> Disponible</span>`
        : `<span class="badge badge--falta"><i class="fa-solid fa-cart-plus"></i> Falta</span>`;
    },

    /** Fila del inventario (pintura o accesorio). */
    fila(it, notaAbierta) {
      const acc = it.tipo === 'accesorio';
      const notaPreview = it.nota
        ? `<div class="row__nota"><i class="fa-regular fa-note-sticky"></i> ${Utils.esc(it.nota)}</div>` : '';
      return `
      <article class="row ${acc ? 'row--acc' : ''} ${it.disponible ? '' : 'is-falta'}" data-id="${it.id}">
        <button class="fav ${it.favorito ? 'is-on' : ''}" data-action="fav" aria-pressed="${it.favorito}" title="${it.favorito ? 'Quitar de favoritos' : 'Añadir a favoritos'}">
          <i class="fa-${it.favorito ? 'solid' : 'regular'} fa-star"></i>
        </button>
        ${acc ? '' : `<div class="cell cell--swatch">${Templates.swatch(it)}</div>`}
        <div class="cell cell--ref mono">${Utils.esc(it.referencia)}</div>
        <div class="cell cell--nombre">
          <strong>${Utils.esc(it.nombre)}</strong>
          ${it.marca ? `<small>${Utils.esc(it.marca)}</small>` : ''}
          ${it.personalizado ? '<span class="tag-nuevo"><i class="fa-solid fa-plus"></i> Añadido</span>' : ''}
        </div>
        <div class="cell cell--cat"><span class="chip">${Utils.esc(it.categoria)}</span></div>
        <div class="cell cell--uso">${Utils.esc(it.uso)}${notaPreview}</div>
        <div class="cell cell--estado">${Templates.estado(it)}</div>
        <div class="cell cell--acciones">
          <button class="icon-btn icon-btn--square ${it.nota ? 'has-nota' : ''} ${notaAbierta ? 'is-on' : ''}" data-action="nota" title="${it.personalizado ? 'Nota, foto y edición' : 'Nota personal'}" aria-expanded="${notaAbierta}">
            <i class="fa-regular ${it.personalizado ? 'fa-pen-to-square' : 'fa-note-sticky'}"></i>
          </button>
          <button class="btn-falta ${it.disponible ? '' : 'is-on'}" data-action="falta" aria-pressed="${!it.disponible}" title="${it.disponible ? 'Marcar que falta (comprar)' : 'Ya la tengo: volver a disponible'}">
            <i class="fa-solid ${it.disponible ? 'fa-cart-plus' : 'fa-check'}"></i> Falta
          </button>
          <button class="icon-btn icon-btn--square btn-eliminar" data-action="eliminar" title="Eliminar del inventario" aria-label="Eliminar ${Utils.esc(it.nombre)} del inventario">
            <i class="fa-solid fa-trash-can"></i><span class="btn-eliminar__txt">¿Eliminar?</span>
          </button>
        </div>
        ${notaAbierta ? `
        <div class="row__editor ${it.foto ? 'has-foto' : ''}">
          ${it.foto ? `<img class="row__foto" src="${Utils.esc(it.foto)}" alt="Foto de ${Utils.esc(it.nombre)}">` : ''}
          <textarea data-action="nota-texto" rows="2" placeholder="Escribe una nota personal (se guarda automáticamente)…">${Utils.esc(it.nota)}</textarea>
          ${it.personalizado ? `
          <div class="row__tools">
            <button class="btn btn--ghost" data-action="editar"><i class="fa-solid fa-pen"></i> Editar</button>

          </div>` : ''}
        </div>` : ''}
      </article>`;
    },

    cabecera(tipo) {
      const acc = tipo === 'accesorio';
      return `
      <div class="row row--head ${acc ? 'row--acc' : ''}" aria-hidden="true">
        <span></span>
        ${acc ? '' : '<span>Muestra</span>'}
        <span>Referencia</span><span>Nombre</span><span>Categoría</span>
        <span>${acc ? 'Notas' : 'Uso / notas'}</span><span>Estado</span><span></span>
      </div>`;
    },

    /** Fila de la lista de compra. */
    filaCompra(it) {
      return `
      <article class="row row--shop ${it.tipo === 'accesorio' ? 'row--shop-acc' : ''}" data-id="${it.id}">
        <div class="cell cell--swatch">${Templates.swatch(it) || '<span class="swatch swatch--acc"><i class="fa-solid fa-toolbox"></i></span>'}</div>
        <div class="cell cell--ref mono">${Utils.esc(it.referencia)}</div>
        <div class="cell cell--nombre"><strong>${Utils.esc(it.nombre)}</strong>${it.marca ? `<small>${Utils.esc(it.marca)}</small>` : ''}</div>
        <div class="cell cell--cat"><span class="chip">${Utils.esc(it.categoria)}</span></div>
        <div class="cell cell--acciones">
          <button class="btn btn--ok" data-action="falta" title="Comprado: vuelve a disponible">
            <i class="fa-solid fa-check"></i> Comprado
          </button>
        </div>
      </article>`;
    },

    vacio(icono, titulo, texto) {
      return `<div class="empty"><i class="fa-solid ${icono}"></i><h3>${titulo}</h3><p>${texto}</p></div>`;
    },

    statCard(icono, etiqueta, valor, mod = '') {
      return `<div class="stat ${mod}"><i class="fa-solid ${icono}"></i><div><span class="stat__value">${valor}</span><span class="stat__label">${etiqueta}</span></div></div>`;
    }
  };

  /* ==========================================================
   * UI · renderizado y eventos
   * ========================================================== */
  const UI = (() => {
    const $ = (sel) => document.querySelector(sel);
    const prefs = Store.prefs();
    const notasAbiertas = new Set();
    let frame = null;

    const el = {
      stats: $('#stats'),
      listado: $('#listado'),
      listaCompra: $('#listaCompra'),
      contador: $('#contadorCompra'),
      badge: $('#badgeCompra'),
      resumen: $('#resumenFiltros'),
      categoria: $('#fltCategoria'),
      nombre: $('#fltNombre'),
      referencia: $('#fltReferencia'),
      ordenCampo: $('#ordenCampo'),
      ordenDir: $('#ordenDir'),
      favoritos: $('#fltFavoritos'),
      agrupar: $('#optAgrupar'),
      tema: $('#btnTema'),
      reset: $('#btnReset'),
      toasts: $('#toasts')
    };

    /** Agrupa varias peticiones de render en un único frame. */
    function render() {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = null; renderAhora(); });
    }

    function renderAhora() {
      const todos = Inventory.todos();
      renderStats(todos);
      renderCompra(todos);
      renderInventario(todos);
    }

    /* ---------- Estadísticas ---------- */
    function renderStats(todos) {
      const s = Inventory.estadisticas(todos);
      el.stats.innerHTML = `
        ${Templates.statCard('fa-fill-drip', 'Total pinturas', s.totalPinturas)}
        ${Templates.statCard('fa-circle-check', 'Pinturas disponibles', s.pinturasDisponibles, 'stat--ok')}
        ${Templates.statCard('fa-cart-plus', 'Pinturas pendientes', s.pinturasPendientes, 'stat--falta')}
        ${Templates.statCard('fa-toolbox', 'Accesorios disponibles', s.accesoriosDisponibles, 'stat--ok')}
        ${Templates.statCard('fa-cart-flatbed', 'Accesorios pendientes', s.accesoriosPendientes, 'stat--falta')}
        ${Templates.statCard('fa-boxes-stacked', 'Total general', s.totalGeneral)}
        <div class="stat stat--progress">
          <i class="fa-solid fa-chart-pie"></i>
          <div class="stat__body">
            <span class="stat__value">${s.porcentaje}%</span>
            <span class="stat__label">Completado</span>
            <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${s.porcentaje}">
              <span style="width:${s.porcentaje}%"></span>
            </div>
          </div>
        </div>`;
      el.badge.textContent = s.pendientes;
      el.badge.hidden = s.pendientes === 0;
    }

    /* ---------- Inventario ---------- */
    /** Grupo de una categoría (con sus filas o con el aviso de categoría vacía). */
    function grupoHTML(tipo, cat, lista) {
      const atajos = `
        <button type="button" class="group__btn" data-cat-tipo="${tipo}" data-cat-nombre="${Utils.esc(cat)}" data-cat-ir="renombrar" title="Renombrar categoría"><i class="fa-solid fa-pen"></i></button>
        <button type="button" class="group__btn group__btn--danger" data-cat-tipo="${tipo}" data-cat-nombre="${Utils.esc(cat)}" data-cat-ir="borrar" title="Eliminar categoría"><i class="fa-solid fa-trash-can"></i> Eliminar categoría</button>`;
      const cuerpo = lista.length
        ? lista.map((it) => Templates.fila(it, notasAbiertas.has(it.id))).join('')
        : `<div class="group__vacio">
             <i class="fa-regular fa-folder-open"></i>
             <span>Esta categoría está vacía.</span>
             <button type="button" class="btn btn--ghost" data-cat-add data-cat-tipo="${tipo}" data-cat-nombre="${Utils.esc(cat)}">
               <i class="fa-solid fa-plus"></i> Añadir ${tipo === 'pintura' ? 'una pintura' : 'un accesorio'} aquí
             </button>
           </div>`;
      return `
        <div class="group ${lista.length ? '' : 'group--vacio'}">
          <h3 class="group__title">${Utils.esc(cat)} <span>${lista.length}</span>${atajos}</h3>
          ${cuerpo}
        </div>`;
    }

    function renderInventario(todos) {
      const f = prefs.filtros;
      const visibles = Inventory.ordenar(Inventory.filtrar(todos, f), prefs.orden);

      el.resumen.textContent = `Mostrando ${visibles.length} de ${todos.length} ${Utils.plural(todos.length, 'elemento', 'elementos')}`;

      // Las categorías vacías se muestran al agrupar, salvo que haya
      // búsquedas o filtros de estado/favoritos (no tendría sentido).
      const mostrarVacias = prefs.agrupar && !f.nombre.trim() && !f.referencia.trim() && f.estado === 'todos' && !f.favoritos;
      const todasCats = Inventory.categoriasPorTipo(true);
      const usadas = Inventory.categoriasPorTipo(false);
      const vacias = (tipo) => (mostrarVacias && (f.tipo === 'todo' || f.tipo === tipo)
        ? todasCats[tipo].filter((c) => !usadas[tipo].includes(c) && (!f.categoria || f.categoria === c))
        : []);

      const bloques = [
        { tipo: 'pintura', titulo: 'Pinturas', icono: 'fa-fill-drip' },
        { tipo: 'accesorio', titulo: 'Accesorios', icono: 'fa-toolbox' }
      ];

      const html = bloques.map(({ tipo, titulo, icono }) => {
        const items = visibles.filter((i) => i.tipo === tipo);
        const catsVacias = vacias(tipo);
        if (!items.length && !catsVacias.length) return '';
        const faltan = items.filter((i) => !i.disponible).length;

        let cuerpo;
        if (prefs.agrupar) {
          const grupos = Inventory.agruparPorCategoria(items);
          catsVacias.forEach((c) => grupos.push([c, []]));
          const orden = todasCats[tipo];
          grupos.sort((a, b) => orden.indexOf(a[0]) - orden.indexOf(b[0]));
          cuerpo = grupos.map(([cat, lista]) => grupoHTML(tipo, cat, lista)).join('');
        } else {
          cuerpo = `<div class="group">${items.map((it) => Templates.fila(it, notasAbiertas.has(it.id))).join('')}</div>`;
        }

        return `
          <section class="block card">
            <header class="block__header">
              <h2><i class="fa-solid ${icono}"></i> ${titulo}</h2>
              <span class="block__meta">${items.length} ${Utils.plural(items.length, 'elemento', 'elementos')}${catsVacias.length ? ` · ${catsVacias.length} ${Utils.plural(catsVacias.length, 'categoría vacía', 'categorías vacías')}` : ''}${faltan ? ` · <b>${faltan} ${Utils.plural(faltan, 'falta', 'faltan')}</b>` : ''}</span>
            </header>
            ${items.length ? Templates.cabecera(tipo) : ''}
            ${cuerpo}
          </section>`;
      }).join('');

      el.listado.innerHTML = html || Templates.vacio('fa-magnifying-glass', 'Sin resultados', 'Ningún elemento coincide con los filtros actuales.');
    }

    /* ---------- Lista de compra ---------- */
    function renderCompra(todos) {
      const pendientes = Inventory.ordenar(todos.filter((i) => !i.disponible), { campo: 'categoria', dir: 'asc' });
      const n = pendientes.length;
      el.contador.textContent = `Te ${Utils.plural(n, 'falta', 'faltan')} comprar ${n} ${Utils.plural(n, 'producto', 'productos')}`;

      if (!n) {
        el.listaCompra.innerHTML = Templates.vacio('fa-face-smile', '¡Todo en stock!', 'Pulsa «Falta» en cualquier pintura o accesorio para añadirlo aquí.');
        return;
      }
      const secciones = [['pintura', 'Pinturas', 'fa-fill-drip'], ['accesorio', 'Accesorios', 'fa-toolbox']];
      el.listaCompra.innerHTML = secciones.map(([tipo, titulo, icono]) => {
        const items = pendientes.filter((i) => i.tipo === tipo);
        if (!items.length) return '';
        return `
          <section class="block card">
            <header class="block__header">
              <h2><i class="fa-solid ${icono}"></i> ${titulo}</h2>
              <span class="block__meta">${items.length}</span>
            </header>
            ${items.map(Templates.filaCompra).join('')}
          </section>`;
      }).join('');
    }

    /* ---------- Selector de categorías ---------- */
    function poblarCategorias() {
      const cats = Inventory.categoriasPorTipo(true);
      const opt = (c) => `<option value="${Utils.esc(c)}">${Utils.esc(c)}</option>`;
      el.categoria.innerHTML = `
        <option value="">Todas las categorías</option>
        <optgroup label="Pinturas">${cats.pintura.map(opt).join('')}</optgroup>
        <optgroup label="Accesorios">${cats.accesorio.map(opt).join('')}</optgroup>`;
      el.categoria.value = prefs.filtros.categoria;
      if (el.categoria.value !== prefs.filtros.categoria) { prefs.filtros.categoria = ''; el.categoria.value = ''; }
    }

    /* ---------- Sincronizar controles con las preferencias ---------- */
    function syncControles() {
      const f = prefs.filtros;
      document.querySelectorAll('.segmented').forEach((seg) => {
        const valor = f[seg.dataset.filter];
        seg.querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', b.dataset.value === valor));
      });
      el.nombre.value = f.nombre;
      el.referencia.value = f.referencia;
      el.categoria.value = f.categoria;
      el.ordenCampo.value = prefs.orden.campo;
      el.ordenDir.innerHTML = `<i class="fa-solid ${prefs.orden.dir === 'asc' ? 'fa-arrow-up-a-z' : 'fa-arrow-down-z-a'}"></i>`;
      setToggle(el.favoritos, f.favoritos, 'fa-star');
      setToggle(el.agrupar, prefs.agrupar);
      el.tema.innerHTML = `<i class="fa-solid ${document.documentElement.dataset.theme === 'oscuro' ? 'fa-sun' : 'fa-moon'}"></i>`;
      cambiarVista(prefs.vista, false);
    }

    function setToggle(btn, on, estrella) {
      btn.setAttribute('aria-pressed', String(on));
      btn.classList.toggle('is-on', on);
      if (estrella) btn.querySelector('i').className = `fa-${on ? 'solid' : 'regular'} fa-star`;
    }

    function cambiarVista(vista, guardar = true) {
      document.querySelectorAll('.tab').forEach((t) => {
        const activa = t.dataset.view === vista;
        t.classList.toggle('is-active', activa);
        t.setAttribute('aria-selected', String(activa));
      });
      document.querySelectorAll('.view').forEach((v) => v.classList.toggle('is-active', v.id === `view-${vista}`));
      prefs.vista = vista;
      if (guardar) Store.savePrefs();
    }

    function actualizarFiltros(cambios) {
      Object.assign(prefs.filtros, cambios);
      Store.savePrefs();
      render();
    }

    /* ---------- Avisos discretos ---------- */
    /** Aviso discreto. Con `deshacer` muestra un botón «Deshacer» durante unos segundos. */
    function toast(texto, tipo = 'info', deshacer = null) {
      const iconos = { info: 'fa-circle-info', ok: 'fa-circle-check', error: 'fa-triangle-exclamation' };
      const t = document.createElement('div');
      t.className = `toast toast--${tipo}`;
      t.innerHTML = `<i class="fa-solid ${iconos[tipo]}"></i><span>${Utils.esc(texto)}</span>`;
      const quitar = () => { t.classList.add('is-leaving'); setTimeout(() => t.remove(), 300); };
      if (deshacer) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'toast__undo';
        b.innerHTML = '<i class="fa-solid fa-rotate-left"></i> Deshacer';
        b.addEventListener('click', () => { deshacer(); quitar(); }, { once: true });
        t.appendChild(b);
      }
      el.toasts.appendChild(t);
      setTimeout(quitar, deshacer ? 7000 : 2600);
    }

    /* ---------- Acciones sobre elementos ---------- */
    function toggleFalta(id) {
      const it = Inventory.item(id);
      if (!it) return;
      Store.set(id, { disponible: !it.disponible });
      render();
    }

    function toggleFavorito(id) {
      const it = Inventory.item(id);
      if (!it) return;
      Store.set(id, { favorito: !it.favorito });
      render();
    }

    function toggleNota(id) {
      if (notasAbiertas.has(id)) notasAbiertas.delete(id); else notasAbiertas.add(id);
      renderAhora();
      if (notasAbiertas.has(id)) {
        const ta = el.listado.querySelector(`[data-id="${CSS.escape(id)}"] textarea`);
        if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
      }
    }

    const guardarNota = Utils.debounce((id, texto) => {
      Store.set(id, { nota: texto.trim() });
      // Actualiza solo la vista previa y el icono, sin re-renderizar (no se pierde el foco)
      const fila = el.listado.querySelector(`[data-id="${CSS.escape(id)}"]`);
      if (!fila) return;
      fila.querySelector('[data-action="nota"]').classList.toggle('has-nota', !!texto.trim());
      let prev = fila.querySelector('.row__nota');
      if (texto.trim()) {
        if (!prev) {
          prev = document.createElement('div');
          prev.className = 'row__nota';
          fila.querySelector('.cell--uso').appendChild(prev);
        }
        prev.innerHTML = `<i class="fa-regular fa-note-sticky"></i> ${Utils.esc(texto.trim())}`;
      } else if (prev) prev.remove();
    }, 300);

    /* ---------- Exportar / Importar / Restablecer ---------- */
    function exportar() {
      const datos = {
        app: 'isa-inventario-pinturas',
        version: Store.VERSION,
        exportado: new Date().toISOString(),
        estado: Store.snapshot().items,
        extras: Store.extras(),
        categorias: Inventory.categoriasPorTipo(true),
        eliminados: Store.eliminados(),
        inventario: Inventory.todos().map(({ _pos, foto, _catOriginal, ...resto }) => resto)
      };
      const blob = new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement('a'), { href: url, download: `inventario-isa-${Utils.hoy()}.json` });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('Inventario exportado', 'ok');
    }

    /**
     * Acepta un JSON exportado por esta app. Usa el bloque «inventario»
     * (o «estado» si no existe) y solo aplica ids conocidos.
     */
    function importar(texto) {
      let datos;
      try { datos = JSON.parse(texto); } catch (e) { return toast('El archivo no es un JSON válido', 'error'); }

      // 1) Productos añadidos por el usuario (validados)
      const extras = (Array.isArray(datos?.extras) ? datos.extras : []).filter((x) =>
        x && typeof x.id === 'string' && x.id.startsWith('u-') && typeof x.nombre === 'string' && x.nombre.trim() &&
        (x.tipo === 'pintura' || x.tipo === 'accesorio') && typeof x.categoria === 'string' && x.categoria.trim()
      ).map((x) => {
        const limpio = {
          id: x.id, tipo: x.tipo,
          referencia: String(x.referencia || '—').slice(0, 40),
          nombre: x.nombre.slice(0, 120), categoria: x.categoria.slice(0, 60),
          marca: String(x.marca || '').slice(0, 80), uso: String(x.uso || '').slice(0, 1000),
          disponible: true, creado: String(x.creado || '')
        };
        if (x.tipo === 'pintura') {
          limpio.color = Utils.parseHex(x.color);
          if (typeof x.foto === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(x.foto) && x.foto.length < 300000) limpio.foto = x.foto;
        }
        return limpio;
      });
      // Categorías configuradas (opcional)
      const listaCats = (l) => (Array.isArray(l) ? [...new Set(l.filter((c) => typeof c === 'string' && c.trim()).map((c) => c.trim().slice(0, 40)))] : null);
      const cp = listaCats(datos?.categorias?.pintura), ca = listaCats(datos?.categorias?.accesorio);
      const categorias = cp && ca ? { pintura: cp, accesorio: ca } : null;

      const idsExtras = new Set(extras.map((x) => x.id));
      const idsPdf = new Set(INVENTARIO_INICIAL.map((i) => i.id));
      const eliminados = (Array.isArray(datos?.eliminados) ? datos.eliminados : []).filter((id) => idsPdf.has(id));
      const conocido = (id) => idsExtras.has(id) || idsPdf.has(id);

      // 2) Estado de cada elemento
      const items = {};
      const aplicar = (id, s) => {
        if (!conocido(id) || !s || typeof s !== 'object') return;
        const limpio = {};
        if (typeof s.disponible === 'boolean') limpio.disponible = s.disponible;
        if (typeof s.favorito === 'boolean') limpio.favorito = s.favorito;
        if (typeof s.nota === 'string') limpio.nota = s.nota.slice(0, 2000);
        if (typeof s.categoria === 'string' && s.categoria.trim() && idsPdf.has(id)) {
          const base = INVENTARIO_INICIAL.find((i) => i.id === id);
          if (s.categoria !== base.categoria) limpio.categoria = s.categoria.slice(0, 40);
        }
        items[id] = limpio;
      };

      if (Array.isArray(datos?.inventario)) datos.inventario.forEach((it) => aplicar(it?.id, it));
      else if (datos?.estado && typeof datos.estado === 'object') Object.entries(datos.estado).forEach(([id, s]) => aplicar(id, s));
      else return toast('Formato de inventario no reconocido', 'error');

      const n = Object.keys(items).length;
      if (!n && !extras.length) {
        return toast('El archivo no contiene elementos de este inventario', 'error');
      }
      Store.replace(items, extras, categorias, eliminados);
      Inventory.recargar();
      poblarCategorias();
      Alta.cerrar();
      if (EditorCategorias.visible()) EditorCategorias.pintar();
      render();
      toast(`Inventario importado (${n} ${Utils.plural(n, 'elemento', 'elementos')}${extras.length ? `, ${extras.length} ${Utils.plural(extras.length, 'añadido', 'añadidos')}` : ''})`, 'ok');
    }

    /** Restablecer con confirmación en el propio botón (sin ventanas emergentes). */
    let resetTimer = null;
    function pedirReset() {
      if (el.reset.classList.contains('is-confirm')) {
        clearTimeout(resetTimer);
        el.reset.classList.remove('is-confirm');
        el.reset.querySelector('.icon-btn__label').textContent = 'Restablecer inventario';
        const añadidos = Store.extras().length;
        Store.reset();
        Inventory.recargar();
        poblarCategorias();
        notasAbiertas.clear();
        Alta.cerrar();
        if (EditorCategorias.visible()) EditorCategorias.pintar();
        render();
        toast(añadidos
          ? `Inventario restablecido (se han quitado ${añadidos} ${Utils.plural(añadidos, 'producto añadido', 'productos añadidos')})`
          : 'Inventario restablecido al estado original', 'ok');
        return;
      }
      el.reset.classList.add('is-confirm');
      el.reset.querySelector('.icon-btn__label').textContent = '¿Seguro? Pulsa otra vez';
      resetTimer = setTimeout(() => {
        el.reset.classList.remove('is-confirm');
        el.reset.querySelector('.icon-btn__label').textContent = 'Restablecer inventario';
      }, 4000);
    }

    async function copiarLista() {
      const pendientes = Inventory.ordenar(Inventory.todos().filter((i) => !i.disponible), { campo: 'categoria', dir: 'asc' });
      if (!pendientes.length) return toast('La lista de compra está vacía');
      const texto = ['Lista de compra', ...pendientes.map((i) => `- ${i.referencia !== '—' ? i.referencia + ' · ' : ''}${i.nombre} (${i.categoria})`)].join('\n');
      try { await navigator.clipboard.writeText(texto); toast('Lista copiada al portapapeles', 'ok'); }
      catch (e) { toast('No se pudo copiar la lista', 'error'); }
    }

    function cambiarTema() {
      const nuevo = document.documentElement.dataset.theme === 'oscuro' ? 'claro' : 'oscuro';
      document.documentElement.dataset.theme = nuevo;
      prefs.tema = nuevo;
      Store.savePrefs();
      syncControles();
    }

    /* ==========================================================
     * Alta y edición de productos propios
     * ========================================================== */
    const Alta = (() => {
      const f = {
        panel: $('#panelAlta'), form: $('#formAlta'), titulo: $('#altaTitulo span'),
        tipo: $('#altaTipo'), estado: $('#altaEstado'), zonaFoto: $('#altaZonaFoto'),
        drop: $('#fotoDrop'), input: $('#altaFoto'), canvas: $('#altaCanvas'), vacio: $('#fotoVacio'),
        hint: $('#fotoHint'), quitarFoto: $('#altaQuitarFoto'),
        swatch: $('#altaSwatch'), picker: $('#altaColorPicker'), color: $('#altaColor'),
        ref: $('#altaRef'), refAviso: $('#altaRefAviso'), nombre: $('#altaNombre'), marca: $('#altaMarca'),
        marcas: $('#listaMarcas'), categoria: $('#altaCategoria'), catSugerida: $('#altaCatSugerida'),
        catNuevaWrap: $('#altaCatNuevaWrap'), catNueva: $('#altaCatNueva'), uso: $('#altaUso'),
        error: $('#altaError'), guardar: $('#altaGuardar span')
      };
      const NUEVA = '__nueva__';
      const MAX_FOTO = 720;   // px del lado mayor para analizar la foto
      const MINIATURA = 240;  // px de la miniatura que se guarda

      // Estado del formulario
      let editandoId = null;
      let tipo = 'pintura';
      let disponible = true;
      let catManual = false;
      let imagen = null;      // { data: ImageData, ancho, alto }
      let fotoGuardada = null; // dataURL de la miniatura
      let punto = null;        // punto elegido en la foto

      /* --- Apertura / cierre --- */
      /** Abre el formulario. `preset` = { tipo, categoria } para añadir directamente en una categoría. */
      function abrir(id = null, preset = null) {
        EditorCategorias.cerrar();
        editandoId = id;
        const it = id ? Inventory.item(id) : null;
        limpiar();
        if (!it && preset) { tipo = preset.tipo; catManual = true; }
        if (it) {
          tipo = it.tipo;
          disponible = it.disponible;
          f.ref.value = it.referencia === '—' ? '' : it.referencia;
          f.nombre.value = it.nombre;
          f.marca.value = it.marca || '';
          f.uso.value = it.uso || '';
          catManual = true;
          if (it.foto) cargarFotoGuardada(it.foto);
          setColor(it.color || null, false);
        }
        f.titulo.textContent = it ? 'Editar producto' : 'Nuevo producto';
        f.guardar.textContent = it ? 'Guardar cambios' : 'Añadir al inventario';
        poblarSelects(it ? it.categoria : (preset ? preset.categoria : null));
        syncTipoEstado();
        comprobarReferencia();
        cambiarVista('inventario');
        f.panel.hidden = false;
        f.panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setTimeout(() => (it ? f.nombre : f.ref).focus({ preventScroll: true }), 250);
      }

      function cerrar() {
        f.panel.hidden = true;
        editandoId = null;
      }

      function limpiar() {
        f.form.reset();
        tipo = 'pintura'; disponible = true; catManual = false;
        imagen = null; fotoGuardada = null; punto = null;
        f.canvas.hidden = true; f.vacio.hidden = false; f.hint.hidden = true; f.quitarFoto.hidden = true;
        f.drop.classList.remove('has-foto');
        f.error.textContent = '';
        f.catNuevaWrap.hidden = true;
        setColor(null, false);
      }

      /* --- Selectores de categoría y marcas --- */
      function poblarSelects(seleccion) {
        const cats = Inventory.categoriasPorTipo(true)[tipo];
        const opt = (c) => `<option value="${Utils.esc(c)}">${Utils.esc(c)}</option>`;
        f.categoria.innerHTML = cats.map(opt).join('') + `<option value="${NUEVA}">➕ Nueva categoría…</option>`;
        if (seleccion && cats.includes(seleccion)) f.categoria.value = seleccion;
        else if (!catManual) aplicarSugerencia();
        else f.categoria.value = cats[0];
        f.catNuevaWrap.hidden = f.categoria.value !== NUEVA;

        const marcas = [...new Set(Inventory.todos().map((i) => i.marca).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
        f.marcas.innerHTML = marcas.map((m) => `<option value="${Utils.esc(m)}">`).join('');
      }

      function aplicarSugerencia() {
        const cats = Inventory.categoriasPorTipo(true)[tipo];
        const sug = tipo === 'pintura' ? Utils.sugerirCategoria(Utils.parseHex(f.color.value)) : null;
        f.catSugerida.textContent = sug ? `· sugerida por el color` : '';
        if (catManual) return;
        f.categoria.value = sug && cats.includes(sug) ? sug : (tipo === 'accesorio' && cats.includes('Accesorios') ? 'Accesorios' : cats[0]);
        f.catNuevaWrap.hidden = true;
      }

      function syncTipoEstado() {
        f.tipo.querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', b.dataset.value === tipo));
        f.estado.querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', (b.dataset.value === 'disponible') === disponible));
        f.zonaFoto.hidden = tipo !== 'pintura';
        f.panel.classList.toggle('alta--acc', tipo !== 'pintura');
      }

      /* --- Color --- */
      function setColor(hex, desdeTexto = false) {
        const valido = Utils.parseHex(hex);
        f.swatch.style.setProperty('--sw', valido || 'transparent');
        f.swatch.classList.toggle('swatch--empty', !valido);
        if (valido) f.picker.value = valido.toLowerCase();
        if (!desdeTexto) f.color.value = valido ? valido.slice(1) : '';
        aplicarSugerencia();
      }

      /* --- Foto: carga, dibujo y selección de color --- */
      function cargarArchivo(archivo) {
        if (!archivo || !archivo.type.startsWith('image/')) return toast('Elige un archivo de imagen', 'error');
        const url = URL.createObjectURL(archivo);
        const img = new Image();
        img.onload = () => { procesarImagen(img); URL.revokeObjectURL(url); };
        img.onerror = () => { toast('No se pudo leer la imagen', 'error'); URL.revokeObjectURL(url); };
        img.src = url;
      }

      function cargarFotoGuardada(dataUrl) {
        const img = new Image();
        img.onload = () => procesarImagen(img, true);
        img.src = dataUrl;
      }

      /** Dibuja la foto, guarda una miniatura y propone el color del centro. */
      function procesarImagen(img, conservarColor = false) {
        const escala = Math.min(1, MAX_FOTO / Math.max(img.naturalWidth, img.naturalHeight));
        const ancho = Math.max(1, Math.round(img.naturalWidth * escala));
        const alto = Math.max(1, Math.round(img.naturalHeight * escala));
        const ctx = f.canvas.getContext('2d', { willReadFrequently: true });
        f.canvas.width = ancho; f.canvas.height = alto;
        ctx.drawImage(img, 0, 0, ancho, alto);
        imagen = { data: ctx.getImageData(0, 0, ancho, alto), ancho, alto };

        // Miniatura para guardar en LocalStorage
        const em = Math.min(1, MINIATURA / Math.max(ancho, alto));
        const mini = document.createElement('canvas');
        mini.width = Math.round(ancho * em); mini.height = Math.round(alto * em);
        mini.getContext('2d').drawImage(img, 0, 0, mini.width, mini.height);
        fotoGuardada = mini.toDataURL('image/jpeg', 0.8);

        f.canvas.hidden = false; f.vacio.hidden = true; f.hint.hidden = false; f.quitarFoto.hidden = false;
        f.drop.classList.add('has-foto');

        punto = { x: ancho >> 1, y: alto >> 1 };
        if (conservarColor) dibujarMarcador();
        else muestrear(punto.x, punto.y, Math.round(Math.min(ancho, alto) * 0.08));
      }

      /** Toma la mediana de color alrededor de (x, y) en la foto. */
      function muestrear(x, y, radio = 6) {
        if (!imagen) return;
        punto = { x, y };
        const rgb = Utils.colorMediano(imagen.data.data, imagen.ancho, imagen.alto, x, y, Math.max(2, radio));
        setColor(Utils.rgbToHex(rgb));
        dibujarMarcador();
      }

      function dibujarMarcador() {
        const ctx = f.canvas.getContext('2d');
        ctx.putImageData(imagen.data, 0, 0);
        if (!punto) return;
        const r = Math.max(10, Math.round(Math.min(imagen.ancho, imagen.alto) * 0.035));
        ctx.lineWidth = Math.max(2, r / 4);
        ctx.strokeStyle = '#fff';
        ctx.beginPath(); ctx.arc(punto.x, punto.y, r, 0, Math.PI * 2); ctx.stroke();
        ctx.lineWidth = Math.max(1, r / 8);
        ctx.strokeStyle = '#000';
        ctx.beginPath(); ctx.arc(punto.x, punto.y, r + ctx.lineWidth * 2, 0, Math.PI * 2); ctx.stroke();
      }

      function quitarFoto() {
        imagen = null; fotoGuardada = null; punto = null;
        f.canvas.hidden = true; f.vacio.hidden = false; f.hint.hidden = true; f.quitarFoto.hidden = true;
        f.drop.classList.remove('has-foto');
        f.input.value = '';
      }

      /* --- Validación --- */
      function comprobarReferencia() {
        const dup = Inventory.buscarReferencia(f.ref.value, editandoId);
        if (dup) {
          f.refAviso.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> Ya tienes esta referencia: <b>${Utils.esc(dup.nombre)}</b> (${Utils.esc(dup.categoria)}). <button type="button" class="link-btn" data-ver="${Utils.esc(dup.referencia)}">Verla</button>`;
          f.refAviso.className = 'alta__aviso is-error';
        } else if (f.ref.value.trim()) {
          f.refAviso.innerHTML = `<i class="fa-solid fa-circle-check"></i> Referencia nueva, no está en tu inventario.`;
          f.refAviso.className = 'alta__aviso is-ok';
        } else {
          f.refAviso.textContent = '';
          f.refAviso.className = 'alta__aviso';
        }
        return !dup;
      }

      function guardar(e) {
        e.preventDefault();
        const nombre = f.nombre.value.trim();
        let categoria = f.categoria.value === NUEVA ? f.catNueva.value.trim() : f.categoria.value;
        const colorTxt = f.color.value.trim();
        const color = tipo === 'pintura' ? Utils.parseHex(colorTxt) : null;

        let error = '';
        if (!comprobarReferencia()) error = 'Esa referencia ya está en el inventario.';
        else if (!nombre) error = 'Escribe el nombre del producto.';
        else if (!categoria) error = 'Escribe el nombre de la nueva categoría.';
        else if (tipo === 'pintura' && colorTxt && !color) error = 'El color HEX no es válido (ej. 8A5A3C).';
        f.error.textContent = error;
        if (error) {
          (error.includes('referencia') ? f.ref : error.includes('nombre') ? f.nombre : error.includes('categoría') ? f.catNueva : f.color).focus();
          return;
        }

        // Respeta mayúsculas de una categoría que ya exista con otro formato
        const existente = Inventory.categoriasPorTipo(true)[tipo].find((c) => Utils.norm(c) === Utils.norm(categoria));
        if (existente) categoria = existente;

        const id = editandoId || `u-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        const item = {
          id,
          referencia: f.ref.value.trim() || '—',
          nombre,
          categoria,
          tipo,
          marca: f.marca.value.trim(),
          uso: f.uso.value.trim(),
          disponible: true,
          creado: (editandoId && Store.extras().find((x) => x.id === editandoId)?.creado) || new Date().toISOString()
        };
        if (tipo === 'pintura') { item.color = color; if (fotoGuardada) item.foto = fotoGuardada; }

        Store.guardarExtra(item);
        Store.set(id, { disponible });
        Inventory.recargar();
        poblarCategorias();
        const nuevo = !editandoId;
        cerrar();
        render();
        toast(nuevo ? `«${nombre}» añadido al inventario` : `«${nombre}» actualizado`, 'ok');
        // Resalta la fila nueva o editada
        setTimeout(() => {
          const fila = el.listado.querySelector(`[data-id="${CSS.escape(id)}"]`);
          if (fila) { fila.classList.add('is-highlight'); fila.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        }, 80);
      }

      /* --- Eventos --- */
      function bind() {
        $('#btnNuevo').addEventListener('click', () => (f.panel.hidden || editandoId ? abrir() : cerrar()));
        $('#altaCerrar').addEventListener('click', cerrar);
        $('#altaCancelar').addEventListener('click', cerrar);
        f.form.addEventListener('submit', guardar);

        f.tipo.addEventListener('click', (e) => {
          const b = e.target.closest('button'); if (!b) return;
          tipo = b.dataset.value; catManual = false;
          syncTipoEstado(); poblarSelects(null);
        });
        f.estado.addEventListener('click', (e) => {
          const b = e.target.closest('button'); if (!b) return;
          disponible = b.dataset.value === 'disponible'; syncTipoEstado();
        });

        f.input.addEventListener('change', () => cargarArchivo(f.input.files[0]));
        // Arrastrar y soltar una imagen (escritorio)
        f.drop.addEventListener('dragover', (e) => { e.preventDefault(); f.drop.classList.add('is-drag'); });
        f.drop.addEventListener('dragleave', () => f.drop.classList.remove('is-drag'));
        f.drop.addEventListener('drop', (e) => {
          e.preventDefault(); f.drop.classList.remove('is-drag');
          cargarArchivo(e.dataTransfer.files[0]);
        });
        // Tocar la foto: elegir color (sin abrir de nuevo el selector de archivos)
        f.canvas.addEventListener('click', (e) => {
          e.preventDefault(); e.stopPropagation();
          const r = f.canvas.getBoundingClientRect();
          const x = Math.round((e.clientX - r.left) * (f.canvas.width / r.width));
          const y = Math.round((e.clientY - r.top) * (f.canvas.height / r.height));
          muestrear(x, y, Math.max(3, Math.round(Math.min(imagen.ancho, imagen.alto) * 0.012)));
        });
        f.quitarFoto.addEventListener('click', quitarFoto);

        f.picker.addEventListener('input', () => setColor(f.picker.value));
        f.color.addEventListener('input', () => setColor(f.color.value, true));

        f.ref.addEventListener('input', Utils.debounce(comprobarReferencia, 150));
        f.refAviso.addEventListener('click', (e) => {
          const b = e.target.closest('[data-ver]'); if (!b) return;
          prefs.filtros = Object.assign(Store.prefsDefecto().filtros, { referencia: b.dataset.ver });
          Store.savePrefs(); cerrar(); syncControles(); render();
        });
        f.categoria.addEventListener('change', () => {
          catManual = true;
          f.catNuevaWrap.hidden = f.categoria.value !== NUEVA;
          if (!f.catNuevaWrap.hidden) f.catNueva.focus();
        });
      }

      return { abrir, cerrar, bind };
    })();

    /* ==========================================================
     * Editor de categorías
     * ========================================================== */
    const EditorCategorias = (() => {
      const panel = $('#panelCategorias');
      const grid = $('#catsGrid');
      const btnAbrir = $('#btnCategorias');
      const btnRestaurar = $('#catsRestaurar');
      const TIPOS = [['pintura', 'Pinturas', 'fa-fill-drip'], ['accesorio', 'Accesorios', 'fa-toolbox']];
      let borrando = null;   // { tipo, nombre } con la confirmación abierta
      const errores = {};    // último error por tipo

      /**
       * Abre el editor. Con `foco` = { tipo, nombre, accion } va directo a
       * borrar o renombrar esa categoría (atajos de los títulos de grupo).
       */
      function abrir(foco = null) {
        Alta.cerrar();
        cambiarVista('inventario');
        borrando = foco && foco.accion === 'borrar' ? { tipo: foco.tipo, nombre: foco.nombre } : null;
        pintar();
        panel.hidden = false;
        btnAbrir.classList.add('is-on');
        btnAbrir.setAttribute('aria-expanded', 'true');
        const li = foco && grid.querySelector(`.cat-item[data-tipo="${foco.tipo}"][data-cat="${CSS.escape(foco.nombre)}"]`);
        (li || panel).scrollIntoView({ behavior: 'smooth', block: li ? 'center' : 'start' });
        if (li) {
          li.classList.add('is-highlight');
          setTimeout(() => {
            if (foco.accion === 'renombrar') { const i = li.querySelector('.cat-item__nombre'); i.focus(); i.select(); }
            else li.querySelector('[data-cat-destino], [data-cat-action="confirmar"]')?.focus({ preventScroll: true });
          }, 350);
        }
      }

      function cerrar() {
        panel.hidden = true;
        btnAbrir.classList.remove('is-on');
        btnAbrir.setAttribute('aria-expanded', 'false');
      }

      function fila(tipo, nombre, i, total) {
        const n = Categorias.contar(tipo, nombre);
        const otras = Categorias.lista(tipo).filter((c) => c !== nombre);
        const conf = borrando && borrando.tipo === tipo && borrando.nombre === nombre;
        return `
          <li class="cat-item ${conf ? 'is-borrando' : ''}" data-tipo="${tipo}" data-cat="${Utils.esc(nombre)}">
            <div class="cat-item__main">
              <span class="cat-item__orden">
                <button type="button" class="icon-btn icon-btn--mini" data-cat-action="subir" ${i === 0 ? 'disabled' : ''} title="Subir" aria-label="Subir ${Utils.esc(nombre)}"><i class="fa-solid fa-chevron-up"></i></button>
                <button type="button" class="icon-btn icon-btn--mini" data-cat-action="bajar" ${i === total - 1 ? 'disabled' : ''} title="Bajar" aria-label="Bajar ${Utils.esc(nombre)}"><i class="fa-solid fa-chevron-down"></i></button>
              </span>
              <input type="text" class="cat-item__nombre" value="${Utils.esc(nombre)}" maxlength="40" aria-label="Nombre de la categoría ${Utils.esc(nombre)}" data-original="${Utils.esc(nombre)}">
              <span class="cat-item__count" title="${n} ${Utils.plural(n, 'producto', 'productos')}">${n}</span>
              <button type="button" class="btn btn--ghost btn--danger cat-item__del" data-cat-action="borrar" title="${n && !otras.length ? 'Crea otra categoría para poder mover sus productos' : 'Eliminar categoría'}" aria-label="Eliminar ${Utils.esc(nombre)}"
                ${n && !otras.length ? 'disabled' : ''}><i class="fa-solid fa-trash-can"></i> <span>Eliminar</span></button>
            </div>
            ${conf ? `
            <div class="cat-item__confirm">
              ${n ? `<span>Mover ${n} ${Utils.plural(n, 'producto', 'productos')} a</span>
                <label class="field field--select field--mini"><select data-cat-destino>
                  ${otras.map((c) => `<option value="${Utils.esc(c)}">${Utils.esc(c)}</option>`).join('')}
                </select></label>` : `<span>¿Eliminar «${Utils.esc(nombre)}»?</span>`}
              <button type="button" class="btn btn--danger-solid" data-cat-action="confirmar">Eliminar</button>
              <button type="button" class="btn btn--ghost" data-cat-action="cancelar">Cancelar</button>
            </div>` : ''}
          </li>`;
      }

      function pintar() {
        grid.innerHTML = TIPOS.map(([tipo, titulo, icono]) => {
          const l = Categorias.lista(tipo);
          return `
            <div class="cats__col" data-tipo="${tipo}">
              <h3><i class="fa-solid ${icono}"></i> ${titulo} <span>${l.length}</span></h3>
              <ul class="cat-list">${l.map((c, i) => fila(tipo, c, i, l.length)).join('') || '<li class="cat-vacia">Sin categorías</li>'}</ul>
              <form class="cat-nueva" data-tipo="${tipo}">
                <label class="field">
                  <i class="fa-solid fa-plus"></i>
                  <input type="text" maxlength="40" placeholder="Nueva categoría de ${titulo.toLowerCase()}…" aria-label="Nueva categoría de ${titulo.toLowerCase()}">
                </label>
                <button type="submit" class="btn btn--ghost">Añadir</button>
              </form>
              <div class="alta__error">${Utils.esc(errores[tipo] || '')}</div>
            </div>`;
        }).join('');
      }

      /** Refresca todo lo que depende de las categorías. */
      function aplicado(tipo, error, aviso) {
        errores[tipo] = error || '';
        if (!error) { borrando = null; poblarCategorias(); render(); if (aviso) toast(aviso, 'ok'); }
        pintar();
      }

      function renombrar(input) {
        const li = input.closest('.cat-item');
        const { tipo, cat } = li.dataset;
        const nuevo = input.value.trim();
        if (nuevo === cat) return;
        const otra = Categorias.lista(tipo).find((c) => c !== cat && Utils.norm(c) === Utils.norm(nuevo));
        const err = Categorias.renombrar(tipo, cat, nuevo);
        if (!err && prefs.filtros.categoria === cat) { prefs.filtros.categoria = otra || nuevo; Store.savePrefs(); }
        aplicado(tipo, err, err ? null : (otra ? `«${cat}» se ha unido a «${otra}»` : `Categoría renombrada a «${nuevo}»`));
      }

      function bind() {
        btnAbrir.addEventListener('click', () => (panel.hidden ? abrir() : cerrar()));
        $('#catsCerrar').addEventListener('click', cerrar);
        $('#catsListo').addEventListener('click', cerrar);

        grid.addEventListener('click', (e) => {
          const b = e.target.closest('[data-cat-action]');
          if (!b || b.disabled) return;
          const li = b.closest('.cat-item');
          const { tipo, cat } = li.dataset;
          const accion = b.dataset.catAction;
          if (accion === 'subir' || accion === 'bajar') {
            aplicado(tipo, Categorias.mover(tipo, cat, accion === 'subir' ? -1 : 1));
            grid.querySelector(`.cat-item[data-tipo="${tipo}"][data-cat="${CSS.escape(cat)}"] [data-cat-action="${accion}"]:not([disabled])`)?.focus();
          } else if (accion === 'borrar') {
            borrando = { tipo, nombre: cat }; pintar();
          } else if (accion === 'cancelar') {
            borrando = null; pintar();
          } else if (accion === 'confirmar') {
            const destino = li.querySelector('[data-cat-destino]')?.value;
            const err = Categorias.borrar(tipo, cat, destino);
            if (!err && prefs.filtros.categoria === cat) { prefs.filtros.categoria = destino || ''; Store.savePrefs(); }
            aplicado(tipo, err, err ? null : `Categoría «${cat}» eliminada${destino ? `; sus productos están ahora en «${destino}»` : ''}`);
          }
        });

        // Renombrar: al salir del campo o pulsar Intro; Escape deshace
        grid.addEventListener('change', (e) => { if (e.target.matches('.cat-item__nombre')) renombrar(e.target); });
        grid.addEventListener('keydown', (e) => {
          if (!e.target.matches('.cat-item__nombre')) return;
          if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
          if (e.key === 'Escape') { e.target.value = e.target.dataset.original; e.target.blur(); }
        });

        grid.addEventListener('submit', (e) => {
          e.preventDefault();
          const form = e.target.closest('.cat-nueva');
          const input = form.querySelector('input');
          const tipo = form.dataset.tipo;
          const nombre = input.value;
          const err = Categorias.crear(tipo, nombre);
          aplicado(tipo, err, err ? null : `Categoría «${nombre.trim()}» creada. Ya aparece en el listado, vacía y lista para añadirle productos`);
          grid.querySelector(`.cat-nueva[data-tipo="${tipo}"] input`)?.focus();
        });

        // Restaurar las del documento (confirmación en el propio botón)
        let t = null;
        btnRestaurar.addEventListener('click', () => {
          const span = btnRestaurar.querySelector('span');
          if (!btnRestaurar.classList.contains('is-confirm')) {
            btnRestaurar.classList.add('is-confirm');
            span.textContent = '¿Seguro? Pulsa otra vez';
            t = setTimeout(() => { btnRestaurar.classList.remove('is-confirm'); span.textContent = 'Volver a las categorías del documento'; }, 4000);
            return;
          }
          clearTimeout(t);
          btnRestaurar.classList.remove('is-confirm');
          span.textContent = 'Volver a las categorías del documento';
          Categorias.restaurar();
          prefs.filtros.categoria = '';
          Store.savePrefs();
          syncControles();
          aplicado('pintura', null, 'Categorías del documento restauradas');
        });
      }

      return { abrir, cerrar, bind, pintar, visible: () => !panel.hidden };
    })();

    /**
     * Elimina un producto del inventario (del PDF o añadido).
     * Primera pulsación: el botón pide confirmación. Segunda: elimina,
     * con opción de «Deshacer» en el aviso.
     */
    function eliminarProducto(id, btn) {
      if (!btn.classList.contains('is-confirm')) {
        document.querySelectorAll('.btn-eliminar.is-confirm').forEach((o) => o.classList.remove('is-confirm'));
        btn.classList.add('is-confirm');
        btn.closest('.row')?.classList.add('is-eliminando');
        setTimeout(() => {
          if (!btn.isConnected) return;
          btn.classList.remove('is-confirm');
          btn.closest('.row')?.classList.remove('is-eliminando');
        }, 4000);
        return;
      }
      const it = Inventory.item(id);
      const copia = Store.snapshot();
      Store.eliminar(id);
      notasAbiertas.delete(id);
      refrescarTodo();
      toast(`«${it ? it.nombre : 'Producto'}» eliminado del inventario`, 'ok', () => {
        Store.restaurarCopia(copia);
        refrescarTodo();
        toast(`«${it ? it.nombre : 'Producto'}» recuperado`, 'ok');
      });
    }

    /** Recarga datos y vuelve a pintar todo lo que depende de ellos. */
    function refrescarTodo() {
      Inventory.recargar();
      poblarCategorias();
      if (EditorCategorias.visible()) EditorCategorias.pintar();
      render();
    }

    /* ---------- Registro de eventos ---------- */
    function bind() {
      // Pestañas
      document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => cambiarVista(t.dataset.view)));

      // Filtros segmentados
      document.querySelectorAll('.segmented').forEach((seg) => seg.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        actualizarFiltros({ [seg.dataset.filter]: b.dataset.value });
        syncControles();
      }));

      el.favoritos.addEventListener('click', () => { actualizarFiltros({ favoritos: !prefs.filtros.favoritos }); syncControles(); });
      el.nombre.addEventListener('input', Utils.debounce(() => actualizarFiltros({ nombre: el.nombre.value }), 120));
      el.referencia.addEventListener('input', Utils.debounce(() => actualizarFiltros({ referencia: el.referencia.value }), 120));
      el.categoria.addEventListener('change', () => actualizarFiltros({ categoria: el.categoria.value }));

      el.ordenCampo.addEventListener('change', () => { prefs.orden.campo = el.ordenCampo.value; Store.savePrefs(); render(); });
      el.ordenDir.addEventListener('click', () => {
        prefs.orden.dir = prefs.orden.dir === 'asc' ? 'desc' : 'asc';
        Store.savePrefs(); syncControles(); render();
      });
      el.agrupar.addEventListener('click', () => { prefs.agrupar = !prefs.agrupar; Store.savePrefs(); syncControles(); render(); });

      $('#btnLimpiarFiltros').addEventListener('click', () => {
        prefs.filtros = Store.prefsDefecto().filtros;
        Store.savePrefs(); syncControles(); render();
      });

      // Delegación de eventos en los listados
      const onClickLista = (e) => {
        const btn = e.target.closest('[data-action]');
        if (!btn || btn.tagName === 'TEXTAREA') return;
        const id = btn.closest('[data-id]')?.dataset.id;
        if (!id) return;
        if (btn.dataset.action === 'falta') toggleFalta(id);
        else if (btn.dataset.action === 'fav') toggleFavorito(id);
        else if (btn.dataset.action === 'nota') toggleNota(id);
        else if (btn.dataset.action === 'editar') Alta.abrir(id);
        else if (btn.dataset.action === 'eliminar') eliminarProducto(id, btn);
      };
      el.listado.addEventListener('click', (e) => {
        const add = e.target.closest('[data-cat-add]');
        if (add) return Alta.abrir(null, { tipo: add.dataset.catTipo, categoria: add.dataset.catNombre });
        const g = e.target.closest('[data-cat-ir]');
        if (g) return EditorCategorias.abrir({ tipo: g.dataset.catTipo, nombre: g.dataset.catNombre, accion: g.dataset.catIr });
        onClickLista(e);
      });
      el.listaCompra.addEventListener('click', onClickLista);
      el.listado.addEventListener('input', (e) => {
        if (e.target.dataset.action !== 'nota-texto') return;
        guardarNota(e.target.closest('[data-id]').dataset.id, e.target.value);
      });

      // Cabecera
      el.tema.addEventListener('click', cambiarTema);
      el.reset.addEventListener('click', pedirReset);
      $('#btnExportar').addEventListener('click', exportar);
      const input = $('#inputImportar');
      $('#btnImportar').addEventListener('click', () => input.click());
      input.addEventListener('change', async () => {
        const archivo = input.files[0];
        if (archivo) importar(await archivo.text());
        input.value = '';
      });
      $('#btnCopiarLista').addEventListener('click', copiarLista);
      Alta.bind();
      EditorCategorias.bind();

      // Sincroniza entre pestañas del mismo navegador
      window.addEventListener('storage', (e) => {
        if (e.key && e.key.startsWith('isa-inventario')) {
          Inventory.recargar(); poblarCategorias(); renderAhora();
          if (EditorCategorias.visible()) EditorCategorias.pintar();
        }
      });
    }

    function init() {
      poblarCategorias();
      syncControles();
      bind();
      renderAhora();
    }

    return { init };
  })();

  document.addEventListener('DOMContentLoaded', UI.init);
})();
