from django.core.management.base import BaseCommand
from django.core.mail import send_mail
from django.utils import timezone
from datetime import datetime, timedelta
from usuarios.models import Asesoria, BloqueHorario, AsesoriaBloque, RecordatorioEnviado
from django.conf import settings
from django.utils.timezone import make_aware, get_current_timezone
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string
from email.mime.image import MIMEImage
import os
import logging

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = 'Envía recordatorios por correo a estudiantes con asesorías próximas'

    def add_arguments(self, parser):
        parser.add_argument(
            '--minutos',
            type=int,
            default=None,
            help='Minutos de anticipación (usa ventana ±5 min)'
        )
        parser.add_argument(
            '--horas',
            type=int,
            default=None,
            help='Horas de anticipación (usa ventana ±15 min)'
        )
        parser.add_argument(
            '--test',
            action='store_true',
            help='Modo de prueba - solo muestra qué recordatorios se enviarían'
        )

    def handle(self, *args, **options):
        minutos_anticipacion = options['minutos']
        horas_anticipacion = options['horas']
        modo_test = options['test']

        if minutos_anticipacion is None and horas_anticipacion is None:
            minutos_anticipacion = 15

        ahora = timezone.now()
        ahora_local = timezone.localtime(ahora)
        fecha_hoy = ahora_local.date()
        fecha_manana = fecha_hoy + timedelta(days=1)

        self.stdout.write(f"Hora actual (UTC): {ahora}")
        self.stdout.write(f"Hora actual (local): {ahora_local}")

        if horas_anticipacion is not None:
            self._handle_recordatorio_horas(
                horas_anticipacion, modo_test, ahora, fecha_hoy, fecha_manana
            )
        else:
            self._handle_recordatorio_minutos(
                minutos_anticipacion, modo_test, ahora, fecha_hoy, fecha_manana
            )

    # ─────────────────────────────────────────────────────────────────────────
    # AGRUPACIÓN DE BLOQUES CONSECUTIVOS
    # ─────────────────────────────────────────────────────────────────────────

    def _agrupar_bloques_consecutivos(self, asesorias_bloques):
        """
        Recibe un queryset de AsesoriaBloque y retorna una lista de
        "sesiones", donde cada sesión es una lista de AsesoriaBloque
        consecutivos de la misma asesoría.

        Dos bloques son "consecutivos" si la hora_fin de uno coincide
        con la hora_inicio del siguiente (mismo día, misma asesoría).

        Retorna: lista de listas de AsesoriaBloque.
        Cada sublista = una sesión continua. El recordatorio solo se
        envía para el PRIMER bloque de cada sublista.
        """
        # Agrupar por asesoria_id
        por_asesoria = {}
        for ab in asesorias_bloques:
            key = ab.asesoria_id
            por_asesoria.setdefault(key, []).append(ab)

        sesiones = []

        for asesoria_id, bloques in por_asesoria.items():
            # Ordenar por fecha y hora_inicio
            bloques_ordenados = sorted(
                bloques,
                key=lambda b: (b.bloque_horario.fecha, b.bloque_horario.hora_inicio)
            )

            sesion_actual = [bloques_ordenados[0]]

            for i in range(1, len(bloques_ordenados)):
                anterior = bloques_ordenados[i - 1].bloque_horario
                actual   = bloques_ordenados[i].bloque_horario

                # Son consecutivos si: misma fecha Y hora_fin del anterior == hora_inicio del actual
                misma_fecha   = anterior.fecha == actual.fecha
                consecutivos  = anterior.hora_fin == actual.hora_inicio

                if misma_fecha and consecutivos:
                    # Mismo bloque continuo → agregar a la sesión actual
                    sesion_actual.append(bloques_ordenados[i])
                else:
                    # Nueva sesión
                    sesiones.append(sesion_actual)
                    sesion_actual = [bloques_ordenados[i]]

            sesiones.append(sesion_actual)

        return sesiones

    # ─────────────────────────────────────────────────────────────────────────
    # MODO MINUTOS (15 min, ventana ±5 min)
    # ─────────────────────────────────────────────────────────────────────────

    def _handle_recordatorio_minutos(self, minutos_anticipacion, modo_test,
                                     ahora, fecha_hoy, fecha_manana):
        tipo_clave = f"{minutos_anticipacion}min"
        minutos_min = minutos_anticipacion - 5
        minutos_max = minutos_anticipacion + 5

        asesorias_bloques = AsesoriaBloque.objects.select_related(
            'asesoria',
            'asesoria__estudiante',
            'asesoria__docente',
            'asesoria__asignatura',
            'asesoria__grupo_investigacion',
            'bloque_horario',
        ).prefetch_related(
            'asesoria__grupo_investigacion__estudiantes',
        ).filter(
            asesoria__estado__in=['Aprobada', 'En curso'],
            bloque_horario__fecha__in=[fecha_hoy, fecha_manana],
        )

        self.stdout.write(
            f"[{tipo_clave}] Evaluando {asesorias_bloques.count()} bloques "
            f"(ventana: {minutos_min}-{minutos_max} min)"
        )

        # Agrupar en sesiones continuas
        sesiones = self._agrupar_bloques_consecutivos(asesorias_bloques)

        self.stdout.write(
            f"[{tipo_clave}] Sesiones detectadas: {len(sesiones)}"
        )

        recordatorios_enviados = 0
        errores = 0

        for sesion in sesiones:
            # Solo evaluamos el PRIMER bloque de cada sesión
            primer_ab = sesion[0]
            asesoria  = primer_ab.asesoria
            bloque    = primer_ab.bloque_horario

            try:
                fecha_hora_bloque = make_aware(
                    datetime.combine(bloque.fecha, bloque.hora_inicio),
                    get_current_timezone()
                )
                minutos_diferencia = (fecha_hora_bloque - ahora.replace(microsecond=0)).total_seconds() / 60

                self.stdout.write(
                    f"  Asesoría {asesoria.id} | Sesión desde bloque {bloque.id} "
                    f"({bloque.fecha} {bloque.hora_inicio}) "
                    f"[{len(sesion)} bloque(s)]: "
                    f"{minutos_diferencia:.1f} min restantes"
                )

                if not (minutos_min <= minutos_diferencia <= minutos_max):
                    continue

                if self._ya_enviado(asesoria, bloque, tipo_clave):
                    self.stdout.write(
                        f"    → Ya enviado: asesoría {asesoria.id}, bloque inicio {bloque.id}"
                    )
                    continue

                texto_tiempo = f"{minutos_anticipacion} minutos"

                if modo_test:
                    destinatarios = self._get_destinatarios(asesoria)
                    correos = ', '.join(c for _, c in destinatarios) or '(sin destinatarios)'
                    self.stdout.write(
                        f"    [TEST] Enviaría a {correos} — "
                        f"{asesoria.asignatura.nombre} | {bloque.fecha} {bloque.hora_inicio} "
                        f"({len(sesion)} bloque(s) consecutivo(s))"
                    )
                    recordatorios_enviados += 1
                else:
                    if self._enviar(asesoria, bloque, texto_tiempo, tipo_clave, sesion):
                        recordatorios_enviados += 1
                    else:
                        errores += 1

            except Exception as e:
                logger.error(
                    f"Error procesando sesión (asesoria {asesoria.id}, "
                    f"bloque inicio {bloque.id}): {str(e)}"
                )
                errores += 1

        self.stdout.write(self.style.SUCCESS(
            f"[{tipo_clave}] {'TEST — ' if modo_test else ''}"
            f"Enviados: {recordatorios_enviados} | Errores: {errores}"
        ))

    # ─────────────────────────────────────────────────────────────────────────
    # MODO HORAS (1 h / 24 h, ventana ±15 min)
    # ─────────────────────────────────────────────────────────────────────────

    def _handle_recordatorio_horas(self, horas_anticipacion, modo_test,
                                   ahora, fecha_hoy, fecha_manana):
        tipo_clave = f"{horas_anticipacion}h"
        ahora_truncado = ahora.replace(microsecond=0)
        desde = ahora_truncado + timedelta(hours=horas_anticipacion) - timedelta(minutes=15)
        hasta = ahora_truncado + timedelta(hours=horas_anticipacion) + timedelta(minutes=15)

        fechas_a_buscar = set()
        cursor = desde
        while cursor <= hasta:
            fechas_a_buscar.add(timezone.localtime(cursor).date())
            cursor += timedelta(hours=1)

        asesorias_bloques = AsesoriaBloque.objects.select_related(
            'asesoria',
            'asesoria__estudiante',
            'asesoria__docente',
            'asesoria__asignatura',
            'asesoria__grupo_investigacion',
            'bloque_horario',
        ).prefetch_related(
            'asesoria__grupo_investigacion__estudiantes',
        ).filter(
            asesoria__estado__in=['Aprobada', 'En curso'],
            bloque_horario__fecha__in=list(fechas_a_buscar),
        )

        self.stdout.write(
            f"[{tipo_clave}] Ventana: {timezone.localtime(desde)} → "
            f"{timezone.localtime(hasta)} | "
            f"Fechas: {fechas_a_buscar} | "
            f"Candidatos: {asesorias_bloques.count()}"
        )

        # Agrupar en sesiones continuas
        sesiones = self._agrupar_bloques_consecutivos(asesorias_bloques)

        self.stdout.write(
            f"[{tipo_clave}] Sesiones detectadas: {len(sesiones)}"
        )

        recordatorios_enviados = 0
        errores = 0

        for sesion in sesiones:
            primer_ab = sesion[0]
            asesoria  = primer_ab.asesoria
            bloque    = primer_ab.bloque_horario

            try:
                fecha_hora_bloque = make_aware(
                    datetime.combine(bloque.fecha, bloque.hora_inicio),
                    get_current_timezone()
                )

                if not (desde <= fecha_hora_bloque <= hasta):
                    continue

                if self._ya_enviado(asesoria, bloque, tipo_clave):
                    self.stdout.write(
                        f"    → Ya enviado: asesoría {asesoria.id}, bloque inicio {bloque.id}"
                    )
                    continue

                horas_exactas = (fecha_hora_bloque - ahora).total_seconds() / 3600
                horas_redondeadas = int(round(horas_exactas))
                texto_tiempo = f"{horas_redondeadas} hora{'s' if horas_redondeadas != 1 else ''}"

                self.stdout.write(
                    f"  Asesoría {asesoria.id} | Sesión desde bloque {bloque.id} "
                    f"({bloque.fecha} {bloque.hora_inicio}) "
                    f"[{len(sesion)} bloque(s)]: "
                    f"{horas_exactas:.2f} h restantes"
                )

                if modo_test:
                    destinatarios = self._get_destinatarios(asesoria)
                    correos = ', '.join(c for _, c in destinatarios) or '(sin destinatarios)'
                    self.stdout.write(
                        f"    [TEST] Enviaría a {correos} — "
                        f"{asesoria.asignatura.nombre} | {bloque.fecha} {bloque.hora_inicio} "
                        f"({len(sesion)} bloque(s) consecutivo(s))"
                    )
                    recordatorios_enviados += 1
                else:
                    if self._enviar(asesoria, bloque, texto_tiempo, tipo_clave, sesion):
                        recordatorios_enviados += 1
                    else:
                        errores += 1

            except Exception as e:
                logger.error(
                    f"Error procesando sesión (asesoria {asesoria.id}, "
                    f"bloque inicio {bloque.id}): {str(e)}"
                )
                errores += 1

        self.stdout.write(self.style.SUCCESS(
            f"[{tipo_clave}] {'TEST — ' if modo_test else ''}"
            f"Enviados: {recordatorios_enviados} | Errores: {errores}"
        ))

    # ─────────────────────────────────────────────────────────────────────────
    # HELPERS COMPARTIDOS
    # ─────────────────────────────────────────────────────────────────────────

    def _ya_enviado(self, asesoria, bloque, tipo_clave):
        """
        Verifica si ya se envió este recordatorio.
        La clave usa el bloque de INICIO de la sesión, no cada bloque individual.
        """
        tipo_recordatorio = f"{tipo_clave}_sesion_{bloque.id}"
        return RecordatorioEnviado.objects.filter(
            asesoria=asesoria,
            tipo_recordatorio=tipo_recordatorio
        ).exists()

    def _registrar(self, asesoria, bloque, tipo_clave):
        """
        Registra que el recordatorio fue enviado para esta sesión.
        Usa el bloque de INICIO como identificador de la sesión.
        """
        tipo_recordatorio = f"{tipo_clave}_sesion_{bloque.id}"
        RecordatorioEnviado.objects.get_or_create(
            asesoria=asesoria,
            tipo_recordatorio=tipo_recordatorio
        )

    def _get_destinatarios(self, asesoria):
        """
        Devuelve la lista de (nombre_usuario, correo) de los destinatarios
        del recordatorio. Para asesorías individuales retorna el estudiante;
        para grupos de investigación retorna todos los integrantes.
        """
        if asesoria.estudiante_id:
            return [(asesoria.estudiante.nombre_usuario, asesoria.estudiante.correo)]
        if asesoria.grupo_investigacion_id:
            return [
                (e.nombre_usuario, e.correo)
                for e in asesoria.grupo_investigacion.estudiantes.all()
            ]
        return []

    def _enviar(self, asesoria, bloque, texto_tiempo, tipo_clave, sesion):
        """
        Construye y envía el correo HTML a todos los destinatarios de la asesoría.
        Para asesorías individuales envía al estudiante.
        Para grupos de investigación envía a cada integrante del grupo.
        Retorna True si al menos un correo fue enviado con éxito.
        """
        try:
            destinatarios = self._get_destinatarios(asesoria)

            if not destinatarios:
                logger.warning(
                    f"Asesoría {asesoria.id}: sin destinatarios. Se omite."
                )
                return False

            asuntos = {
                '15min': '🚨 ¡Tu asesoría comienza en 15 minutos!',
                '1h':    '⏰ Tu asesoría comienza en 1 hora',
                '24h':   '📅 Recordatorio: tienes una asesoría mañana',
            }
            asunto = asuntos.get(tipo_clave, f'🔔 Recordatorio: tu asesoría comienza en {texto_tiempo}')

            # Todos los bloques de la asesoría (para mostrar en el correo)
            todos_los_bloques = AsesoriaBloque.objects.filter(
                asesoria=asesoria
            ).select_related('bloque_horario').order_by(
                'bloque_horario__fecha',
                'bloque_horario__hora_inicio'
            )

            # IDs de los bloques de la sesión actual (para marcarlos visualmente)
            ids_sesion_actual = {ab.bloque_horario.id for ab in sesion}

            bloques_info = [
                {
                    'fecha':       self._fecha_es(b.bloque_horario.fecha),
                    'hora_inicio': b.bloque_horario.hora_inicio.strftime('%I:%M %p'),
                    'hora_fin':    b.bloque_horario.hora_fin.strftime('%I:%M %p'),
                    'lugar':       b.bloque_horario.lugar,
                    'es_proximo':  b.bloque_horario.id in ids_sesion_actual,
                }
                for b in todos_los_bloques
            ]

            bloque_proximo_info = {
                'fecha':       self._fecha_es(bloque.fecha),
                'hora_inicio': bloque.hora_inicio.strftime('%I:%M %p'),
            }

            logo_paths = {
                'logo_cesmag': os.path.join(settings.BASE_DIR, 'static', 'img', 'logo_cesmag2.png'),
                'logo_app':    os.path.join(settings.BASE_DIR, 'static', 'img', 'logo2.png'),
            }

            al_menos_uno = False

            for nombre_estudiante, correo_estudiante in destinatarios:
                try:
                    context = {
                        'nombre_estudiante': nombre_estudiante,
                        'nombre_docente':    asesoria.docente.nombre_usuario,
                        'correo_docente':    asesoria.docente.correo,
                        'asignatura':        asesoria.asignatura.nombre,
                        'motivo':            asesoria.motivo or 'No especificado',
                        'texto_tiempo':      texto_tiempo,
                        'tipo':              tipo_clave,
                        'bloques':           bloques_info,
                        'bloque_proximo':    bloque_proximo_info,
                        'total_bloques':     todos_los_bloques.count(),
                    }

                    html_content = render_to_string('emails/recordatorio_asesoria.html', context)

                    msg = EmailMultiAlternatives(
                        subject=asunto,
                        body=(
                            f"Hola {nombre_estudiante}, "
                            f"tu asesoría de {asesoria.asignatura.nombre} "
                            f"comienza en {texto_tiempo}."
                        ),
                        from_email=settings.EMAIL_HOST_USER,
                        to=[correo_estudiante],
                    )
                    msg.attach_alternative(html_content, "text/html")

                    for cid, path in logo_paths.items():
                        if os.path.exists(path):
                            with open(path, 'rb') as f:
                                img = MIMEImage(f.read())
                                img.add_header('Content-ID', f'<{cid}>')
                                img.add_header('Content-Disposition', 'inline',
                                               filename=os.path.basename(path))
                                msg.attach(img)

                    msg.send(fail_silently=False)

                    self.stdout.write(
                        f"    ✅ Enviado a {correo_estudiante} — "
                        f"asesoría {asesoria.id}, sesión desde bloque {bloque.id} "
                        f"({len(sesion)} bloque(s))"
                    )
                    al_menos_uno = True

                except Exception as e:
                    self.stdout.write(self.style.ERROR(
                        f"    ❌ Error enviando a {correo_estudiante}: {str(e)}"
                    ))
                    logger.error(
                        f"Error asesoría {asesoria.id}, destinatario {correo_estudiante}: {str(e)}"
                    )

            if al_menos_uno:
                self._registrar(asesoria, bloque, tipo_clave)
            return al_menos_uno

        except Exception as e:
            logger.error(
                f"Error asesoría {asesoria.id}, bloque inicio {bloque.id}: {str(e)}"
            )
            return False

    def _fecha_es(self, fecha):
        """Formatea una fecha en español: Lunes 12 de marzo de 2026"""
        dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
        meses = [
            'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
            'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
        ]
        return (
            f"{dias[fecha.weekday()]} {fecha.day} "
            f"de {meses[fecha.month - 1]} de {fecha.year}"
        )