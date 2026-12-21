# Lectura y generación de códigos en Emily

## Generar etiquetas

Abre un producto en inventario. Pulsa Generar QR para el producto general; para artículos con tallas o colores, usa además el botón Generar QR de cada combinación. También funciona para los artículos que agregues en el futuro.

Configura la URL HTTPS pública de Emily antes de imprimir etiquetas definitivas. Sin ella, las etiquetas generan una referencia interna de Emily, no un enlace público a la tienda. Imprime en tamaño suficiente para su lectura y deja margen blanco alrededor del código.

## Registrar un artículo

Usa Leer QR / barras y selecciona la operación que corresponda. Puedes utilizar la cámara, introducir manualmente el código o leerlo mediante un lector conectado al equipo. La cámara depende de los permisos del navegador y de un origen seguro (HTTPS o localhost).

Si el código contiene datos estructurados o el catálogo reconoce la referencia, el sistema puede rellenar los campos disponibles. Para los códigos de barras numéricos, los datos de productos dependen de las referencias conocidas y de la consulta online cuando está configurada. No se puede asegurar que un código contenga todas las características de un producto. Completa o corrige nombre, foto, precio, tallas, colores y existencias antes de guardar.

## Reemplazar un artículo

1. Abre la ficha del producto que vas a retirar.
2. Pulsa Reemplazar por QR / barras y lee el código del nuevo artículo.
3. El formulario se rellena con los datos nuevos que se puedan identificar. Introduce el precio y verifica las existencias, tallas, colores y fotografía.
4. Guarda y confirma el reemplazo. El producto anterior no se cambia si cancelas.
5. Publica en tienda para sincronizar el catálogo online.

Un código que ya pertenece a otro producto se rechaza para evitar duplicados. El stock del artículo retirado no se transfiere automáticamente al nuevo.

## Ventas y entradas

Al leer una variante existente, selecciona la operación y confirma la cantidad. El QR no registra por sí solo una venta ni una entrada. En la administración online debes publicar los cambios para que sean visibles desde otros dispositivos.

## Independencia

Las etiquetas de Emily se generan con su propio destino y sus propias referencias internas. No reutilices las etiquetas impresas de Britney como etiquetas de Emily. Utiliza solamente tu nuevo proyecto Supabase y el catálogo real de esta tienda.
