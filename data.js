/**
 * data.js · Inventario inicial de pinturas y accesorios de Isa.
 * Datos extraídos de «inventario_pinturas_isa_con_muestras_color.pdf».
 * Los colores HEX son los valores exactos de las muestras dibujadas en el PDF.
 *
 * Para ampliar el inventario basta con añadir objetos a INVENTARIO_INICIAL
 * con un `id` único. Si se usa una categoría nueva, añádela a CATEGORIAS.
 */

/** Orden de las categorías tal y como aparecen en el documento. */
const CATEGORIAS = Object.freeze({
  pintura: ["Carnes", "Amarillos", "Marrones", "Rojos", "Azules", "Verdes", "Grises", "Game Color", "Lavados", "Metálicos", "Fluorescentes", "Blancos", "Auxiliares"],
  accesorio: ["Barnices", "Mediums", "Restauradores", "Aerógrafo", "Imprimaciones", "Limpiadores", "Accesorios"]
});

/** Base de datos inicial (estado de fábrica). */
const INVENTARIO_INICIAL = Object.freeze([
  // ── Pinturas · Carnes ──
  { id: "p-70-815", referencia: "70.815", nombre: "Carne Base", categoria: "Carnes", tipo: "pintura", marca: "Vallejo Model Color", color: "#D99B83", uso: "Tono base de piel.", disponible: true },
  { id: "p-70-860", referencia: "70.860", nombre: "Carne Medio", categoria: "Carnes", tipo: "pintura", marca: "Vallejo Model Color", color: "#C49A70", uso: "Tono medio y sombras suaves.", disponible: true },
  { id: "p-70-928", referencia: "70.928", nombre: "Carne Clara", categoria: "Carnes", tipo: "pintura", marca: "Vallejo Model Color", color: "#E9DCD5", uso: "Luces de piel.", disponible: true },
  { id: "p-70-955", referencia: "70.955", nombre: "Carne Mate", categoria: "Carnes", tipo: "pintura", marca: "Vallejo Model Color", color: "#DDA18E", uso: "Tono de piel.", disponible: true },
  { id: "p-70-845", referencia: "70.845", nombre: "Carne Dorada", categoria: "Carnes", tipo: "pintura", marca: "Vallejo Model Color", color: "#D6A36D", uso: "Tonos cálidos de piel.", disponible: true },
  { id: "p-70-927", referencia: "70.927", nombre: "Carne Oscura", categoria: "Carnes", tipo: "pintura", marca: "Vallejo Model Color", color: "#D4BD70", uso: "Pieles oscuras y sombras.", disponible: true },
  { id: "p-70-835", referencia: "70.835", nombre: "Rosa Salmón", categoria: "Carnes", tipo: "pintura", marca: "Vallejo Model Color", color: "#E2A99A", uso: "Matices rosados.", disponible: true },
  // ── Pinturas · Amarillos ──
  { id: "p-70-858", referencia: "70.858", nombre: "Amarillo Hielo", categoria: "Amarillos", tipo: "pintura", marca: "Vallejo Model Color", color: "#E8E79B", uso: "Amarillo muy claro.", disponible: true },
  { id: "p-70-916", referencia: "70.916", nombre: "Amarillo Arena", categoria: "Amarillos", tipo: "pintura", marca: "Vallejo Model Color", color: "#E6D18A", uso: "Amarillo cálido apagado.", disponible: true },
  { id: "p-70-913", referencia: "70.913", nombre: "Ocre Amarillo", categoria: "Amarillos", tipo: "pintura", marca: "Vallejo Model Color", color: "#D9B52E", uso: "Tonos tierra.", disponible: true },
  { id: "p-70-948", referencia: "70.948", nombre: "Golden Yellow", categoria: "Amarillos", tipo: "pintura", marca: "Vallejo Model Color", color: "#F0B400", uso: "Amarillo intenso.", disponible: true },
  { id: "p-70-911", referencia: "70.911", nombre: "Naranja", categoria: "Amarillos", tipo: "pintura", marca: "Vallejo Model Color", color: "#F27B00", uso: "Naranja.", disponible: true },
  // ── Pinturas · Marrones ──
  { id: "p-70-941", referencia: "70.941", nombre: "Sombra Umber", categoria: "Marrones", tipo: "pintura", marca: "Vallejo Model Color", color: "#58463D", uso: "Marrón oscuro para sombras.", disponible: true },
  { id: "p-70-873", referencia: "70.873", nombre: "Tierra Field Drab", categoria: "Marrones", tipo: "pintura", marca: "Vallejo Model Color", color: "#80644F", uso: "Tono tierra.", disponible: true },
  { id: "p-70-985", referencia: "70.985", nombre: "Marrón Hull Red", categoria: "Marrones", tipo: "pintura", marca: "Vallejo Model Color", color: "#654A47", uso: "Marrón rojizo.", disponible: true },
  { id: "p-70-884", referencia: "70.884", nombre: "Gris Piedra", categoria: "Marrones", tipo: "pintura", marca: "Vallejo Model Color", color: "#B6B6A8", uso: "Gris cálido / piedra.", disponible: true },
  // ── Pinturas · Rojos ──
  { id: "p-70-803", referencia: "70.803", nombre: "Rosa Marrón", categoria: "Rojos", tipo: "pintura", marca: "Vallejo Model Color", color: "#D9A08E", uso: "Rosa apagado.", disponible: true },
  { id: "p-70-944", referencia: "70.944", nombre: "Rosa Antiguo", categoria: "Rojos", tipo: "pintura", marca: "Vallejo Model Color", color: "#D79AA0", uso: "Rosa suave.", disponible: true },
  { id: "p-70-945", referencia: "70.945", nombre: "Magenta", categoria: "Rojos", tipo: "pintura", marca: "Vallejo Model Color", color: "#D10B83", uso: "Magenta intenso.", disponible: true },
  { id: "p-70-926", referencia: "70.926", nombre: "Rojo", categoria: "Rojos", tipo: "pintura", marca: "Vallejo Model Color", color: "#C91D2B", uso: "Rojo.", disponible: true },
  { id: "p-70-812", referencia: "70.812", nombre: "Rojo Violeta", categoria: "Rojos", tipo: "pintura", marca: "Vallejo Model Color", color: "#4A1939", uso: "Violeta rojizo.", disponible: true },
  // ── Pinturas · Azules ──
  { id: "p-70-930", referencia: "70.930", nombre: "Azul Oscuro", categoria: "Azules", tipo: "pintura", marca: "Vallejo Model Color", color: "#214B91", uso: "Azul oscuro.", disponible: true },
  { id: "p-70-807", referencia: "70.807", nombre: "Oxford Blue", categoria: "Azules", tipo: "pintura", marca: "Vallejo Model Color", color: "#303D78", uso: "Azul profundo.", disponible: true },
  { id: "p-70-961", referencia: "70.961", nombre: "Azul Cielo", categoria: "Azules", tipo: "pintura", marca: "Vallejo Model Color", color: "#79C6DE", uso: "Azul claro.", disponible: true },
  { id: "p-70-907", referencia: "70.907", nombre: "Azul Gris", categoria: "Azules", tipo: "pintura", marca: "Vallejo Model Color", color: "#879DAA", uso: "Azul grisáceo.", disponible: true },
  // ── Pinturas · Verdes ──
  { id: "p-70-970", referencia: "70.970", nombre: "Verde Oscuro", categoria: "Verdes", tipo: "pintura", marca: "Vallejo Model Color", color: "#07814F", uso: "Verde oscuro.", disponible: true },
  { id: "p-70-974", referencia: "70.974", nombre: "Verde Azul", categoria: "Verdes", tipo: "pintura", marca: "Vallejo Model Color", color: "#B3D17B", uso: "Verde azulado.", disponible: true },
  // ── Pinturas · Grises ──
  { id: "p-70-989", referencia: "70.989", nombre: "Gris Cielo", categoria: "Grises", tipo: "pintura", marca: "Vallejo Model Color", color: "#B8C2C5", uso: "Gris claro.", disponible: true },
  { id: "p-70-862", referencia: "70.862", nombre: "Black Grey", categoria: "Grises", tipo: "pintura", marca: "Vallejo Model Color", color: "#464B4D", uso: "Gris muy oscuro.", disponible: true },
  // ── Pinturas · Game Color ──
  { id: "p-72-076", referencia: "72.076", nombre: "Púrpura", categoria: "Game Color", tipo: "pintura", marca: "Vallejo Game Color", color: "#8953B7", uso: "Game Color.", disponible: true },
  // ── Pinturas · Lavados ──
  { id: "p-73-200", referencia: "73.200", nombre: "Wash Sepia", categoria: "Lavados", tipo: "pintura", marca: "Vallejo", color: "#795033", uso: "Lavado sepia; muestra orientativa.", disponible: true },
  // ── Pinturas · Metálicos ──
  { id: "p-70-997", referencia: "70.997", nombre: "Plata / Silver", categoria: "Metálicos", tipo: "pintura", marca: "Vallejo Model Color", color: "#BFC5C8", uso: "Pintura metálica.", disponible: true },
  { id: "p-70-996", referencia: "70.996", nombre: "Oro / Gold", categoria: "Metálicos", tipo: "pintura", marca: "Vallejo Model Color", color: "#D7B33B", uso: "Pintura metálica.", disponible: true },
  { id: "p-70-801", referencia: "70.801", nombre: "Latón / Brass", categoria: "Metálicos", tipo: "pintura", marca: "Vallejo Model Color", color: "#A67C28", uso: "Pintura metálica.", disponible: true },
  // ── Pinturas · Fluorescentes ──
  { id: "p-72-103", referencia: "72.103", nombre: "Fluorescent Yellow", categoria: "Fluorescentes", tipo: "pintura", marca: "Vallejo Game Color", color: "#E9F000", uso: "Amarillo fluorescente. Set Vallejo Game Color 72.214.", disponible: true },
  { id: "p-72-156", referencia: "72.156", nombre: "Fluorescent Orange", categoria: "Fluorescentes", tipo: "pintura", marca: "Vallejo Game Color", color: "#FF5A16", uso: "Naranja fluorescente. Set Vallejo Game Color 72.214.", disponible: true },
  { id: "p-72-157", referencia: "72.157", nombre: "Fluorescent Red", categoria: "Fluorescentes", tipo: "pintura", marca: "Vallejo Game Color", color: "#F32935", uso: "Rojo fluorescente. Set Vallejo Game Color 72.214.", disponible: true },
  { id: "p-72-158", referencia: "72.158", nombre: "Fluorescent Magenta", categoria: "Fluorescentes", tipo: "pintura", marca: "Vallejo Game Color", color: "#EF168D", uso: "Magenta fluorescente. Set Vallejo Game Color 72.214.", disponible: true },
  { id: "p-72-159", referencia: "72.159", nombre: "Fluorescent Violet", categoria: "Fluorescentes", tipo: "pintura", marca: "Vallejo Game Color", color: "#7132A8", uso: "Violeta fluorescente. Set Vallejo Game Color 72.214.", disponible: true },
  { id: "p-72-160", referencia: "72.160", nombre: "Fluorescent Blue", categoria: "Fluorescentes", tipo: "pintura", marca: "Vallejo Game Color", color: "#00A9D6", uso: "Azul fluorescente. Set Vallejo Game Color 72.214.", disponible: true },
  { id: "p-72-104", referencia: "72.104", nombre: "Fluorescent Green", categoria: "Fluorescentes", tipo: "pintura", marca: "Vallejo Game Color", color: "#20B94C", uso: "Verde fluorescente. Set Vallejo Game Color 72.214.", disponible: true },
  { id: "p-72-161", referencia: "72.161", nombre: "Fluorescent Cold Green", categoria: "Fluorescentes", tipo: "pintura", marca: "Vallejo Game Color", color: "#008F78", uso: "Verde frío fluorescente. Set Vallejo Game Color 72.214.", disponible: true },
  // ── Pinturas · Blancos ──
  { id: "p-70-918", referencia: "70.918", nombre: "Hueso / Bone", categoria: "Blancos", tipo: "pintura", marca: "Vallejo Model Color", color: "#E7D9B7", uso: "Tono cálido claro; no es blanco puro.", disponible: true },
  // ── Pinturas · Auxiliares ──
  { id: "p-decoart-buttermilk", referencia: "—", nombre: "DecoArt Americana Buttermilk", categoria: "Auxiliares", tipo: "pintura", marca: "DecoArt Americana", color: null, uso: "Tono crema. Pintura DecoArt Americana (sin muestra en el documento).", disponible: true },
  { id: "p-decoart-ebony-black", referencia: "—", nombre: "DecoArt Americana Ebony Black", categoria: "Auxiliares", tipo: "pintura", marca: "DecoArt Americana", color: null, uso: "Negro ébano. Pintura DecoArt Americana (sin muestra en el documento).", disponible: true },
  // ── Accesorios · Barnices ──
  { id: "a-72-650", referencia: "72.650", nombre: "Gloss Polyurethane Varnish", categoria: "Barnices", tipo: "accesorio", marca: "Vallejo Game Color", uso: "Barniz brillante de poliuretano.", disponible: true },
  // ── Accesorios · Mediums ──
  { id: "a-70-521", referencia: "70.521", nombre: "Metal Medium", categoria: "Mediums", tipo: "accesorio", marca: "Vallejo Model Color", uso: "Medio para mezclar con acrílicos y crear efectos metálicos.", disponible: true },
  { id: "a-70-596", referencia: "70.596", nombre: "Glaze Medium", categoria: "Mediums", tipo: "accesorio", marca: "Vallejo Model Color", uso: "Medio para veladuras y transiciones transparentes.", disponible: true },
  // ── Accesorios · Restauradores ──
  { id: "a-28-890", referencia: "28.890", nombre: "Brush Restorer", categoria: "Restauradores", tipo: "accesorio", marca: "Vallejo", uso: "Restaurador de pinceles; no es diluyente ni limpiador de aerógrafo.", disponible: true },
  // ── Accesorios · Barnices ──
  { id: "a-28-531", referencia: "28.531", nombre: "Acrylic Matt Varnish, spray 400 ml", categoria: "Barnices", tipo: "accesorio", marca: "Vallejo", uso: "Barniz acrílico mate en aerosol para protección y acabado final.", disponible: true },
  // ── Accesorios · Aerógrafo ──
  { id: "a-aerografo-oasser", referencia: "—", nombre: "Aerógrafo Oasser de doble acción, compresor anunciado 40 PSI", categoria: "Aerógrafo", tipo: "accesorio", marca: "Oasser", uso: "Kit comprado. Boquilla montada aún por confirmar.", disponible: true },
  // ── Accesorios · Limpiadores ──
  { id: "a-x-arty-hub-cleaner", referencia: "—", nombre: "X Arty Hub Airbrush Cleaner, 120 ml", categoria: "Limpiadores", tipo: "accesorio", marca: "X Arty Hub", uso: "Limpiador para aerógrafo; agitar antes de usar según la etiqueta.", disponible: true },
  // ── Accesorios · Aerógrafo ──
  { id: "a-airbrush-cleaning-pot", referencia: "—", nombre: "Airbrush Cleaning Pot", categoria: "Aerógrafo", tipo: "accesorio", marca: "Vallejo", uso: "Recipiente para descargar y limpiar el aerógrafo.", disponible: true },
  // ── Accesorios · Imprimaciones ──
  { id: "a-vallejo-grey-primer", referencia: "—", nombre: "Vallejo Grey Primer, spray 400 ml", categoria: "Imprimaciones", tipo: "accesorio", marca: "Vallejo", uso: "Imprimación gris en aerosol.", disponible: true },
  { id: "a-vallejo-white-primer", referencia: "—", nombre: "Vallejo White Primer, spray 400 ml", categoria: "Imprimaciones", tipo: "accesorio", marca: "Vallejo", uso: "Imprimación blanca en aerosol.", disponible: true }
]);
