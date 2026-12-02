// Адресът на облачния сървър (Render), който записва книгата 24/7 и дава опциите на сайта. Празно = няма.
window.AMS_CLOUD = 'https://ams-terminal.onrender.com';
// true, когато страницата се сервира от самия облачен сървър (сайтът с логин): макрото идва от него, не от файлове
window.AMS_SERVED = location.origin === window.AMS_CLOUD;
