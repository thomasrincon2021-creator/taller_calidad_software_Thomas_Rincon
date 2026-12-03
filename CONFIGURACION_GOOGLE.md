# Configurar el acceso con Google

1. En Google Cloud Console, crea o selecciona un proyecto y configura la pantalla de consentimiento OAuth.
2. Crea un ID de cliente OAuth del tipo **Aplicación web**.
3. En **Orígenes autorizados de JavaScript**, agrega `http://localhost:5173`.
4. Copia el ID de cliente en `frontend/.env`, usando `frontend/.env.example` como guía:

   ```env
   VITE_GOOGLE_CLIENT_ID=tu-id-de-cliente.apps.googleusercontent.com
   ```

5. En PowerShell, define también el mismo valor para el backend antes de iniciarlo:

   ```powershell
   $env:GOOGLE_CLIENT_ID = "tu-id-de-cliente.apps.googleusercontent.com"
   .\gradlew bootRun
   ```

6. Copia `frontend/.env.example` a `frontend/.env`, pon el mismo ID allí y reinicia Vite. Las cuentas nuevas completan nombre, usuario y celular; las cuentas Gmail existentes pueden entrar con Google desde la pantalla de registro.

El backend verifica la firma, audiencia y vigencia de la credencial con la biblioteca de Google antes de crear una sesión. La aplicación solo acepta cuentas Gmail verificadas, igual que el registro actual.
