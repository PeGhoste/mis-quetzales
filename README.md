# Mis Quetzales

Tus finanzas en quetzales: sueldo por quincenas, pagos fijos, compras en cuotas, gastos del día, aguinaldo y Bono 14.

**Abrir la app:** https://peghoste.github.io/mis-quetzales/

- **Android:** descarga [MisQuetzales.apk](https://github.com/PeGhoste/mis-quetzales/releases/latest/download/MisQuetzales.apk) e instálala (acepta "instalar apps de fuentes desconocidas").
- **iPhone:** abre el link en Safari → Compartir → "Agregar a pantalla de inicio".
- **PC:** abre el link en Chrome o Edge → ícono de instalar en la barra de direcciones.

Los datos de cada persona se guardan solo en su teléfono: no hay cuentas ni servidor. Desde el botón "Respaldo" se descarga una copia (.json) para guardarla en iCloud o Drive, y en otro teléfono se sube con "Ya tengo un respaldo". La app funciona sin internet.

## Desarrollo

- `shim.js`: cuentas, base de datos (Firestore), sin internet y descargas.
- `index.html`: la app.
- `firestore.rules`: reglas de seguridad de la base de datos.
- Al subir un tag `v*`, GitHub Actions compila el APK y lo publica en Releases.
