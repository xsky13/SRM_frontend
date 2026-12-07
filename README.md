# TANSTACK QUERY MAKES THIS PROJECT INCOMPATIBLE WITH:
* Chrome >= 91
* Firefox >= 90
* Edge >= 91
* Safari >= 15
* iOS >= 15
* Opera >= 77

FIX

## Desarrollo local

El frontend usa `http://localhost:5000` para la API y `http://localhost:8080`
para las imágenes estáticas de forma predeterminada. Se pueden sobrescribir
creando un archivo `.env` en la raíz:

```env
VITE_API_URL=http://localhost:5000
VITE_IMAGES_URL=http://localhost:8080
```

Reiniciá el servidor de desarrollo después de cambiar estas variables.

## DOCKER
```bash
docker build -t my-app .
docker run -p 3000:3000 my-app
```
