# Reservas Taller Automotriz

## Archivos
- `index.html`, `styles.css`, `script.js`: la página (frontend).
- `server.js`: servidor (Node.js + Express) que entrega la página y guarda las reservas.
- `schema.sql`: estructura de la base de datos SQL (SQLite). Se crea sola en `taller.db`.
- `mecanicos.js`: comandos para gestionar mecánicos y ausencias.
- `admin.html`, `admin.css`, `admin.js`: panel de administración (ver más abajo).
- `assets/`: logo e imágenes del taller.
- `.env.example`: plantilla de la configuración secreta (contraseña de administrador). Se copia como `.env`.
- `.gitignore`: evita subir a GitHub el archivo `.env`, la base de datos `taller.db` y `node_modules/`.
- `deploy/`: archivos y guía para publicar la página en internet (Amazon Lightsail + dominio de NIC Chile).

## Cómo ejecutarlo desde cero en Visual Studio Code
Descarga e instala **Node.js (versión 26)** desde https://nodejs.org/. Después descomprime el ZIP, abre **Visual Studio Code** y usa **Archivo > Abrir carpeta** para abrir la carpeta donde aparecen `package.json`, `server.js` e `index.html`.

En Visual Studio Code abre **Terminal > Nueva terminal**. Ejecuta `node -v` y `npm -v` para comprobar la instalación. Luego, en esa misma terminal, escribe `npm install` y espera a que termine. Finalmente escribe `npm start`. Verás el mensaje **Servidor listo en http://localhost:3000**.

Abre un navegador (Chrome, Edge, etc.) y visita **http://localhost:3000**. Para el panel administrativo ve a **http://localhost:3000/admin**, usa el usuario `admin` y la contraseña temporal que aparece en la terminal al arrancar (para definir tu propia contraseña, mira la sección «Contraseña de administrador»). Cada vez que cierres el servidor con **Ctrl+C**, deberás volver a ejecutar `npm start` para usar la página.

Si hay un error de módulos, comprueba que ejecutaste `npm install` dentro de la carpeta con `package.json`. No abras `index.html` mediante doble clic: el formulario depende de que `server.js` esté ejecutándose.

## Cambios solicitados
En el formulario público y en el panel administrador se solicita **marca y modelo del vehículo** (un solo campo, que reemplaza la petición redundante de "modelo" por separado) y **kilometraje**. Los datos se guardan en SQLite y aparecen en el panel de reservas. La lista de servicios se actualizó a "Mantención por kilometraje", "Revisión de frenos", "Revisión sistema de carga y batería", "Cambio de embrague", "Cambio de aceite" y "Revisión tren delantero", manteniendo "Revisión técnica", "Scanner / diagnóstico computarizado" y "Otros". Se eliminaron "Alineación y balanceo", "Cambio de neumáticos" y "Aire acondicionado" del formulario de nuevas reservas.

Las reservas se hacen por día, de lunes a viernes, sin elegir hora. La recepción de vehículos es de 08:00 a 10:00.


## Cupos por hora según mecánicos
Cada mecánico activo atiende 1 auto por hora, así que los cupos de una hora = mecánicos activos sin ausencia ese día.
El servidor asigna automáticamente un mecánico libre al reservar (repartiendo la carga).

    npm run mecanicos -- listar
    npm run mecanicos -- renombrar 1 "Juan Pérez"
    npm run mecanicos -- agregar "Juan Pérez"
    npm run mecanicos -- desactivar 2
    npm run mecanicos -- ausencia 1 2026-11-04 vacaciones
    npm run mecanicos -- quitar-ausencia 1 2026-11-04

Si ya tenías `taller.db` de la versión anterior, se migra sola al iniciar el servidor.

## Contraseña de administrador
La contraseña se define en un archivo `.env` (no en el código), para que nunca se suba a GitHub.

1. En la carpeta del proyecto, copia la plantilla: `copy .env.example .env` (Windows) o `cp .env.example .env` (macOS/Linux).
2. Abre `.env` y cambia `ADMIN_PASSWORD="CAMBIA-ESTA-CLAVE-LARGA"` por tu contraseña (12 o más caracteres; si lleva espacios o `#`, déjala entre comillas). También puedes cambiar `ADMIN_USER`.
3. Reinicia el servidor (`npm start`). Cada vez que cambies el `.env` hay que reiniciar.

