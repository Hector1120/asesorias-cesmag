from celery import shared_task
from django.core.management import call_command
from io import StringIO
import logging

logger = logging.getLogger(__name__)


@shared_task
def enviar_recordatorios_15_minutos():
    """Recordatorio 15 minutos antes de cada bloque de asesoría."""
    try:
        output = StringIO()
        call_command('enviar_recordatorios', '--minutos', '15', stdout=output)
        output_str = output.getvalue()
        logger.info(f"Recordatorios 15min: {output_str}")
        return f"OK. {output_str}"
    except Exception as e:
        logger.error(f"Error recordatorios 15min: {str(e)}")
        raise


@shared_task
def enviar_recordatorios_1_hora():
    """Recordatorio 1 hora antes de cada bloque de asesoría."""
    try:
        output = StringIO()
        call_command('enviar_recordatorios', '--horas', '1', stdout=output)
        output_str = output.getvalue()
        logger.info(f"Recordatorios 1h: {output_str}")
        return f"OK. {output_str}"
    except Exception as e:
        logger.error(f"Error recordatorios 1h: {str(e)}")
        raise


@shared_task
def enviar_recordatorios_diarios():
    """Recordatorio 24 horas antes de cada bloque de asesoría."""
    try:
        output = StringIO()
        call_command('enviar_recordatorios', '--horas', '24', stdout=output)
        output_str = output.getvalue()
        logger.info(f"Recordatorios 24h: {output_str}")
        return f"OK. {output_str}"
    except Exception as e:
        logger.error(f"Error recordatorios 24h: {str(e)}")
        raise


@shared_task
def limpiar_recordatorios_antiguos():
    """Limpia registros de recordatorios de más de 7 días."""
    try:
        from django.utils import timezone
        from datetime import timedelta
        from usuarios.models import RecordatorioEnviado

        fecha_limite = timezone.now() - timedelta(days=7)
        eliminados, _ = RecordatorioEnviado.objects.filter(
            fecha_envio__lt=fecha_limite
        ).delete()

        logger.info(f"Limpieza: {eliminados} registros eliminados")
        return f"Eliminados {eliminados} registros antiguos"

    except Exception as e:
        logger.error(f"Error limpieza: {str(e)}")
        raise


@shared_task
def test_recordatorios():
    """Prueba sin enviar correos — útil para verificar el sistema."""
    try:
        output = StringIO()
        call_command('enviar_recordatorios', '--minutos', '15', '--test', stdout=output)
        output_str = output.getvalue()
        logger.info(f"Test recordatorios: {output_str}")
        return f"Test completado. {output_str}"
    except Exception as e:
        logger.error(f"Error test: {str(e)}")
        raise


@shared_task
def debug_asesorias():
    """Muestra las asesorías aprobadas de hoy para diagnóstico."""
    try:
        from usuarios.models import AsesoriaBloque
        from django.utils import timezone

        ahora_local = timezone.localtime(timezone.now())
        asesorias_hoy = AsesoriaBloque.objects.select_related(
            'asesoria', 'bloque_horario'
        ).filter(
            asesoria__estado='Aprobada',
            bloque_horario__fecha=ahora_local.date()
        )

        info = f"Fecha: {ahora_local.date()} | Bloques aprobados hoy: {asesorias_hoy.count()}\n"
        for ab in asesorias_hoy:
            info += (
                f"  Asesoría {ab.asesoria.id} | Bloque {ab.bloque_horario.id}: "
                f"{ab.bloque_horario.fecha} {ab.bloque_horario.hora_inicio}\n"
            )

        logger.info(f"Debug: {info}")
        return info

    except Exception as e:
        logger.error(f"Error debug: {str(e)}")
        raise