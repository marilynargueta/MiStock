# MiStock

Aplicación de inventario para pequeños emprendimientos, hecha para el Laboratorio 3 de Multiplataforma.

Autor/a: TU NOMBRE

Versión web: https://TU-ENLACE.onrender.com

## Descripción

MiStock sirve para llevar el control de los productos de un negocio pequeño. Cada usuario crea su cuenta, inicia sesión y registra sus productos con los siguientes datos:

- Nombre y código
- Categoría y unidad de medida (listas desplegables)
- Precio, costo, stock y stock mínimo
- Estado (Disponible, Por reabastecer, Agotado, Descontinuado)
- Proveedor y descripción
- Portada, galería de fotos y video de YouTube (opcional)

Los productos se pueden crear, editar, buscar, filtrar y eliminar. La pantalla principal muestra cuántos productos hay, el valor del inventario y cuáles tienen poco stock.

Tomé como base la estructura de la app de las guías GPB 5 y 6 y la adapté a un inventario. Los catálogos de grado y escala pasaron a ser categoría y unidad de medida.

La app tiene una versión web, publicada en Render, y una versión de escritorio hecha con Electron.

## Tecnologías

- HTML, CSS y JavaScript con Vite
- Electron para la versión de escritorio
- localStorage para guardar los datos (las contraseñas se guardan cifradas)
- Firebase (opcional) para que la web y el escritorio compartan los datos
- Render para publicar la versión web

## Requisitos

- Node.js 18 o superior
- Git

## Cómo ejecutarlo

Clonar el repositorio e instalar las dependencias:

```
git clone https://github.com/TU-USUARIO/mistock.git
cd mistock
npm install
```

Versión web en la computadora:

```
npm run dev
```

Luego abrir http://localhost:5173

Versión de escritorio (Electron):

```
npm run electron
```

Para generar el instalador (opcional):

```
npm run dist
```

El instalador queda en la carpeta `release`.

## Cómo se usa

1. Crear una cuenta en "Regístrate".
2. Iniciar sesión con el correo y la contraseña.
3. Pulsar "Nuevo producto", llenar el formulario y guardar.
4. Para editar, abrir el producto y pulsar "Editar producto". Los cambios se conservan al volver a abrirlo.

## Datos

Sin configuración, la app guarda los datos en el mismo equipo. Por eso la versión web y la de escritorio tienen cuentas y productos separados.

Para que compartan los datos se puede conectar a Firebase:

1. Crear un proyecto en Firebase.
2. Activar Authentication con correo y contraseña.
3. Crear una base de datos en Firestore y pegar las reglas del archivo `firestore.rules`.
4. Copiar `.env.example` como `.env` y llenar los datos del proyecto.

El archivo `.env` no se sube al repositorio.

## Publicación en Render

En Render se creó un Static Site conectado a este repositorio, con esta configuración:

- Build Command: `npm ci && npm run build`
- Publish Directory: `dist`
- Variable de entorno: `ELECTRON_SKIP_BINARY_DOWNLOAD = 1`

## Estructura

```
src/main.js                      pantallas de la app
src/utils.js                     funciones de apoyo (imágenes, moneda, video)
src/styles.css                   estilos
src/services/local-backend.js    guardado local
src/services/firebase-backend.js guardado con Firebase
electron/main.cjs                ventana de escritorio
electron/preload.cjs             conexión segura con la página
```