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
  // Nunca uses una clave secreta ni service_role.
  supabase: {url: "https://xhezcseqqsavklxoexkm.supabase.co", publicKey: "sb_publishable_-d-tgon2HXRdSEZ_Q8w2oA_VkrjIq4C"},
  // URL oficial de Emily en Cloudflare Pages.
  urlTiendaPublica: "https://emily-cor.pages.dev/",
  moneda: "USD"
};
