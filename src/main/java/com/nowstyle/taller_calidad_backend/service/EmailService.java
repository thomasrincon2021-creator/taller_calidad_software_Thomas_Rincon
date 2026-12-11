package com.nowstyle.taller_calidad_backend.service;

import jakarta.mail.internet.MimeMessage;
import jakarta.mail.util.ByteArrayDataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.Map;
import java.util.Random;
import java.text.NumberFormat;
import java.util.Locale;
import java.util.Base64;
import com.nowstyle.taller_calidad_backend.model.Pedido;
import com.nowstyle.taller_calidad_backend.model.DetallePedido;

@Service
public class EmailService {

    private static final Logger LOGGER =
        LoggerFactory.getLogger(EmailService.class);

    @Autowired
    private JavaMailSender mailSender;

    private final Map<String, String> codigosPendientes = new HashMap<>();
    private final Random random = new Random();

    public void enviarFacturaPedido(Pedido pedido) {
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setTo(pedido.getUsuarioEmail());
            helper.setSubject("Comprobante de compra NowStyle #" + pedido.getId());
            NumberFormat pesos = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("es-CO"));
            StringBuilder filas = new StringBuilder();
            int indiceImagen = 0;
            for (DetallePedido item : pedido.getItems()) {
                String imagen = prepararImagenFactura(helper, item.getImagen(), ++indiceImagen);
                String miniatura = imagen == null ? "<div style='width:72px;height:72px;background:#f4f4f5;border-radius:12px;text-align:center;line-height:72px;color:#71717a'>NS</div>"
                    : "<img src='" + escaparHtml(imagen) + "' alt='" + escaparHtml(item.getNombre()) + "' width='72' height='72' style='display:block;width:72px;height:72px;object-fit:contain;background:#fff;border-radius:12px;border:1px solid #eee'/>";
                filas.append("<tr><td style='padding:16px 8px;border-bottom:1px solid #f0edf0;width:84px'>").append(miniatura)
                    .append("</td><td style='padding:16px 8px;border-bottom:1px solid #f0edf0;color:#29252a'><strong>")
                    .append(escaparHtml(item.getNombre())).append("</strong><br><span style='color:#77717a;font-size:13px'>Talla: ")
                    .append(escaparHtml(item.getTalla())).append(" · Cantidad: ").append(item.getCantidad()).append("</span></td><td style='padding:16px 8px;border-bottom:1px solid #f0edf0;text-align:right;white-space:nowrap;font-weight:bold;color:#29252a'>")
                    .append(pesos.format(item.getPrecioUnitario() * item.getCantidad())).append("</td></tr>");
            }
            String html = """
                <div style="margin:0;padding:24px 12px;background:#f6f5f6;font-family:Arial,Helvetica,sans-serif;color:#29252a">
                  <div style="max-width:620px;margin:0 auto;background:#fff;border:1px solid #eee;border-radius:14px;overflow:hidden">
                    <div style="padding:24px;text-align:center;border-bottom:1px solid #eee"><div style="font-size:25px;font-weight:900;letter-spacing:1px;color:#29252a">NOW<span style="color:#e83e83">STYLE</span></div><div style="margin-top:6px;color:#77717a;font-size:13px">Tu estilo, en camino</div></div>
                    <div style="padding:28px 24px 20px;text-align:center;background:#faf9fa"><div style="margin:0 auto 12px;width:48px;height:48px;line-height:48px;border-radius:50%%;background:#e83e83;color:#fff;font-size:24px">✓</div><h1 style="margin:0 0 8px;font-size:23px;color:#45404a">¡Gracias por tu compra!</h1><p style="margin:0;color:#68616b;font-size:14px">Hola %s, recibimos tu pedido <strong>#%s</strong> correctamente.</p></div>
                    <div style="padding:22px 24px 8px"><div style="margin-bottom:10px;color:#45404a;font-weight:bold;font-size:18px">Detalle de tu compra</div>
                    <table style="width:100%%;border-collapse:collapse"><thead><tr style="color:#77717a;font-size:12px;text-align:left"><th colspan="2" style="padding:8px">PRODUCTO</th><th style="padding:8px;text-align:right">VALOR</th></tr></thead><tbody>%s</tbody></table>
                    <table style="width:100%%;margin-top:14px;border-collapse:collapse;font-size:14px;color:#68616b"><tr><td style="padding:6px 0">Subtotal</td><td style="padding:6px 0;text-align:right">%s</td></tr><tr><td style="padding:6px 0">Descuento</td><td style="padding:6px 0;text-align:right">−%s</td></tr><tr><td style="padding:6px 0">Envío</td><td style="padding:6px 0;text-align:right">%s</td></tr><tr><td style="padding:12px 0;border-top:1px solid #eee;font-weight:bold;color:#29252a;font-size:17px">Total</td><td style="padding:12px 0;border-top:1px solid #eee;text-align:right;font-weight:bold;color:#e83e83;font-size:19px">%s COP</td></tr></table></div>
                    <div style="margin:12px 24px 24px;padding:18px;background:#faf9fa;border-radius:10px"><div style="font-weight:bold;color:#45404a;margin-bottom:8px">Entrega · %s</div><div style="font-size:13px;line-height:1.7;color:#68616b">%s<br>%s, %s<br>%s</div></div>
                    <div style="padding:16px;text-align:center;background:#29252a;color:#ddd7df;font-size:12px">NowStyle · Gracias por elegirnos</div>
                  </div>
                </div>
                """.formatted(
                    escaparHtml(pedido.getNombreDestinatario()), pedido.getId(), filas,
                    pesos.format(pedido.getSubtotal()), pesos.format(pedido.getDescuento()), pesos.format(pedido.getCostoEnvio()),
                    pesos.format(pedido.getTotal()), escaparHtml(pedido.getTipoEnvio()),
                    escaparHtml(pedido.getDireccionEnvio()), escaparHtml(pedido.getBarrioEnvio()),
                    escaparHtml(pedido.getCiudadEnvio()), escaparHtml(pedido.getDepartamentoEnvio())
                );
            helper.setText(html, true);
            mailSender.send(message);
        } catch (Exception e) {
            LOGGER.error("No se pudo enviar comprobante para el pedido {}: {}", pedido.getId(), e.getMessage(), e);
            throw new IllegalStateException("La compra se procesó, pero no se pudo enviar el comprobante. Revisa la configuración SMTP.", e);
        }
    }

    private String prepararImagenFactura(MimeMessageHelper helper, String imagen, int indice) throws Exception {
        if (imagen == null || imagen.isBlank()) return null;
        if (imagen.startsWith("data:image/")) {
            int separador = imagen.indexOf(',');
            if (separador < 0) return null;
            String tipo = imagen.substring(5, separador).split(";", 2)[0];
            if (!tipo.matches("image/(jpeg|png|webp)")) return null;
            byte[] bytes = Base64.getDecoder().decode(imagen.substring(separador + 1));
            String contentId = "nowstyle-producto-" + indice;
            helper.addInline(contentId, new ByteArrayDataSource(bytes, tipo));
            return "cid:" + contentId;
        }
        return imagen.startsWith("https://") || imagen.startsWith("http://") ? imagen : null;
    }

    private String escaparHtml(String value) {
        if (value == null) return "";
        return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
            .replace("\"", "&quot;").replace("'", "&#39;");
    }

    // 1. Método para el Registro de Cuenta
    public void enviarCodigoRegistro(String emailDestino) {
        String tituloHtml = "Verificación de cuenta";
        String mensajeHtml =
            "Hola, nos alegra mucho que quieras unirte a nosotros. "
            + "Usa el siguiente código para completar tu registro de forma segura:";
        String asunto = "✨ Código de verificación - NowStyle";

        enviarCorreo(
            emailDestino,
            asunto,
            tituloHtml,
            mensajeHtml
        );
    }

    // 2. Método para la Recuperación de Contraseña
    public void enviarCodigoRecuperacion(String emailDestino) {
        String tituloHtml = "Recuperación de contraseña";
        String mensajeHtml =
            "Hola, hemos recibido una solicitud para restablecer tu contraseña. "
            + "Usa el siguiente código para continuar con el proceso:";
        String asunto =
            "🔑 Código de recuperación de contraseña - NowStyle";

        enviarCorreo(
            emailDestino,
            asunto,
            tituloHtml,
            mensajeHtml
        );
    }

    // Método interno genérico para armar y enviar el HTML
    private void enviarCorreo(
        String emailDestino,
        String asunto,
        String tituloHtml,
        String mensajeHtml
    ) {

        String codigo =
            String.format(
                "%06d",
                random.nextInt(999999)
            );

        try {

            MimeMessage message =
                mailSender.createMimeMessage();

            MimeMessageHelper helper =
                new MimeMessageHelper(
                    message,
                    true,
                    "UTF-8"
                );

            helper.setTo(emailDestino);
            helper.setSubject(asunto);

            String htmlContent = """
                <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #09090b; padding: 40px 0; color: #f4f4f5;">
                    <div style="max-width: 480px; margin: 0 auto; background-color: #18181b; border: 1px solid #27272a; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.5);">
                        
                        <!-- Header -->
                        <div style="background: linear-gradient(135deg, #27272a 0%, #09090b 100%); padding: 30px; text-align: center; border-bottom: 1px solid #27272a;">
                            <h1 style="color: #ffffff; margin: 0; font-size: 26px; font-weight: 700; letter-spacing: 1px;">
                                Now<span style="color: #a855f7;">Style</span>
                            </h1>
                            <p style="color: #a1a1aa; font-size: 13px; margin: 5px 0 0 0;">Tu plataforma de confianza</p>
                        </div>

                        <!-- Body -->
                        <div style="padding: 35px 30px; text-align: center;">
                            <h2 style="color: #ffffff; font-size: 20px; margin-top: 0; margin-bottom: 10px;">REPLACE_TITLE_HERE</h2>
                            <p style="color: #d4d4d8; font-size: 15px; line-height: 1.5; margin-bottom: 30px;">
                                REPLACE_MESSAGE_HERE
                            </p>
                            
                            <!-- Código Box -->
                            <div style="background-color: #27272a; border: 1px dashed #a855f7; border-radius: 8px; padding: 18px; margin-bottom: 30px; display: inline-block;">
                                <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #a855f7;">
                                    REPLACE_CODE_HERE
                                </span>
                            </div>

                            <p style="color: #71717a; font-size: 13px; margin: 0; line-height: 1.4;">
                                Este código es strictly personal y tiene una validez temporal. Si no solicitaste esta acción, puedes ignorar este mensaje.
                            </p>
                        </div>

                        <!-- Footer -->
                        <div style="background-color: #121214; padding: 20px; text-align: center; border-top: 1px solid #27272a;">
                            <p style="color: #52525b; font-size: 11px; margin: 0;">
                                &copy; 2026 NowStyle. Todos los derechos reservados.
                            </p>
                        </div>

                    </div>
                </div>
                """
                .replace(
                    "REPLACE_TITLE_HERE",
                    tituloHtml
                )
                .replace(
                    "REPLACE_MESSAGE_HERE",
                    mensajeHtml
                )
                .replace(
                    "REPLACE_CODE_HERE",
                    codigo
                );

            helper.setText(
                htmlContent,
                true
            );

            mailSender.send(message);

            codigosPendientes.put(
                emailDestino,
                codigo
            );

        } catch (Exception e) {

            LOGGER.error(
                "No se pudo enviar el correo de verificación a {}: {}",
                emailDestino,
                e.getMessage(),
                e
            );
            throw new IllegalStateException(
                "No se pudo enviar el correo de verificación.",
                e
            );
        }
    }

    public boolean validarCodigo(
        String email,
        String codigoIngresado
    ) {

        String codigoGuardado =
            codigosPendientes.get(email);

        if (
            codigoGuardado != null
            && codigoGuardado.equals(codigoIngresado)
        ) {

            codigosPendientes.remove(email);
            return true;
        }

        return false;
    }
}
