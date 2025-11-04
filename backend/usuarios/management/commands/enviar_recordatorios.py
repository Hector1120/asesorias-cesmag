# usuarios/management/commands/enviar_recordatorios.py

from django.core.management.base import BaseCommand
from django.core.mail import send_mail
from django.utils import timezone
from datetime import datetime, timedelta
from usuarios.models import Asesoria, BloqueHorario, AsesoriaBloque, RecordatorioEnviado
from django.conf import settings
from django.utils.timezone import make_aware, get_current_timezone
import logging

# Configurar logging
logger = logging.getLogger(__name__)

class Command(BaseCommand):
    help = 'Envía recordatorios por correo a estudiantes con asesorías próximas'

    def add_arguments(self, parser):
        parser.add_argument(
            '--minutos',
            type=int,
            default=15,
            help='Minutos de anticipación para enviar recordatorio (default: 15)'
        )
        parser.add_argument(
            '--test',
            action='store_true',
            help='Modo de prueba - solo muestra qué recordatorios se enviarían'
        )

    def handle(self, *args, **options):
        minutos_anticipacion = options['minutos']
        modo_test = options['test']
        
        # Usar siempre timezone.now() para consistencia
        ahora = timezone.now()
        ahora_local = timezone.localtime(ahora)
        
        # Calcular el rango de tiempo para buscar asesorías
        tiempo_inicio = ahora
        tiempo_fin = ahora + timedelta(minutes=minutos_anticipacion + 10)  # Margen más amplio
        
        # Para debug
        self.stdout.write(f"Hora actual (UTC): {ahora}")
        self.stdout.write(f"Hora actual (local): {ahora_local}")
        self.stdout.write(f"Buscando asesorías entre {tiempo_inicio} y {tiempo_fin}")
        
        # Buscar asesorías en las próximas horas (no solo hoy)
        fecha_hoy = ahora_local.date()
        fecha_manana = fecha_hoy + timedelta(days=1)
        
        asesorias_bloques = AsesoriaBloque.objects.select_related(
            'asesoria', 'asesoria__estudiante', 'asesoria__docente', 
            'asesoria__asignatura', 'bloque_horario'
        ).filter(
            asesoria__estado='Aprobada',
            bloque_horario__fecha__in=[fecha_hoy, fecha_manana],  # Incluir hoy y mañana
        )
        
        self.stdout.write(f"Encontradas {asesorias_bloques.count()} asesorías aprobadas para evaluar")
        
        recordatorios_enviados = 0
        errores = 0
        
        for asesoria_bloque in asesorias_bloques:
            try:
                asesoria = asesoria_bloque.asesoria
                bloque = asesoria_bloque.bloque_horario

                # Crear datetime del bloque con zona horaria correcta
                fecha_hora_bloque_naive = datetime.combine(bloque.fecha, bloque.hora_inicio)
                fecha_hora_bloque = make_aware(fecha_hora_bloque_naive, get_current_timezone())
                
                # Calcular diferencia en minutos
                diferencia = fecha_hora_bloque - ahora
                minutos_diferencia = diferencia.total_seconds() / 60
                
                self.stdout.write(f"Asesoría {asesoria.id} - Bloque {bloque.id}: "
                                f"Comienza en {minutos_diferencia:.1f} minutos "
                                f"({fecha_hora_bloque})")
                
                # Rango más flexible: entre X-5 y X+5 minutos
                minutos_min = minutos_anticipacion - 5
                minutos_max = minutos_anticipacion + 5
                
                if minutos_min <= minutos_diferencia <= minutos_max:
                    # Verificar si ya se envió recordatorio para este bloque específico
                    if self.ya_se_envio_recordatorio_bloque(asesoria, bloque, minutos_anticipacion):
                        self.stdout.write(f"Ya se envió recordatorio para asesoría {asesoria.id}, bloque {bloque.id}")
                        continue
                    
                    if modo_test:
                        self.stdout.write(
                            f"[TEST] Recordatorio para: {asesoria.estudiante.correo} - "
                            f"Asesoría de {asesoria.asignatura.nombre} "
                            f"el {bloque.fecha} a las {bloque.hora_inicio} "
                            f"(en {int(minutos_diferencia)} minutos)"
                        )
                        recordatorios_enviados += 1
                    else:
                        if self.enviar_recordatorio_bloque(asesoria, bloque, minutos_anticipacion):
                            recordatorios_enviados += 1
                        else:
                            errores += 1
                else:
                    self.stdout.write(f"Asesoría {asesoria.id} fuera del rango: {minutos_diferencia:.1f} min "
                                    f"(rango: {minutos_min}-{minutos_max})")
                            
            except Exception as e:
                logger.error(f"Error procesando asesoría {asesoria.id}: {str(e)}")
                self.stdout.write(
                    self.style.ERROR(f"Error procesando asesoría {asesoria.id}: {str(e)}")
                )
                errores += 1
        
        if modo_test:
            self.stdout.write(
                self.style.SUCCESS(f"Modo TEST completado. Se enviarían {recordatorios_enviados} recordatorios")
            )
        else:
            self.stdout.write(
                self.style.SUCCESS(
                    f"Recordatorios enviados: {recordatorios_enviados}, Errores: {errores}"
                )
            )

    def ya_se_envio_recordatorio_bloque(self, asesoria, bloque, minutos_anticipacion):
        tipo_recordatorio = f"{minutos_anticipacion}_min_bloque_{bloque.id}"
        existe = RecordatorioEnviado.objects.filter(
            asesoria=asesoria,
            tipo_recordatorio=tipo_recordatorio
        ).exists()
        return existe

    def enviar_recordatorio_bloque(self, asesoria, bloque, minutos_anticipacion):
        try:
            asunto = f"🔔 Recordatorio: Tu asesoría comienza en {minutos_anticipacion} minutos"
            
            ahora = timezone.now()
            fecha_hora_bloque_naive = datetime.combine(bloque.fecha, bloque.hora_inicio)
            fecha_hora_bloque = make_aware(fecha_hora_bloque_naive, get_current_timezone())
            
            diferencia = fecha_hora_bloque - ahora
            minutos_exactos = int(diferencia.total_seconds() / 60)
            
            # Asegurar que el valor sea positivo y razonable
            if minutos_exactos < 0:
                minutos_exactos = 0
            elif minutos_exactos > 60:
                minutos_exactos = minutos_anticipacion  # Usar el valor por defecto
            
            mensaje = f"""
Hola {asesoria.estudiante.nombre_usuario},

¡Tu asesoría está a punto de comenzar!

⏰ COMIENZA EN: {minutos_exactos} minutos

📚 Asignatura: {asesoria.asignatura.nombre}
👨‍🏫 Docente: {asesoria.docente.nombre_usuario}
📧 Contacto docente: {asesoria.docente.correo}

📅 Fecha: {bloque.fecha.strftime('%d/%m/%Y')}
🕐 Hora: {bloque.hora_inicio.strftime('%H:%M')} - {bloque.hora_fin.strftime('%H:%M')}
📍 Lugar: {bloque.lugar}

💭 Motivo: {asesoria.motivo if asesoria.motivo else 'No especificado'}

¡Prepárate y dirígete al lugar de encuentro!

Saludos,
Sistema de Asesorías CESMAG
            """.strip()
            
            send_mail(
                asunto,
                mensaje,
                settings.EMAIL_HOST_USER,
                [asesoria.estudiante.correo],
                fail_silently=False,
            )
            
            self.stdout.write(
                f"✅ Recordatorio enviado a {asesoria.estudiante.correo} - "
                f"Asesoría {asesoria.id}, Bloque {bloque.id}"
            )
            
            self.registrar_recordatorio_enviado_bloque(asesoria, bloque, minutos_anticipacion)
            
            return True
            
        except Exception as e:
            self.stdout.write(
                self.style.ERROR(
                    f"❌ Error enviando recordatorio a {asesoria.estudiante.correo}: {str(e)}"
                )
            )
            logger.error(f"Error enviando recordatorio para asesoría {asesoria.id}, bloque {bloque.id}: {str(e)}")
            return False

    def registrar_recordatorio_enviado_bloque(self, asesoria, bloque, minutos_anticipacion):
        tipo_recordatorio = f"{minutos_anticipacion}_min_bloque_{bloque.id}"
        RecordatorioEnviado.objects.get_or_create(
            asesoria=asesoria,
            tipo_recordatorio=tipo_recordatorio
        )