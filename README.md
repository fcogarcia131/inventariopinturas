# 🎨 Inventario de Pinturas · Isa

Gestor de inventario de pinturas y accesorios para miniaturas. Es una aplicación estática (HTML + CSS + JavaScript, sin frameworks ni backend) pensada para publicarse en **GitHub Pages**.

Cada pintura es **un único bote de 50 ml**, así que no hay cantidades: cada elemento está **Disponible** (lo tienes) o **Falta** (hay que comprarlo).

## Funciones

- Inventario inicial con **45 pinturas** y **10 accesorios** extraídos del PDF `inventario_pinturas_isa_con_muestras_color.pdf`, con las muestras de color exactas del documento.
- Pinturas y accesorios separados y agrupados por categoría, en el orden del documento.
- Botón **Falta** en cada fila: márcalo para pasar el elemento a la lista de compra y desmárcalo para devolverlo al inventario disponible.
- Vista **Lista de compra** con el contador «Te faltan comprar N productos», un botón *Comprado* y otro para copiar la lista.
- Estadísticas: total de pinturas, pinturas disponibles y pendientes, accesorios disponibles y pendientes, total general y porcentaje completado.
- Filtros combinables: tipo (todo, pinturas o accesorios), estado (disponibles o faltan), favoritos, búsqueda por nombre, búsqueda por referencia y categoría.
- Ordenación por referencia, nombre, categoría o estado, en sentido ascendente o descendente.
- ➕ **Alta de productos nuevos** desde la propia app (botón *Añadir*):
  - **Pinturas**: introduces el código y haces una foto del bote, o eliges una imagen. La app toma el color de la foto y puedes tocar cualquier punto para coger el color exacto, o ajustarlo a mano en HEX. Si el código ya está en tu inventario, te avisa y puedes ir directamente a esa pintura.
  - **Accesorios**: código, nombre, categoría y notas, sin color.
  - Se propone la categoría según el color, y puedes crear categorías nuevas.
  - Los productos añadidos llevan la etiqueta «Añadido» y se pueden editar o borrar desde el botón de detalles de su fila, donde también se ve la foto.
- 🗑️ **Eliminar productos**: cada fila tiene un botón de papelera. Se pulsa dos veces para confirmar y el aviso ofrece **Deshacer** durante unos segundos. Funciona tanto con los productos del PDF como con los añadidos. Los del PDF vuelven si restableces el inventario.
- 🗂️ **Categorías configurables** (botón **Categorías** junto al filtro de categoría, o los atajos «Eliminar categoría» y ✏️ en el título de cada grupo): puedes crearlas, renombrarlas, ordenarlas con flechas y borrarlas. Si borras una que tiene productos, eliges a qué categoría pasan. Si le pones a una categoría el nombre de otra que ya existe, se unen. También hay un botón para volver a las categorías del documento.
- 🐱 Gatitos en la cabecera y en el pie de página.
- ⭐ Favoritos y 📝 notas personales por elemento, que se guardan automáticamente.
- **Exportar** e **Importar** el inventario en JSON, para pasar el estado de un dispositivo a otro.
- **Restablecer inventario**: vuelve al estado original del PDF. Quita también los productos añadidos y los cambios de categorías, y recupera los productos eliminados. Para evitar ventanas emergentes, se confirma pulsando el botón dos veces.
- Modo claro y modo oscuro, diseño responsive y cabecera fija.
- Todo se guarda en **LocalStorage**, así que no se pierde nada al cerrar el navegador.

## Estructura

```
├── index.html   # Estructura de la interfaz
├── style.css    # Estilos, temas claro/oscuro y responsive
├── script.js    # Lógica: almacenamiento, filtros, orden, renderizado y eventos
├── data.js      # Base de datos inicial (inventario del PDF)
├── img/
│   ├── gatitos-cabecera.webp   # Gatitos de la cabecera (fondo transparente)
│   └── gatitos-pie.webp        # Gatitos del pie de página
└── README.md
```

## Publicar en GitHub Pages

1. Crea un repositorio en GitHub, por ejemplo `inventario-pinturas`.
2. Sube los archivos y la carpeta `img/` a la raíz del repositorio, con la misma estructura.
3. Ve a **Settings → Pages**.
4. En *Source*, elige **Deploy from a branch**, la rama `main` y la carpeta `/ (root)`, y pulsa **Save**.
5. En uno o dos minutos la app estará en `https://TU-USUARIO.github.io/inventario-pinturas/`.

Para probarla en local basta con abrir `index.html` en el navegador.

## Añadir productos o categorías al inventario base

Lo normal es usar el botón **Añadir** de la app. Los productos añadidos así se guardan en el navegador y viajan con Exportar e Importar. Si quieres que un producto forme parte del inventario inicial para todo el mundo, edita `data.js` y añade un objeto a `INVENTARIO_INICIAL` con un `id` que no se repita:

```js
{ id: "p-70-950", referencia: "70.950", nombre: "Negro", categoria: "Grises",
  tipo: "pintura", marca: "Vallejo Model Color", color: "#1A1A1A",
  uso: "Negro mate.", disponible: true }
```

Los accesorios usan `tipo: "accesorio"` y no llevan `color`. Si creas una categoría nueva, añádela también a `CATEGORIAS` en la posición en la que quieras que aparezca.

El estado guardado (disponible, favorito y nota) va asociado al `id`, de modo que puedes ampliar `data.js` sin perder lo que ya tengas marcado.

## Notas sobre los datos

- Los colores HEX son los valores exactos de los cuadrados de muestra dibujados en el PDF. Como indica el documento, son orientativos y pueden variar respecto al bote real.
- Las pinturas **DecoArt Americana** (Buttermilk y Ebony Black) aparecen en el documento sin muestra de color. Están en la categoría *Auxiliares* y muestran un cuadrado vacío.
- La categoría *Accesorios* está vacía de momento; se mantiene en `CATEGORIAS` para poder ampliar el inventario más adelante.

## Datos guardados

| Clave de LocalStorage   | Contenido                                            |
|-------------------------|------------------------------------------------------|
| `isa-inventario-v1`     | Estado de cada elemento (disponible, favorito, nota, categoría), productos añadidos con su miniatura de foto y lista de categorías |
| `isa-inventario-prefs`  | Tema, vista, filtros y orden                         |

Librerías externas: solo Font Awesome (iconos) y Google Fonts (Inter y JetBrains Mono).