- Si no existe `.env`, en tu computador el servidor genera una contraseña temporal al azar en cada arranque y la muestra en la terminal.
- En el servidor publicado (`NODE_ENV=production`) el programa **no arranca** si falta la contraseña o si sigue la de ejemplo.
- Tras 10 contraseñas incorrectas desde una misma IP, el panel se bloquea 15 minutos para esa IP.
- Una variable de entorno del sistema (`ADMIN_PASSWORD`) tiene prioridad sobre el valor del `.env`.

## Avisos por WhatsApp

Cada vez que un cliente reserva desde la página, el servidor puede enviar un mensaje de WhatsApp a **un** número (el de uno de los dueños) usando el servicio gratuito [CallMeBot](https://www.callmebot.com/blog/free-api-whatsapp-messages/). Es opcional: sin configurar, la página funciona igual.

**Activación (la hace el dueño que recibirá los avisos, desde su propio WhatsApp):**

1. Agrega a tus contactos el número del bot que indica CallMeBot en su página (al escribir esto: +34 644 71 81 99; confirma que sigue vigente).
2. Envíale por WhatsApp el mensaje `I allow callmebot to send me messages`.
3. El bot responde con una **apikey**. Puede tardar unos minutos y, según CallMeBot, hasta 24 horas.
4. En el archivo `.env` del servidor agrega:
   ```
   CALLMEBOT_PHONE=+56912345678
   CALLMEBOT_APIKEY=la-clave-que-te-dio-el-bot
   ```
5. Prueba con `npm run probar-whatsapp` (envía un mensaje de ejemplo). En el servidor: `cd /opt/taller && sudo -u taller npm run probar-whatsapp`.
6. Reinicia la aplicación (en el servidor: `sudo systemctl restart taller`). Al arrancar, la consola/registro dirá «Avisos por WhatsApp: activados».

**Importante:**
- La apikey es secreta: va solo en `.env`, nunca en GitHub ni en el código.
- Solo se avisa de las reservas hechas por clientes en la página (no de las creadas desde /admin).
- El mensaje incluye día, servicio, vehículo, patente y nombre del cliente. No incluye el teléfono del cliente; se ve en /admin.
- Si CallMeBot falla o está lento, la reserva igual se guarda; el error queda en el registro (`sudo journalctl -u taller -n 50`).
- CallMeBot es un servicio gratuito no oficial, para uso personal y sin garantía de entrega. Úsenlo como aviso de comodidad y revisen /admin a diario. Si necesitan algo garantizado, lo adecuado es la API oficial de WhatsApp Business.
- Se envían como máximo 30 avisos por hora para evitar abusos.

## Publicar en internet
Los pasos completos (Amazon Lightsail, dominio `.cl` de NIC Chile, HTTPS y respaldos) están en `deploy/GUIA-LIGHTSAIL.md`. Esta versión usa Node 26 (por `node:sqlite`), así que el servidor también necesita Node 26.

## Panel de administración
Está en http://localhost:3000/admin y pide usuario y contraseña (ver «Contraseña de administrador»).

- Si publicas el sitio en internet, sírvelo con HTTPS (si no, la contraseña viaja sin cifrar). La guía de `deploy/` lo deja configurado.
- **Reservas**: lista agrupada por día con filtros (fechas, mecánico, búsqueda por patente, nombre o teléfono). Permite crear una reserva manualmente, editarla (datos, fecha, hora o mecánico) y eliminarla. El formulario muestra los cupos de cada hora y solo ofrece los mecánicos libres a esa hora; si no eliges mecánico, se asigna uno automáticamente.
- **Mecánicos**: agregar, renombrar, dar de baja o reactivar (esto cambia los cupos por hora) y registrar o quitar días de ausencia. Las reservas ya hechas no se mueven solas: el panel avisa cuántas quedan afectadas para que las reasignes con "Editar".
- Las reservas manuales siguen las mismas reglas de cupos y horario del taller, pero el administrador puede registrar horas del mismo día o de días pasados.

## Qué editar
- Nombre, eslogan, teléfono, dirección, horario y logo del taller: bloque `TALLER` en `server.js`.
- Horarios de recepción (`HORAS_RECEPCION`), días abiertos, días hacia adelante y tipos de atención: arriba en `server.js`.
- Colores: variables al inicio de `styles.css`.
- Textos del formulario: `index.html`.

## Ver las reservas guardadas
    sqlite3 taller.db "SELECT r.*, m.nombre AS mecanico FROM reservas r JOIN mecanicos m ON m.id = r.mecanico_id ORDER BY fecha, hora;"
(o abre `taller.db` con DB Browser for SQLite).
