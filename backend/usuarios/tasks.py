# usuarios/tasks.py
from celery import shared_task
from django.core.management import call_command
from io import StringIO
import sys
import logging

logger = logging.getLogger(__name__)

@shared_task
def enviar_recordatorios_15_minutos():
    """Tarea para enviar recordatorios 15 minutos antes de cada asesoría"""
    try:
        # Capturar la salida del comando para debug
        output = StringIO()
        call_command('enviar_recordatorios', '--minutos', '15', stdout=output)
        
        # Log de la salida completa para debug
        output_str = output.getvalue()
        logger.info(f"Salida del comando enviar_recordatorios: {output_str}")
        
        logger.info("Tarea de recordatorios 15 minutos ejecutada exitosamente")
        return f"Recordatorios 15 min enviados correctamente. Output: {output_str}"
        
    except Exception as e:
        logger.error(f"Error en tarea de recordatorios 15 min: {str(e)}")
        raise

@shared_task 
def enviar_recordatorios_diarios():
    """Tarea para enviar recordatorios diarios (24 horas antes)"""
    try:
        output = StringIO()
        # Cambiar --horas por --minutos para usar el comando actual
        call_command('enviar_recordatorios', '--minutos', '1440', stdout=output)  # 1440 min = 24 horas
        
        output_str = output.getvalue()
        logger.info(f"Salida del comando recordatorios diarios: {output_str}")
        logger.info("Tarea de recordatorios diarios ejecutada exitosamente")
        return f"Recordatorios diarios enviados correctamente. Output: {output_str}"
        
    except Exception as e:
        logger.error(f"Error en tarea de recordatorios diarios: {str(e)}")
        raise

@shared_task
def test_recordatorios():
    """Tarea de prueba para verificar que el sistema funciona"""
    try:
        output = StringIO()
        call_command('enviar_recordatorios', '--minutos', '15', '--test', stdout=output)
        
        output_str = output.getvalue()
        logger.info(f"Salida del test de recordatorios: {output_str}")
        logger.info("Prueba de recordatorios ejecutada exitosamente")
        return f"Prueba de recordatorios completada. Output: {output_str}"
        
    except Exception as e:
        logger.error(f"Error en prueba de recordatorios: {str(e)}")
        raise

@shared_task
def limpiar_recordatorios_antiguos():
    """Limpia registros de recordatorios de más de 7 días"""
    try:
        from django.utils import timezone
        from datetime import timedelta
        from usuarios.models import RecordatorioEnviado
       
        fecha_limite = timezone.now() - timedelta(days=7)
       
        recordatorios_eliminados = RecordatorioEnviado.objects.filter(
            fecha_envio__lt=fecha_limite
        ).count()
       
        RecordatorioEnviado.objects.filter(
            fecha_envio__lt=fecha_limite
        ).delete()
       
        logger.info(f"Limpieza completada: {recordatorios_eliminados} registros eliminados")
        return f"Eliminados {recordatorios_eliminados} registros antiguos"
       
    except Exception as e:
        logger.error(f"Error en limpieza de recordatorios: {str(e)}")
        raise

# Tarea adicional para debug
@shared_task
def debug_asesorias():
    """Tarea para debuggear qué asesorías existen en el sistema"""
    try:
        from usuarios.models import AsesoriaBloque
        from django.utils import timezone
        
        ahora = timezone.now()
        ahora_local = timezone.localtime(ahora)
        
        asesorias_hoy = AsesoriaBloque.objects.select_related(
            'asesoria', 'bloque_horario'
        ).filter(
            asesoria__estado='Aprobada',
            bloque_horario__fecha=ahora_local.date()
        )
        
        info = f"Fecha actual: {ahora_local.date()}\n"
        info += f"Asesorías aprobadas hoy: {asesorias_hoy.count()}\n"
        
        for ab in asesorias_hoy:
            info += f"- Asesoría {ab.asesoria.id}, Bloque {ab.bloque_horario.id}: "
            info += f"{ab.bloque_horario.fecha} {ab.bloque_horario.hora_inicio}\n"
        
        logger.info(f"Debug asesorías: {info}")
        return info
        
    except Exception as e:
        logger.error(f"Error en debug de asesorías: {str(e)}")
        raise