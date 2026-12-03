# Configuración local del backend

El backend lee credenciales desde variables de entorno. No escribas contraseñas ni tokens en `application.properties` ni los subas a Git.

En PowerShell, define las variables en la misma ventana donde iniciarás Spring Boot:

```powershell
$env:DB_USERNAME = "root"
$env:DB_PASSWORD = "tu_contraseña_de_MySQL"
$env:MAIL_USERNAME = "tu_correo@gmail.com"
$env:MAIL_PASSWORD = "tu_clave_de_aplicacion_de_gmail"
$env:FRONTEND_URL = "http://localhost:5173"
$env:ADMIN_EMAIL = "tu_correo@gmail.com"
.\gradlew -I .\gradle-build-dir.init.gradle bootRun
```

La tienda está configurada para aprobar la compra en modo de demostración. No abre Mercado Pago, no solicita datos de tarjeta y no cobra dinero.

En otra ventana de PowerShell inicia el frontend con:

```powershell
cd frontend
npm.cmd run dev
```

Al iniciar el backend, migra las contraseñas existentes a BCrypt y convierte el inventario de texto a filas relacionadas por producto y talla. Las cuentas existentes conservan su contraseña de acceso. Los tokens vencen a las 12 horas; se revocan al cerrar sesión y dejan de servir si se desactiva la cuenta. Los cambios de rol se aplican en la siguiente petición.

Para habilitar el primer administrador, registra primero esa cuenta y configura `ADMIN_EMAIL` con su correo antes de arrancar el backend. El sistema le asigna el rol `ADMIN`; los registros nuevos siempre comienzan como `CLIENTE`.
