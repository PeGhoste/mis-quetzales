# Mis Quetzales

Tus finanzas en quetzales: sueldo por quincenas, pagos fijos, compras en cuotas, gastos del día, aguinaldo y Bono 14.

**Abrir la app:** https://peghoste.github.io/mis-quetzales/

- **Android:** descarga [MisQuetzales.apk](https://github.com/PeGhoste/mis-quetzales/releases/latest/download/MisQuetzales.apk) e instálala (acepta "instalar apps de fuentes desconocidas").
- **iPhone:** abre el link en Safari → Compartir → "Agregar a pantalla de inicio".
- **PC:** abre el link en Chrome o Edge → ícono de instalar en la barra de direcciones.

Cada persona crea su cuenta con correo y contraseña. Los datos se guardan en Firebase y solo su dueño puede leerlos. La app funciona sin internet y sincroniza al volver la conexión. Cada semana guarda un respaldo automático.

## Desarrollo

- `shim.js`: cuentas, base de datos (Firestore), sin internet y descargas.
- `index.html`: la app.
- `firestore.rules`: reglas de seguridad de la base de datos.
- Al subir un tag `v*`, GitHub Actions compila el APK y lo publica en Releases.
