# Emily — tienda e inventario

Proyecto completo e independiente, basado en la última versión de Britney. Conserva la tienda adaptable a celulares y computadores, las categorías, el administrador, el catálogo editable, los QR por producto/talla/color, el reemplazo por lectura de códigos, las existencias y las 64 paletas de apariencia.

## Abrir en Visual Studio Code

1. Extrae el ZIP completo.
2. En Visual Studio Code selecciona Archivo > Abrir carpeta y abre **Emily**.
3. Abre `index.html` para ver la tienda de demostración (puedes usar un servidor local como Live Server).
4. Abre `inventario-local.html` para practicar la edición del catálogo, generar etiquetas y exportar el respaldo. No publica en internet.

Los diseños y programas están separados en archivos HTML, CSS y JavaScript. Las fotografías de ejemplo están en `assets/`. Mantén la estructura de carpetas.

## Importante

- Emily todavía no está conectada a ningún proyecto Supabase, correo de pedidos ni alojamiento definitivo.
- Su catálogo inicial tiene datos de ejemplo, no una copia del inventario online de Britney. Revisa precios, imágenes y existencias reales antes de ponerla en funcionamiento.
- Para tener una tienda independiente, crea un repositorio **Emily** y un proyecto Supabase **Emily** nuevos. Nunca sustituyas los archivos de la tienda Britney ni reutilices sus credenciales o tablas.
- GitHub puede guardar el código. GitHub Pages sirve para una demostración estática; sus condiciones no permiten utilizarlo como alojamiento gratuito de una tienda online comercial, y no se deben utilizar contraseñas reales allí. Para operar la tienda y el administrador, utiliza un alojamiento HTTPS apto para comercio electrónico.
- Configura la tienda siguiendo **INSTALACION-ADMIN.md**. La lectura inteligente y los QR se explican en **REGISTRO-POR-CODIGO.md**.
- No compartas contraseñas, claves secretas de Supabase ni tokens. Solo la clave publicable corresponde al archivo config.js.

## Archivos principales

- `index.html`, `styles.css`, `app.js`: escaparate y bolsa de compras.
- `admin.html`, `admin-auth.js`, `inventario.js`, `inventario.css`: administración online e inventario.
- `catalogo.js`, `stock.js`, `catalog-editor.js`, `catalog-editor-core.js`: catálogo, edición y existencias.
- `theme.js`: apariencia (64 paletas).
- `product-lookup.js` y `vendor/`: lectura y generación de códigos.
- `cloud.js`, `config.js`: conexión y configuración de Emily.
- `recuperar.html`, `recuperar.js`: recuperación de acceso.
- `instalar-supabase.sql`: instalación de catálogo y apariencia en el nuevo proyecto.
- `supabase/functions/emily-product-lookup/index.ts`: función online de búsqueda de productos.
