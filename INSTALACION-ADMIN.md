# Activar Emily de forma independiente

No ejecutes estos pasos en el proyecto Supabase de Britney. Emily parte de un catálogo de ejemplo. Los datos reales de la otra tienda no se han copiado.

## 1. Nuevo repositorio y alojamiento

Crea un repositorio Emily en tu cuenta GitHub y sube el contenido de esta carpeta, conservando las subcarpetas (no subas el ZIP como único archivo). Mantén el código de la tienda anterior intacto.

Para una demostración sin operaciones reales puedes publicar los archivos estáticos desde la raíz de la rama elegida en Settings > Pages y comprobar Actions. La dirección de demostración sería https://larreta.github.io/Emily/ si utilizas la misma cuenta y ese nombre de repositorio.

GitHub Pages no está destinado a alojar gratuitamente tiendas de comercio electrónico. Consulta https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits. Para vender y administrar con contraseña, publica los archivos en un alojamiento HTTPS que permita esos usos, con una URL definitiva de Emily. El acceso online está deshabilitado en github.io.

## 2. Nuevo proyecto Supabase

1. Crea un proyecto independiente denominado Emily.
2. En su SQL Editor abre el archivo `instalar-supabase.sql`, copia todo su contenido y ejecuta Run. Instala las tablas emily_admins, emily_state, emily_products y emily_theme, y las funciones emily_publish y emily_publish_theme con sus permisos.
3. No necesitas ejecutar después `activar-apariencia.sql`: ya se incluyó en el instalador integral.
4. En Authentication > Users crea tu cuenta administradora con tu correo y una contraseña fuerte, sin compartirla. Confirma el correo. Deshabilita los registros públicos si solo vas a admitir usuarios administradores.
5. Copia el UUID de la cuenta en el nuevo proyecto y ejecuta en el SQL Editor esta sentencia, sustituyendo el marcador por el UUID real:

```sql
insert into public.emily_admins(user_id)
values ('UUID-DE-TU-USUARIO')
on conflict do nothing;
```

6. Configura la URL de sitio de Authentication y las direcciones de recuperación autorizadas para el alojamiento definitivo de Emily. Configura y prueba el servicio de correo de autenticación; ajusta la plantilla de recuperación para ofrecer el código de verificación (`{{ .Token }}`) o el enlace de recuperación de Supabase. No incluyas credenciales secretas en el repositorio.

## 3. Configuración del sitio

Edita únicamente los valores adecuados en `config.js`:

- `supabase.url`: URL HTTPS del proyecto Supabase Emily.
- `supabase.publicKey`: clave publishable (empieza por sb_publishable_). Nunca service_role, sb_secret_ ni una contraseña.
- `urlTiendaPublica`: URL HTTPS definitiva de la carpeta publicada de Emily, incluyendo la barra final /. Es necesaria para los QR públicos y para habilitar la administración en ese origen y ruta.
- `correoPedidos`: el correo propio al que deseas recibir pedidos de Emily.
- `formspreeId`: opcional; identificador público del formulario propio de Emily si prefieres ese servicio. Usa solo tu cuenta y prueba que el destinatario sea correcto.
- Conserva `catalogoDemo: true` mientras los productos sean de ejemplo.

Vuelve a publicar los archivos configurados en el alojamiento de Emily. No pongas la URL ni la clave de la tienda Britney.

## 4. Activar búsqueda inteligente de productos

Despliega la Edge Function `emily-product-lookup` en el nuevo proyecto con el código de `supabase/functions/emily-product-lookup/index.ts`. Configura en sus secretos `EMILY_ALLOWED_ORIGIN` con el origen HTTPS exacto de Emily, sin ruta ni barra final (por ejemplo, https://tienda.example). No introduzcas claves secretas en config.js.

La función necesita un usuario administrador autorizado. La identificación por códigos depende de la información disponible en los QR, el catálogo y los proveedores de datos compatibles; no todos los códigos incluyen nombre, fotografía, talla o color. Consulta REGISTRO-POR-CODIGO.md.

## 5. Comprobar antes de operar

1. Abre la URL definitiva de Emily; verifica la marca y el catálogo inicial.
2. Entra a admin.html en esa misma URL con tu usuario autorizado.
3. Descarga un respaldo antes de cambios importantes. Edita un artículo de prueba y publica. Refresca desde otro dispositivo para verificar que se sincroniza.
4. Selecciona una apariencia y comprueba que se mantenga al recargar.
5. Prueba QR generales y de variantes; prueba entrada, venta y reemplazo con productos de ejemplo. Verifica que el QR público abre Emily y la variante correcta.
6. Comprueba que los pedidos se dirigen únicamente al correo elegido. No habilites ventas hasta confirmar productos, existencias, precios y destinatario.
7. Retira el aviso de demostración solo cuando hayas completado y publicado el catálogo real.
8. Comprueba que Britney conserva su propio inventario y apariencia sin cambios.

La recuperación de contraseña, la cámara, las consultas externas y la publicación requieren prueba real en tu alojamiento y Supabase. La entrega inicial no está conectada a servicios externos de Emily.
