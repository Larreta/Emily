// Configuración de Emily. No utilices las credenciales de la otra tienda.
window.TIENDA = {
  nombre: "Emily",
  // Configura aquí el correo donde deseas recibir las solicitudes de Emily.
  correoPedidos: "",
  // Opcional: ID público de un formulario Formspree propio de Emily.
  formspreeId: "",
  catalogoDemo: true,
  umbralStockBajo: 3,
  // Usa exclusivamente la URL y clave PUBLICABLE del nuevo proyecto Supabase Emily.
  // Nunca uses una clave secreta ni service_role. Queda desactivado hasta configurarlo.
  supabase: {url: "", publicKey: ""},
  // Escribe la URL HTTPS definitiva de Emily antes de imprimir etiquetas públicas.
  // Para una vista de demostración en GitHub Pages: https://larreta.github.io/Emily/
  urlTiendaPublica: "",
  moneda: "USD"
};
